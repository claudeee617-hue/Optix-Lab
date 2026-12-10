# Offline and installable behaviour

OPTIX LAB includes a web app manifest and a same-origin app-shell service worker. After a successful online visit and cache fill, supported same-origin HTML, CSS, JavaScript modules, manifest and icon assets may be served from the app-shell cache. `CACHE_NAME` in `sw.js` is versioned; a new worker removes the prior version after activation.

## Available after an online cache fill

- Same-origin application shell and first-party JS/CSS modules covered by the worker's allow rules.
- Pure optics calculations and canvas-based labs when their modules have been cached.
- Existing local experiment progress/settings storage.

## Not guaranteed offline

- Three.js `0.160.0`, OrbitControls and RoomEnvironment are vendored under `vendor/three/` and referenced through a same-origin import map. They can be included in the application cache; offline replay still requires browser validation and a successful initial cache fill.
- Hosted Groq/OpenRouter/Gemini/OpenAI/Anthropic inference requires network access.
- Ollama/LM Studio inference requires a running local model service and local proxy; browser loopback/CORS/PNA policy must permit the request.
- PWA installation and offline replay behaviour are not considered verified until tested in a real browser after deployment.

The worker ignores cross-origin requests, non-GET methods, query/fragment URLs, requests carrying Authorization headers, API routes, and no-store responses. AI prompt bodies and credentials are not cached. The service worker must never cache provider chat completions or model-list results.

## Update strategy

Increment `CACHE_NAME` for cache-incompatible changes. The worker precaches the app shell, activates, and removes older app-shell cache versions. The registration uses a relative path so it remains under the GitHub Pages project subpath `/Optix-Lab/`. The build copies the vendored Three.js tree into `dist/vendor/three/` when it is present in the source checkout.

Before claiming PWA/offline support, test first install, update replacement, offline navigation to each essential lab, cache recovery and stale asset invalidation in current Chromium, Firefox and Safari/WebKit. Those browser checks remain outstanding in the current environment.
