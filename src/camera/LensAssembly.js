// OPTIX LAB — 24–70 mm f/2.8 lens assembly (procedural, original design).
// World units: 1 = 10 mm. Sensor plane z = 0, optical axis +Z. Group positions come from ZoomDesign (mm → /10).
// Element shapes are illustrative (sign of power matches the paraxial group), positions are the real solved ones.
import * as THREE from 'three';
import { latheSolid, lensElementGeometry, petalHoodGeometry, HelixCurve, canvasTexture } from './Geometry.js';

const TAU = Math.PI * 2;

// ---- element prescriptions (local dz from the group principal plane, world units) ----
// k1/k2 = curvature × clear radius (c = k / r). type → material + label.
export const ELEMENTS = {
  G1: [
    { id: 'frontGlass', dz: 1.12, r: 3.6, t: 0.2, k1: 0.06, k2: 0.04, type: 'protective', mat: 'glassProtect' },
    { dz: 0.55, r: 3.55, t: 0.2, k1: 0.38, k2: -0.26, type: 'cemented', mat: 'glassFlint', cementNext: true },
    { r: 3.52, t: 0.72, k1: 0.26, k2: 0.1, type: 'cemented', mat: 'glassED' },
    { dz: -0.95, r: 3.2, t: 0.5, k1: 0.36, k2: -0.1, type: 'positive', mat: 'glassCrown' },
  ],
  G2: [
    { dz: 0.48, r: 1.88, t: 0.14, k1: 0.22, k2: -0.5, k2conic: -1.6, type: 'aspheric', mat: 'glassAsph' },
    { dz: 0.02, r: 1.62, t: 0.12, k1: -0.32, k2: -0.32, type: 'negative', mat: 'glassCrown' },
    { dz: -0.42, r: 1.6, t: 0.4, k1: 0.44, k2: 0.04, type: 'positive', mat: 'glassFlint' },
  ],
  G3: [
    { dz: 0.32, r: 1.55, t: 0.42, k1: 0.34, k2: 0.3, k1conic: -0.8, type: 'aspheric', mat: 'glassAsph' },
    { id: 'ois', dz: -0.26, r: 1.22, t: 0.26, k1: 0.28, k2: 0.14, type: 'positive', mat: 'glassED' },
    { dz: -0.78, r: 1.42, t: 0.14, k1: -0.18, k2: -0.28, type: 'negative', mat: 'glassFlint' },
  ],
  G4: [
    { dz: 0.04, r: 1.48, t: 0.36, k1: 0.3, k2: -0.04, type: 'positive', mat: 'glassED' },
  ],
  G5: [
    { dz: 0.2, r: 1.74, t: 0.18, k1: -0.16, k2: 0.1, type: 'negative', mat: 'glassFlint' },
    { dz: -0.24, r: 1.7, t: 0.32, k1: 0.2, k2: 0.08, type: 'positive', mat: 'glassCrown' },
  ],
};

/** Opening radius (world units) of the iris for f-number N, given a lens configuration (unclamped by max aperture). */
export function irisRadius(cfg, N) {
  const d = cfg.efl / N / cfg.pupilMagnification; // mm
  return d / 20;
}

