#!/usr/bin/env node
// Optional user-run loopback AI proxy. It has a closed provider allow-list,
// fixed upstream routes and no shared OPTIX credentials or arbitrary URL proxy.
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const DEFAULT_PORT = 4179;
const HOST = '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_CONCURRENT = 3;
const TIMEOUT_MS = 90_000;

function safeLoopbackBaseUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError(`${label} must be a valid URL.`); }
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    || url.username || url.password || url.search || url.hash) {
    throw new TypeError(`${label} must be an HTTP loopback URL without credentials, query or fragment.`);
  }
  const path = url.pathname.replace(/\/+$/, '');
  if (path.split('/').some(part => part === '..')) throw new TypeError(`${label} contains an invalid path.`);
  return `${url.origin}${path}`;
}

function sendJson(res, status, body, headers = {}) {
  if (res.destroyed || res.writableEnded) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(payload);
}

function sanitiseProviderMessage(message, secret = '') {
  let value = String(message ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 300);
  if (secret) value = value.split(secret).join('[redacted]');
  return value.replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(/([?&](?:api[_-]?key|token|secret)=)[^&\s]+/gi, '$1[redacted]');
}

function makeProviderTable(env) {
  return Object.freeze({
    groq: Object.freeze({
      kind: 'openai', base: 'https://api.groq.com/openai/v1', key: env.OPTIX_GROQ_API_KEY || '',
    }),
    openrouter: Object.freeze({
      kind: 'openai', base: 'https://openrouter.ai/api/v1', key: env.OPTIX_OPENROUTER_API_KEY || '',
    }),
    ollama: Object.freeze({
      kind: 'ollama', base: safeLoopbackBaseUrl(env.OPTIX_OLLAMA_BASE_URL || 'http://127.0.0.1:11434', 'OPTIX_OLLAMA_BASE_URL'), key: '',
    }),
    lmstudio: Object.freeze({
      kind: 'openai-local', base: safeLoopbackBaseUrl(env.OPTIX_LMSTUDIO_BASE_URL || 'http://127.0.0.1:1234/v1', 'OPTIX_LMSTUDIO_BASE_URL'), key: '',
    }),
  });
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Request body exceeds 64 KB.'), { statusCode: 413 });
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { statusCode: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Request body must be a JSON object.'), { statusCode: 400 });
  if (typeof body.model !== 'string' || !body.model.trim() || body.model.length > 256) throw Object.assign(new Error('A valid model ID is required.'), { statusCode: 400 });
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > 40) throw Object.assign(new Error('Messages must contain 1–40 entries.'), { statusCode: 400 });
  for (const message of body.messages) {
    if (!message || !['system', 'user', 'assistant'].includes(message.role) || typeof message.content !== 'string' || message.content.length > 16_000) {
      throw Object.assign(new Error('A message has an unsupported role or invalid content.'), { statusCode: 400 });
    }
  }
  return { model: body.model.trim(), messages: body.messages, stream: body.stream !== false };
}

