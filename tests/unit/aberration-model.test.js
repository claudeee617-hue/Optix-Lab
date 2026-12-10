import test from 'node:test';
import assert from 'node:assert/strict';
import {
  refractiveIndex, abbeNumber, traceSingletSnell, paraxialFocus,
  longitudinalSphericalAberration, chromaticFocalShift, distortionRadius,
  vignettingFactor,
} from '../../src/optics/AberrationModel.js';

test('SCHOTT glass Sellmeier models return expected visible d-line indices', () => {
  assert.ok(Math.abs(refractiveIndex(587.6, 'BK7') - 1.5167984) < 1e-6);
  assert.ok(Math.abs(refractiveIndex(587.6, 'SF5') - 1.6727030) < 1e-6);
});

test('Abbe numbers distinguish the lower-dispersion crown and higher-dispersion flint teaching glasses', () => {
  assert.ok(Math.abs(abbeNumber('BK7') - 64.2) < 0.2);
  assert.ok(Math.abs(abbeNumber('SF5') - 32.2) < 0.2);
  assert.ok(abbeNumber('BK7') > abbeNumber('SF5'));
});

test('exact Snell singlet axial trace remains on the axis and agrees with paraxial focus at small height', () => {
  const params = { R1: 60, R2: -60, t: 8, n: refractiveIndex(587.6), z0: 0 };
  const paraxial = paraxialFocus(params);
  const smallHeight = traceSingletSnell({ ...params, h: 0.001 });
  assert.ok(smallHeight);
  assert.ok(Number.isFinite(smallHeight.axisCrossing));
  assert.ok(Math.abs(smallHeight.axisCrossing - paraxial.focusX) < 1e-5);
});

test('longitudinal spherical aberration returns finite meridional-ray focus deltas', () => {
  const data = longitudinalSphericalAberration({ R1: 60, R2: -60, t: 8, n: refractiveIndex(587.6), hMax: 10, samples: 12 });
  assert.ok(data.length > 5);
  assert.ok(data.every(row => row.h > 0 && Number.isFinite(row.lsa) && Number.isFinite(row.crossing)));
});

test('chromatic focal shift is wavelength-dependent and uses F/d/C visible lines', () => {
  const shift = chromaticFocalShift({ R1: 60, R2: -60, glass: 'BK7' });
  assert.ok(shift.fF < shift.fC);
  assert.ok(Math.abs(shift.longitudinalCA) > 0);
});

test('radial distortion signs model barrel and pincushion directions', () => {
  const r = 0.8;
  assert.ok(distortionRadius(r, -0.1) < r);
  assert.ok(distortionRadius(r, 0.1) > r);
});

test('cos-fourth illumination is on-axis unity and drops toward the field edge', () => {
  const centre = vignettingFactor(0);
  const edge = vignettingFactor(0.5);
  assert.equal(centre, 1);
  assert.ok(edge > 0 && edge < centre);
});
