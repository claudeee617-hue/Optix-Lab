import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalProxyAdapter } from '../../src/ai/providers/LocalProxyAdapter.js';
import { redactSensitiveText, buildProviderPrivacySummary } from '../../src/ai/privacy/AIPrivacy.js';

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

test('local proxy adapter uses only a loopback fixed endpoint and never adds an Authorization key', async () => {
  let seen;
  const adapter = new LocalProxyAdapter('groq', async (url, options) => { seen = { url, options }; return jsonResponse({ data: [{ id: 'model-1' }] }); });
  const result = await adapter.testConnection();
  assert.equal(result.models[0].id, 'model-1');
  assert.match(seen.url, /^http:\/\/127\.0\.0\.1:4179\/api\/ai\/groq\/models$/);
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.throws(() => new LocalProxyAdapter('groq', fetch, 'https://evil.example'), /loopback host/);
  assert.throws(() => new LocalProxyAdapter('custom', fetch), /Unsupported local proxy provider/);
});

test('local proxy chat streams and contains no browser-side credential field', async () => {
  let seen;
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n')); controller.close(); } });
  const adapter = new LocalProxyAdapter('openrouter', async (url, options) => { seen = { url, options }; return new Response(stream, { headers: { 'content-type': 'text/event-stream' } }); });
  const result = await adapter.chat({ model: 'model/test', messages: [{ role: 'user', content: 'Hi' }] });
  assert.equal(result, 'Hi');
  assert.match(seen.url, /openrouter\/chat\/completions$/);
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.equal(JSON.parse(seen.options.body).model, 'model/test');
});

test('credential redaction sanitises literal keys, bearer tokens and credential query params', () => {
  const input = 'Bad key sk-example123; Authorization: Bearer abcdef. URL ?api_key=hello';
  const safe = redactSensitiveText(input, 'sk-example123');
  assert.doesNotMatch(safe, /sk-example123|abcdef|hello/);
  assert.match(safe, /\[redacted\]/);
});

test('privacy summary distinguishes direct browser exposure from local proxy processing', () => {
  assert.match(buildProviderPrivacySummary({ provider: 'Groq', mode: 'direct' }), /browser directly/);
  assert.match(buildProviderPrivacySummary({ provider: 'Groq', mode: 'local-proxy' }), /loopback proxy/);
});
