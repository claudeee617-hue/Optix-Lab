// OPTIX LAB — DepthOfField.js
// Classical thin-lens depth-of-field model.
//   Hyperfocal distance   H = f²/(N·c) + f
//   Near limit            Dn = s(H − f) / (H + s − 2f)
//   Far limit             Df = s(H − f) / (H − s)      (∞ when s ≥ H)
//   Blur-circle diameter of a point at distance d when focused at s:
//                         b = f²/(N(s − f)) · |d − s| / d      (on the sensor, mm)
// f focal length, N f-number, c acceptable circle of confusion (mm), s focus distance, d object distance (mm).
// APPROXIMATIONS: thin lens; distances are measured from the lens, while the UI's focus distance is from the
// sensor plane — the difference (≈ the image distance, 25–80 mm) is a <3 % error beyond ~1.5 m and is ignored;
// entrance-pupil magnification assumed 1; diffraction is not included.
import { sensorDiagonal } from './SensorModel.js';

/** Conventional circle of confusion for a format: sensor diagonal / 1500 (≈0.029 mm full frame). */
export function cocForFormat(fmt) { return sensorDiagonal(fmt) / 1500; }

/** Hyperfocal distance (mm). */
export function hyperfocal({ f, N, c }) { return (f * f) / (N * c) + f; }

/**
 * @param {{f:number, N:number, s:number, c:number}} p
 * @returns {{hyperfocal:number, near:number, far:number, total:number, front:number, behind:number}}
 *   far / total / behind may be Infinity.
 */
export function computeDoF({ f, N, s, c }) {
  const H = hyperfocal({ f, N, c });
  s = Math.max(s, f * 1.0001);
  const near = (s * (H - f)) / (H + s - 2 * f);
  const far = s >= H ? Infinity : (s * (H - f)) / (H - s);
  return { hyperfocal: H, near, far, total: far - near, front: s - near, behind: far - s };
}

/** Blur-circle diameter on the sensor (mm) for an object at distance d when focused at s. d = Infinity allowed. */
export function blurDiameter({ f, N, s, d }) {
  s = Math.max(s, f * 1.0001);
  const k = (f * f) / (N * (s - f));
  if (!isFinite(d)) return k;
  return (k * Math.abs(d - s)) / d;
}

/**
 * Blur circle as a fraction of the sensor diagonal (resolution-independent; multiply by the preview's
 * diagonal in pixels to get a blur size in pixels).
 */
export function bokehDiameterFraction({ f, N, s, d, format = 'FF' }) {
  return blurDiameter({ f, N, s, d }) / sensorDiagonal(format);
}

/** True when the blur of an object at d is within the circle of confusion c. */
export function isInFocus({ f, N, s, d, c }) { return blurDiameter({ f, N, s, d }) <= c; }
