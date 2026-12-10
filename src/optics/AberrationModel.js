// OPTIX LAB — AberrationModel.js
// Exact meridional ray tracing through spherical surfaces (Snell's law) + dispersion models + metadata.
// Coordinates: light travels +x; y = height (mm). Surfaces are spheres with vertex on the axis.
// Sign convention for radii: R > 0 when the centre of curvature lies to the RIGHT of the vertex.
// APPROXIMATIONS: meridional rays only (no skew rays), monochromatic per trace, uncoated surfaces,
// glass described by Sellmeier coefficients (Schott catalogue values for N-BK7 and N-SF5).

const GLASSES = {
  BK7: { B: [1.03961212, 0.231792344, 1.01046945], C: [0.00600069867, 0.0200179144, 103.560653] },      // crown, Vd≈64.2
  SF5: { B: [1.52481889, 0.187085527, 1.42729015], C: [0.011254756, 0.0588995392, 129.141675] },        // flint, Vd≈32.2
};

/** Refractive index n(λ) via the Sellmeier equation. @param {number} lambdaNm wavelength (nm) @param {'BK7'|'SF5'} glass */
export function refractiveIndex(lambdaNm, glass = 'BK7') {
  const g = GLASSES[glass] || GLASSES.BK7;
  const l2 = (lambdaNm / 1000) ** 2;
  let s = 1;
  for (let i = 0; i < 3; i++) s += (g.B[i] * l2) / (l2 - g.C[i]);
  return Math.sqrt(s);
}

/** Abbe number Vd = (nd − 1)/(nF − nC). */
export function abbeNumber(glass = 'BK7') {
  const nd = refractiveIndex(587.6, glass), nF = refractiveIndex(486.1, glass), nC = refractiveIndex(656.3, glass);
  return (nd - 1) / (nF - nC);
}

/**
 * Intersect a ray (point p, direction d unit) with a spherical surface (vertex x = xv, radius R) and refract.
 * Returns null if the ray misses or is totally internally reflected.
 */
function refractSphere(p, d, xv, R, n1, n2) {
  let hit;
  if (!isFinite(R)) { // plane
    const t = (xv - p.x) / d.x; hit = { x: p.x + t * d.x, y: p.y + t * d.y }; var nrm = { x: -1, y: 0 };
  } else {
    const cx = xv + R;
    const ox = p.x - cx, oy = p.y;
    const b = ox * d.x + oy * d.y, c = ox * ox + oy * oy - R * R;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    // choose the intersection nearest the vertex side
    const t = R > 0 ? -b - sq : -b + sq;
    hit = { x: p.x + t * d.x, y: p.y + t * d.y };
    nrm = { x: (hit.x - cx) / R, y: hit.y / R }; // points toward +x side consistently (sign of R)
    if (nrm.x > 0) { nrm.x = -nrm.x; nrm.y = -nrm.y; }
  }
  // Snell (vector form), normal faces the incoming ray
  const mu = n1 / n2;
  const cosi = -(nrm.x * d.x + nrm.y * d.y);
  const k = 1 - mu * mu * (1 - cosi * cosi);
  if (k < 0) return null;
  const f = mu * cosi - Math.sqrt(k);
  const nd = { x: mu * d.x + f * nrm.x, y: mu * d.y + f * nrm.y };
  const L = Math.hypot(nd.x, nd.y);
  return { hit, dir: { x: nd.x / L, y: nd.y / L } };
}

/**
 * Exact trace of a ray parallel to the axis at height h through a spherical singlet.
 * @param {{R1:number, R2:number, t:number, n:number, h:number, z0?:number, diameter?:number}} p
 *   R1, R2 radii (mm, sign convention above), t centre thickness, n index, h ray height, z0 front vertex x.
 * @returns {{points:{x:number,y:number}[], axisCrossing:number|null, exitDir:{x:number,y:number}}|null}
 *   axisCrossing = x where the exiting ray meets the axis (the marginal focus for that height).
 */
export function traceSingletSnell({ R1, R2, t, n, h, z0 = 0, startX }) {
  const p0 = { x: startX ?? z0 - 40, y: h };
  const d0 = { x: 1, y: 0 };
  const a = refractSphere(p0, d0, z0, R1, 1, n);
  if (!a) return null;
  const b = refractSphere(a.hit, a.dir, z0 + t, R2, n, 1);
  if (!b) return null;
  const cross = Math.abs(b.dir.y) > 1e-12 ? b.hit.x - (b.hit.y * b.dir.x) / b.dir.y : null;
  return { points: [p0, a.hit, b.hit], axisCrossing: cross, exitDir: b.dir };
}

/** Paraxial back focus (x of focus) for the same singlet, from the thick-lens formula, measured in the trace's x frame. */
export function paraxialFocus({ R1, R2, t, n, z0 = 0 }) {
  const P1 = (n - 1) / R1, P2 = (1 - n) / R2;
  const P = P1 + P2 - (t / n) * P1 * P2;
  const f = 1 / P;
  const bfd = f * (1 - (t / n) * P1);
  return { efl: f, focusX: z0 + t + bfd };
}

/**
 * Longitudinal spherical aberration curve: for ray heights 0..hMax, LSA(h) = paraxial focus − marginal crossing (mm, >0 = undercorrected).
 * @returns {{h:number, lsa:number, crossing:number}[]}
 */
