import test from 'node:test';
import assert from 'node:assert/strict';
import { solveThinLens, principalRays, marginalRays } from '../../src/optics/ThinLensModel.js';

test('thin lens forms a real, inverted image for an object beyond the focal length', () => {
  const result = solveThinLens({ f: 50, u: 1000, h: 20 });
  assert.equal(result.imageType, 'real');
  assert.equal(result.orientation, 'inverted');
  assert.ok(Math.abs(result.v - 52.6315789474) < 1e-8);
  assert.ok(result.imageHeight < 0);
  assert.equal(result.power, 20);
});

test('thin lens forms a virtual, upright image for an object inside the focal length', () => {
  const result = solveThinLens({ f: 50, u: 25, h: 10 });
  assert.equal(result.imageType, 'virtual');
  assert.equal(result.orientation, 'upright');
  assert.equal(result.v, -50);
  assert.equal(result.imageHeight, 20);
});

test('object at the focal plane maps to infinity', () => {
  const result = solveThinLens({ f: 50, u: 50 });
  assert.equal(result.imageType, 'none');
  assert.equal(result.v, Infinity);
  assert.equal(result.m, Infinity);
});

test('principal and marginal ray constructors return the expected ray families', () => {
  assert.deepEqual(principalRays({ f: 50, u: 200, h: 10 }).map(ray => ray.kind), ['parallel', 'chief', 'focal']);
  assert.equal(marginalRays({ f: 50, u: 200, rim: 5 }).length, 2);
});
