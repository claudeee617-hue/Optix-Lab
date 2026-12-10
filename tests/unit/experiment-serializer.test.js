import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE } from '../../src/core/StateManager.js';
import { createExperimentConfig, parseExperimentConfig, stringifyExperimentConfig } from '../../src/export/ExperimentSerializer.js';

const fixedDate = new Date('2026-12-10T00:00:00.000Z');

test('experiment export is versioned, reproducible, unit-labelled and secret-free', () => {
  const json = stringifyExperimentConfig({ ...DEFAULT_STATE, section: 'dof', focalLength: 70 }, { now: fixedDate });
  const parsed = JSON.parse(json);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.sourceLab, 'dof');
  assert.equal(parsed.parameters.focalLength, 70);
  assert.equal(parsed.units.focalLength, 'mm');
  assert.equal(parsed.createdAt, fixedDate.toISOString());
  assert.equal('apiKey' in parsed, false);
  assert.equal('chatHistory' in parsed, false);
});

test('experiment import returns only valid allow-listed parameters', () => {
  const config = createExperimentConfig({ ...DEFAULT_STATE, focalLength: 70 }, { now: fixedDate });
  const patch = parseExperimentConfig(JSON.stringify(config));
  assert.equal(patch.focalLength, 70);
  assert.equal(patch.sensorFormat, 'FF');
  assert.equal(patch.section, undefined);
});

test('experiment import rejects unknown parameters and out-of-range values', () => {
  const base = createExperimentConfig(DEFAULT_STATE, { now: fixedDate });
  assert.throws(() => parseExperimentConfig(JSON.stringify({ ...base, parameters: { ...base.parameters, apiKey: 'secret' } })), /Unsupported parameter/);
  assert.throws(() => parseExperimentConfig(JSON.stringify({ ...base, parameters: { ...base.parameters, focalLength: 1000 } })), /between 24 and 70/);
});

test('experiment import rejects malformed, wrong-app, wrong-version and oversized files', () => {
  assert.throws(() => parseExperimentConfig('{bad'), /valid JSON/);
  const base = createExperimentConfig(DEFAULT_STATE, { now: fixedDate });
  assert.throws(() => parseExperimentConfig(JSON.stringify({ ...base, app: 'Other' })), /not an OPTIX LAB/);
  assert.throws(() => parseExperimentConfig(JSON.stringify({ ...base, schemaVersion: 99 })), /Unsupported schema/);
  assert.throws(() => parseExperimentConfig(' '.repeat(100_001)), /100 KB limit/);
});

test('share links encode only safe settings in a bounded URL fragment', async () => {
  const { createExperimentShareUrl, parseExperimentShareFragment } = await import('../../src/export/ExperimentSerializer.js');
  const state = { ...DEFAULT_STATE, section: 'dof', focalLength: 70, selectedComponent: 'private-component-should-not-export' };
  const url = createExperimentShareUrl(state, 'https://example.test/Optix-Lab/');
  assert.match(url, /^https:\/\/example\.test\/Optix-Lab\/#optix=/);
  assert.doesNotMatch(url, /private-component/);
  const restored = parseExperimentShareFragment(new URL(url).hash);
  assert.equal(restored.sourceLab, 'dof');
  assert.equal(restored.patch.focalLength, 70);
  assert.equal(restored.patch.selectedComponent, undefined);
  assert.equal(parseExperimentShareFragment('#ordinary-anchor'), null);
});

test('share fragment rejects malformed content and export report identifies model limitations', async () => {
  const { parseExperimentShareFragment, createExperimentReport } = await import('../../src/export/ExperimentSerializer.js');
  assert.throws(() => parseExperimentShareFragment('#optix=%%%'), /invalid characters/);
  const report = createExperimentReport({ ...DEFAULT_STATE, section: 'rays' });
  assert.match(report, /Experiment inputs/);
  assert.match(report, /millimetres/);
  assert.match(report, /not a prescription-grade optical-design solver/);
  assert.doesNotMatch(report, /apiKey|Authorization/i);
});


test('CSV export includes reproducible metadata, units and only allow-listed simulation fields', async () => {
  const { createExperimentCSV } = await import('../../src/export/ExperimentSerializer.js');
  const csv = createExperimentCSV({ ...DEFAULT_STATE, section: 'lens-designer', focalLength: 50 }, { now: fixedDate });
  assert.match(csv, /"experiment","schemaVersion","1"/);
  assert.match(csv, /"parameter","focalLength","50","mm"/);
  assert.match(csv, /"parameter","iso","100"/);
  assert.doesNotMatch(csv, /apiKey|Authorization|chatHistory/i);
});
