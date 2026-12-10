// OPTIX LAB — ZoomDesign.js
// Reference "OPTIX 24–70 mm f/2.8" educational zoom: a PARAXIAL THIN-GROUP model with five groups.
//
//   G1 (+110 mm)  front collector group — moves forward 113.8 → 132.6 mm when zooming 24 → 70 (barrel extends)
//   G2 (−22.4 mm) variator — moves backward toward the stop when zooming in
//   STOP          aperture diaphragm, 5 mm in front of G3, travels with G3
//   G3 (+51 mm)   relay / compensator group (contains the OIS element) — moves forward 8 mm over the range
//   G4 (+44.5 mm) internal focusing group — sits 16.3 mm behind G3 at ∞, moves forward/backward to focus
//   G5 (−95.4 mm) fixed rear field-flattener group, 27.7 mm in front of the sensor
//
// Group focal lengths and the G3/G4/G5 motion law were chosen by a numerical search; at module load the
// G1 and G2 positions are SOLVED (Newton–Raphson, continuation in focal length) so that
//   (1) effective focal length = requested focal length, and
//   (2) the back focal point lies exactly on the sensor (infinity focus).
// Focusing solves for the G4 position that puts the paraxial image of an axial object at distance S on the sensor.
//
// Coordinates: z = millimetres IN FRONT OF THE SENSOR PLANE (sensor at z = 0), light travels toward −z.
// Focus distance S is measured from the sensor plane (as on real lens distance scales).
// APPROXIMATIONS / LIMITS: thin groups (no thickness, principal planes coincide), paraxial rays, no aberrations,
// group powers are illustrative (a real 24–70 has 15–20 elements and thick groups). It reproduces the first-order
// behaviour (focal length, image position, pupil position/size, focus travel, breathing) — not image quality.

export const GROUPS = Object.freeze([
  { id: 'G1', f: 110.0, clearRadius: 40.0, role: 'Front positive collector group (cemented doublet + positive meniscus)' },
  { id: 'G2', f: -22.4, clearRadius: 17.0, role: 'Negative variator group (includes an aspherical element); changes magnification' },
  { id: 'G3', f: 51.0, clearRadius: 15.0, role: 'Positive relay/compensator behind the stop; contains the OIS shift element' },
  { id: 'G4', f: 44.5, clearRadius: 15.5, role: 'Positive internal focusing group driven by the focus motor' },
  { id: 'G5', f: -95.4, clearRadius: 17.5, role: 'Rear negative field-flattener group (fixed)' },
]);

const DESIGN = Object.freeze({
  z3At24: 57.7,      // G3 position at 24 mm
  z3Travel: 8.0,     // G3 forward travel from 24 → 70 mm (linear in focal length)
  d34: 16.3,         // G3→G4 spacing at infinity focus
  z5: 27.7,          // fixed G5 position
  stopOffset: 5.0,   // stop is this far in front of G3
  minGap: 2.0,
  minFocus: 380,     // closest focus (mm from sensor)
  fMin: 24, fMax: 70,
  maxAperture: 2.8,
});
export const ZOOM_DESIGN = DESIGN;
/** Sensitivity of image displacement to lateral shift of the OIS element (image mm per element mm). Documented assumption. */
export const OIS_DECENTER_SENSITIVITY = 1.2;

const F = GROUPS.map(g => g.f);

/** Group positions for a given (focal length, z1, z2, optional z4). Light order: G1..G5. */
function layout(fl, z1, z2, z4) {
  const z3 = DESIGN.z3At24 + DESIGN.z3Travel * (fl - DESIGN.fMin) / (DESIGN.fMax - DESIGN.fMin);
  return [z1, z2, z3, z4 ?? z3 - DESIGN.d34, DESIGN.z5];
}

/** ABCD matrix from first to last group plane for positions z (descending). Returns [A,B,C,D]. */
function sysMat(z) {
  let A = 1, B = 0, C = 0, D = 1;
  for (let i = 0; i < 5; i++) {
    if (i > 0) { const d = z[i - 1] - z[i]; A += d * C; B += d * D; }
    const p = -1 / F[i]; C += p * A; D += p * B;
  }
  return [A, B, C, D];
}

/** Axial image z for object at distance S (mm from sensor); S = Infinity → back focal point. */
function imageZ(z, S) {
  let y, u, zc;
  if (!isFinite(S)) { y = 1; u = 0; zc = z[0]; }
  else { y = 0; u = 1e-3; zc = S; }
  for (let i = 0; i < 5; i++) { y += u * (zc - z[i]); zc = z[i]; u -= y / F[i]; }
  return zc + y / u;
}

function residual(fl, z1, z2) {
  const [A, , C] = sysMat(layout(fl, z1, z2));
  return [-1 / C - fl, -A / C - DESIGN.z5];
}

