import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sellmeierIndex, validateSurfaceSystem, traceSequentialRay, analyseGeometricSpot,
  analyseChromaticSpots, surfaceSystemAtWavelength,
} from '../../src/optics/SurfaceRayTracer.js';

const planeSystem = (surfaces) => ({ schemaVersion: 1, surfaces });

test('SCHOTT Sellmeier coefficients reproduce representative d-line indices', () => {
  assert.ok(Math.abs(sellmeierIndex(587.6, 'N-BK7') - 1.5167984) < 1e-6);
  assert.ok(Math.abs(sellmeierIndex(587.6, 'N-SF5') - 1.6727030) < 1e-6);
});

test('Sellmeier helper rejects unknown glass and does not extrapolate beyond the documented model window', () => {
  assert.throws(() => sellmeierIndex(587.6, 'made-up'), /Unsupported glass/);
  assert.throws(() => sellmeierIndex(250, 'N-BK7'), /limited to 404\.7/);
  assert.throws(() => sellmeierIndex(2500, 'N-SF5'), /limited to 404\.7/);
});

test('plane surface keeps normal-incidence ray on axis and changes medium index', () => {
  const surfaces = [{ id: 'front', x: 0, radiusMm: null, clearRadiusMm: 10, nAfter: 1.5 }];
  const result = traceSequentialRay({ ray: { x: -10, y: 0, z: 0, dx: 1, dy: 0, dz: 0 }, surfaces });
  assert.equal(result.status, 'complete');
  assert.equal(result.finalIndex, 1.5);
  assert.deepEqual(result.exitDirection, { x: 1, y: 0, z: 0 });
});

test('spherical surface bends an off-axis ray toward the surface normal', () => {
  const surfaces = [{ id: 'curved', x: 0, radiusMm: 80, clearRadiusMm: 15, nAfter: 1.5 }];
  const result = traceSequentialRay({ ray: { x: -20, y: 8, z: 0, dx: 1, dy: 0, dz: 0 }, surfaces });
  assert.equal(result.status, 'complete');
  assert.ok(result.exitDirection.y < 0);
  assert.ok(Math.abs(Math.hypot(result.exitDirection.x, result.exitDirection.y, result.exitDirection.z) - 1) < 1e-12);
});

test('sequential interfaces update the incident medium in order', () => {
  const surfaces = [
    { id: 'air-glass', x: 0, radiusMm: null, clearRadiusMm: 10, nAfter: 1.5 },
    { id: 'glass-air', x: 20, radiusMm: null, clearRadiusMm: 10, nAfter: 1 },
  ];
  const result = traceSequentialRay({ ray: { x: -5, y: 1, z: 0, dx: 1, dy: 0, dz: 0 }, surfaces });
  assert.equal(result.status, 'complete');
  assert.equal(result.surfaces[0].transmittedIndex, 1.5);
  assert.equal(result.surfaces[1].incidenceIndex, 1.5);
  assert.equal(result.finalIndex, 1);
});

test('aperture clipping is reported at the first limiting surface', () => {
  const surfaces = [{ id: 'stop', x: 0, radiusMm: null, clearRadiusMm: 2, nAfter: 1.5 }];
  const result = traceSequentialRay({ ray: { x: -3, y: 3, z: 0, dx: 1, dy: 0, dz: 0 }, surfaces });
  assert.equal(result.status, 'aperture-clipped');
  assert.equal(result.clippedAt, 'stop');
});

test('spherical miss is not misreported as an aperture clip', () => {
  const surfaces = [{ id: 'small-sphere', x: 0, radiusMm: 10, clearRadiusMm: 30, nAfter: 1.5 }];
  const result = traceSequentialRay({ ray: { x: -5, y: 15, z: 0, dx: 1, dy: 0, dz: 0 }, surfaces });
  assert.equal(result.status, 'missed-surface');
});

