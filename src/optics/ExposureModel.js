// OPTIX LAB — ExposureModel.js
// Simplified photographic exposure model (documented, not a radiometric sensor simulation).
//   Exposure value at ISO 100:  EV100 = log2(N²/t) − log2(ISO/100)
//   A scene of luminance level `sceneEV` (EV100 that a meter would choose) is correctly exposed when the camera's
//   EV100 equals sceneEV. Offset (stops) = sceneEV − EV100(camera): 0 correct, + overexposed, − underexposed.
// Light reaching the sensor scales with 1/N² (relative transmission) and linearly with shutter time.
// White balance: illuminant colours from Tanner Helland's fit to Planckian (black-body) colours, 1000–40000 K.
// LIMITS: no sensor saturation curve, no lens T-stop losses, no reciprocity failure; noise level is a heuristic.

/** Camera exposure value referenced to ISO 100. */
export function ev100({ N, t, iso = 100 }) { return Math.log2((N * N) / t) - Math.log2(iso / 100); }

/** Exposure error in stops (0 = correct, positive = overexposed). */
export function exposureOffsetStops({ N, t, iso = 100, sceneEV }) { return sceneEV - ev100({ N, t, iso }); }

/** 'under' | 'correct' | 'over' using a ±tolerance (default ½ stop). */
export function exposureCategory(offsetStops, tolerance = 0.5) {
  return offsetStops < -tolerance ? 'under' : offsetStops > tolerance ? 'over' : 'correct';
}

/** Linear brightness multiplier for a given offset (2^stops). */
export function exposureGain(offsetStops) { return Math.pow(2, offsetStops); }

/** Light transmitted relative to a reference f-number: (Nref/N)². */
export function relativeTransmission(N, Nref = 1.4) { return (Nref / N) ** 2; }

/** Stops of light between two f-numbers: 2·log2(N2/N1). */
export function stopsBetween(N1, N2) { return 2 * Math.log2(N2 / N1); }

/**
 * Approximate sRGB colour (0..1) of a black-body illuminant at temperature K (Tanner Helland approximation).
 * @returns {{r:number,g:number,b:number}}
 */
export function kelvinToRGB(K) {
  const T = Math.min(40000, Math.max(1000, K)) / 100;
  let r, g, b;
  if (T <= 66) r = 255; else r = 329.698727446 * Math.pow(T - 60, -0.1332047592);
  if (T <= 66) g = 99.4708025861 * Math.log(T) - 161.1195681661; else g = 288.1221695283 * Math.pow(T - 60, -0.0755148492);
  if (T >= 66) b = 255; else if (T <= 19) b = 0; else b = 138.5177312231 * Math.log(T - 10) - 305.0447927307;
  const c = v => Math.min(255, Math.max(0, v)) / 255;
  return { r: c(r), g: c(g), b: c(b) };
}

/**
 * Net colour multipliers applied to a NEUTRAL (grey) object when the scene is lit at `sceneK` but the camera's
 * white balance is set to `settingK`. Equal values → neutral. Normalised so g = 1.
 * Example: scene 3200 K (tungsten) with WB 5500 K → r > 1, b < 1 (warm/orange cast).
 * @returns {{r:number,g:number,b:number}}
 */
export function whiteBalanceGains(settingK, sceneK) {
  const s = kelvinToRGB(sceneK), w = kelvinToRGB(settingK);
  const eps = 1e-3;
  const r = (s.r + eps) / (w.r + eps), g = (s.g + eps) / (w.g + eps), b = (s.b + eps) / (w.b + eps);
  return { r: r / g, g: 1, b: b / g };
}

/**
 * Motion blur length on the sensor (mm) for camera rotation rate ω (rad/s) during exposure t:  f·ω·t (small angles).
 * Divide by pixel pitch (mm) for pixels.
 */
export function motionBlurMm({ f, omega, t }) { return f * omega * t; }

/**
 * Heuristic visible-noise level 0..1 vs ISO (log scale: ISO 100 → 0, ISO 25600 → 1), plus extra noise when the
 * image is pushed (underexposed and brightened). Not a physical noise model.
 */
export function noiseLevel(iso, pushStops = 0) {
  const base = Math.log2(Math.max(100, iso) / 100) / 8;
  return Math.min(1, Math.max(0, base + Math.max(0, pushStops) * 0.08));
}

/** Standard full-stop / third-stop scales for UI. */
export const SHUTTER_SPEEDS = [1 / 8000, 1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 2];
export const ISO_VALUES = [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];
export const F_NUMBERS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];

/** Human-readable shutter speed, e.g. 0.008 → "1/125 s". */
export function formatShutter(t) { return t >= 0.5 ? `${+t.toFixed(1)} s` : `1/${Math.round(1 / t)} s`; }