function newtonFront(fl, z1, z2, iters = 30) {
  for (let it = 0; it < iters; it++) {
    const r = residual(fl, z1, z2), h = 1e-5;
    if (Math.abs(r[0]) < 1e-10 && Math.abs(r[1]) < 1e-10) break;
    const ra = residual(fl, z1 + h, z2), rb = residual(fl, z1, z2 + h);
    const j00 = (ra[0] - r[0]) / h, j01 = (rb[0] - r[0]) / h, j10 = (ra[1] - r[1]) / h, j11 = (rb[1] - r[1]) / h;
    const det = j00 * j11 - j01 * j10;
    if (!isFinite(det) || Math.abs(det) < 1e-15) break;
    let d1 = (j11 * r[0] - j01 * r[1]) / det, d2 = (-j10 * r[0] + j00 * r[1]) / det;
    const s = Math.min(1, 5 / Math.max(Math.abs(d1), Math.abs(d2), 1e-12));
    z1 -= d1 * s; z2 -= d2 * s;
  }
  return [z1, z2];
}

// ---- Precomputed zoom table (continuation from 24 mm) ----
const STEP = 0.25;
const TABLE = [];
(() => {
  let seed = [113.8, 98.8];
  for (let fl = DESIGN.fMin; fl <= DESIGN.fMax + 1e-9; fl += STEP) {
    seed = newtonFront(fl, seed[0], seed[1]);
    TABLE.push({ fl, z1: seed[0], z2: seed[1] });
  }
})();

function frontPositions(fl) {
  const i = Math.min(TABLE.length - 2, Math.max(0, Math.floor((fl - DESIGN.fMin) / STEP)));
  const a = TABLE[i], b = TABLE[i + 1], t = (fl - a.fl) / STEP;
  const z1 = a.z1 + (b.z1 - a.z1) * t, z2 = a.z2 + (b.z2 - a.z2) * t;
  return newtonFront(fl, z1, z2, 3); // refine interpolated seed
}

/** Solve G4 position so the image of an axial object at S lands on the sensor. */
function solveFocus(fl, z1, z2, S) {
  const z = layout(fl, z1, z2);
  const z4inf = z[3];
  if (!isFinite(S)) return { z4: z4inf, err: imageZ(z, Infinity) };
  const lo = DESIGN.z5 + DESIGN.minGap, hi = z[2] - DESIGN.minGap;
  const g = z4 => imageZ(layout(fl, z1, z2, z4), S);
  // secant from the infinity position, bisection fallback
  let a = z4inf, fa = g(a), b = z4inf + 0.5, fb = g(b);
  for (let i = 0; i < 30 && Math.abs(fb) > 1e-7; i++) {
    const c = b - fb * (b - a) / (fb - fa);
    if (!isFinite(c)) break;
    a = b; fa = fb; b = Math.min(hi, Math.max(lo, c)); fb = g(b);
  }
  if (Math.abs(fb) > 1e-4) {
    let L = lo, H = hi, fL = g(L);
    if (fL * g(H) <= 0) {
      for (let i = 0; i < 60; i++) { const m = (L + H) / 2, fm = g(m); if (fm * fL > 0) { L = m; fL = fm; } else H = m; }
      b = (L + H) / 2; fb = g(b);
    }
  }
  return { z4: b, err: fb };
}

/**
 * Configuration of the reference zoom for a focal length and focus distance.
 * @param {number} focalLength requested focal length, mm (clamped to 24..70)
 * @param {number} [focusDistanceMm=Infinity] subject distance from the sensor plane, mm (clamped ≥ 380; ≥ 1e6 treated as ∞)
 * @returns {object} see CONTRACTS.md §4. All z values = mm in front of the sensor.
 *   Extra fields: eflAtFocus (focal length at the actual focus distance — shows focus breathing),
 *   focusDistance (clamped), minFocus.
 */
