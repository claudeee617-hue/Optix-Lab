// OPTIX LAB — RayDiagramView: optical ray diagrams (state.rayMode)
//   'thin'      thin-lens construction (principal rays, F/2F, real/virtual images), real-is-positive convention
//   'system'    paraxial trace through the five groups of the reference 24–70 mm zoom (marginal + chief rays)
//   'spherical' exact Snell trace through a BK7 biconvex singlet: caustic, marginal vs paraxial focus, LSA plot
//   'chromatic' exact traces at 486/588/656 nm through the singlet, compared with a paraxial crown/flint achromat
// Light travels left → right in every diagram.
import * as O from '../optics/index.js';
import { C, HiDPICanvas, clear, drawGrid, text, mono, panel, arrow, dimension, lensShape, glowLine, pointAlong, pulse, fmtN, fmtDist, clamp, frameScheduler, safe } from './canvasUtils.js';

const RAY_COL = { parallel: C.amber, chief: C.cyan, focal: C.violet };
const WL = [{ nm: 656.3, col: '#ff4d5e', name: 'C 656 nm' }, { nm: 587.6, col: '#d8f26a', name: 'd 588 nm' }, { nm: 486.1, col: '#4f8dff', name: 'F 486 nm' }];

export class RayDiagramView {
  constructor(container, ctx) {
    this.ctx = ctx; this.state = ctx.state.all; this.t = 0;
    this._draw = frameScheduler(() => this._render());
    this.hc = new HiDPICanvas(container, () => this._draw());
    this._render();
  }
  render(state) { this.state = state || this.ctx.state.all; this._draw(); }
  update(dt, t) { if (dt > 0) { this.t = t; this._draw(); } }
  resize() { this.hc.resize(); this._draw(); }
  dispose() { this._draw.cancel(); this.hc.dispose(); }

  _render() {
    const ctx = this.hc.begin(), w = this.hc.w, h = this.hc.h;
    clear(ctx, w, h); drawGrid(ctx, w, h, 24, 5);
    const mode = this.state.rayMode || 'thin';
    try {
      if (mode === 'system') this._system(ctx, w, h);
      else if (mode === 'spherical') this._spherical(ctx, w, h);
      else if (mode === 'chromatic') this._chromatic(ctx, w, h);
      else this._thin(ctx, w, h);
    } catch (e) {
      console.error('[RayDiagram]', e);
      text(ctx, `Diagram error: ${e.message}`, 16, 24, { color: C.red });
    }
  }

