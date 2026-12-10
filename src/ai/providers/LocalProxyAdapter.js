// Calls only the user's own loopback proxy. No API key is accepted or transmitted from the browser.
import { consumeSSE } from '../streaming/SSEParser.js';
import { AIProviderAdapter } from './AIProviderAdapter.js';

const PROVIDERS = new Set(['groq', 'openrouter', 'ollama', 'lmstudio']);

export class LocalProxyAdapter extends AIProviderAdapter {
  constructor(providerId, fetchFn = globalThis.fetch, baseUrl = 'http://127.0.0.1:4179') {
    if (!PROVIDERS.has(providerId)) throw new RangeError(`Unsupported local proxy provider: ${providerId}`);
    if (typeof fetchFn !== 'function') throw new TypeError('Fetch is not available in this browser.');
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
      throw new TypeError('Local proxy must use HTTP on a loopback host.');
    }
    super({ id: providerId, label: providerId === 'lmstudio' ? 'LM Studio (local)' : providerId === 'ollama' ? 'Ollama (local)' : providerId === 'openrouter' ? 'OpenRouter (local proxy)' : 'Groq (local proxy)', capabilities: { streaming: providerId !== 'ollama', local: true } });
    this.providerId = providerId;
    this.fetch = fetchFn;
    this.baseUrl = parsed.origin;
  }

  async _request(path, options = {}) {
    try {
      const response = await this.fetch(`${this.baseUrl}/api/ai/${this.providerId}/${path}`, options);
      if (!response.ok) {
        let body = null;
        try { body = await response.json(); } catch { /* no body */ }
        const msg = typeof body?.error === 'string' ? body.error : 'The local proxy rejected the request.';
        throw new Error(`${msg} (HTTP ${response.status}).`);
      }
      return response;
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error instanceof TypeError) throw new Error('Local proxy is unavailable or blocked by browser CORS/private-network policy. Start it on this device and allow this OPTIX origin.');
      throw error;
    }
  }

  async listModels({ signal } = {}) {
    const response = await this._request('models', { method: 'GET', headers: { Accept: 'application/json' }, signal });
    const payload = await response.json();
    const entries = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
    const models = entries.map(item => {
      const id = String(item?.id ?? item?.name ?? '');
      return { id, label: String(item?.name ?? id) };
    }).filter(item => item.id).sort((a, b) => a.id.localeCompare(b.id));
    if (!models.length) throw new Error('No model IDs were returned by the local proxy provider.');
    return models;
  }

  async testConnection({ signal } = {}) {
    const models = await this.listModels({ signal });
    return { ok: true, modelCount: models.length, models };
  }

  async chat({ model, messages, signal, onDelta = () => {} }) {
    if (typeof model !== 'string' || !model.trim() || model.length > 256) throw new TypeError('Enter a model ID.');
    if (!Array.isArray(messages) || !messages.length || messages.length > 40) throw new TypeError('The conversation is empty or exceeds the message limit.');
    const response = await this._request('chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json' },
      body: JSON.stringify({ model: model.trim(), messages, stream: true }),
      signal,
    });
    const contentType = response.headers?.get?.('content-type') || '';
    if (this.providerId === 'ollama' || !contentType.includes('text/event-stream')) {
      const payload = await response.json();
      const content = this.providerId === 'ollama' ? payload?.message?.content : payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') throw new Error('The local proxy response did not contain text.');
      onDelta(content);
      return content;
    }
    return consumeSSE(response.body, { onDelta, signal });
  }
}

export function createLocalProxyAdapter(providerId, fetchFn, baseUrl) {
  return new LocalProxyAdapter(providerId, fetchFn, baseUrl);
}