/** Create an isolated, testable local proxy server. Production binds only to 127.0.0.1. */
export function createOptixProxyServer({
  port = DEFAULT_PORT,
  env = process.env,
  fetchImpl = globalThis.fetch,
  logger = console,
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('Proxy port must be an integer from 0 to 65535.');
  if (typeof fetchImpl !== 'function') throw new TypeError('A Fetch API implementation is required.');
  const allowedOrigins = new Set(String(env.OPTIX_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',').map(value => value.trim()).filter(Boolean));
  if (!allowedOrigins.size) throw new TypeError('At least one exact OPTIX_ALLOWED_ORIGINS value is required.');
  const providers = makeProviderTable(env);
  let activeRequests = 0;

  function corsHeaders(origin) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Max-Age': '300',
    };
  }

  async function handler(req, res) {
    const origin = req.headers.origin;
    if (typeof origin !== 'string' || !allowedOrigins.has(origin)) {
      return sendJson(res, 403, { error: 'Origin is not allowed. Add this exact origin to OPTIX_ALLOWED_ORIGINS.' });
    }
    const cors = corsHeaders(origin);
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }

    const portNow = server.address()?.port || port;
    const host = String(req.headers.host || '').toLowerCase();
    if (!['127.0.0.1', `127.0.0.1:${portNow}`, 'localhost', `localhost:${portNow}`, '[::1]', `[::1]:${portNow}`].includes(host)) {
      return sendJson(res, 403, { error: 'Unexpected Host header.' }, cors);
    }

    let route;
    try { route = new URL(req.url, `http://${HOST}:${portNow}`); }
    catch { return sendJson(res, 400, { error: 'Malformed request URL.' }, cors); }
    if (route.search || route.hash) return sendJson(res, 400, { error: 'Query strings and fragments are not accepted.' }, cors);
    const match = /^\/api\/ai\/(groq|openrouter|ollama|lmstudio)\/(models|chat\/completions)$/.exec(route.pathname);
    if (!match) return sendJson(res, 404, { error: 'Route not found.' }, cors);
    const [, providerId, operation] = match;
    const provider = providers[providerId];
    const isModels = operation === 'models';

    if ((isModels && req.method !== 'GET') || (!isModels && req.method !== 'POST')) {
      return sendJson(res, 405, { error: 'Method not allowed.' }, { ...cors, Allow: isModels ? 'GET, OPTIONS' : 'POST, OPTIONS' });
    }
    if (provider.kind === 'openai' && !provider.key) {
      return sendJson(res, 503, { error: `Set OPTIX_${providerId.toUpperCase()}_API_KEY in the local process environment.` }, cors);
    }
    if (activeRequests >= MAX_CONCURRENT) return sendJson(res, 429, { error: 'The local proxy is at its concurrency limit. Retry after a current request finishes.' }, cors);

    // Reserve a slot before reading a body, so concurrent uploads are bounded too.
    activeRequests++;
    let timeout;
    const controller = new AbortController();
    const cancelOnDisconnect = () => { if (!res.writableEnded) controller.abort(new Error('Client disconnected.')); };
    req.once('aborted', cancelOnDisconnect);
    res.once('close', cancelOnDisconnect);
    try {
      let payload;
      if (!isModels) {
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        if (!contentType.startsWith('application/json')) return sendJson(res, 415, { error: 'Content-Type must be application/json.' }, cors);
        try { payload = await readJsonBody(req); }
        catch (error) { return sendJson(res, error.statusCode || 400, { error: error.message }, cors); }
      }

      timeout = setTimeout(() => controller.abort(new Error('Provider request timed out.')), TIMEOUT_MS);
      let upstreamUrl;
      let upstreamBody;
      let upstreamMethod = 'GET';
      if (provider.kind === 'ollama') {
        upstreamUrl = isModels ? `${provider.base}/api/tags` : `${provider.base}/api/chat`;
        if (!isModels) {
          upstreamMethod = 'POST';
          // Request a bounded complete response; LocalProxyAdapter renders the returned content as text.
          upstreamBody = JSON.stringify({ model: payload.model, messages: payload.messages, stream: false });
        }
      } else {
        upstreamUrl = isModels
          ? (provider.kind === 'openai' && providerId === 'openrouter' ? `${provider.base}/models?output_modalities=text` : `${provider.base}/models`)
          : `${provider.base}/chat/completions`;
        if (!isModels) {
          upstreamMethod = 'POST';
          upstreamBody = JSON.stringify({ model: payload.model, messages: payload.messages, stream: payload.stream });
        }
      }
      const headers = {
        Accept: isModels ? 'application/json' : 'text/event-stream, application/json',
        ...(provider.key ? { Authorization: `Bearer ${provider.key}` } : {}),
        ...(upstreamBody ? { 'Content-Type': 'application/json' } : {}),
        ...(providerId === 'openrouter' ? { 'X-Title': 'OPTIX LAB (local BYOK proxy)' } : {}),
      };
      const upstream = await fetchImpl(upstreamUrl, {
        method: upstreamMethod,
        headers,
        ...(upstreamBody ? { body: upstreamBody } : {}),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        let message = '';
        try {
          const body = await upstream.json();
          message = typeof body?.error?.message === 'string' ? body.error.message : typeof body?.error === 'string' ? body.error : '';
        } catch { /* never echo arbitrary upstream HTML */ }
        return sendJson(res, upstream.status, {
          error: sanitiseProviderMessage(message, provider.key) || `Provider returned HTTP ${upstream.status}.`,
          retryAfter: upstream.headers.get('Retry-After') || null,
        }, cors);
      }

      if (provider.kind === 'ollama' && isModels) {
        let body;
        try { body = await upstream.json(); } catch { return sendJson(res, 502, { error: 'Ollama returned invalid model JSON.' }, cors); }
        const models = Array.isArray(body?.models) ? body.models.filter(item => typeof item?.name === 'string').map(item => ({ id: item.name, name: item.name })) : [];
        return sendJson(res, 200, { data: models }, cors);
      }
      if (provider.kind === 'ollama' && !isModels) {
        let body;
        try { body = await upstream.json(); } catch { return sendJson(res, 502, { error: 'Ollama returned invalid chat JSON.' }, cors); }
        if (typeof body?.message?.content !== 'string') return sendJson(res, 502, { error: 'Ollama response did not contain message text.' }, cors);
        return sendJson(res, 200, { message: { content: body.message.content } }, cors);
      }

      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.includes('text/event-stream') && !contentType.includes('application/json')) {
        return sendJson(res, 502, { error: 'Provider returned an unsupported response content type.' }, cors);
      }
      if (!upstream.body) return sendJson(res, 502, { error: 'Provider returned an empty response stream.' }, cors);
      res.writeHead(200, {
        ...cors,
        'Content-Type': contentType.includes('text/event-stream') ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Accel-Buffering': 'no',
      });
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done || controller.signal.aborted || res.destroyed) break;
          if (!res.write(Buffer.from(value))) await new Promise(resolve => res.once('drain', resolve));
        }
        if (!res.destroyed && !res.writableEnded) res.end();
      } finally {
        if (controller.signal.aborted) await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    } catch (error) {
      if (!res.headersSent) sendJson(res, error?.name === 'AbortError' ? 504 : 502, {
        error: error?.name === 'AbortError' ? 'Provider request timed out or was cancelled.' : 'The configured AI provider could not be reached.',
      }, cors);
      else if (!res.destroyed && !res.writableEnded) res.end();
    } finally {
      clearTimeout(timeout);
      req.removeListener('aborted', cancelOnDisconnect);
      res.removeListener('close', cancelOnDisconnect);
      activeRequests--;
    }
  }

  const server = http.createServer((req, res) => { void handler(req, res); });
  server.requestTimeout = TIMEOUT_MS + 5_000;
  server.headersTimeout = 10_000;
  server.maxRequestsPerSocket = 50;
  server.on('clientError', (_error, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); });
  server.optixMeta = { allowedOrigins: [...allowedOrigins], configuredProviders: Object.entries(providers).filter(([, value]) => value.kind !== 'openai' || value.key).map(([key]) => key) };
  return server;
}

function start() {
  const port = Number(process.env.OPTIX_PROXY_PORT || DEFAULT_PORT);
  const server = createOptixProxyServer({ port });
  server.listen(port, HOST, () => {
    loggerLog(server);
  });
  function loggerLog(instance) {
    console.log(`OPTIX local AI proxy listening on http://${HOST}:${instance.address().port}`);
    console.log(`Allowed page origins: ${instance.optixMeta.allowedOrigins.join(', ')}`);
    console.log(`Configured providers: ${instance.optixMeta.configuredProviders.join(', ') || 'none (set keys in this shell environment)'}`);
  }
  const shutdown = () => server.close(() => process.exit(0));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) start();
