import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, SECTION_BY_ID } from '../../src/content/sections.js';
import { DEFAULT_STATE } from '../../src/core/StateManager.js';

test('all original learning sections remain and new lens/surface engineering labs are available', () => {
  const original = ['overview', 'explorer', 'anatomy', 'rays', 'aperture', 'focus', 'zoom', 'dof', 'bokeh', 'photo', 'sensor', 'stabilization', 'aberrations', 'experiments', 'about'];
  for (const id of original) assert.ok(SECTION_BY_ID[id], `Missing original section: ${id}`);
  assert.ok(SECTION_BY_ID['lens-designer']);
  assert.ok(SECTION_BY_ID['surface-optics']);
  assert.equal(SECTIONS.length, 17);
  assert.equal(DEFAULT_STATE.section, 'overview');
});

test('new engineering labs are lazy-loadable view keys and preserve scientific caveats', () => {
  assert.equal(SECTION_BY_ID['lens-designer'].lab, 'lensDesigner');
  assert.equal(SECTION_BY_ID['surface-optics'].lab, 'surfaceOptics');
  assert.match(SECTION_BY_ID['surface-optics'].info, /geometric/i);
  assert.match(SECTION_BY_ID['surface-optics'].info, /diffraction/i);
});
