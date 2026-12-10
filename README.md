# OPTIX LAB

**An interactive camera-optics laboratory and open learning toolkit.** Explore a 3D camera, lens anatomy, paraxial rays, aperture, focus, depth of field, bokeh, exposure, sensors, stabilization, educational aberrations, a first-order lens designer and a sequential surface-optics lab.

> OPTIX LAB is an educational engineering environment. Its first-order and surface models are not professional optical-design software and do not reproduce a commercial lens prescription.

## Project status

**Release status (11 December 2026):** OPTIX LAB is live at [https://claudeee617-hue.github.io/Optix-Lab/](https://claudeee617-hue.github.io/Optix-Lab/). The complete application was merged to `main` through [PR #1](https://github.com/claudeee617-hue/Optix-Lab/pull/1) at commit [`24ac4ab`](https://github.com/claudeee617-hue/Optix-Lab/commit/24ac4ab29082807f1071201e75bfeed0dbf5e0a8). GitHub Actions CI and the GitHub Pages deployment both passed. A logged-out desktop smoke test confirmed the `/Optix-Lab/` base path, working Three.js camera viewport, app shell, five navigation groups/17 visible items, and the AI Tutor panel opening without credentials. The browser session stopped before all navigation clicks, engineering-lab input changes, mobile widths, keyboard/accessibility and offline/PWA tests; those remain unverified. Live Groq/OpenRouter/Ollama/LM Studio connectivity is intentionally outside the launch checklist; these optional integrations remain implemented but unverified. The third-party asset inventory is documented: Three.js (MIT), the RoomEnvironment source attribution (Apache-2.0), and SCHOTT glass-data sources are recorded; no bundled third-party photos, font files or icon pack were found in the reviewed source bundle. OPTIX LAB is an educational engineering environment, not professional prescription-grade optical software.

## What is in the application

### Camera and photography learning

- Interactive Three.js camera with orbit, inspection, cutaway and exploded views.
- Lens anatomy and a five-group illustrative 24–70 mm zoom model.
- Thin-lens construction rays and ABCD paraxial ray-transfer calculations.
- Aperture, focus, zoom, depth-of-field and bokeh labs.
- Photo preview, exposure controls, sensor/Bayer sampling, simplified OIS and aberration demonstrations.
- Ten guided experiments and six photography challenges.

### Engineering additions

- **First-Order Lens Designer:** up to eight signed thin-lens elements, axial spacing, aperture clipping, paraxial matrices, conjugate calculations, ray-height tables, ray fan, JSON/CSV export and A/B configuration comparison.
- **Surface Optics:** sequential plane/spherical surfaces, vector Snell refraction, total-internal-reflection and aperture diagnostics, a sampled geometric spot metric and a multi-wavelength focus comparison.
- **Material dispersion:** sourced SCHOTT N-BK7 and N-SF5 Sellmeier coefficients within the documented shared wavelength range of 404.7–1970.1 nm. Sources and limitations are recorded in [`docs/physics-models.md`](docs/physics-models.md).
- **Reproducible experiments:** versioned, validated JSON import/export, settings-only share links, Markdown reports, unit-labelled CSV parameter exports and a calculated SVG ray diagram export. Provider keys, chats, identifiers and private notes are excluded.
- **Optional OPTIX AI Tutor:** direct browser BYOK for Groq/OpenRouter is available as an informed-risk path; a user-run loopback proxy is provided for Groq, OpenRouter, Ollama and LM Studio. Actual provider connectivity depends on user credentials, local services and provider CORS/network policy; it is not verified by the mock tests.
- **PWA shell:** an app-shell manifest and service worker are included. Three.js 0.160.0 and the required addons are vendored under `vendor/three/`, so the 3D engine is served from the same origin and can be cached with the application shell.

## Scientific boundaries

- Thin-lens and ABCD calculations are paraxial.
- The five-group 24–70 mm camera zoom is illustrative and is not a real manufacturer prescription.
- The First-Order Lens Designer is a thin-element paraxial calculator, not a thick-lens prescription design or optimizer.
- Surface Optics uses sequential geometric ray tracing through spherical/plane interfaces. Its sampled spot RMS and discrete focus sweep are not diffraction PSF or MTF.
- Coatings, polarisation, absorption, thermal effects, mechanical tolerances, aspheres, cemented elements, non-sequential stray light and a full commercial lens prescription are not modelled.
- Preview distortion, vignetting, flare and some aberration effects are educational visual approximations, not calibrated measurements.

See [`docs/physics-models.md`](docs/physics-models.md) for equations, units, material provenance and assumptions.

## Requirements

- Node.js 20.11 or newer for the included local scripts and optional proxy.
- A modern browser. WebGL 2 is recommended for the 3D camera scene.
- No third-party npm packages are currently required by the local build/test scripts.

## Run locally

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`.

## Validate and build

```bash
npm run check
npm run dev
npm run preview
```

`npm run check` runs syntax validation, a common provider-key pattern scan, all unit tests, runnable examples, a static build and built-artifact checks. The static output is written to `dist/`. The build preserves the vanilla-JavaScript ES-module architecture and uses relative application asset paths.

**Dependency/offline note:** Three.js is pinned at `0.160.0` and vendored locally with the upstream MIT license. No third-party npm packages are required by the local build/test scripts. Browser offline behaviour still requires real-device validation. Read [`docs/offline.md`](docs/offline.md).

## Experiment export and sharing

Use the top-bar actions:

- **JSON:** exports validated, versioned simulation parameters with units and model notes.
- **Import:** rejects unsupported schema/keys, invalid values and files over 100 KB before showing a confirmation step.
- **Share:** creates a bounded URL fragment containing only validated simulation settings; if the URL is too long, use JSON export.
- **Report:** downloads a Markdown experiment summary.
- **CSV:** downloads a metadata- and unit-labelled parameter table.

The First-Order Lens Designer also offers ray-table CSV and design JSON exports. Export formats do not contain API keys or AI chat history.

## Optional AI / BYOK

AI is optional; the camera and deterministic optics labs remain independent of it. The AI Tutor supports:

- Direct browser mode for Groq and OpenRouter, with an explicit warning: page JavaScript can inspect a key typed into the page. The key is held in memory only and is not stored by OPTIX LAB.
- User-run local proxy mode for Groq/OpenRouter keys kept in the proxy process environment, and for local Ollama/LM Studio endpoints. The proxy binds to `127.0.0.1`, validates exact origins, allows only fixed provider routes, restricts upstream loopback targets for local models and never acts as an arbitrary URL proxy.

See [`docs/ai-proxy.md`](docs/ai-proxy.md) and [`SECURITY.md`](SECURITY.md). Live provider API connectivity, browser CORS/PNA behaviour and local-model availability are unverified and intentionally outside this release checklist. Unit tests use mocked upstream responses and do not prove live API availability.

## Architecture and contributor docs

- [`docs/architecture.md`](docs/architecture.md) — architecture, boundaries and data flow.
- [`docs/physics-models.md`](docs/physics-models.md) — calculations, units and model limits.
- [`docs/api-reference.md`](docs/api-reference.md) — pure optics API surface (pre-release, unstable).
- [`docs/developer-examples.md`](docs/developer-examples.md) — runnable Node examples for thin-lens, first-order and surface optics calculations.
- [`docs/extension-contract.md`](docs/extension-contract.md) — reviewed local lab extension contract.
- [`docs/offline.md`](docs/offline.md) — app-shell cache behaviour and known limits.
- [`docs/RELEASE_SCOPE.md`](docs/RELEASE_SCOPE.md) — verified launch scope and remaining release gates.
- [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) — 126-task tracker with evidence and blockers.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — local workflow and physics contribution rules.
- [`SECURITY.md`](SECURITY.md) — vulnerability reporting and credential handling.

## License

The project-owned code and original assets are released under the MIT License; see [`LICENSE`](LICENSE). Third-party components retain their original licenses and attribution; see [`docs/THIRD_PARTY_NOTICES.md`](docs/THIRD_PARTY_NOTICES.md) and `vendor/three/LICENSE`.

## Links

- Repository: <https://github.com/claudeee617-hue/Optix-Lab>
- Issues: <https://github.com/claudeee617-hue/Optix-Lab/issues>
- Explore OPTIX LAB: <https://claudeee617-hue.github.io/Optix-Lab/>
