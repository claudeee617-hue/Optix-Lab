# Security review — source-level pass

**Date:** 10 December 2026  
**Scope:** static source review and mocked/unit tests. No production traffic, third-party penetration test or live API-key run was performed.

## Controls implemented

- Experiment import has a 100 KB limit, strict schema version and field allow-list, enum/range/type validation and user confirmation before state changes.
- Share URL fragments are bounded and encode only the same validated state allow-list. JSON/CSV/Markdown exports omit API keys, AI history, browser IDs and private notes.
- Direct BYOK credentials are held in AI tutor instance memory; no localStorage/IndexedDB persistence path is used. UI displays a warning that browser JavaScript can inspect the key.
- Optional proxy accepts exact origins, binds to `127.0.0.1`, validates Host/URL/HTTP method, limits request sizes, message sizes, concurrency and timeout, and uses a fixed provider allow-list. Local Ollama/LM Studio endpoints must be loopback HTTP.
- Proxy and browser error paths redact Authorization/Bearer/key query values and do not log prompt bodies or credentials.
- AI response text is displayed using `textContent`; imported strings in the lens lab are escaped or inserted as text. Custom endpoints and remote plugin scripts are not enabled.
- Service worker ignores cross-origin, API, Authorization-bearing and no-store requests; no AI credentials/prompts should be cached.
- `.gitignore` excludes `.env`, `.env.*`, `node_modules`, build/test output and local-only files; `.env.example` contains placeholders only.

## Tests present

- Import allow-list/schema/range/oversize/secret exclusion tests.
- Adapter mock tests for model selection, non-stream/stream parsing, cancellation/error redaction.
- Local proxy route, origin, key isolation, fixed local endpoints and arbitrary URL rejection tests.
- Extension registry rejects remote code patterns indirectly by exposing no URL-loading API and only accepting synchronous in-process lifecycle functions.

## Residual risks / actions

1. Real browser XSS/CSP review is incomplete. Three.js is now same-origin and vendored; design and test a restrictive CSP against the complete production asset set rather than assuming source-only checks establish browser security.
2. Direct browser BYOK is inherently inspectable by page JavaScript. Recommend the local proxy and restricted/revocable keys.
3. Localhost proxy remains exposed to other local software/browser extensions and loopback-origin risks. It is not a hardened multi-user server.
4. Provider CORS/PNA and actual API auth/stream behaviour were not live-tested with real account keys.
5. The clean install's npm audit reported zero vulnerabilities for the lockfile package, and GitHub CI runs a lightweight common-key pattern scan. This is not a comprehensive software-composition or secret scanner; add a dedicated SCA/secret-scanning action before broad adoption. Three.js is vendored and retains its upstream MIT notice.
6. Production domain/origin allow-list, reverse-proxy policy and public deployment hardening are pending.
7. No penetration test or formal security certification has been completed.

## Result

This is a documented source-level security pass, not a certification. No secrets were added to the project files; re-scan the source and archive before each public push.