export function buildLens({ mats, reg, cutCaps }) {
  const m = mats.m;
  const root = new THREE.Group(); root.name = 'Lens';
  const exploders = {};      // name → { group, offset:Vector3, delay }
  const mech = {};           // name → group driven by mechanics
  const glassMeshes = [];
  const exp = (name, offset, delay = 0, parent = root) => {
    const g = new THREE.Group(); g.name = `explode-${name}`; parent.add(g);
    exploders[name] = { group: g, offset: new THREE.Vector3(...offset), delay };
    return g;
  };

  // =============== fixed outer barrel, rings, markings ===============
  const barrelExp = exp('barrel', [0, 10, 6], 0.0);
  const barrel = new THREE.Group(); barrelExp.add(barrel);
  const barrelProf = [[3.12, 1.7], [3.12, 2.05], [3.35, 2.12], [3.95, 2.85], [4.08, 3.0], [4.08, 10.35], [3.99, 10.35], [3.99, 3.2], [2.45, 2.6], [2.45, 2.05], [2.6, 2.05], [2.6, 1.7]];
  const shell = new THREE.Mesh(latheSolid(barrelProf, { segments: 128, bevel: 0.03 }), m.barrel);
  shell.castShadow = true; shell.receiveShadow = true;
  barrel.add(shell); cutCaps(barrel, barrelProf);
  // flocked interior tube (houses G2..G5)
  const tubeProf = [[2.06, 2.1], [2.2, 2.1], [2.2, 10.0], [2.06, 10.0]];
  barrel.add(new THREE.Mesh(latheSolid(tubeProf, { segments: 96, bevel: 0 }), m.barrelInner)); cutCaps(barrel, tubeProf);
  // bayonet mount (lens side)
  const mountProf = [[2.45, 1.68], [3.1, 1.68], [3.1, 2.0], [2.45, 2.0]];
  const lensMount = new THREE.Mesh(latheSolid(mountProf, { segments: 96, bevel: 0.02 }), m.chrome);
  barrel.add(lensMount); cutCaps(barrel, mountProf);
  // red mount index dot
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), m.redDot);
  dot.position.set(0, 3.42, 2.42); barrel.add(dot);
  reg('barrel', barrel, true);

  // zoom ring (rubber, knurled)
  const zoomProf = [[4.08, 3.45], [4.34, 3.5], [4.34, 6.25], [4.08, 6.3]];
  const zoomRing = new THREE.Mesh(latheSolid(zoomProf, { segments: 360, bevel: 0.04, ridges: { count: 90, depth: 0.05, rMin: 4.3 } }), m.rubber);
  zoomRing.castShadow = true;
  const zoomRingGroup = new THREE.Group(); zoomRingGroup.add(zoomRing); barrel.add(zoomRingGroup); cutCaps(barrel, zoomProf);
  reg('zoomRing', zoomRingGroup, true);

  // printed focal-length band (rotates with the zoom ring)
  const KZ = (75 * Math.PI / 180) / 46;     // ring rotation per mm of focal length
  const zoomTex = canvasTexture(2048, 96, (c, w, h) => {
    c.fillStyle = '#1d1f24'; c.fillRect(0, 0, w, h);
    c.font = '600 44px "Helvetica Neue", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const F of [24, 28, 35, 50, 70]) {
      const theta = Math.PI - KZ * (F - 24);                      // cylinder angle (see Geometry.js notes)
      const x = ((theta / TAU) % 1 + 1) % 1 * w;
      c.fillStyle = '#e9edf2'; c.fillText(String(F), x, h / 2 + 2);
      c.fillRect(x - 1.5, 6, 3, 12);
    }
  });
  const bandMat = new THREE.MeshStandardMaterial({ map: zoomTex, metalness: 0.5, roughness: 0.4 });
  bandMat.clippingPlanes = [mats.clipPlane];
  const zoomBand = new THREE.Mesh(new THREE.CylinderGeometry(4.13, 4.13, 0.62, 256, 1, true).rotateX(Math.PI / 2), bandMat);
  zoomBand.position.z = 6.75;
  const markings = new THREE.Group(); markings.add(zoomBand); barrel.add(markings);

  // focus ring (rubber) + printed distance band
  const focusProf = [[4.08, 7.45], [4.3, 7.5], [4.3, 9.75], [4.08, 9.8]];
  const focusRing = new THREE.Mesh(latheSolid(focusProf, { segments: 360, bevel: 0.04, ridges: { count: 120, depth: 0.035, rMin: 4.26 } }), m.rubber);
  focusRing.castShadow = true;
  const focusRingGroup = new THREE.Group(); focusRingGroup.add(focusRing); barrel.add(focusRingGroup); cutCaps(barrel, focusProf);
  reg('focusRing', focusRingGroup, true);
  const KF = 100 * Math.PI / 180;  // rotation at closest focus (0.38 m), ∝ 1/distance
  const focusTex = canvasTexture(2048, 64, (c, w, h) => {
    c.fillStyle = '#16181c'; c.fillRect(0, 0, w, h);
    c.font = '500 30px "Helvetica Neue", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [d, lab] of [[1e9, '∞'], [5000, '5'], [2000, '2'], [1000, '1'], [700, '.7'], [500, '.5'], [380, '.38 m']]) {
      const theta = Math.PI - KF * (380 / d);
      const x = ((theta / TAU) % 1 + 1) % 1 * w;
      c.fillStyle = d > 1e8 ? '#ffae42' : '#cfd6de'; c.fillText(lab, x, h / 2 + 1);
    }
  });
  const fbMat = new THREE.MeshStandardMaterial({ map: focusTex, metalness: 0.4, roughness: 0.45 });
  fbMat.clippingPlanes = [mats.clipPlane];
  const focusBand = new THREE.Mesh(new THREE.CylinderGeometry(4.11, 4.11, 0.32, 256, 1, true).rotateX(Math.PI / 2), fbMat);
  focusBand.position.z = 7.25;
  markings.add(focusBand);
  // fixed white index marks at the top
  for (const z of [6.75, 7.25]) {
    const idx = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), m.white);
    idx.position.set(0, 4.15, z + (z < 7 ? -0.42 : 0.24)); markings.add(idx);
  }
  reg('markings', markings, true);

  // =============== zoom cam (translucent cylinder with helical slots) ===============
  const camExp = exp('zoomCam', [0, 5.6, 6], 0.08);
  const zoomCam = new THREE.Group(); camExp.add(zoomCam);
  const camShell = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 6.6, 96, 1, true).rotateX(Math.PI / 2), m.zoomCam);
  camShell.position.z = 6.4; zoomCam.add(camShell);
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x37d7ff, emissive: 0x37d7ff, emissiveIntensity: 0.7, metalness: 0.2, roughness: 0.4 });
  slotMat.clippingPlanes = [mats.clipPlane];
  for (let i = 0; i < 3; i++) {
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new HelixCurve(2.42, 3.3, 9.5, 0.42, i * TAU / 3), 96, 0.045, 8), slotMat);
    zoomCam.add(tube);
    const tube2 = new THREE.Mesh(new THREE.TubeGeometry(new HelixCurve(2.42, 3.8, 9.2, -0.22, i * TAU / 3 + 0.6), 96, 0.035, 8), slotMat);
    zoomCam.add(tube2);
  }
  zoomCam.userData.slotMat = slotMat;
  reg('zoomCam', zoomCam, true);

  // =============== groups ===============
  const groupObjs = {};
  const buildGroup = (gid, explodeOffset, delay) => {
    const e = exp(gid, explodeOffset, delay);
    const g = new THREE.Group(); g.name = gid; e.add(g);
    mech[gid] = g;
    let zMax = -1e9, zMin = 1e9, rMax = 0, lastBack = null;
    const subs = {};
    for (const spec of ELEMENTS[gid]) {
      const conic = { k1: spec.k1conic || 0, k2: spec.k2conic || 0 };
      const { geometry, t, frontSag, rearSag } = lensElementGeometry({ r: spec.r, t: spec.t, c1: spec.k1 / spec.r, c2: spec.k2 / spec.r, ...conic });
      let dz = spec.dz;
      if (dz === undefined && lastBack !== null) dz = lastBack - t / 2;  // cemented: share the surface vertex
      const mesh = new THREE.Mesh(geometry, m[spec.mat]);
      mesh.userData.componentId = spec.id || gid;
      mesh.userData.elementType = spec.type;
      mesh.renderOrder = 2;
      let parent = g;
      if (spec.id) {   // sub-component with its own explode/mechanics wrapper (frontGlass, ois)
        const sx = exp(spec.id, spec.id === 'frontGlass' ? [0, 0, 3.6] : [0, -3.4, 0], delay + 0.05, g);
        const holder = new THREE.Group(); holder.position.z = dz; sx.add(holder);
        mesh.position.z = 0; holder.add(mesh);
        subs[spec.id] = holder;
        reg(spec.id, holder, true);
        if (spec.id === 'ois') {
          // voice-coil carrier ring around the OIS element
          const coilProf = [[spec.r + 0.02, -0.16], [spec.r + 0.2, -0.16], [spec.r + 0.2, 0.16], [spec.r + 0.02, 0.16]];
          holder.add(new THREE.Mesh(latheSolid(coilProf, { segments: 64, bevel: 0.01, ridges: { count: 40, depth: 0.02, rMin: spec.r + 0.19 } }), m.copper));
        }
      } else { mesh.position.z = dz; g.add(mesh); }
      glassMeshes.push(mesh);
      lastBack = dz - t / 2;
      zMax = Math.max(zMax, dz + t / 2); zMin = Math.min(zMin, dz - t / 2); rMax = Math.max(rMax, spec.r);
    }
    // machined carrier ring
    const cr = [[rMax + 0.015, zMin - 0.05], [rMax + 0.13, zMin - 0.05], [rMax + 0.13, zMax + 0.05], [rMax + 0.015, zMax + 0.05]];
    const carrier = new THREE.Mesh(latheSolid(cr, { segments: 96, bevel: 0.015 }), m.satin);
    g.add(carrier); cutCaps(g, cr);
    groupObjs[gid] = { group: g, rMax, zMin, zMax, subs };
    reg(gid, g, true);
    return g;
  };
  buildGroup('G1', [0, 0, 14.1], 0.0);
  buildGroup('G2', [0, 0, 11.1], 0.06);
  buildGroup('G3', [0, 0, 6.2], 0.18);
  buildGroup('G4', [0, 0, 3.4], 0.24);
  buildGroup('G5', [0, 0, 0], 0.3);

  // =============== moving inner barrel (extends with G1) + filter ring + name ring + hood ===============
  const innerExp = exp('inner', [0, 10, 15], 0.02);
  const inner = new THREE.Group(); innerExp.add(inner); mech.inner = inner;
  const innerProf = [[3.8, -3.4], [3.97, -3.4], [3.97, 1.25], [3.8, 1.25]];
  const innerTube = new THREE.Mesh(latheSolid(innerProf, { segments: 128, bevel: 0.02 }), m.barrel);
  inner.add(innerTube); cutCaps(inner, innerProf);
  const filterProf = [[3.76, 1.22], [4.22, 1.22], [4.22, 1.62], [3.76, 1.62]];
  const filterRing = new THREE.Mesh(latheSolid(filterProf, { segments: 256, bevel: 0.03, ridges: { count: 140, depth: 0.018, rMin: 4.2 } }), m.satin);
  inner.add(filterRing); cutCaps(inner, filterProf);
  const nameTex = canvasTexture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#0c0d10'; c.fillRect(0, 0, w, h);
    const R = (3.99 / 4.2) * (w / 2);
    const arc = (str, top, color) => {
      c.save(); c.translate(w / 2, h / 2);
      c.font = '600 27px "Helvetica Neue", Arial, sans-serif'; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
      const step = 0.042, span = step * (str.length - 1);
      [...str].forEach((ch, i) => {
        const a = top ? -Math.PI / 2 - span / 2 + i * step : Math.PI / 2 + span / 2 - i * step;
        c.save(); c.rotate(a); c.translate(R, 0); c.rotate(top ? Math.PI / 2 : -Math.PI / 2); c.fillText(ch, 0, 0); c.restore();
      });
      c.restore();
    };
    arc('OPTIX LENS  24–70 mm  1:2.8  OIS', true, '#e4e8ee');
    arc('⌀82   ASPH · ED · NANO-AR COATING', false, '#ff9a3c');
  });
  const nameMat = new THREE.MeshStandardMaterial({ map: nameTex, metalness: 0.3, roughness: 0.5 });
  nameMat.clippingPlanes = [mats.clipPlane];
  const nameRing = new THREE.Mesh(new THREE.RingGeometry(3.78, 4.2, 128), nameMat);
  nameRing.position.z = 1.18; inner.add(nameRing);
  reg('barrel', inner);

  const hoodGroup = new THREE.Group(); hoodGroup.position.z = 1.55;
  const hoodExp = exp('hood', [0, 0, 5.5], 0.0, inner);
  hoodExp.add(hoodGroup);
  const hoodBaseProf = [[4.2, 0.0], [4.5, 0.0], [4.5, 0.55], [4.2, 0.55]];
  hoodGroup.add(new THREE.Mesh(latheSolid(hoodBaseProf, { segments: 128, bevel: 0.03 }), m.hood)); cutCaps(hoodGroup, hoodBaseProf);
  const hoodShell = new THREE.Mesh(petalHoodGeometry(4.45, 5.6, 3.6), m.hood);
  hoodShell.position.z = 0.5; hoodShell.castShadow = true;
  hoodGroup.add(hoodShell);
  reg('hood', hoodGroup, true);

  // =============== aperture stop + iris (moves with G3) ===============
  const stopExp = exp('stop', [0, 0, 10.2], 0.12);
  const stop = new THREE.Group(); stop.name = 'stop'; stopExp.add(stop); mech.stop = stop;
  const basePlateProf = [[1.22, -0.07], [1.98, -0.07], [1.98, -0.03], [1.22, -0.03]];
  const basePlate = new THREE.Mesh(latheSolid(basePlateProf, { segments: 96, bevel: 0 }), m.satin);
  const actProf = [[1.5, 0.05], [1.98, 0.05], [1.98, 0.1], [1.5, 0.1]];
  const actuator = new THREE.Mesh(latheSolid(actProf, { segments: 96, bevel: 0 }), m.aluminium);
  const stopHousing = new THREE.Group(); stopHousing.add(basePlate);
  const actuatorGroup = new THREE.Group(); actuatorGroup.add(actuator); stopHousing.add(actuatorGroup);
  // stepper for the diaphragm
  const stepper = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 24).rotateX(Math.PI / 2), m.magnet);
  stepper.position.set(1.78, -0.9, -0.2); stopHousing.add(stepper);
  stop.add(stopHousing); cutCaps(stopHousing, basePlateProf);
  reg('stop', stopHousing, true);
  const bladesGroup = new THREE.Group(); stop.add(bladesGroup);
  reg('blades', bladesGroup, true);

  return { root, exploders, mech, groupObjs, glassMeshes, zoomRingGroup, focusRingGroup, zoomBand, focusBand, zoomCam, bladesGroup, actuatorGroup, KZ, KF,
    disposeOwn() { [bandMat, fbMat, nameMat, slotMat].forEach(x => { x.map && x.map.dispose(); x.dispose(); }); } };
}