  // ------------------------------------------------------------------ THIN LENS
  _thin(ctx, w, h) {
    const s = this.state;
    const f = s.lensType === 'concave' ? -Math.abs(s.thinF) : Math.abs(s.thinF);
    const u = Math.max(1, s.objectDistance), ho = s.objectHeight;
    const sol = O.solveThinLens({ f, u, h: ho });
    const af = Math.abs(f);
    const vVis = sol.imageType === 'none' ? Infinity : sol.v;
    let xMin = Math.min(-u, -2 * af, isFinite(vVis) && vVis < 0 ? vVis : 0) * 1.12 - 10;
    let xMax = Math.max(2 * af, isFinite(vVis) && vVis > 0 ? Math.min(vVis, 4 * Math.max(af, u)) : 0) * 1.12 + 10;
    const capV = 2000;
    xMax = Math.min(xMax, capV); xMin = Math.max(xMin, -capV);
    const padL = 24, padR = 24, top = 54, bottom = 58;
    const sx = (w - padL - padR) / (xMax - xMin);
    const X = x => padL + (x - xMin) * sx;
    const cy = top + (h - top - bottom) / 2;
    const hImg = isFinite(sol.imageHeight) ? Math.abs(sol.imageHeight) : ho * 3;
    const yRange = Math.max(ho, Math.min(hImg, ho * 4)) * 1.25;
    const sy = ((h - top - bottom) / 2) / yRange;
    const Y = y => cy - y * sy;
    const exag = sy / sx;

    // axis
    ctx.save(); ctx.strokeStyle = C.axis; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke(); ctx.restore();
    // focal markers
    for (const [x, lab] of [[-af, 'F'], [af, 'F′'], [-2 * af, '2F'], [2 * af, '2F′']]) {
      if (x < xMin || x > xMax) continue;
      ctx.fillStyle = lab.startsWith('2') ? C.dim : C.amber;
      ctx.beginPath(); ctx.arc(X(x), cy, lab.startsWith('2') ? 2.5 : 3.5, 0, Math.PI * 2); ctx.fill();
      mono(ctx, lab, X(x), cy + 16, { color: lab.startsWith('2') ? C.dim : C.amber, size: 10, align: 'center' });
    }
    // lens
    const lensH = (h - top - bottom) / 2 * 0.92;
    lensShape(ctx, X(0), cy, lensH, f, { thick: 14 });
    // rays
    const rays = O.principalRays({ f, u, h: ho, extentRight: xMax });
    const show = s.showRays || {};
    rays.forEach((r, ri) => {
      if (show[r.kind] === false) return;
      const col = RAY_COL[r.kind] || C.amber;
      for (const sg of r.segments) {
        let { x1, y1, x2, y2 } = sg;
        // clip to the visible x range
        const clip = (xa, ya, xb, yb) => { if (xb === xa) return [xa, ya, xb, yb]; const m = (yb - ya) / (xb - xa); const cx1 = clamp(xa, xMin, xMax), cx2 = clamp(xb, xMin, xMax); return [cx1, ya + m * (cx1 - xa), cx2, ya + m * (cx2 - xa)]; };
        [x1, y1, x2, y2] = clip(x1, y1, x2, y2);
        const pts = [[X(x1), Y(y1)], [X(x2), Y(y2)]];
        glowLine(ctx, pts, { color: col, width: sg.virtual ? 1.1 : 1.7, dashed: sg.virtual, alpha: sg.virtual ? 0.7 : 1 });
        if (!sg.virtual && !this.state.reducedMotion) { const p = pointAlong(pts, (this.t * 0.35 + ri * 0.21) % 1); pulse(ctx, p[0], p[1], col, 2.2); }
      }
    });
    // object
    arrow(ctx, X(-u), cy, X(-u), Y(ho), { color: '#f2f6fa', width: 2.4 });
    text(ctx, 'Object', X(-u), Y(ho) - 10, { color: C.text, size: 11, align: 'center', weight: 600 });
    // image
    if (sol.imageType !== 'none' && isFinite(sol.v) && sol.v >= xMin && sol.v <= xMax) {
      const virt = sol.imageType === 'virtual';
      const yi = clamp(sol.imageHeight, -yRange * 1.2, yRange * 1.2);
      arrow(ctx, X(sol.v), cy, X(sol.v), Y(yi), { color: C.green, width: 2.4, dashed: virt });
      text(ctx, virt ? 'Virtual image' : 'Real image', X(sol.v), Y(yi) + (yi < 0 ? 18 : -10), { color: C.green, size: 11, align: 'center', weight: 600 });
    } else if (sol.imageType !== 'none' && isFinite(sol.v)) {
      mono(ctx, `image at v = ${sol.v.toFixed(0)} mm (off-diagram) →`, w - 16, cy - 10, { color: C.green, size: 10, align: 'right' });
    }
    // dimensions
    const dimY = h - bottom + 22;
    dimension(ctx, X(-u), X(0), dimY, `u = ${u.toFixed(0)} mm`, { color: C.dim });
    if (sol.imageType !== 'none' && isFinite(sol.v) && sol.v >= xMin && sol.v <= xMax) dimension(ctx, X(0), X(sol.v), dimY + 18, `v = ${sol.v.toFixed(1)} mm`, { color: C.green });

    // readout panel
    panel(ctx, 12, 10, 300, 36);
    const m = sol.imageType === 'none' ? '∞' : sol.m.toFixed(2);
    mono(ctx, `f ${f > 0 ? '+' : ''}${f.toFixed(0)}  u ${u.toFixed(0)}  v ${sol.imageType === 'none' ? '∞' : sol.v.toFixed(1)}  m ${m}`, 22, 33, { color: C.text, size: 11 });
    const verdict = sol.imageType === 'none' ? 'object at F → rays leave parallel, no image' : `${sol.imageType}, ${sol.orientation}, ${Math.abs(sol.m) > 1.001 ? 'magnified' : Math.abs(sol.m) < 0.999 ? 'reduced' : 'same size'}`;
    text(ctx, verdict, w - 14, 26, { color: C.green, size: 11.5, align: 'right', weight: 600 });
    text(ctx, `1/f = 1/u + 1/v · m = −v/u · vertical scale ×${exag.toFixed(1)}`, w - 14, 42, { color: C.dim, size: 10, align: 'right' });
    // legend
    let lx = 14;
    for (const [k, lab] of [['parallel', 'parallel → F′'], ['chief', 'chief (centre)'], ['focal', 'through F → parallel']]) {
      ctx.fillStyle = RAY_COL[k]; ctx.fillRect(lx, h - 14, 14, 2.5); text(ctx, lab, lx + 19, h - 9, { color: C.dim, size: 10 }); lx += ctx.measureText(lab).width + 46;
    }
    text(ctx, 'dashed = virtual extension', lx, h - 9, { color: C.faint, size: 10 });
  }

