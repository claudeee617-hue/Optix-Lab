# OPTIX LAB local validation report

**Run date:** 10 December 2026  
**Local runtime:** Windows handoff used Node.js 24 or newer (exact patch version not captured).  
**Scope:** local source validation, mocked unit tests, runnable examples, static build, artifact checks and the remote GitHub Actions CI results recorded below. This is not browser visual QA or a public deployment check.

## Clean install and automated results

The full source archive was extracted into a clean temporary working directory. `npm ci --ignore-scripts` completed successfully (one lockfile package audited; zero vulnerabilities reported). The subsequent `npm run check` completed successfully:

| Check | Result | Evidence |
|---|---|---|
| JavaScript syntax | PASS | local handoff `npm run lint`: 82 JavaScript modules parsed. |
| Common provider-key pattern scan | PASS | `npm run security:secrets`: no common provider-key patterns found in scanned project files. This is a lightweight pattern scan, not a comprehensive secret scanner. |
| Unit tests | PASS | `npm test`: 78 tests, 0 failures, 0 skipped, across 16 test files. |
| Runnable examples | PASS | `npm run examples:check`: thin-lens, First-Order Lens Design and Surface Refraction examples all ran successfully. |
| Static build | PASS | `npm run build`: generated `dist/`; no build-time npm dependencies. |
| Build artifact checks | PASS | `npm run check:build`: required app shell, manifest/icon, first-party local assets and ES-module imports resolve within `dist/`. |

The app import map points to same-origin `vendor/three/` paths. The release branch contains Three.js 0.160.0 runtime, OrbitControls and RoomEnvironment; the source archive excludes these vendor files and the Windows transfer script verified and preserved them. The completed remote CI run passed on a clean GitHub checkout, including static build and artifact checks.

## Example numeric output

- Thin-lens example: image distance `51.282 mm`, magnification `−0.02564`, three principal ray families.
- First-order design example: EFL `93.1765 mm`, one vignetted ray, B−A EFL delta `6.8868 mm`, 27 ray-height CSV rows.
- Surface Refraction example: N-BK7 refractive index `1.5167984` at `587.6 nm`; sequential trace completed.

## Development and static-preview HTTP smoke tests

The existing local smoke-test record covers eight requests across development and static-preview servers; all returned HTTP 200. This is an HTTP server check, not an interactive browser pass.

| Server | Request | HTTP |
|---|---|---:|
| Development (`127.0.0.1:5173`) | `/` | 200 |
| Development (`127.0.0.1:5173`) | `/src/main.js` | 200 |
| Development (`127.0.0.1:5173`) | `/src/ai/providers/AIProviderAdapter.js` | 200 |
| Static preview (`127.0.0.1:4173`) | `/` | 200 |
| Static preview (`127.0.0.1:4173`) | `/src/main.js` | 200 |
| Static preview (`127.0.0.1:4173`) | `/src/export/ExperimentSerializer.js` | 200 |
| Static preview (`127.0.0.1:4173`) | `/sw.js` | 200 |
| Static preview (`127.0.0.1:4173`) | `/public/icons/optix-mark.svg` | 200 |

## Browser visual / accessibility / E2E outcome

**NOT RUN — environment blocked.** Chromium is installed, but the current runtime rejects navigation to `localhost`, `127.0.0.1`, `file://` and external HTTPS with `ERR_BLOCKED_BY_ADMINISTRATOR`. Starting a blank Chromium context or running inline browser JavaScript does not load the application. No genuine app screenshot, responsive audit, interaction pass, E2E pass or demo recording is claimed.

The exact manual coverage list is `docs/audit/control-qa-matrix.csv`; all browser observations remain `NOT TESTED` pending a real browser. This includes all 17 navigation sections, control/keyboard coverage, viewport widths 360/390/768/1024/1440/1920, WebGL fallback, PWA install/offline replay, cross-browser behaviour, screen-reader checks and real performance.

## External / release checks not run

- GitHub Actions: `OPTIX LAB CI` passed on the completed source-push event and on the pull-request event for head commit `e7c3ff210309cc43164382c8bb3f6dc4f9e374f2`. The remote job completed successfully, including checkout, Node setup, clean install, full validation/build and static artifact upload.
- Pull request: draft [PR #1](https://github.com/claudeee617-hue/Optix-Lab/pull/1) is open from `feat/optix-foundation-upgrade` to `main`. `main` remains the README-only baseline pending review and merge.
- GitHub Pages: repository Settings was changed from “Deploy from a branch” to **GitHub Actions** on 11 December 2026 and the saved state was visually confirmed. No deployment or production URL exists yet; deployment waits for a successful main-branch Pages workflow.
- Real Groq/OpenRouter: no user-owned key was supplied; adapters were tested with mocked `fetch` responses only.
- Ollama/LM Studio: no local inference service was running; local proxy/adapters were tested against mocks.
- License: MIT was approved by the owner on 10 December 2026 and `LICENSE` is present locally and on the feature branch. Final source-by-source review of remaining third-party assets still needs owner attention.
- Public release/tag, screenshots/video, Typefully scheduling and LinkedIn publication: not performed.

## Reproduction commands

```bash
npm ci --ignore-scripts
npm run check
npm run dev
npm run preview
```

`npm run check` includes syntax validation, a common key-pattern scan, all unit tests, example execution, static build and built-artifact verification. It does not replace remote CI, browser QA or real provider connectivity checks.

## GitHub Actions workflow review — 10 December 2026

The CI and Pages workflow files have been updated to Node.js 24-compatible action releases: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5` and `actions/deploy-pages@v5`. GitHub retired the Node.js 20 runtime on hosted runners on 23 September 2026, so retaining older Node 20 action releases would introduce compatibility failures or forced-runtime warnings. The Pages artifact step explicitly includes hidden files to preserve `dist/.nojekyll`; GitHub's Pages artifact action v5 wraps the Node 24 `upload-artifact` v7 release. `configure-pages` keeps its default `enablement: false`; repository Pages activation was completed separately by saving the GitHub Actions source setting on 11 December 2026.

Both workflow files were parsed locally and statically inspected for action references, Node version, job-level permissions, deployment branch guard and hidden-file inclusion. GitHub Actions now confirms the CI workflow runs successfully for both branch-push and pull-request events. The GitHub Pages deployment workflow has not yet run because its deploy job is intentionally restricted to `main`; the source setting is now configured.
