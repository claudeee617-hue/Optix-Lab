// OPTIX LAB — RayTracer.js
// Paraxial ray-transfer (ABCD) matrix optics for systems of THIN lenses.
//
// Ray state: [y, u] where y = height above the axis (mm) and u = paraxial slope dy/ds (rad),
// s = distance travelled along the light direction.
// Translation by d:  T(d) = [[1, d], [0, 1]]
// Thin lens power:   L(f) = [[1, 0], [-1/f, 1]]
// A system M = L_n · T_(n-1) · … · T_1 · L_1  (rightmost element acts first).
// For M = [[A, B], [C, D]] (first to last lens plane):
//   EFL = -1/C,   back focal distance (from last lens) BFD = -A/C,   front focal distance FFD = -D/C.
// APPROXIMATION: paraxial (sin u ≈ tan u ≈ u), thin elements (no thickness), no aberrations.

/** @returns {number[][]} translation matrix for distance d (mm) */
export function matrixTranslate(d) { return [[1, d], [0, 1]]; }

/** @returns {number[][]} thin-lens refraction matrix for focal length f (mm); f>0 converging. */
export function matrixThinLens(f) { return [[1, 0], [-1 / f, 1]]; }

/** Matrix product M1 · M2 (M2 acts on the ray first). */
export function multiply(M1, M2) {
  return [
    [M1[0][0] * M2[0][0] + M1[0][1] * M2[1][0], M1[0][0] * M2[0][1] + M1[0][1] * M2[1][1]],
    [M1[1][0] * M2[0][0] + M1[1][1] * M2[1][0], M1[1][0] * M2[0][1] + M1[1][1] * M2[1][1]],
  ];
}

/** Apply matrix M to ray [y,u]. */
export function applyMatrix(M, y, u) { return [M[0][0] * y + M[0][1] * u, M[1][0] * y + M[1][1] * u]; }

/**
 * A sequence of thin lenses along the light direction.
 * `surfaces = [{ z, f, clearRadius, id }]` where z is the position ALONG THE LIGHT DIRECTION (mm),
 * measured from any origin (typically the first element), ascending in light-travel order.
 * Options: `{ imageZ }` overrides where traces end (default: back focal plane = last z + BFD, i.e. infinity focus).
 */
export class ParaxialSystem {
  constructor(surfaces, opts = {}) {
    this.surfaces = [...surfaces].sort((a, b) => a.z - b.z).map(s => ({ clearRadius: Infinity, id: null, ...s }));
    const M = this.systemMatrix();
    this.efl = -1 / M[1][0];
    this.bfd = -M[0][0] / M[1][0];
    this.ffd = -M[1][1] / M[1][0];
    const last = this.surfaces[this.surfaces.length - 1];
    this.imageZ = opts.imageZ ?? (last ? last.z + this.bfd : 0);
  }

  /** System matrix from the first lens plane to the last lens plane. */
  systemMatrix() {
    let M = [[1, 0], [0, 1]];
    this.surfaces.forEach((s, i) => {
      if (i > 0) M = multiply(matrixTranslate(s.z - this.surfaces[i - 1].z), M);
      M = multiply(matrixThinLens(s.f), M);
    });
    return M;
  }

  /**
   * Trace a paraxial ray starting at axial position zStart (light-direction coordinate) with height y and slope u.
   * @returns {{points:{z:number,y:number}[], vignetted:boolean, vignettedAt:string|null}}
   *   points include the start, every lens plane, and the end at this.imageZ.
   *   The ray is followed even after it exceeds a clear aperture; `vignetted` reports the first clip.
   */
  trace({ y, u, zStart }) {
    const pts = [{ z: zStart, y }];
    let z = zStart, vignettedAt = null;
    for (const s of this.surfaces) {
      if (s.z < z) continue;
      y += u * (s.z - z); z = s.z;
      pts.push({ z, y });
      if (!vignettedAt && Math.abs(y) > s.clearRadius) vignettedAt = s.id ?? String(s.z);
      u -= y / s.f;
    }
    if (this.imageZ > z) { y += u * (this.imageZ - z); pts.push({ z: this.imageZ, y }); }
    return { points: pts, vignetted: !!vignettedAt, vignettedAt, exitSlope: u };
  }
}
