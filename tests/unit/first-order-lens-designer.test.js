import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyseLensDesign, exportLensDesign, importLensDesign, validateLensDesign, lensDesignCSV, lensDesignSVG,
} from '../../src/optics/FirstOrderLensDesigner.js';

const single = (overrides = {}) => ({
  schemaVersion: 1,
  title: 'Single converging lens',
  objectDistance: 300,
  objectHeight: 10,
  rayCount: 7,
  elements: [{ id: 'L1', z: 0, f: 100, clearRadius: 20 }],
  ...overrides,
});

test('single thin lens agrees with the Gaussian conjugate equation', () => {
  const result = analyseLensDesign(single());
  assert.equal(result.eflMm, 100);
  assert.ok(Math.abs(result.imageDistanceMm - 150) < 1e-10);
  assert.ok(Math.abs(result.magnification + 0.5) < 1e-10);
  assert.ok(Math.abs(result.imageHeightMm + 5) < 1e-10);
  assert.equal(result.imageType, 'real');
});

test('diverging thin lens forms the expected virtual image', () => {
  const result = analyseLensDesign(single({ elements: [{ id: 'L1', z: 0, f: -100, clearRadius: 20 }] }));
  assert.ok(Math.abs(result.imageDistanceMm + 75) < 1e-10);
  assert.equal(result.imageType, 'virtual');
  assert.ok(result.rays.every(ray => ray.points.at(-1).virtual));
});

test('two-element lens train returns a finite matrix and ray-height table', () => {
  const result = analyseLensDesign(single({ elements: [
    { id: 'L1', z: 0, f: 80, clearRadius: 15 },
    { id: 'L2', z: 20, f: -120, clearRadius: 10 },
  ] }));
  assert.equal(result.matrix.length, 2);
  assert.equal(result.rays.length, 7);
  assert.equal(result.rayHeightTable.length, 2);
  assert.equal(result.rayHeightTable[1].elementId, 'L2');
  assert.ok(Number.isFinite(result.eflMm));
});

test('aperture clipping is reported without deleting ray coordinates', () => {
  const result = analyseLensDesign(single({ elements: [
    { id: 'L1', z: 0, f: 100, clearRadius: 20 },
    { id: 'L2', z: 20, f: -100, clearRadius: 2 },
  ] }));
  assert.ok(result.vignettedRayCount > 0);
  assert.equal(result.rays.length, 7);
  assert.ok(result.rays.every(ray => ray.points.length >= 2));
});

test('design import/export round-trips and CSV includes explicit units', () => {
  const design = validateLensDesign(single());
  const roundTrip = importLensDesign(exportLensDesign(design));
  assert.deepEqual(roundTrip, design);
  const csv = lensDesignCSV(analyseLensDesign(design));
  assert.match(csv, /z_mm,height_mm/);
  assert.match(csv, /L1/);
});

test('validation rejects duplicate ids, unsorted positions and invalid ray counts', () => {
  assert.throws(() => validateLensDesign(single({ elements: [
    { id: 'L1', z: 0, f: 100, clearRadius: 20 }, { id: 'L1', z: 10, f: 50, clearRadius: 20 },
  ] })), /Duplicate/);
  assert.throws(() => validateLensDesign(single({ elements: [
    { id: 'L1', z: 10, f: 100, clearRadius: 20 }, { id: 'L2', z: 9, f: 50, clearRadius: 20 },
  ] })), /strictly increasing/);
  assert.throws(() => validateLensDesign(single({ rayCount: 8 })), /odd integer/);
  assert.throws(() => importLensDesign('{broken'), /valid JSON/);
});

test('Lens A/B comparison reports B minus A and keeps undefined infinite deltas explicit', async () => {
  const { compareLensDesigns } = await import('../../src/optics/FirstOrderLensDesigner.js');
  const a = { schemaVersion: 1, objectDistance: 300, objectHeight: 10, rayCount: 7, elements: [{ id: 'L1', z: 0, f: 100, clearRadius: 20 }] };
  const b = { ...a, elements: [{ ...a.elements[0], f: 150 }] };
  const comparison = compareLensDesigns(a, b);
  assert.equal(comparison.A.eflMm, 100);
  assert.equal(comparison.B.eflMm, 150);
  assert.equal(comparison.deltaBMinusA.eflMm, 50);
  assert.equal(comparison.deltaBMinusA.vignettedRayCount, 0);
  assert.ok(comparison.assumptions.length >= 2);
});


test('SVG export is generated from actual ray coordinates and escapes untrusted titles', () => {
  const result = analyseLensDesign(single({ title: '<script>alert(1)</script>' }));
  const svg = lensDesignSVG(result);
  assert.match(svg, /<svg xmlns=/);
  assert.match(svg, /stroke-dasharray/);
  assert.match(svg, /&lt;script&gt;/);
  assert.doesNotMatch(svg, /<script|(?:xlink:)?href=[\"']https?:/i);
});
