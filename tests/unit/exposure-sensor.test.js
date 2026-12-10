import test from 'node:test';
import assert from 'node:assert/strict';
import { exposureCategory, exposureGain, ev100, relativeTransmission, stopsBetween } from '../../src/optics/ExposureModel.js';
import { bayerColorAt, cropFactor, demosaicBilinear, fieldOfView, mosaic, sensorDiagonal } from '../../src/optics/SensorModel.js';

test('exposure model classifies offsets and uses stop-equivalent relationships', () => {
  assert.equal(exposureCategory(0), 'correct');
  assert.equal(exposureCategory(1), 'over');
  assert.equal(exposureCategory(-1), 'under');
  assert.equal(exposureGain(2), 4);
  assert.equal(stopsBetween(1.4, 2.8), 2);
  assert.ok(Math.abs(ev100({ N: 2.8, t: 1 / 125, iso: 100 }) - Math.log2(2.8 ** 2 * 125)) < 1e-12);
  assert.equal(relativeTransmission(2.8, 1.4), 0.25);
});

test('sensor geometry provides plausible full-frame dimensions and crop', () => {
  assert.ok(Math.abs(sensorDiagonal('FF') - Math.hypot(36, 24)) < 1e-12);
  assert.ok(cropFactor('APSC') > 1.5 && cropFactor('APSC') < 1.6);
  const fov = fieldOfView(50, 'FF');
  assert.ok(fov.h > 0.65 && fov.h < 0.75);
});

test('Bayer pattern is RGGB and mosaic/demosaic preserve measured photosites', () => {
  assert.deepEqual([[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => bayerColorAt(x, y)), ['R', 'G', 'G', 'B']);
  const rgb = new Float32Array([
    1, 0.5, 0.25, 1, 0.5, 0.25,
    1, 0.5, 0.25, 1, 0.5, 0.25,
  ]);
  const raw = mosaic(rgb, 2, 2);
  const restored = demosaicBilinear(raw, 2, 2);
  assert.deepEqual([...raw], [1, 0.5, 0.5, 0.25]);
  assert.equal(restored[0], 1);
  assert.equal(restored[4], 0.5);
  assert.equal(restored[11], 0.25);
});