  // ------------------------------------------------------------------ ZOOM SYSTEM
  _system(ctx, w, h) {
    const s = this.state;
    const cfg = O.getLensConfiguration(s.focalLength, s.focusDistance);
    const fov = O.fieldOfView(s.focalLength, s.sensorFormat || 'FF');
    const N = Math.max(s.fNumber, cfg.maxAperture);
    const lead = 34;
    const rays = O.traceConfiguration(cfg, { N, fieldAngle: (fov.d / 2) * 0.72, nRays: 7, lead });
    const zMax = cfg.groups[0].z + lead, zMin = -8;
    const padL = 18, padR = 70, top = 52, bottom = 46;
    const sx = (w - padL - padR) / (zMax - zMin);
    const yMaxMM = 44;
    const sy = Math.min(sx * 1.6, ((h - top - bottom) / 2) / yMaxMM);
    const X = z => padL + (zMax - z) * sx;
    const cy = top + (h - top - bottom) / 2;
    const Y = y => cy - y * sy;

    ctx.save(); ctx.strokeStyle = C.axis; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke(); ctx.restore();
    // sensor
    const fmt = O.SENSOR_FORMATS[s.sensorFormat] || O.SENSOR_FORMATS.FF;
    const half = Math.hypot(fmt.w, fmt.h) / 2;
    ctx.fillStyle = 'rgba(55,215,255,0.18)'; ctx.fillRect(X(0), Y(half), 6, half * 2 * sy);
    ctx.fillStyle = C.cyan; ctx.fillRect(X(0) - 1, Y(half), 2, half * 2 * sy);
    text(ctx, 'Sensor', X(0) + 10, Y(half) - 4, { color: C.cyan, size: 10.5, weight: 600 });
    // mount flange
    ctx.strokeStyle = 'rgba(200,210,220,0.25)'; ctx.beginPath(); ctx.moveTo(X(18), Y(26)); ctx.lineTo(X(18), Y(-26)); ctx.stroke();
    mono(ctx, 'mount', X(18), Y(-26) + 12, { color: C.faint, size: 9, align: 'center' });
    // groups
    for (const g of cfg.groups) {
      lensShape(ctx, X(g.z), cy, g.clearRadius * sy, g.f, { thick: 9 });
      text(ctx, g.id, X(g.z), Y(g.clearRadius) - 18, { color: C.text, size: 11, align: 'center', weight: 700 });
      mono(ctx, `${g.f > 0 ? '+' : ''}${g.f.toFixed(0)}`, X(g.z), Y(g.clearRadius) - 6, { color: g.f > 0 ? C.cyan : C.violet, size: 9, align: 'center' });
      mono(ctx, g.z.toFixed(1), X(g.z), Y(-g.clearRadius) + 13, { color: C.faint, size: 9, align: 'center' });
    }
    // stop
    const rs = cfg.stop.diameter(N) / 2;
    ctx.fillStyle = '#c9d2db';
    ctx.fillRect(X(cfg.stop.z) - 1.5, Y(18), 3, (18 - rs) * sy);
    ctx.fillRect(X(cfg.stop.z) - 1.5, Y(-rs), 3, (18 - rs) * sy);
    mono(ctx, `STOP ${fmtN(N)}`, X(cfg.stop.z), Y(18) - 6, { color: C.amber, size: 9, align: 'center' });
    // entrance pupil marker
    if (cfg.entrancePupil.z < zMax && cfg.entrancePupil.z > zMin) {
      const ep = cfg.entrancePupil.diameter(N) / 2;
      ctx.save(); ctx.strokeStyle = 'rgba(255,174,66,0.5)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(cfg.entrancePupil.z), Y(ep)); ctx.lineTo(X(cfg.entrancePupil.z), Y(-ep)); ctx.stroke(); ctx.restore();
      mono(ctx, 'EP', X(cfg.entrancePupil.z), Y(-ep) + 12, { color: C.amber, size: 9, align: 'center' });
    }
    // rays
    const col = { marginal: C.amber, axial: 'rgba(255,122,26,0.55)', chief: C.cyan, oblique: C.blue };
    rays.forEach((r, i) => {
      const pts = r.points.map(p => [X(p.z), Y(p.y)]);
      glowLine(ctx, pts, { color: col[r.kind] || C.amber, width: r.kind === 'axial' ? 1 : 1.6, glow: r.kind === 'axial' ? 0 : 7, alpha: r.vignetted ? 0.35 : 1 });
      if ((r.kind === 'marginal' || r.kind === 'chief') && !this.state.reducedMotion) { const p = pointAlong(pts, (this.t * 0.3 + i * 0.13) % 1); pulse(ctx, p[0], p[1], col[r.kind], 2); }
    });
    // readouts
    panel(ctx, 12, 8, Math.min(w - 24, 620), 36);
    mono(ctx, `EFL ${cfg.efl.toFixed(1)} mm · ${fmtN(N)} · EP ⌀ ${cfg.entrancePupil.diameter(N).toFixed(1)} mm · stop ⌀ ${cfg.stop.diameter(N).toFixed(1)} mm · pupil mag ${cfg.pupilMagnification.toFixed(2)} · G4 Δ ${cfg.focusShift.toFixed(2)} mm · focus ${fmtDist(cfg.focusDistance)}`, 22, 31, { color: C.text, size: 10.5 });
    if (s.fNumber < cfg.maxAperture) text(ctx, `f/${s.fNumber} exceeds this lens's f/2.8 maximum, so f/2.8 is traced`, w - 14, h - 26, { color: C.amber, size: 10.5, align: 'right' });
    text(ctx, 'Paraxial thin-group model · positions in mm from the sensor · light travels → sensor', w - 14, h - 10, { color: C.dim, size: 10, align: 'right' });
    let lx = 14;
    for (const [k, lab] of [['marginal', 'marginal (axial bundle edge)'], ['chief', 'chief (through stop centre)'], ['oblique', 'off-axis bundle rim']]) {
      ctx.fillStyle = col[k]; ctx.fillRect(lx, h - 14, 14, 2.5); text(ctx, lab, lx + 19, h - 9, { color: C.dim, size: 10 }); lx += ctx.measureText(lab).width + 44;
    }
  }

