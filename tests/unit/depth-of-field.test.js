import test from 'node:test';
import assert from 'node:assert/strict';
import { blurDiameter, computeDoF, cocForFormat, hyperfocal, isInFocus } from '../../src/optics/DepthOfField.js';

test('hyperfocal distance follows f²/(N·c)+f', () => {
  const expected = (50 * 50) / (2.8 * 0.03) + 50;
  assert.ok(Math.abs(hyperfocal({ f: 50, N: 2.8, c: 0.03 }) - expected) < 1e-10);
});

test('depth-of-field far limit becomes infinity at/above hyperfocal distance', () => {
  const H = hyperfocal({ f: 50, N: 2.8, c: 0.03 });
  const result = computeDoF({ f: 50, N: 2.8, s: H, c: 0.03 });
  assert.equal(result.far, Infinity);
  assert.equal(result.behind, Infinity);
});

test('focus and blur helpers use the selected circle of confusion', () => {
  const c = cocForFormat('FF');
  assert.ok(c > 0.028 && c < 0.030);
  assert.equal(isInFocus({ f: 50, N: 2.8, s: 2500, d: 2500, c }), true);
  assert.equal(blurDiameter({ f: 50, N: 2.8, s: 2500, d: Infinity }), (50 * 50) / (2.8 * (2500 - 50)));
});
