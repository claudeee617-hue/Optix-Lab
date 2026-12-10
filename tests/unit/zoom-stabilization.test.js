import test from 'node:test';
import assert from 'node:assert/strict';
import { getLensConfiguration, traceConfiguration } from '../../src/optics/ZoomDesign.js';
import { imageShift, OISController, simulateShake, stabilizationStops } from '../../src/optics/StabilizationModel.js';

test('reference zoom returns a bounded five-group educational configuration', () => {
  const config = getLensConfiguration(50, Infinity);
  assert.equal(config.groups.length, 5);
  assert.ok(Math.abs(config.focalLength - 50) < 1e-9);
  assert.ok(Math.abs(config.efl - 50) < 0.1);
  assert.ok(config.groups.every(group => Number.isFinite(group.z)));
  const rays = traceConfiguration(config, { N: 2.8, nRays: 5 });
  assert.equal(rays.length, 5);
  assert.ok(rays.every(ray => Array.isArray(ray.points) && ray.points.length >= 2));
});

test('shake model is deterministic and image displacement uses f·tan(theta)', () => {
  assert.deepEqual(simulateShake(0.5), simulateShake(0.5));
  assert.ok(Math.abs(imageShift(50, 0.01) - 50 * Math.tan(0.01)) < 1e-12);
  assert.equal(stabilizationStops(2, 1), 1);
});

test('OIS controller keeps commanded element travel within mechanical limits', () => {
  const controller = new OISController({ maxShiftMm: 0.2 });
  const result = controller.step(1 / 60, { pitch: 0.1, yaw: -0.1 }, 70, { pitch: 0.1, yaw: -0.1 });
  assert.ok(Math.abs(result.elementShift.x) <= 0.2);
  assert.ok(Math.abs(result.elementShift.y) <= 0.2);
  assert.ok(Number.isFinite(result.residual.x));
});
