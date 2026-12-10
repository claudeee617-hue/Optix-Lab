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

## Live deployment browser smoke test — 11 December 2026

The public site is live at https://claudeee617-hue.github.io/Optix-Lab/ after successful main-branch Pages workflow [48622164264](https://github.com/claudeee617-hue/Optix-Lab/actions/runs/48622164264). A logged-out desktop browser session confirmed the document title `Overview — OPTIX LAB`, `/Optix-Lab/` base path, ready/running status, Three.js viewport canvas rendering a detailed camera model, the full app shell (topbar, sidebar, viewport, inspector, bottom bar), five navigation groups with 17 visible items, and the AI Tutor panel opening without entering credentials.

**Partial pass only:** the browser session reached its step budget before clicking every nav item, testing numeric changes in Lens Designer and Surface Optics, changing viewport widths, checking keyboard/screen-reader behaviour, validating PWA offline replay or capturing a screenshot/video. These checks remain NOT TESTED in `docs/audit/control-qa-matrix.csv`. The tool did not report a visible fatal error or blank screen in the initial overview.

## Browser visual / accessibility / E2E outcome

A partial real-browser smoke check has passed as described above. Full visual, keyboard, touch/mobile, cross-browser, accessibility, E2E, offline-install and performance QA remain incomplete. Do not claim WCAG conformance or that all 45 control cases passed.

The manual coverage list is `docs/audit/control-qa-matrix.csv`; only the initial desktop overview/app-shell/base-path/3D-render checks are verified. All other browser observations remain NOT TESTED.

## External / release checks not run

- GitHub Actions: `OPTIX LAB CI` passed on the completed source-push event and on the pull-request event for head commit `e7c3ff210309cc43164382c8bb3f6dc4f9e374f2`. The remote job completed successfully, including checkout, Node setup, clean install, full validation/build and static artifact upload.
- Pull request: [PR #1](https://github.com/claudeee617-hue/Optix-Lab/pull/1) is open from `feat/optix-foundation-upgrade` to `main`. `main` remains the README-only baseline pending review and merge.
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

## Expanded logged-out browser QA — 10 December 2026

**Public URL:** https://claudeee617-hue.github.io/Optix-Lab/  
**Session:** Logged out; no API keys, no external LLM calls, no persistent changes, no publication.

- **Overview:** loaded at 1440px with the three-panel app shell, 3D camera viewport and readouts (50 mm focal length, f/2.8, 46.8° diagonal FOV, 2.50 m focus). No obvious overflow was seen in the inspected desktop frame.
- **Navigation:** all 17 sidebar items were present; each item could be identified as a button. Clicking Camera Explorer changed the active sidebar state, but its full destination view was not confirmed. The other destinations were not fully opened/inspected because DOM element staleness and the browser step budget limited the run.
- **Engineering labs:** Lens Designer and Surface Optics were not opened. No numeric inputs were changed; dependent readouts/ray updates remain unverified.
- **Responsive widths:** the 1440px desktop layout was visually observed only. 768px and 390px were not tested; no automated overflow scan was performed.
- **Topbar / bottom toolbar:** controls were enumerated and visible/clickable, but most action effects were not verified. The default 1× speed and Assembled mode were visible as active.
- **AI Tutor:** the pane opened and its consent/privacy controls were visible. No key was entered and no prompt was submitted.
- **Not tested:** keyboard/tab/Escape, screen reader, console, local/session storage, screenshot/export/import, service-worker/offline replay, PWA install and cross-browser behaviour.
- **Potential label typo:** the browser automation reported a possible “Abberation Lab” spelling. Source inspection of src/content/sections.js confirms the navigation label is “Aberration Lab”; no code typo was confirmed.

**Result:** partial logged-out smoke only. The site shell and 3D render are verified; per-view interactions, engineering inputs, mobile/responsive, accessibility and offline/E2E remain unverified. This run does not change the release decision to partial QA.

## Focused engineering-lab interaction retest — 10 December 2026

**Session:** logged out; no credentials, external AI providers, publication or persistent state changes. All altered inputs were restored before leaving Overview.

### First-Order Lens Designer

Only L1 focal length was changed from 90 mm to 95 mm, with a normal blur/Tab commit and no other input changes. The displayed metrics recalculated as follows:

| Metric | 90 mm | 95 mm | Restored 90 mm |
|---|---:|---:|---:|
| Effective focal length | 93.18 mm | 96.31 mm | 93.18 mm |
| Back focal distance | 48.99 mm | 54.24 mm | 48.99 mm |
| Front focal distance | 55.69 mm | 57.57 mm | 55.69 mm |
| Image distance | 71.01 mm | 77.88 mm | 71.01 mm |
| Magnification | −0.2363× | −0.2454× | −0.2363× |

The L1 field read 95 after blur and 90 after restoration; all readouts returned to their original values. This verifies one focal-length edit/recalculation/restore path, not the full preset, add/remove/reorder, A/B or export workflows.

### Surface Optics

Only centre thickness changed from 10 mm to 15 mm (N-BK7, 587.6 nm), then was restored to 10 mm:

| Readout | 10 mm | 15 mm | Restored 10 mm |
|---|---:|---:|---:|
| Sensor plane | 72.00 mm | 77.00 mm | 72.00 mm |
| Geometric RMS spot | 0.9885 mm | 0.9431 mm | 0.9885 mm |
| Transmitted rays | 25/37 | 25/37 | 25/37 |
| Clipped rays | 12 | 12 | 12 |

The refractive index stayed at 1.516798 because material/wavelength did not change. Chromatic-focus readouts also recalculated at 15 mm; the original best-focus/RMS values returned after restoring 10 mm. This verifies one surface-thickness edit/recalculation/restore path, not the full field/export workflow.

### Responsive inspection — limitation

The automation could not actively resize to 768px or 390px and could not read `window.innerWidth` or `document.documentElement.scrollWidth`. It identified `hide-sm`, `bb-hide-sm` and `insp-scroll` classes in the DOM, suggesting intended responsive hiding/scrolling behaviour. This is only source/DOM evidence; no actual viewport size or horizontal-overflow pass is claimed.

**Result:** one meaningful numeric edit/restore path is verified in each engineering workbench. Complete mobile breakpoints, all navigation views, remaining controls, accessibility, keyboard, exports, offline/PWA and full E2E checks remain open.
