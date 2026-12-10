# OPTIX LAB release scope

## Current public candidate

The public application is live at https://claudeee617-hue.github.io/Optix-Lab/. The complete source was merged to `main` via PR #1; main-branch CI and the GitHub Pages deployment both passed. The candidate preserves the 15 baseline navigation sections, 10 guided experiments and 6 photography challenges. It adds two engineering sections: **First-Order Lens Designer** and **Surface Optics**. A logged-out desktop smoke test confirmed the base path, app shell, active 3D camera and 17 visible navigation items. A targeted logged-out browser check has verified one numeric edit/restore in each engineering lab; complete per-section interaction, 768/390px mobile resizing, accessibility and offline/PWA validation remain open.

## Included in the current public candidate

- Existing camera explorer, anatomy, photography and learning features preserved.
- Pure optics regression suite, static Node build, dev/preview servers and CI workflow.
- JSON experiment import/export; safe bounded share links; Markdown reports; CSV state export; First-Order Lens Designer JSON/ray-table CSV.
- First-Order Lens Designer with up to eight thin lens elements, paraxial matrices, principal/marginal rays, aperture clipping, ray-height table and A/B comparison.
- Surface Optics with sequential spherical/plane interfaces, vector Snell refraction, TIR/clipping diagnostics, geometric spot analysis, sampled focus and documented SCHOTT dispersion coefficients.
- Optional AI Tutor with Groq/OpenRouter direct BYOK warning and a local proxy path for Groq, OpenRouter, Ollama and LM Studio.
- App-shell manifest/service worker, same-origin cache policy and offline limitations guide.
- Reviewed-local-module extension registry contract and preliminary pure-optics API docs.

## Launch-critical gates still open

1. Source push, merge and remote CI are complete. CodeRabbit declined due its 100-file limit; initial desktop smoke passed, but full browser QA remains before declaring the product fully validated; the bundled asset/license inventory has now been reviewed and documented.
2. Complete a real browser visual/interaction audit for all sections and six requested widths (360, 390, 768, 1024, 1440, 1920 px), including keyboard, touch, reduced motion, WebGL fallback and offline cache replay.
3. The complete source push and remote CI have verified that vendored Three.js 0.160.0 and its required addons are preserved and copied into `dist/vendor/three/`. The logged-out smoke test confirmed the `/Optix-Lab/` base path and active Three.js rendering. Every remaining asset/route and responsive breakpoint still needs systematic validation.
4. Owner approved the MIT License for project-owned code on 10 December 2026. The third-party inventory review is recorded in `docs/THIRD_PARTY_NOTICES.md`: Three.js MIT, the Google model-viewer Apache-2.0 RoomEnvironment source provenance, and SCHOTT glass-data sources. No third-party photo/font/icon-pack files were found in the reviewed source bundle; retain notices and repeat the audit when adding assets.
5. Pages **Source = GitHub Actions** is configured and the public deployment is live. Verify the production page after any subsequent changes.
6. Complete final release hand-off checks: verify the public demo/repository/notes links, retain accurate limitations and attribution, and record the go/no-go decision. Live provider connection tests are explicitly outside this release checklist.
7. Prepare social launch media. Two branded promotional PNGs and a 15.2-second silent MP4 are prepared for manual upload; they are promotional artwork, not in-app screenshots or a screen recording.
8. Complete release link, security, scientific-integrity and final go/no-go checks.

## Optional or beta-only

- Groq/OpenRouter direct browser BYOK: keys are page-JavaScript-visible. The safer documented route is the user-run local proxy. Live provider connections are unverified and are not a release acceptance requirement.
- Ollama/LM Studio: adapter and proxy routes are implemented and mock/unit tested; live local-service connectivity is unverified and intentionally outside this release checklist.
- PWA shell is implemented but browser install and offline replay are not validated.
- The local extension registry is a reviewed-module contract, not a third-party marketplace or sandbox.

## Deferred after first public release

- Production-grade thick-lens optimization and commercial prescription solving.
- Diffraction PSF/MTF, field curvature and validated multi-field distortion analysis.
- A published, versioned npm SDK, full TypeScript declarations and stability guarantees.
- Isolated third-party plugin sandbox and public extension distribution.
- Standalone iframe embed product and complete generic SVG screenshot export.
- Full cross-browser performance/memory benchmark and continuous post-launch issue monitoring.

## Release guardrails

Do not claim professional optical-design capability, calibrated image quality, measured performance or live provider availability without matching evidence. No shared project-owned inference key is used. No repository release, Pages deployment, LinkedIn publication or Typefully schedule should be represented as complete until the authorized action succeeds. The public announcement requires the exact post/time approval described in the Master Build Brief.
