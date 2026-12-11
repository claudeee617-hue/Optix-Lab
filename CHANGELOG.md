# Changelog

All notable project changes are recorded here. The first public GitHub Pages deployment is live; full device/accessibility QA remains in progress; the bundled asset/license inventory has been reviewed and documented; live-provider tests are excluded from this release scope.

## Unreleased

### Changed
- Premium interface pass (`src/styles/premium.css`): graphite palette, one restrained accent with a thin "coating sheen" edge, flat controls without glow effects, and IBM Plex Sans / IBM Plex Mono vendored under `vendor/fonts/` (SIL OFL 1.1, notices in `docs/THIRD_PARTY_NOTICES.md`).
- Top bar: actions are grouped; share, report, CSV, JSON export/import and screenshot are in one Share/Export menu; the subtitle is no longer cut off. On narrow screens the actions move to their own row.
- Lens Designer and Surface Optics fill the whole stage, use text of 11 px or larger, and use sentence-case headings. Chart labels no longer overlap.
- The 3D part labels are hidden while a lab or guided experiment is open (they overlapped each other); the previous choice returns when leaving.
- Sidebar fits all sections without scrolling at 900 px height; bottom bar no longer overflows at 1440 px.
- Service worker cache name bumped to `optix-shell-v1.1.0` so returning visitors receive the new styles.

## 0.1.0 — initial public deployment (11 December 2026)

### Added
- Dependency-free Node.js development, preview and static-build scripts; clean-install, syntax, secret-pattern, unit-test, runnable-example and static-artifact checks.
- Deterministic regression coverage for thin-lens imaging, principal rays, ABCD matrices, depth of field, exposure, sensor/Bayer operations, zoom, OIS and educational aberration helpers.
- First-Order Lens Designer for signed thin-element trains, paraxial ray-height analysis, aperture clipping, presets, JSON/CSV/SVG export and A/B comparison.
- Sequential spherical/plane surface ray tracer with vector Snell refraction, total-internal-reflection, miss and aperture diagnostics, geometric spot metrics and discrete chromatic-focus comparisons.
- SCHOTT N-BK7 and N-SF5 Sellmeier examples with provenance and a restricted 404.7–1970.1 nm model window.
- Versioned, validated experiment JSON import/export, settings-only share fragments, Markdown reports and CSV parameter exports.
- Optional OPTIX AI Tutor, direct Groq/OpenRouter BYOK adapters, in-memory-only browser-key handling, SSE streaming/cancellation, model selection, error redaction and an optional origin-restricted loopback proxy for Groq/OpenRouter/Ollama/LM Studio.
- Reviewed local-module extension registry contract, preliminary pure-optics API reference and runnable Node examples.
- Manifest and same-origin app-shell service worker; Three.js 0.160.0 and required addons are vendored locally and referenced through a same-origin import map.
- Architecture, physics, AI/provider, offline, security, accessibility, extension, deployment, community-metadata, launch-scope and audit documentation.
- GitHub Actions CI and a Pages workflow whose deployment job is restricted to `main`; issue and pull-request templates.

### Validation snapshot
- 82 JavaScript modules pass syntax checks.
- 78 unit tests pass across 16 test files.
- All three runnable examples pass.
- Secret-pattern scan and static build artifact checks pass.
- The clean-checkout remote GitHub Actions CI and GitHub Pages deployment passed. A logged-out desktop smoke test confirmed the base path, app shell, Three.js camera canvas, five navigation groups with 17 visible items, and AI Tutor panel. Full interaction, mobile and accessibility QA plus asset provenance review are still open. Live-provider connectivity is intentionally outside this release scope.

### Known limitations
- Three.js 0.160.0 runtime, OrbitControls and RoomEnvironment are vendored under `vendor/three/`; the integrated clean-checkout build passed and the deployed browser rendered the 3D camera model.
- Browser cross-device, accessibility, visual, offline-install and E2E checks remain pending.
- Owner approved MIT for project-owned code on 10 December 2026; `LICENSE` is present. Third-party asset provenance review is documented in `docs/THIRD_PARTY_NOTICES.md`; any future asset additions need the same source/license review.
- Provider tests use mocked requests; direct browser BYOK and local-model connectivity remain unverified and are not a requirement for this release.
- The full source is merged to `main` by PR #1. GitHub Pages is live at https://claudeee617-hue.github.io/Optix-Lab/. No separate GitHub release tag, LinkedIn publication or Typefully schedule has been created.
