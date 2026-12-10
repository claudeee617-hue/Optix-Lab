# OPTIX LAB architecture

## Product architecture

OPTIX LAB remains a static-first browser application built with vanilla JavaScript ES modules, CSS and Three.js. The original app was not rewritten into React or a server-backed dashboard. Physics calculations remain separate from rendering.

```text
index.html → src/main.js → OptixApp (src/app.js)
                         ├─ StateManager + EventBus
                         ├─ AnimationManager
                         ├─ UI: Sidebar / Inspector / BottomBar / TopbarActions / OPTIX AI
                         ├─ Three.js: SceneManager → CameraController → CameraRig
                         ├─ Content: sections / components / experiments / challenges
                         ├─ Lazy-loaded labs: photo / rays / DoF / sensor / OIS / aperture
                         │                    / FirstOrderLensDesigner / SurfaceOptics
                         ├─ Pure optics: thin lens / ABCD / DoF / exposure / sensor
                         │               / aberrations / OIS / first-order design / surfaces
                         ├─ AI: context builder / provider adapters / SSE / privacy / local proxy
                         ├─ Export: JSON / CSV / Markdown / settings-only share URL
                         ├─ ExtensionRegistry: reviewed local modules only
                         └─ PWA: manifest + same-origin app-shell service worker
```

## Main responsibilities

- `src/main.js`: application entry and fatal-start fallback.
- `src/app.js`: wires state, actions, the Three.js scene, camera, labs, AI tutor and exports.
- `src/core/StateManager.js`: default simulation state, subscriptions and event bus.
- `src/core/AnimationManager.js`: shared tween/ticker system with pause, speed and reduced-motion support.
- `src/core/SceneManager.js`: Three.js renderer, scene, lights, camera controls, picking, resize and viewport capture.
- `src/camera/`: camera body, geometry, lens groups, materials and camera rig.
- `src/content/`: navigation, educational components, experiments and photography challenges.
- `src/labs/`: visual experiment views; lab views consume state and calculated values rather than owning core equations.
- `src/optics/`: deterministic optics mathematics; modules are independent of DOM and Three.js rendering.
- `src/ai/`: AI context projection, protocol adapters, streaming parser and privacy helpers. AI output is displayed as text and must not execute code or mutate app state.
- `scripts/local-ai-proxy.mjs`: optional user-run loopback service; fixed upstream routes only, no open proxy.
- `src/export/ExperimentSerializer.js`: versioned state allow-list, JSON/CSV/Markdown exports and bounded share fragments.
- `src/extensions/ExtensionRegistry.js`: extension contract for reviewed same-origin modules compiled into the app. It does not fetch or execute remote code.
- `sw.js`: same-origin app-shell cache, excluding credentials, provider API traffic and cross-origin modules.

## State and data flow

UI controls update `StateManager`. Subscribers update the camera rig, inspector, active lab and canvas views. Pure optics functions compute deterministic numerical results; Three.js and canvas modules visualize them.

The experiment importer parses the complete file, enforces a byte limit, schema version, field allow-list, type/range/enum constraints and only then returns a state patch. The caller shows a confirmation before applying it. Exports omit credentials, AI chats, browser identifiers and private notes.

The AI Tutor receives only a small explicit state projection when the user enables context. It cannot calculate physics more authoritatively than the deterministic engine, run code or directly update the application. Every displayed model response is inserted as text, not raw HTML.

## Local AI proxy boundary

The optional local service binds to `127.0.0.1`, checks exact allowed page origins and Host headers, restricts routes to four provider IDs and fixed HTTP paths, validates local model endpoints as loopback, limits request bodies/messages/concurrency/timeouts and redacts credentials from errors. It does not accept an arbitrary URL. See `docs/ai-proxy.md` for setup and residual risks.

## Build and deployment

The current build uses a dependency-free Node copy-build (`scripts/build.mjs`) and local development/preview server (`scripts/serve.mjs`). HTML uses relative paths for GitHub Pages subpath hosting. Three.js 0.160.0, OrbitControls and RoomEnvironment are vendored under `vendor/three/` and loaded through a same-origin import map. The build copies the vendored tree into `dist/vendor/three/` when present. Verify the integrated clean-checkout build and `/Optix-Lab/` path after the source handoff is pushed; offline replay still requires real-browser validation.

## Extension guidance

Extensions must be imported as reviewed, same-origin application modules at build time. Each definition supplies a stable ID, title, description, explicitly allow-listed state keys and synchronous `mount`, optional `update` and `destroy` lifecycle functions. No remote script URL or AI-generated executable code is accepted. The registry is a foundation contract; third-party package distribution and sandbox isolation are not implemented.

## Resource lifecycle

Views should dispose of event listeners, animation tickers, canvas observers and Three.js resources when deactivated or destroyed. Expensive geometry must not be rebuilt on every frame. Browser-level resource/memory profiling remains an outstanding QA item because the headless browser runtime was unstable during this implementation.
