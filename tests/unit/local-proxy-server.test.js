import test from 'node:test';
import assert from 'node:assert/strict';
import { createOptixProxyServer } from '../../scripts/local-ai-proxy.mjs';

const ORIGIN = 'http://localhost:5173';

async function withServer(options, run) {
  const server = createOptixProxyServer({ port: 0, env: { OPTIX_ALLOWED_ORIGINS: ORIGIN, ...options.env }, fetchImpl: options.fetchImpl });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await run(base, server); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

function headers(extra = {}) { return { Origin: ORIGIN, ...extra }; }

test('local proxy allows only exact page origins and closed provider routes', async () => {
  let called = false;
  await withServer({ env: {}, fetchImpl: async () => { called = true; return new Response('{}'); } }, async base => {
    const rejected = await fetch(`${base}/api/ai/groq/models`, { headers: { Origin: 'https://attacker.example' } });
    assert.equal(rejected.status, 403);
    const unknown = await fetch(`${base}/api/ai/unknown/models`, { headers: headers() });
    assert.equal(unknown.status, 404);
    const query = await fetch(`${base}/api/ai/groq/models?target=https://attacker.example`, { headers: headers() });
    assert.equal(query.status, 400);
    assert.equal(called, false);
  });
});

test('local proxy keeps provider keys server-side and redacts provider error messages', async () => {
  const secret = 'local-proxy-key-should-never-leak';
  let outbound;
  await withServer({
    env: { OPTIX_GROQ_API_KEY: secret },
    fetchImpl: async (url, init) => {
      outbound = { url, headers: init.headers, body: init.body };
      return new Response(JSON.stringify({ error: { message: `bad key ${secret}; Authorization: Bearer ${secret}` } }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    },
  }, async base => {
    const response = await fetch(`${base}/api/ai/groq/chat/completions`, {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ model: 'test-model', messages: [{ role: 'user', content: 'Explain aperture.' }], stream: true }),
    });
    assert.equal(response.status, 401);
    assert.match(outbound.url, /^https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions$/);
    assert.equal(outbound.headers.Authorization, `Bearer ${secret}`);
    assert.doesNotMatch(outbound.body, new RegExp(secret));
    const text = await response.text();
    assert.doesNotMatch(text, new RegExp(secret));
    assert.match(text, /\[redacted\]/);
  });
});

test('Ollama is proxied only to a configured loopback service and exposes text model IDs', async () => {
  const seen = [];
  await withServer({
    env: { OPTIX_OLLAMA_BASE_URL: 'http://127.0.0.1:11434' },
    fetchImpl: async (url, init) => {
      seen.push({ url, init });
      if (url.endsWith('/api/tags')) return new Response(JSON.stringify({ models: [{ name: 'qwen:latest' }, { name: 'llama:latest' }] }), { headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ message: { content: 'Aperture controls the pupil diameter.' } }), { headers: { 'Content-Type': 'application/json' } });
    },
  }, async base => {
    const models = await fetch(`${base}/api/ai/ollama/models`, { headers: headers() });
    assert.deepEqual((await models.json()).data.map(item => item.id), ['qwen:latest', 'llama:latest']);
    const chat = await fetch(`${base}/api/ai/ollama/chat/completions`, {
      method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ model: 'qwen:latest', messages: [{ role: 'user', content: 'Explain aperture.' }], stream: true }),
    });
    assert.equal((await chat.json()).message.content, 'Aperture controls the pupil diameter.');
    assert.equal(seen[0].url, 'http://127.0.0.1:11434/api/tags');
    assert.equal(seen[1].url, 'http://127.0.0.1:11434/api/chat');
    assert.equal(JSON.parse(seen[1].init.body).stream, false);
    assert.equal(seen[1].init.headers.Authorization, undefined);
  });
});

test('proxy rejects local model endpoints that are not loopback HTTP', () => {
  assert.throws(() => createOptixProxyServer({ env: { OPTIX_ALLOWED_ORIGINS: ORIGIN, OPTIX_OLLAMA_BASE_URL: 'https://ollama.example' }, fetchImpl: async () => new Response('{}') }), /loopback URL/);
  assert.throws(() => createOptixProxyServer({ env: { OPTIX_ALLOWED_ORIGINS: ORIGIN, OPTIX_LMSTUDIO_BASE_URL: 'http://127.0.0.1:1234/v1?proxy=evil' }, fetchImpl: async () => new Response('{}') }), /loopback URL/);
});
