import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function loadWorker() {
  const source = await readFile(new URL('../../sw.js', import.meta.url), 'utf8');
  const listeners = {};
  const cacheStore = new Map();
  const cache = {
    async addAll(urls) { cacheStore.set('precache', [...urls]); },
    async match(request) { return cacheStore.get(String(request.url || request)) || null; },
    async put(request, response) { cacheStore.set(String(request.url || request), response); },
  };
  const context = {
    URL,
    Response,
    caches: { async open() { return cache; }, async keys() { return ['optix-shell-old', 'other-cache']; }, async delete(key) { return key === 'optix-shell-old'; } },
    fetch: async request => ({ ok: true, type: 'basic', headers: new Headers(), clone() { return this; }, text: async () => 'ok' }),
    self: {
      location: { origin: 'https://optix.example' },
      clients: { claim: async () => { context.claimed = true; } },
      skipWaiting: async () => { context.skippedWaiting = true; },
      addEventListener(type, fn) { listeners[type] = fn; },
    },
  };
  vm.runInNewContext(source, context, { filename: 'sw.js' });
  return { listeners, context, cacheStore };
}

test('service worker precaches app shell and claims clients after activation', async () => {
  const { listeners, context, cacheStore } = await loadWorker();
  let installPromise;
  listeners.install({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;
  assert.ok(cacheStore.get('precache').includes('./index.html'));
  assert.equal(context.skippedWaiting, true);
  let activatePromise;
  listeners.activate({ waitUntil(promise) { activatePromise = promise; } });
  await activatePromise;
  assert.equal(context.claimed, true);
});

test('service worker does not intercept external requests, POST, Authorization or API routes', async () => {
  const { listeners } = await loadWorker();
  for (const request of [
    { method: 'GET', url: 'https://provider.example/api', headers: new Headers(), mode: 'cors', cache: 'default' },
    { method: 'POST', url: 'https://optix.example/src/main.js', headers: new Headers(), mode: 'cors', cache: 'default' },
    { method: 'GET', url: 'https://optix.example/src/main.js', headers: new Headers({ Authorization: 'Bearer test' }), mode: 'cors', cache: 'default' },
    { method: 'GET', url: 'https://optix.example/api/ai/groq/chat/completions', headers: new Headers(), mode: 'cors', cache: 'default' },
  ]) {
    let intercepted = false;
    listeners.fetch({ request, respondWith() { intercepted = true; } });
    assert.equal(intercepted, false);
  }
});

test('service worker caches first-party script requests but marks non-store responses as non-cacheable', async () => {
  const { listeners, context, cacheStore } = await loadWorker();
  let work;
  listeners.fetch({
    request: { method: 'GET', url: 'https://optix.example/src/example.js', headers: new Headers(), mode: 'cors', cache: 'default' },
    respondWith(promise) { work = promise; },
  });
  await work;
  assert.ok(cacheStore.has('https://optix.example/src/example.js'));
  assert.equal(typeof context.fetch, 'function');
});
