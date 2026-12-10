import test from 'node:test';
import assert from 'node:assert/strict';
import { ExtensionRegistry } from '../../src/extensions/ExtensionRegistry.js';

const base = (overrides = {}) => ({
  id: 'sample-lab', title: 'Sample Lab', description: 'A reviewed local extension.', stateKeys: ['focalLength'],
  mount: (container, context) => ({ container, seen: context.getState().focalLength }),
  ...overrides,
});

test('registers and lists metadata without exposing executable functions', () => {
  const registry = new ExtensionRegistry();
  registry.register(base());
  const listed = registry.list();
  assert.deepEqual(listed, [{ id: 'sample-lab', title: 'Sample Lab', description: 'A reviewed local extension.', stateKeys: ['focalLength'] }]);
});

test('rejects malformed IDs, unknown state keys, duplicate keys and missing lifecycle hooks', () => {
  const registry = new ExtensionRegistry();
  assert.throws(() => registry.register(base({ id: '../remote' })), /Extension ID/);
  assert.throws(() => registry.register(base({ stateKeys: ['apiKey'] })), /known OPTIX LAB state keys/);
  assert.throws(() => registry.register(base({ stateKeys: ['focalLength', 'focalLength'] })), /duplicates/);
  assert.throws(() => registry.register(base({ mount: undefined })), /mount/);
  registry.register(base());
  assert.throws(() => registry.register(base()), /already registered/);
});

test('mounts with a read-only allow-listed state projection and updates with only declared keys', () => {
  const registry = new ExtensionRegistry();
  let received;
  registry.register(base({
    mount: (_container, context) => { received = context.getState(); return {}; },
    update: (_instance, state) => { received = state; },
  }));
  const container = {};
  registry.mount('sample-lab', container, { getState: () => ({ focalLength: 50, iso: 800, apiKey: 'never' }) });
  assert.deepEqual({ ...received }, { focalLength: 50 });
  assert.equal(registry.update('sample-lab', { state: { focalLength: 85, iso: 3200, apiKey: 'never' } }), true);
  assert.deepEqual({ ...received }, { focalLength: 85 });
  assert.throws(() => { received.focalLength = 24; }, TypeError);
});

test('unmount calls cleanup exactly once and unmountAll reports failures', () => {
  const registry = new ExtensionRegistry();
  let destroyed = 0;
  registry.register(base({ destroy: () => { destroyed++; } }));
  registry.mount('sample-lab', {});
  assert.equal(registry.unmount('sample-lab'), true);
  assert.equal(registry.unmount('sample-lab'), false);
  assert.equal(destroyed, 1);
  registry.register(base({ id: 'broken-lab', destroy: () => { throw new Error('cleanup'); } }));
  registry.mount('broken-lab', {});
  const failures = registry.unmountAll();
  assert.equal(failures.length, 1);
  assert.equal(failures[0].id, 'broken-lab');
});

test('does not load remote modules or accept asynchronous mounting', () => {
  const registry = new ExtensionRegistry();
  registry.register(base({ mount: () => Promise.resolve({}) }));
  assert.throws(() => registry.mount('sample-lab', {}), /synchronous/);
});