export function longitudinalSphericalAberration({ R1, R2, t, n, hMax, samples = 24, z0 = 0 }) {
  const { focusX } = paraxialFocus({ R1, R2, t, n, z0 });
  const out = [];
  for (let i = 1; i <= samples; i++) {
    const h = (hMax * i) / samples;
    const r = traceSingletSnell({ R1, R2, t, n, h, z0 });
    if (r && r.axisCrossing != null) out.push({ h, lsa: focusX - r.axisCrossing, crossing: r.axisCrossing });
  }
  return out;
}

/** Paraxial focal lengths of a thin singlet at the F (486), d (588) and C (656) lines: chromatic focal shift. */
export function chromaticFocalShift({ R1, R2, glass = 'BK7' }) {
  const fAt = l => 1 / ((refractiveIndex(l, glass) - 1) * (1 / R1 - 1 / R2));
  const fF = fAt(486.1), fd = fAt(587.6), fC = fAt(656.3);
  return { fF, fd, fC, longitudinalCA: fC - fF };
}

/** Radial distortion model r' = r(1 + k1·r²), r normalised to the image half-diagonal. k1<0 barrel, k1>0 pincushion. */
export function distortionRadius(r, k1) { return r * (1 + k1 * r * r); }

/** Relative illumination: natural cos⁴θ fall-off × simple mechanical vignetting (linear clip beyond fraction `clipStart` of the field). */
export function vignettingFactor(theta, { maxTheta = 0.5, clipStart = 0.7, clipDepth = 0.35 } = {}) {
  const nat = Math.cos(theta) ** 4;
  const r = Math.min(1, theta / maxTheta);
  const mech = r > clipStart ? 1 - clipDepth * ((r - clipStart) / (1 - clipStart)) ** 2 : 1;
  return nat * mech;
}

export const ABERRATIONS = [
  { key: 'abSpherical', name: 'Spherical aberration', cause: 'Spherical surfaces bend edge rays more strongly than central rays, so marginal rays focus closer to the lens.', effect: 'A soft, glowing image with halos around highlights, worst wide open.', fix: 'Aspherical surfaces, splitting power across several elements, or stopping down.', limitation: 'The preview shows it as a glow halo; the ray tab is an exact Snell trace.' },
  { key: 'abChromatic', name: 'Chromatic aberration', cause: 'Glass dispersion: the index is higher for blue than for red, so each colour has its own focal length (longitudinal) and magnification (lateral).', effect: 'Coloured fringes along high-contrast edges, strongest toward the frame corners.', fix: 'Achromatic doublets that pair crown and flint glass, plus ED/low-dispersion elements.', limitation: 'Preview models lateral CA as a radial channel offset.' },
  { key: 'abComa', name: 'Coma', cause: 'Off-axis bundles pass through zones of the lens with different magnification.', effect: 'Off-axis point lights stretch into comet shapes pointing away from the centre.', fix: 'Symmetrical designs, aspheres, and placing the stop correctly.', limitation: 'Preview draws comet tails on highlights; the size scales with field position and aperture.' },
  { key: 'abAstigmatism', name: 'Astigmatism', cause: 'For off-axis points, tangential and sagittal rays focus at different distances.', effect: 'Edge details blur in one direction, giving radial or tangential streaking.', fix: 'Balancing surface curvatures (anastigmat designs) and stop position.', limitation: 'Preview uses a directional blur that grows with field.' },
  { key: 'abFieldCurvature', name: 'Field curvature', cause: 'A simple lens focuses a flat object onto a curved (Petzval) surface.', effect: 'When the centre is sharp the corners are soft, and the reverse.', fix: 'Field-flattener elements such as the rear group G5, and balancing Petzval sums.', limitation: 'Preview increases blur with the square of the radius.' },
  { key: 'abBarrel', name: 'Barrel distortion', cause: 'Magnification falls with field height, typically when the stop is in front of a positive group, as at the wide end of zooms.', effect: 'Straight lines bow outward.', fix: 'Symmetric layouts, aspheres, or software profile correction.', limitation: 'Radial model r′ = r(1 + k₁r²) with k₁ < 0.' },
  { key: 'abPincushion', name: 'Pincushion distortion', cause: 'Magnification rises with field height, typically at the tele end of zooms.', effect: 'Straight lines bow inward toward the centre.', fix: 'The same as barrel: lens symmetry, aspheres or software.', limitation: 'Radial model with k₁ > 0.' },
  { key: 'abVignetting', name: 'Vignetting', cause: 'The cos⁴θ illumination fall-off, plus the barrel and element rims clipping off-axis bundles.', effect: 'Darkened corners, strongest wide open.', fix: 'Larger front elements, stopping down, or software correction.', limitation: 'cos⁴θ × simple mechanical clip model.' },
  { key: 'abFlare', name: 'Flare & ghosting', cause: 'Light reflecting between glass surfaces (about 4% per uncoated surface) and scattering off the barrel.', effect: 'Ghost shapes along a line through the image centre, plus a veiling glare that lowers contrast.', fix: 'Multi-layer anti-reflection coatings, flocked baffles and a lens hood.', limitation: 'Ghost positions are mirrored through the centre; intensities are illustrative.' },
];
