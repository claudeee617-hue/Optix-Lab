import { consumeSSE } from '../streaming/SSEParser.js';
import { redactSensitiveText } from '../privacy/AIPrivacy.js';
import { AIProviderAdapter } from './AIProviderAdapter.js';

export const PROVIDERS = Object.freeze({
  groq: Object.freeze({ id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', modelsUrl: 'https://api.groq.com/openai/v1/models' }),
  openrouter: Object.freeze({ id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', modelsUrl: 'https://openrouter.ai/api/v1/models?output_modalities=text' }),
  ollama: Object.freeze({ id: 'ollama', label: 'Ollama (local)', local: true }),
  lmstudio: Object.freeze({ id: 'lmstudio', label: 'LM Studio (local)', local: true }),
});

function normaliseError(status, body, retryAfter, secret = '') {
  const providerMessage = body?.error?.message || body?.message || '';
  const suffix = providerMessage ? ` Provider message: ${redactSensitiveText(providerMessage, secret).slice(0, 240)}` : '';
  if (status === 400) return new Error(`Invalid request or unsupported model/options (HTTP 400).${suffix}`);
  if (status === 401 || status === 403) return new Error(`Authentication or permission failed (HTTP ${status}). Check the key and provider permissions; the key is never displayed.${suffix}`);
  if (status === 402) return new Error(`The provider account may require credits or billing (HTTP 402).${suffix}`);
  if (status === 404) return new Error(`The model or endpoint was not found (HTTP 404). Refresh the model list or enter a valid model ID.${suffix}`);
  if (status === 408) return new Error(`The provider timed out (HTTP 408).${suffix}`);
  if (status === 429) return new Error(`Rate limit reached (HTTP 429)${retryAfter ? `; retry after ${retryAfter}` : ''}.${suffix}`);
  if (status >= 500) return new Error(`The AI provider is temporarily unavailable (HTTP ${status}).${suffix}`);
  return new Error(`AI provider request failed (HTTP ${status}).${suffix}`);
}

async function readError(response, secret = '') {
  let body = null;
  try { body = await response.json(); } catch { /* provider may return text/html */ }
  return normaliseError(response.status, body, response.headers?.get?.('Retry-After'), secret);
}

export class OpenAICompatibleAdapter extends AIProviderAdapter {
  constructor(providerId, fetchFn = globalThis.fetch) {
    if (!PROVIDERS[providerId]) throw new RangeError(`Unsupported AI provider: ${providerId}`);
    if (typeof fetchFn !== 'function') throw new TypeError('Fetch is not available in this browser.');
    const provider = PROVIDERS[providerId];
    super({ id: provider.id, label: provider.label, capabilities: { streaming: true, local: false } });
    this.provider = provider;
    if (this.provider.local) throw new RangeError(`${this.provider.label} must use the user-run local proxy.`);
    this.fetch = fetchFn;
  }

  _validateKey(apiKey) {
    if (typeof apiKey !== 'string' || !apiKey.trim() || apiKey.length > 4096 || /[\r\n]/.test(apiKey)) {
      throw new TypeError('Enter a valid provider API key.');
    }
  }

  async listModels({ apiKey, signal }) {
    this._validateKey(apiKey);
    let response;
    try {
      response = await this.fetch(this.provider.modelsUrl, {
        method: 'GET', headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }, signal,
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      throw new Error('Could not reach the provider. Browser CORS/network restrictions may apply; use the documented local-proxy option for a trusted local setup.');
    }
    if (!response.ok) throw await readError(response, apiKey);
    const payload = await response.json();
    const entries = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
    const models = entries.map(item => ({
      id: typeof item?.id === 'string' ? item.id : typeof item?.name === 'string' ? item.name : '',
      label: typeof item?.name === 'string' ? item.name : typeof item?.id === 'string' ? item.id : '',
    })).filter(item => item.id).sort((a, b) => a.id.localeCompare(b.id));
    if (!models.length) throw new Error('The provider returned no selectable chat models. You can enter a model ID manually.');
    return models;
  }

  async testConnection({ apiKey, signal }) {
    const models = await this.listModels({ apiKey, signal });
    return { ok: true, modelCount: models.length, models };
  }

  async chat({ apiKey, model, messages, signal, onDelta = () => {} }) {
    this._validateKey(apiKey);
    if (typeof model !== 'string' || !model.trim() || model.length > 256) throw new TypeError('Enter a model ID.');
    if (!Array.isArray(messages) || !messages.length || messages.length > 40) throw new TypeError('The conversation is empty or exceeds the message limit.');
    let response;
    try {
      response = await this.fetch(`${this.provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ model: model.trim(), messages, stream: true }),
        signal,
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      throw new Error('Could not reach the provider. Check connectivity and browser CORS support.');
    }
    if (!response.ok) throw await readError(response, apiKey);
    const contentType = response.headers?.get?.('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      // Some compatible endpoints ignore stream=true. Parse a normal completion safely.
      let payload;
      try { payload = await response.json(); } catch { throw new Error('The provider returned an unexpected response format.'); }
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') throw new Error('The provider response did not contain text.');
      onDelta(content);
      return content;
    }
    return consumeSSE(response.body, { onDelta, signal });
  }
}

export function createProviderAdapter(providerId, fetchFn) {
  return new OpenAICompatibleAdapter(providerId, fetchFn);
}
