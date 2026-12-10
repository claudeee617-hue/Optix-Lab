import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMatrix, matrixThinLens, matrixTranslate, multiply, ParaxialSystem } from '../../src/optics/RayTracer.js';

test('translation and thin-lens ABCD matrices act on rays in the documented order', () => {
  assert.deepEqual(applyMatrix(matrixTranslate(10), 2, 0.1), [3, 0.1]);
  assert.deepEqual(applyMatrix(matrixThinLens(100), 5, 0), [5, -0.05]);
  const combined = multiply(matrixThinLens(100), matrixTranslate(10));
  const ray = applyMatrix(combined, 2, 0.1);
  assert.ok(Math.abs(ray[0] - 3) < 1e-12);
  assert.ok(Math.abs(ray[1] - 0.07) < 1e-12);
});

test('single thin lens has EFL and BFD equal to its focal length', () => {
  const system = new ParaxialSystem([{ z: 10, f: 100, clearRadius: 20, id: 'L1' }]);
  assert.equal(system.efl, 100);
  assert.equal(system.bfd, 100);
  assert.equal(system.imageZ, 110);
});

test('paraxial system reports aperture clipping at the first restricted element', () => {
  const system = new ParaxialSystem([
    { z: 20, f: 80, clearRadius: 3, id: 'front' },
    { z: 10, f: -40, clearRadius: 10, id: 'rear' },
  ], { imageZ: 0 });
  const trace = system.trace({ y: 8, u: 0, zStart: 0 });
  assert.equal(trace.vignetted, true);
  assert.equal(trace.vignettedAt, 'front');
});