export function getLensConfiguration(focalLength, focusDistanceMm = Infinity) {
  const fl = Math.min(DESIGN.fMax, Math.max(DESIGN.fMin, +focalLength || DESIGN.fMin));
  let S = +focusDistanceMm;
  if (!isFinite(S) || S >= 1e6 || isNaN(S)) S = Infinity;
  else S = Math.max(DESIGN.minFocus, S);

  const [z1, z2] = frontPositions(fl);
  const zInf = layout(fl, z1, z2);
  const [Ai, , Ci] = sysMat(zInf);
  const efl = -1 / Ci;
  const { z4, err } = solveFocus(fl, z1, z2, S);
  const z = layout(fl, z1, z2, z4);
  const [, , Cf] = sysMat(z);

  // Entrance pupil: image of the stop through G1, G2 (paraxial). Matrix from G1 plane to stop plane.
  const zStop = z[2] + DESIGN.stopOffset;
  let A = 1, B = 0, C = 0, D = 1;
  const front = [[z[0], F[0]], [z[1], F[1]]];
  front.forEach(([zz, f], i) => {
    if (i > 0) { const d = front[i - 1][0] - zz; A += d * C; B += d * D; }
    const p = -1 / f; C += p * A; D += p * B;
  });
  { const d = z[1] - zStop; A += d * C; B += d * D; }
  const epZ = z[0] - B / A;                 // axis crossing of the chief ray in object space
  const pupilMagnification = 1 / A;          // EP diameter / stop diameter (parallel marginal ray: y_stop = A·y_EP)
  const clampN = N => Math.max(DESIGN.maxAperture, +N || DESIGN.maxAperture);

  return {
    efl,
    eflAtFocus: -1 / Cf,
    focalLength: fl,
    focusDistance: S,
    minFocus: DESIGN.minFocus,
    groups: GROUPS.map((g, i) => ({ id: g.id, f: g.f, z: z[i], clearRadius: g.clearRadius })),
    stop: {
      z: zStop,
      /** Physical diaphragm opening (mm) for f-number N (N clamped to the f/2.8 maximum aperture). */
      diameter: N => (efl / clampN(N)) / pupilMagnification,
    },
    entrancePupil: {
      z: epZ,
      /** Entrance-pupil diameter D = f/N (mm), N clamped to the lens' f/2.8 maximum. */
      diameter: N => efl / clampN(N),
    },
    pupilMagnification,
    imageDistanceError: err,
    totalTrack: z[0],
    focusShift: z4 - zInf[3],
    maxAperture: DESIGN.maxAperture,
    _A: Ai, // (debug) A element of the infinity system matrix
  };
}

/**
 * Paraxial ray traces through a configuration, in sensor coordinates (z mm in front of sensor, y mm, light → z=0).
 * @param {object} config from getLensConfiguration()
 * @param {{N?:number, fieldAngle?:number, nRays?:number, lead?:number}} opts
 *   N: f-number (default 2.8, clamped to max aperture); fieldAngle: chief-ray field angle (rad, 0 = axial only);
 *   nRays: number of rays across the axial bundle (≥2; the outer two are 'marginal', inner are 'axial');
 *   lead: how far in front of G1 rays start (mm).
 * @returns {{kind:'marginal'|'axial'|'chief'|'oblique', points:{z:number,y:number}[], vignetted:boolean, vignettedAt:string|null}[]}
 *   'oblique' = rim rays of the off-axis bundle (extra kind beyond the contract, used for light-path visuals).
 * APPROXIMATION: paraxial slope u is used as tan(angle); at wide field angles (>~15°) heights are first-order only.
 */
export function traceConfiguration(config, { N = 2.8, fieldAngle = 0, nRays = 5, lead = 40 } = {}) {
  const gs = config.groups;
  const z0 = gs[0].z + lead;
  const S = config.focusDistance;
  const epZ = config.entrancePupil.z;
  const r = config.entrancePupil.diameter(N) / 2;
  const stop = { z: config.stop.z, f: Infinity, clearRadius: config.stop.diameter(N) / 2 + 1e-6, id: 'stop' };
  const planes = [...gs.slice(0, 2), stop, ...gs.slice(2)];

  const run = (y, u, kind) => {
    const pts = [{ z: z0, y }];
    let zc = z0, vig = null;
    for (const p of planes) {
      y += u * (zc - p.z); zc = p.z;
      pts.push({ z: zc, y });
      if (!vig && Math.abs(y) > p.clearRadius * (p.id === 'stop' ? 1.001 : 1)) vig = p.id;
      if (isFinite(p.f)) u -= y / p.f;
    }
    y += u * zc; pts.push({ z: 0, y });
    return { kind, points: pts, vignetted: !!vig, vignettedAt: vig };
  };

  const rays = [];
  const n = Math.max(2, nRays | 0);
  for (let i = 0; i < n; i++) {
    const h = -r + (2 * r * i) / (n - 1);
    const kind = i === 0 || i === n - 1 ? 'marginal' : 'axial';
    if (!isFinite(S)) rays.push(run(h, 0, kind));
    else { const u = h / (S - epZ); rays.push(run(u * (S - z0), u, kind)); }
  }
  if (fieldAngle) {
    const u = Math.tan(fieldAngle);
    rays.push(run(-u * (z0 - epZ), u, 'chief'));
    for (const s of [-1, 1]) rays.push(run(s * r * 0.98 - u * (z0 - epZ), u, 'oblique'));
  }
  return rays;
}