  // ------------------------------------------------------------------ SPHERICAL ABERRATION (exact)
  _singlet() { return { R1: 60, R2: -60, t: 12, n: O.refractiveIndex(587.6, 'BK7') }; }

  _drawSinglet(ctx, X, Y, L, hClear) {
    // true spherical surfaces
    const surf = (xv, R) => { const pts = []; for (let i = 0; i <= 40; i++) { const y = -hClear + (2 * hClear * i) / 40; const sag = R - Math.sign(R) * Math.sqrt(R * R - y * y); pts.push([X(xv + sag), Y(y)]); } return pts; };
    const a = surf(0, L.R1), b = surf(L.t, L.R2).reverse();
    ctx.save(); ctx.beginPath(); [...a, ...b].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    const g = ctx.createLinearGradient(0, Y(hClear), 0, Y(-hClear)); g.addColorStop(0, 'rgba(140,220,255,0.28)'); g.addColorStop(0.5, 'rgba(90,190,255,0.12)'); g.addColorStop(1, 'rgba(60,130,255,0.25)');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = C.glassEdge; ctx.lineWidth = 1.3; ctx.stroke(); ctx.restore();
  }

  _spherical(ctx, w, h) {
    const L = this._singlet();
    const { efl, focusX } = O.paraxialFocus(L);
    const N = Math.max(1.0, this.state.fNumber);
    const hMax = Math.min(26, efl / (2 * N));
    const hClear = 27;
    const insetW = Math.min(240, w * 0.3);
    const xMin = -45, xMax = focusX + 25;
    const padL = 16, top = 52, bottom = 40;
    const sx = (w - insetW - padL - 30) / (xMax - xMin);
    const sy = Math.min(sx, ((h - top - bottom) / 2) / 30);
    const cy = top + (h - top - bottom) / 2;
    const X = x => padL + (x - xMin) * sx, Y = y => cy - y * sy;
    ctx.save(); ctx.strokeStyle = C.axis; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w - insetW - 20, cy); ctx.stroke(); ctx.restore();
    this._drawSinglet(ctx, X, Y, L, hClear);
    const n = 15;
    let minX = Infinity;
    for (let i = 0; i < n; i++) {
      const hh = -hMax + (2 * hMax * i) / (n - 1);
      if (Math.abs(hh) < 1e-6) continue;
      const r = O.traceSingletSnell({ ...L, h: hh, startX: xMin });
      if (!r) continue;
      const last = r.points[2], d = r.exitDir;
      const tEnd = (xMax - last.x) / d.x;
      const pts = [...r.points.map(p => [X(p.x), Y(p.y)]), [X(xMax), Y(last.y + d.y * tEnd)]];
      const frac = Math.abs(hh) / hMax;
      const col = `hsl(${32 - frac * 22}, 100%, ${62 - frac * 8}%)`;
      glowLine(ctx, pts, { color: col, width: 1.2, glow: 5 });
      if (r.axisCrossing) minX = Math.min(minX, r.axisCrossing);
    }
    // foci
    const mark = (x, lab, col, dy) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), cy, 3.5, 0, Math.PI * 2); ctx.fill(); mono(ctx, lab, X(x), cy + dy, { color: col, size: 9.5, align: 'center', bg: 'rgba(7,9,12,0.8)' }); };
    mark(focusX, 'paraxial focus', C.cyan, 18);
    if (isFinite(minX)) mark(minX, 'marginal focus', C.amber, -12);
    // LSA inset
    const ix = w - insetW - 10, iy = top, ih = h - top - bottom;
    panel(ctx, ix, iy, insetW, ih);
    text(ctx, 'Longitudinal SA vs ray height', ix + 10, iy + 18, { color: C.text, size: 11, weight: 600 });
    const lsa = O.longitudinalSphericalAberration({ ...L, hMax: 26, samples: 30 });
    const lsaMax = Math.max(...lsa.map(p => p.lsa), 0.1);
    const px0 = ix + 30, py0 = iy + ih - 24, pw = insetW - 44, ph = ih - 60;
    ctx.strokeStyle = C.axis; ctx.beginPath(); ctx.moveTo(px0, iy + 30); ctx.lineTo(px0, py0); ctx.lineTo(px0 + pw, py0); ctx.stroke();
    glowLine(ctx, lsa.map(p => [px0 + (p.lsa / lsaMax) * pw, py0 - (p.h / 26) * ph]), { color: C.amber, width: 1.8 });
    const curH = py0 - (hMax / 26) * ph;
    ctx.save(); ctx.strokeStyle = 'rgba(55,215,255,0.6)'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px0, curH); ctx.lineTo(px0 + pw, curH); ctx.stroke(); ctx.restore();
    mono(ctx, `${fmtN(N)} → h ${hMax.toFixed(1)}`, px0 + pw, curH - 5, { color: C.cyan, size: 9, align: 'right' });
    mono(ctx, `${lsaMax.toFixed(1)} mm`, px0 + pw, py0 + 13, { color: C.dim, size: 9, align: 'right' });
    mono(ctx, 'h', px0 - 12, iy + 36, { color: C.dim, size: 9 });
    const lsaNow = isFinite(minX) ? focusX - minX : 0;
    panel(ctx, 12, 8, Math.min(w - insetW - 40, 560), 36);
    mono(ctx, `BK7 biconvex R ±60 mm · EFL ${efl.toFixed(1)} mm · aperture ${fmtN(N)} · LSA ${lsaNow.toFixed(2)} mm`, 22, 31, { color: C.text, size: 10.5 });
    text(ctx, 'Exact Snell refraction at both spherical surfaces. Stop down (raise f/N) to shrink the blur.', 14, h - 12, { color: C.dim, size: 10 });
  }

  // ------------------------------------------------------------------ CHROMATIC ABERRATION
  _chromatic(ctx, w, h) {
    const L0 = this._singlet();
    const N = Math.max(2, this.state.fNumber);
    const fd = O.paraxialFocus(L0).efl;
    const hMax = Math.min(12, fd / (2 * N));
    const top = 52, bottom = 40, gap = 14;
    const leftW = w * 0.5;
    const xMin = -40, xMax = O.paraxialFocus(L0).focusX + 18;
    const sx = (leftW - 30) / (xMax - xMin), cy = top + (h - top - bottom) / 2;
    const sy = Math.min(sx * 1.6, ((h - top - bottom) / 2) / 28);
    const X = x => 16 + (x - xMin) * sx, Y = y => cy - y * sy;
    ctx.save(); ctx.strokeStyle = C.axis; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(leftW, cy); ctx.stroke(); ctx.restore();
    this._drawSinglet(ctx, X, Y, L0, 27);
    const traces = WL.map(wl => {
      const L = { ...L0, n: O.refractiveIndex(wl.nm, 'BK7') };
      const out = [];
      for (const hh of [-hMax, -hMax / 2, hMax / 2, hMax]) {
        const r = O.traceSingletSnell({ ...L, h: hh, startX: xMin });
        if (r) out.push(r);
      }
      return { wl, out, focus: O.paraxialFocus(L).focusX };
    });
    for (const tr of traces) for (const r of tr.out) {
      const last = r.points[2], d = r.exitDir, t = (xMax - last.x) / d.x;
      glowLine(ctx, [...r.points.map(p => [X(p.x), Y(p.y)]), [X(xMax), Y(last.y + d.y * t)]], { color: tr.wl.col, width: 1.1, glow: 5, alpha: 0.85 });
    }
    // zoomed insets: singlet vs achromat
    const ca = O.chromaticFocalShift({ R1: L0.R1, R2: L0.R2, glass: 'BK7' });
    const V1 = O.abbeNumber('BK7'), V2 = O.abbeNumber('SF5');
    const phi = 1 / ca.fd, phi1 = (phi * V1) / (V1 - V2), phi2 = (-phi * V2) / (V1 - V2);
    const n1d = O.refractiveIndex(587.6, 'BK7'), n2d = O.refractiveIndex(587.6, 'SF5');
    const fAch = nm => 1 / (phi1 * (O.refractiveIndex(nm, 'BK7') - 1) / (n1d - 1) + phi2 * (O.refractiveIndex(nm, 'SF5') - 1) / (n2d - 1));
    const singF = { 656.3: ca.fC, 587.6: ca.fd, 486.1: ca.fF };
    const insetX = leftW + 10, insetW = w - leftW - 22, insetH = (h - top - bottom - gap) / 2;
    const drawInset = (y0, title, focal, note) => {
      panel(ctx, insetX, y0, insetW, insetH);
      text(ctx, title, insetX + 10, y0 + 17, { color: C.text, size: 11, weight: 600 });
      const halfRange = 2.2;   // mm either side of the d-line focus
      const icx = insetX + insetW / 2, icy = y0 + insetH / 2 + 8;
      const kx = (insetW / 2 - 14) / halfRange, ky = (insetH / 2 - 22) / (hMax * halfRange / ca.fd * 1.4);
      ctx.save(); ctx.beginPath(); ctx.rect(insetX + 2, y0 + 24, insetW - 4, insetH - 28); ctx.clip();
      ctx.strokeStyle = C.axis; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(insetX, icy); ctx.lineTo(insetX + insetW, icy); ctx.stroke(); ctx.setLineDash([]);
      for (const wl of WL) {
        const fl = focal(wl.nm);
        for (const hh of [-hMax, hMax]) {
          const yAt = dx => hh * (1 - (ca.fd + dx) / fl);   // paraxial converging ray, lens at x = 0
          glowLine(ctx, [[icx - halfRange * kx, icy - yAt(-halfRange) * ky], [icx + halfRange * kx, icy - yAt(halfRange) * ky]], { color: wl.col, width: 1.3, glow: 5 });
        }
        ctx.fillStyle = wl.col; ctx.beginPath(); ctx.arc(icx + (fl - ca.fd) * kx, icy, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      mono(ctx, note, insetX + 10, y0 + insetH - 8, { color: C.dim, size: 9.5 });
    };
    drawInset(top, `Singlet (BK7) focus region ×${(insetW / 2 / 2.2 / sx).toFixed(0)}`, nm => singF[nm], `fC − fF = ${(ca.fC - ca.fF).toFixed(2)} mm longitudinal CA`);
    drawInset(top + insetH + gap, 'Achromat (BK7 + SF5, same EFL)', fAch, `fC − fF = ${(fAch(656.3) - fAch(486.1)).toFixed(3)} mm · residual = secondary spectrum`);
    panel(ctx, 12, 8, Math.min(w - 24, 600), 36);
    mono(ctx, `BK7 Vd ${V1.toFixed(1)} · SF5 Vd ${V2.toFixed(1)} · singlet f(486) ${ca.fF.toFixed(2)} / f(588) ${ca.fd.toFixed(2)} / f(656) ${ca.fC.toFixed(2)} mm`, 22, 31, { color: C.text, size: 10.5 });
    let lx = 14;
    for (const wl of WL) { ctx.fillStyle = wl.col; ctx.fillRect(lx, h - 14, 14, 2.5); text(ctx, wl.name, lx + 19, h - 9, { color: C.dim, size: 10 }); lx += 96; }
    text(ctx, 'Exact Sellmeier dispersion. Blue bends most and focuses closest.', lx + 8, h - 9, { color: C.faint, size: 10 });
  }
}
