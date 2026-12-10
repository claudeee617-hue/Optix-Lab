import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenAICompatibleAdapter } from '../../src/ai/providers/OpenAICompatibleAdapter.js';
import { createLocalProxyAdapter } from '../../src/ai/providers/LocalProxyAdapter.js';
import { consumeSSE } from '../../src/ai/streaming/SSEParser.js';
import { buildOpticsContext, buildTutorMessages } from '../../src/ai/AIContextBuilder.js';
import { DEFAULT_STATE } from '../../src/core/StateManager.js';

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

test('Groq model discovery uses the user key only in the provider Authorization header', async () => {
  let request;
  const adapter = new OpenAICompatibleAdapter('groq', async (url, options) => {
    request = { url, options };
    return jsonResponse({ data: [{ id: 'model-b' }, { id: 'model-a' }] });
  });
  const models = await adapter.listModels({ apiKey: 'user-owned-test-key' });
  assert.match(request.url, /api\.groq\.com\/openai\/v1\/models/);
  assert.equal(request.options.headers.Authorization, 'Bearer user-owned-test-key');
  assert.deepEqual(models.map(item => item.id), ['model-a', 'model-b']);
});

test('OpenRouter uses only its documented chat-completions endpoint and streams text', async () => {
  let request;
  const body = new ReadableStream({ start(controller) {
    controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n'));
    controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"optics"}}]}\n\ndata: [DONE]\n\n'));
    controller.close();
  } });
  const adapter = new OpenAICompatibleAdapter('openrouter', async (url, options) => {
    request = { url, options };
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  });
  let streamed = '';
  const result = await adapter.chat({ apiKey: 'temporary-key', model: 'vendor/model-id', messages: [{ role: 'user', content: 'Explain rays' }], onDelta: chunk => { streamed += chunk; } });
  assert.match(request.url, /openrouter\.ai\/api\/v1\/chat\/completions$/);
  assert.equal(JSON.parse(request.options.body).stream, true);
  assert.equal(result, 'Hello optics');
  assert.equal(streamed, result);
});

test('HTTP 429 reports Retry-After without leaking the credential', async () => {
  const adapter = new OpenAICompatibleAdapter('groq', async () => jsonResponse({ error: { message: 'Rate limit reached' } }, 429, { 'Retry-After': '30' }));
  await assert.rejects(adapter.listModels({ apiKey: 'do-not-print-me' }), error => {
    assert.match(error.message, /429/);
    assert.match(error.message, /30/);
    assert.doesNotMatch(error.message, /do-not-print-me/);
    return true;
  });
});

test('SSE parser handles arbitrary chunk boundaries and provider error events', async () => {
  const text = 'data: {"choices":[{"delta":{"content":"Lens"}}]}\n\ndata: [DONE]\n\n';
  const bytes = new TextEncoder().encode(text);
  const stream = new ReadableStream({ start(controller) { controller.enqueue(bytes.slice(0, 8)); controller.enqueue(bytes.slice(8, 31)); controller.enqueue(bytes.slice(31)); controller.close(); } });
  assert.equal(await consumeSSE(stream), 'Lens');
  const errorStream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('data: {"error":{"message":"provider down"}}\n\n')); controller.close(); } });
  await assert.rejects(consumeSSE(errorStream), /provider down/);
});

test('AI context contains only selected simulation values and locally computed outputs', () => {
  const state = { ...DEFAULT_STATE, section: 'dof', focalLength: 50, fNumber: 2.8, focusDistance: 2500, sensorFormat: 'FF' };
  const context = buildOpticsContext(state);
  assert.equal(context.activeLab, 'dof');
  assert.equal(context.simulation.focalLengthMm, 50);
  assert.ok(context.calculated.hyperfocalMm > 0);
  assert.equal(JSON.stringify(context).includes('apiKey'), false);
  assert.equal(JSON.stringify(context).includes('conversation'), false);
});

test('tutor prompt includes context only when the user opts in', () => {
  const state = { ...DEFAULT_STATE, section: 'aperture' };
  const withContext = buildTutorMessages('What does f-number mean?', state, true);
  const withoutContext = buildTutorMessages('What does f-number mean?', state, false);
  assert.match(withContext[0].content, /Current OPTIX LAB state/);
  assert.doesNotMatch(withoutContext[0].content, /Current OPTIX LAB state/);
});


test('Ollama local models use native model discovery and return assistant text through the loopback adapter', async () => {
  const calls = [];
  const adapter = createLocalProxyAdapter('ollama', async (url, init = {}) => {
    calls.push({ url, init });
    if (String(url).endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'qwen:latest', name: 'qwen:latest' }] }), { headers: { 'Content-Type': 'application/json' } });
    return new Response(JSON.stringify({ message: { content: 'The aperture controls the light cone.' } }), { headers: { 'Content-Type': 'application/json' } });
  });
  const models = await adapter.testConnection();
  assert.equal(models.models[0].id, 'qwen:latest');
  const deltas = [];
  const answer = await adapter.chat({ model: 'qwen:latest', messages: [{ role: 'user', content: 'Explain aperture.' }], onDelta: value => deltas.push(value) });
  assert.equal(answer, 'The aperture controls the light cone.');
  assert.deepEqual(deltas, [answer]);
  assert.ok(String(calls[0].url).includes('/api/ai/ollama/models'));
  assert.ok(String(calls[1].url).includes('/api/ai/ollama/chat/completions'));
  assert.equal(calls[1].init.headers.Authorization, undefined);
});

test('LM Studio local proxy adapter uses OpenAI-compatible model and chat paths', async () => {
  const calls = [];
  const adapter = createLocalProxyAdapter('lmstudio', async (url, init = {}) => {
    calls.push({ url, init });
    if (String(url).endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'local-model' }] }), { headers: { 'Content-Type': 'application/json' } });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Local response.' } }] }), { headers: { 'Content-Type': 'application/json' } });
  });
  assert.equal((await adapter.listModels())[0].id, 'local-model');
  assert.equal(await adapter.chat({ model: 'local-model', messages: [{ role: 'user', content: 'hello' }] }), 'Local response.');
  assert.ok(String(calls[0].url).endsWith('/api/ai/lmstudio/models'));
  assert.ok(String(calls[1].url).endsWith('/api/ai/lmstudio/chat/completions'));
});
