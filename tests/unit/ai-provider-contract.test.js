import test from 'node:test';
import assert from 'node:assert/strict';
import { AIProviderAdapter } from '../../src/ai/providers/AIProviderAdapter.js';
import { OpenAICompatibleAdapter } from '../../src/ai/providers/OpenAICompatibleAdapter.js';
import { LocalProxyAdapter } from '../../src/ai/providers/LocalProxyAdapter.js';

test('provider adapters share a stable ID/label/capability contract', () => {
  const direct = new OpenAICompatibleAdapter('groq', async () => { throw new Error('not called'); });
  const proxy = new LocalProxyAdapter('ollama', async () => { throw new Error('not called'); });
  assert.ok(direct instanceof AIProviderAdapter);
  assert.ok(proxy instanceof AIProviderAdapter);
  assert.equal(direct.id, 'groq');
  assert.equal(direct.label, 'Groq');
  assert.equal(direct.capabilities.streaming, true);
  assert.equal(proxy.id, 'ollama');
  assert.equal(proxy.capabilities.local, true);
  assert.equal(proxy.capabilities.streaming, false);
});

test('base adapter refuses incomplete implementations and malformed metadata', async () => {
  assert.throws(() => new AIProviderAdapter({ id: 'Bad ID', label: 'Test' }), /stable provider ID/);
  const base = new AIProviderAdapter({ id: 'example', label: 'Example' });
  await assert.rejects(base.listModels(), /must implement listModels/);
  await assert.rejects(base.testConnection(), /must implement testConnection/);
  await assert.rejects(base.chat(), /must implement chat/);
});