test('total internal reflection stops the sequential trace', () => {
  const surfaces = [
    { id: 'same-medium', x: 0, radiusMm: null, clearRadiusMm: 20, nAfter: 1.5 },
    { id: 'glass-to-air', x: 1, radiusMm: null, clearRadiusMm: 20, nAfter: 1 },
  ];
  const angle = 60 * Math.PI / 180;
  const result = traceSequentialRay({ ray: { x: -1, y: 0, z: 0, dx: Math.cos(angle), dy: Math.sin(angle), dz: 0 }, nIncident: 1.5, surfaces });
  assert.equal(result.status, 'total-internal-reflection');
  assert.equal(result.failedSurface, 'glass-to-air');
});

test('surface prescription validates monotonic order, radii and aperture', () => {
  assert.throws(() => validateSurfaceSystem(planeSystem([
    { id: 'a', x: 1, radiusMm: null, clearRadiusMm: 2, nAfter: 1.5 },
    { id: 'b', x: 1, radiusMm: null, clearRadiusMm: 2, nAfter: 1.5 },
  ])), /strictly increasing/);
  assert.throws(() => validateSurfaceSystem(planeSystem([{ id: 'a', x: 0, radiusMm: 0, clearRadiusMm: 2, nAfter: 1.5 }])), /radius/);
  assert.throws(() => validateSurfaceSystem(planeSystem([{ id: 'a', x: 0, radiusMm: null, clearRadiusMm: 0, nAfter: 1.5 }])), /clear radius/);
});

test('geometric spot calculation returns deterministic ray intercepts and RMS radius', () => {
  const surfaces = [{ id: 'plane-window', x: 0, radiusMm: null, clearRadiusMm: 8, nAfter: 1.5 }, { id: 'exit', x: 8, radiusMm: null, clearRadiusMm: 12, nAfter: 1 }];
  const result = analyseGeometricSpot({ surfaces, object: { x: -100, y: 0, z: 0 }, sensorPlaneX: 20, rings: 2, spokes: 8 });
  assert.equal(result.transmittedRayCount, 17);
  assert.ok(result.rmsRadiusMm > 0);
  assert.ok(result.centroidMm);
});

test('chromatic spot calculation evaluates supported wavelengths independently', () => {
  const surfaceSystem = planeSystem([
    { id: 'glass-front', x: 0, radiusMm: 100, clearRadiusMm: 12, nAfter: 1.5, materialId: 'N-BK7' },
    { id: 'glass-back', x: 8, radiusMm: -100, clearRadiusMm: 12, nAfter: 1, materialId: 'custom' },
  ]);
  const atGreen = surfaceSystemAtWavelength(surfaceSystem, 587.6);
  assert.ok(Math.abs(atGreen.surfaces[0].nAfter - 1.5167984) < 1e-6);
  const result = analyseChromaticSpots({ surfaceSystem, object: { x: -150, y: 0, z: 0 }, sensorPlaneX: 75, wavelengthsNm: [486.1, 587.6, 656.3], rings: 2, spokes: 8 });
  assert.equal(result.results.length, 3);
  assert.ok(result.results.every(item => item.spot.rayCount === 17));
});

test('chromatic best-focus scan returns the sampled minimum and focus spread with explicit bounds', async () => {
  const { analyseChromaticFocus } = await import('../../src/optics/SurfaceRayTracer.js');
  const surfaceSystem = planeSystem([
    { id: 'front', x: 0, radiusMm: 60, clearRadiusMm: 12, nAfter: 1.5, materialId: 'N-BK7' },
    { id: 'back', x: 10, radiusMm: -60, clearRadiusMm: 16, nAfter: 1, materialId: 'custom' },
  ]);
  const sensorPlanesMm = Array.from({ length: 12 }, (_, i) => 45 + i * 4);
  const result = analyseChromaticFocus({ surfaceSystem, object: { x: -250, y: 0, z: 0 }, sensorPlanesMm, rings: 2, spokes: 8 });
  assert.equal(result.results.length, 3);
  assert.ok(result.results.every(item => item.best && sensorPlanesMm.includes(item.best.sensorPlaneX)));
  assert.ok(result.longitudinalFocusSpreadMm >= 0);
  assert.ok(result.limitations.some(item => /discrete sensor-plane samples/.test(item)));
});
