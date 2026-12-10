# OPTIX AI provider capability matrix

This matrix describes the local source implementation, not guaranteed live availability. Real account credentials and browser/provider environments were not available for end-to-end validation.

| Provider | Adapter path | Model list | Chat | Stream | Key handling | Current evidence |
|---|---|---|---|---|---|---|
| Groq | OpenAI-compatible direct | `/models` | `/chat/completions` | SSE parser | In-memory browser key or user-run proxy env var | Mock fetch tests; live CORS/auth not verified |
| OpenRouter | OpenAI-compatible direct | `/models?output_modalities=text` | `/chat/completions` | SSE parser | In-memory browser key or user-run proxy env var | Mock fetch tests; live CORS/auth not verified |
| Ollama | Local proxy adapter | `/api/tags` → normalized IDs | `/api/chat` | Non-streaming local response | No API key sent by browser; upstream loopback only | Mock local server tests; installed service not verified |
| LM Studio | Local proxy adapter | `/v1/models` | `/v1/chat/completions` | Compatible response format | No API key sent by browser; upstream loopback only | Mock fetch tests; installed service not verified |
| Gemini | Not implemented | — | — | — | Security-gated future protocol adapter | Deferred |
| OpenAI | Not implemented | — | — | — | Prefer a user-run local proxy when added | Deferred |
| Anthropic | Not implemented | — | — | — | Protocol-specific adapter and key-safe route required | Deferred |
| Custom endpoint | Not implemented | — | — | — | URL/header allow-list and informed consent required | Deferred |

## Shared guarantees and limits

- AI remains optional and cannot replace or mutate deterministic optics calculations.
- Direct browser keys are visible to the page runtime and therefore are not described as fully secure.
- Local proxy secrets remain process environment variables; no persistent app-side key store is implemented.
- Model selection is explicit. There is no automatic switch from a free model to a paid one.
- Prompts can be sent to the selected external provider or local model server. Users are responsible for provider retention/billing terms.
- Mock adapter and proxy tests do not prove live provider CORS, quota, model ID or account billing behaviour.