// ================== IRIS ==================
// Blade i pivots on a pin Q_i at radius RP. A pin-pivoted blade whose straight inner edge sits a distance D
// from its pin reaches a distance ρ = RP·cos β − D from the axis after rotating by β, so β = acos((ρ + D)/RP).
// All N edges are tangent to the circle ρ, which gives a regular N-gon. With rounded blades (curvature 1) each
// edge follows an arc of radius ρ, so the opening becomes a circle. Each blade is redrawn per pose as the region
// between its edge and the housing radius RH, so it never pokes through the barrel. Pins are drawn at Q_i.
export const IRIS = { RP: 1.64, D: 0.45, RMAX: 1.17, RMIN: 0.05, RH: 1.96 };

export function buildIris(bladesGroup, mats, count, curvature) {
  while (bladesGroup.children.length) {
    const c = bladesGroup.children.pop();
    c.traverse(o => { if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose(); });
  }
  const n = count || 11;
  const curv = count ? curvature : 1;
  const pinGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12).rotateX(Math.PI / 2);
  const blades = [];
  for (let i = 0; i < n; i++) {
    const alpha = (i / n) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BufferGeometry(), mats.m.blade);
    blade.position.z = -0.025 + (i / n) * 0.05;
    blade.userData.componentId = 'blades';
    blade.userData.alpha = alpha;
    bladesGroup.add(blade);
    const pin = new THREE.Mesh(pinGeo, mats.m.chrome);
    pin.userData.sharedGeo = true;
    pin.position.set(Math.cos(alpha) * IRIS.RP, Math.sin(alpha) * IRIS.RP, 0.02);
    bladesGroup.add(pin);
    blades.push(blade);
  }
  blades.n = n; blades.curv = curv;
  return { blades, n };
}

