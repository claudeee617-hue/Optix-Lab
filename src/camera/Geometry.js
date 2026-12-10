// OPTIX LAB — procedural geometry helpers for the camera + lens model.
// Conventions: profiles are given as [r, z] pairs in WORLD UNITS (1 unit = 10 mm), revolved about the
// optical axis (world +Z). LatheGeometry revolves about local Y, so every lathe is rotated +90° about X
// (local y → world z). With that rotation a lathe angle phi maps to world angle α = phi − 90° in the XY plane.
import * as THREE from 'three';

const DEG = Math.PI / 180;

/** Replace every corner of a closed polygon with two points `d` apart → crisp machined bevels. */
export function chamfer(poly, d = 0.02) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const da = Math.min(d, la * 0.45), db = Math.min(d, lb * 0.45);
    if (la < 1e-6 || lb < 1e-6) { out.push(p); continue; }
    out.push([p[0] + (a[0] - p[0]) / la * da, p[1] + (a[1] - p[1]) / la * da]);
    out.push([p[0] + (b[0] - p[0]) / lb * db, p[1] + (b[1] - p[1]) / lb * db]);
  }
  return out;
}

/**
 * Closed revolved solid from a polygon [[r,z],...] (counter-clockwise or clockwise — both fine).
 * opts: { segments=96, phiStart, phiLength, ridges:{count, depth, rMin} , bevel }
 */
export function latheSolid(poly, opts = {}) {
  poly = ensureCCW(poly);
  const pts = (opts.bevel === 0 ? poly : chamfer(poly, opts.bevel ?? 0.02)).map(([r, z]) => new THREE.Vector2(Math.max(r, 0), z));
  pts.push(pts[0].clone());
  const g = new THREE.LatheGeometry(pts, opts.segments ?? 96, opts.phiStart ?? 0, opts.phiLength ?? Math.PI * 2);
  if (opts.ridges) applyRidges(g, opts.ridges);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Lathe normals are (dz, −dr) of the profile direction → outward only for a CCW polygon in the (r, z) plane. */
export function ensureCCW(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a < 0 ? poly.slice().reverse() : poly;
}

/** Longitudinal knurling: push vertices on the outer skin (r >= rMin) outwards in a square-ish wave around phi. */
function applyRidges(g, { count = 72, depth = 0.05, rMin }) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < rMin - 1e-4) continue;
    const phi = Math.atan2(x, z);
    const s = Math.cos(phi * count);
    const k = Math.tanh(s * 3) * 0.5 + 0.5; // 0..1 soft square wave
    const nr = r + depth * k;
    pos.setX(i, x / r * nr); pos.setZ(i, z / r * nr);
  }
  g.computeVertexNormals();
}

/**
 * Cross-section "cap" of a revolved solid at the cutaway plane x = 0 (polygon at +r for y>0 half, −r for y<0).
 * Returned geometry lies in the world YZ plane (x = 0).
 */
export function capGeometry(poly, sign = 1) {
  const shape = new THREE.Shape(poly.map(([r, z]) => new THREE.Vector2(z, sign * r)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateY(-Math.PI / 2); // local (a,b,0) → world (0,b,a)
  return g;
}

// ---- lens elements --------------------------------------------------------
/** Conic sag. c = curvature (1/R, positive = convex toward the outside of the element), k = conic constant. */
export function sag(c, r, k = 0) {
  if (!c) return 0;
  const q = 1 - (1 + k) * c * c * r * r;
  return (c * r * r) / (1 + Math.sqrt(Math.max(q, 1e-6)));
}

/**
 * Lens element as a revolved solid. Front surface faces +Z (object side).
 * spec: { r (clear radius), t (centre thickness), c1 (front curvature, +convex), c2 (rear curvature, +convex), k1, k2 }
 * Returns { geometry, t (possibly increased so edge thickness ≥ 0.05), frontSag, rearSag }.
 */
export function lensElementGeometry(spec, segments = 72) {
  const { r, c1 = 0, c2 = 0, k1 = 0, k2 = 0 } = spec;
  let t = spec.t;
  const s1 = sag(c1, r, k1), s2 = sag(c2, r, k2);
  const edge = t - s1 - s2;
  if (edge < 0.05) t += 0.05 - edge;
  // centre thickness for concave surfaces must stay positive
  t = Math.max(t, 0.06);
  const N = 22;
  const prof = [];
  // CCW in (r,z): rear surface outward, then front surface back to the axis (→ outward normals)
  for (let i = 0; i <= N; i++) { const rr = (i / N) * r; prof.push(new THREE.Vector2(rr, -t / 2 + sag(c2, rr, k2))); }
  for (let i = N; i >= 0; i--) { const rr = (i / N) * r; prof.push(new THREE.Vector2(rr, t / 2 - sag(c1, rr, k1))); }
  // tiny offset at the axis prevents degenerate normals
  prof[0].x = 1e-4; prof[prof.length - 1].x = 1e-4;
  const g = new THREE.LatheGeometry(prof, segments);
  g.rotateX(Math.PI / 2);
  return { geometry: g, t, frontSag: s1, rearSag: s2 };
}

// ---- body helpers ---------------------------------------------------------
export function roundedRectShape(w, h, r, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  const x0 = cx - w / 2, y0 = cy - h / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

/** Knurled dial: cylinder about world Y with ridged rim. */
export function knurledDial(radius, height, count = 48, depth = 0.04) {
  const g = new THREE.CylinderGeometry(radius, radius, height, count * 4, 1, false);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    if (r < radius * 0.98) continue;
    const phi = Math.atan2(x, z);
    const nr = r - depth * (Math.cos(phi * count) > 0 ? 0 : 1);
    pos.setX(i, x / r * nr); pos.setZ(i, z / r * nr);
  }
  g.computeVertexNormals();
  return g;
}

/** Petal lens hood: open flared shell, petals longer at top/bottom (landscape sensor). */
export function petalHoodGeometry(r0, r1, length, segments = 160) {
  const pos = [], idx = [], uv = [];
  const rings = 12;
  for (let j = 0; j <= rings; j++) {
    const v = j / rings;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, a = u * Math.PI * 2;
      // petal profile: long at |sin a| ≈ 1 (top/bottom), short at sides, rounded transitions
      const petal = 0.55 + 0.45 * Math.pow(Math.abs(Math.sin(a)), 2.2);
      const z = v * length * petal;
      const r = r0 + (r1 - r0) * Math.pow(z / length, 0.9);
      pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
      uv.push(u, v);
    }
  }
  const W = segments + 1;
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Helical slot curve on a cylinder (zoom cam). */
export class HelixCurve extends THREE.Curve {
  constructor(radius, z0, z1, turns, phase = 0) { super(); Object.assign(this, { radius, z0, z1, turns, phase }); }
  getPoint(t, target = new THREE.Vector3()) {
    const a = this.phase + t * this.turns * Math.PI * 2;
    return target.set(Math.cos(a) * this.radius, Math.sin(a) * this.radius, this.z0 + (this.z1 - this.z0) * t);
  }
}

// ---- canvas textures (null when no DOM, e.g. Node tests) -------------------
export function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    if (c.getContext && c.getContext('2d')) return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return null;
}
export function canvasTexture(w, h, draw, { srgb = true, repeat } = {}) {
  const c = makeCanvas(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

export { DEG };
