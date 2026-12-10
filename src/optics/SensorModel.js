// OPTIX LAB — SensorModel.js
// Sensor formats, crop factor, field of view, Bayer colour-filter array and bilinear demosaicing.
// Dimensions are nominal active-area sizes in millimetres (manufacturers vary by a few tenths).

export const SENSOR_FORMATS = Object.freeze({
  FF:    Object.freeze({ id: 'FF',   name: 'Full frame (35 mm)',  w: 36.0, h: 24.0 }),
  APSC:  Object.freeze({ id: 'APSC', name: 'APS-C',               w: 23.5, h: 15.6 }),
  MFT:   Object.freeze({ id: 'MFT',  name: 'Micro Four Thirds',   w: 17.3, h: 13.0 }),
  '1in': Object.freeze({ id: '1in',  name: '1-inch type',         w: 13.2, h: 8.8 }),
});

const fmtOf = fmt => SENSOR_FORMATS[fmt] || SENSOR_FORMATS.FF;

/** Sensor diagonal (mm). */
export function sensorDiagonal(fmt) { const s = fmtOf(fmt); return Math.hypot(s.w, s.h); }

/** Crop factor = full-frame diagonal (43.27 mm) / format diagonal. */
export function cropFactor(fmt) { return sensorDiagonal('FF') / sensorDiagonal(fmt); }

/**
 * Angular field of view of a rectilinear lens focused at infinity: θ = 2·atan(d / 2f).
 * @returns {{h:number, v:number, d:number}} radians (horizontal, vertical, diagonal)
 * APPROXIMATION: infinity focus (at close focus the image distance grows and FOV narrows), no distortion.
 */
export function fieldOfView(f, fmt) {
  const s = fmtOf(fmt);
  const a = x => 2 * Math.atan(x / (2 * f));
  return { h: a(s.w), v: a(s.h), d: a(Math.hypot(s.w, s.h)) };
}

/** Full-frame-equivalent focal length (same diagonal angle of view) = f × crop factor. */
export function equivalentFocalLength(f, fmt) { return f * cropFactor(fmt); }

/** Pixel pitch (µm) for a format and pixel count (megapixels), assuming square pixels covering the area. */
export function pixelPitch(fmt, megapixels) { const s = fmtOf(fmt); return Math.sqrt((s.w * s.h) / (megapixels * 1e6)) * 1000; }

/** Bayer RGGB colour filter at pixel (x, y): even row → R G R G…, odd row → G B G B…. */
export function bayerColorAt(x, y) {
  const ex = (x & 1) === 0, ey = (y & 1) === 0;
  if (ey) return ex ? 'R' : 'G';
  return ex ? 'G' : 'B';
}
const CH = { R: 0, G: 1, B: 2 };

/**
 * Simulate the colour-filter array: keep only the channel each photosite sees.
 * @param {Float32Array|number[]} rgb interleaved RGB (length 3·w·h)
 * @returns {Float32Array} single-channel mosaic (length w·h)
 */
export function mosaic(rgb, w, h) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = rgb[(y * w + x) * 3 + CH[bayerColorAt(x, y)]];
  return out;
}

/**
 * Bilinear demosaic of an RGGB mosaic: each missing channel = mean of the same-colour photosites in the 3×3 neighbourhood
 * (equivalent to the classic bilinear kernels: G from 4 edge neighbours, R/B from 2 or 4 neighbours). Borders use
 * in-bounds neighbours only.
 * @returns {Float32Array} interleaved RGB, length 3·w·h
 */
export function demosaicBilinear(mos, w, h) {
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const own = CH[bayerColorAt(x, y)];
      const sum = [0, 0, 0], cnt = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const c = CH[bayerColorAt(xx, yy)];
          sum[c] += mos[yy * w + xx]; cnt[c]++;
        }
      }
      const o = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = c === own ? mos[y * w + x] : (cnt[c] ? sum[c] / cnt[c] : 0);
    }
  }
  return out;
}
