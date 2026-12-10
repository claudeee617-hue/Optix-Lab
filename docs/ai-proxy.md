# OPTIX LAB local AI proxy

The optional local proxy is the preferred route for users who do not want to type a long-lived provider key into browser JavaScript. The camera and optics labs work without AI or this proxy.

## Security model

- The server listens on `127.0.0.1` only; it is not exposed on a LAN interface.
- Groq and OpenRouter keys are read from the proxy process environment. The browser sends the prompt to the local proxy but does not send the provider key.
- Ollama and LM Studio requests are sent only to fixed, loopback-only endpoints selected by the local process configuration.
- The accepted page origin must be an exact entry in `OPTIX_ALLOWED_ORIGINS`; wildcard CORS is not used. Host validation mitigates DNS-rebinding tricks.
- Only these provider IDs and fixed paths are allowed: `groq`, `openrouter`, `ollama`, and `lmstudio`, each with model-list and chat-completion operations. No arbitrary URL fetch, custom upstream path, or general-purpose proxy is provided.
- Request bodies are capped at 64 KB, messages at 40 entries/16 KB each, concurrency at three requests and upstream timeout at 90 seconds.
- The server does not log prompts, keys, Authorization headers or provider response bodies. Errors are shortened and credentials are redacted.
- Browser-to-loopback Private Network Access/CORS policies vary. A hosted site must be explicitly allow-listed and may still be blocked by the browser/provider environment.
- Provider privacy, retention, billing and usage terms still apply to prompts forwarded to hosted providers.

A localhost service is not a perfect security boundary. Same-device malware, malicious browser extensions, XSS, or another local process could create risk. Use restricted/revocable keys, stop the proxy when finished and never port-forward its listener.

## Configure the proxy

Use Node.js 20.11 or newer. Set values in the current shell, not in application source or `.env.example`.

PowerShell example for Groq and OpenRouter:

```powershell
$env:OPTIX_ALLOWED_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
$env:OPTIX_GROQ_API_KEY = "<your-own-key>"
$env:OPTIX_OPENROUTER_API_KEY = "<your-own-key>" # optional
$env:OPTIX_PROXY_PORT = "4179" # optional; default 4179
npm run proxy
```

In another terminal, run `npm run dev`. In OPTIX AI Tutor select **Local proxy**, choose the configured provider and retrieve its model list. The UI uses `http://127.0.0.1:4179` by default.

### Ollama

Start Ollama on the same computer and make sure its local API is reachable at `http://127.0.0.1:11434` (default). Pull a model in Ollama first. The proxy uses `/api/tags` for model listing and `/api/chat` for non-streaming local chat. If using a custom loopback port/path, set `OPTIX_OLLAMA_BASE_URL`. Only `http:` loopback hosts without credentials, query or fragment are accepted.

### LM Studio

Start the LM Studio local server. The default endpoint is `http://127.0.0.1:1234/v1`. Load a model and start the server, then select **LM Studio (local)** in OPTIX AI Tutor. The proxy uses the OpenAI-compatible `/v1/models` and `/v1/chat/completions` endpoints. A custom local port/path can be set with `OPTIX_LMSTUDIO_BASE_URL`; it must still be an HTTP loopback URL.

### Hosted OPTIX static site

Add its exact HTTPS origin to `OPTIX_ALLOWED_ORIGINS` before starting the proxy. A browser may still block a public origin from reaching a local service because of CORS or Private Network Access. Do not weaken the allow-list to `*`. No OPTIX-hosted/shared paid proxy exists.

To stop the proxy, press `Ctrl+C` in its terminal.

## Endpoints

| Method | Path | Provider behaviour |
|---|---|---|
| GET | `/api/ai/groq/models` | Groq model catalogue |
| POST | `/api/ai/groq/chat/completions` | Groq chat completion/stream |
| GET | `/api/ai/openrouter/models` | OpenRouter model catalogue |
| POST | `/api/ai/openrouter/chat/completions` | OpenRouter chat completion/stream |
| GET | `/api/ai/ollama/models` | Ollama `/api/tags` adapter |
| POST | `/api/ai/ollama/chat/completions` | Ollama `/api/chat` adapter (non-streaming) |
| GET | `/api/ai/lmstudio/models` | LM Studio `/v1/models` |
| POST | `/api/ai/lmstudio/chat/completions` | LM Studio `/v1/chat/completions` |

No arbitrary provider, URL, HTTP method, upstream path or external local-model host is accepted.