/** Pose the blades for an opening radius rho (world units). Returns the blade rotation β (rad). */
export function poseIris(blades, rho) {
  const r = Math.min(IRIS.RMAX, Math.max(IRIS.RMIN, rho));
  const beta = Math.acos(Math.min(1, (r + IRIS.D) / IRIS.RP));
  const n = blades.n, curv = blades.curv, RH = IRIS.RH;
  const half = r * Math.tan(Math.PI / n);
  const k = (curv * 0.98) / (2 * r);                       // edge sag coefficient: arc of radius ≈ ρ at curv = 1
  for (const b of blades) {
    // edge normal direction (toward the pin side) for this blade: alpha + beta
    const phi = b.userData.alpha + beta;
    const nx = Math.cos(phi), ny = Math.sin(phi), tx = -ny, ty = nx;
    const P = s => { const out = r + k * s * s; return [nx * out + tx * s, ny * out + ty * s]; };
    const pts = [];
    const s0 = -(half + 0.12);
    let s = s0;
    for (; s < 6; s += 0.04) { const p = P(s); if (Math.hypot(p[0], p[1]) >= RH) break; pts.push(p); }
    const pe = P(s), ae = Math.atan2(pe[1], pe[0]);
    const pa = P(s0), aa = Math.atan2(pa[1], pa[0]);
    let d = aa - ae; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const steps = Math.max(4, Math.ceil(Math.abs(d) / 0.05));
    for (let j = 0; j <= steps; j++) { const a = ae + (d * j) / steps; pts.push([Math.cos(a) * RH, Math.sin(a) * RH]); }
    const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    b.geometry.dispose();
    b.geometry = new THREE.ShapeGeometry(shape, 1);
  }
  return beta;
}
