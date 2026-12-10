# OPTIX LAB release scope

## Current local candidate

The candidate preserves the 15 baseline navigation sections, 10 guided experiments and 6 photography challenges. It adds two engineering sections: **First-Order Lens Designer** and **Surface Optics**. The complete application source, approved MIT license and vendored Three.js runtime/addons are on `feat/optix-foundation-upgrade` at `e7c3ff210309cc43164382c8bb3f6dc4f9e374f2`; remote CI passed on push and pull-request events and draft PR #1 is open. GitHub Pages is configured to use Actions, but no deployment has run and no live demo URL exists.

## Included in the current local candidate

- Existing camera explorer, anatomy, photography and learning features preserved.
- Pure optics regression suite, static Node build, dev/preview servers and CI workflow.
- JSON experiment import/export; safe bounded share links; Markdown reports; CSV state export; First-Order Lens Designer JSON/ray-table CSV.
- First-Order Lens Designer with up to eight thin lens elements, paraxial matrices, principal/marginal rays, aperture clipping, ray-height table and A/B comparison.
- Surface Optics with sequential spherical/plane interfaces, vector Snell refraction, TIR/clipping diagnostics, geometric spot analysis, sampled focus and documented SCHOTT dispersion coefficients.
- Optional AI Tutor with Groq/OpenRouter direct BYOK warning and a local proxy path for Groq, OpenRouter, Ollama and LM Studio.
- App-shell manifest/service worker, same-origin cache policy and offline limitations guide.
- Reviewed-local-module extension registry contract and preliminary pure-optics API docs.

## Launch-critical gates still open

1. Source push and remote CI are complete; PR #1 is ready for review. CodeRabbit declined due its 100-file limit; manual source review, browser QA and asset review remain before merging.
2. Complete a real browser visual/interaction audit for all sections and six requested widths (360, 390, 768, 1024, 1440, 1920 px), including keyboard, touch, reduced motion, WebGL fallback and offline cache replay.
3. The complete source push and remote CI have verified that vendored Three.js 0.160.0 and its required addons are preserved and copied into `dist/vendor/three/`. Browser loading under the `/Optix-Lab/` project subpath still needs a real browser check.
4. Owner approved the MIT License for project-owned code on 10 December 2026; retain separate upstream notices for Three.js and confirm any remaining third-party asset rights before public release.
5. Pages **Source = GitHub Actions** is configured. Deploy only after PR review, browser QA and permissions are satisfactory.
6. Manually validate provider connections/CORS and test with a user-owned restricted key or local model server. Mock tests are not live provider validation.
7. Capture real screenshots and a 30–60 second screen recording of the candidate, not mockups.
8. Complete release link, security, scientific-integrity and final go/no-go checks.

## Optional or beta-only

- Groq/OpenRouter direct browser BYOK: keys are page-JavaScript-visible. The safer documented route is the user-run local proxy; neither provider integration has been confirmed against a live account in this runtime.
- Ollama/LM Studio: adapter and proxy routes are mocked/unit tested; actual installed local services and browser CORS/PNA must be validated on the user's machine.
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
