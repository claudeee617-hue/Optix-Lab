# GitHub source handoff — OPTIX LAB

**Updated:** 10 December 2026  
**Repository:** https://github.com/claudeee617-hue/Optix-Lab  
**Branch:** `feat/optix-foundation-upgrade`

## Verified remote state

- `main` remains at `d7b99e41bd026c325aff87f7b4f53ad1fccf8cf5`, the README-only baseline.
- The feature branch contains the owner-approved MIT `LICENSE`, Three.js 0.160.0 runtime, OrbitControls, RoomEnvironment and their upstream attribution/license.
- The root application source has not yet been pushed. The temporary `.bootstrap/` fragments and import workflow from an incomplete transfer have been removed.
- GitHub Actions reports no workflow runs and no pull request exists. GitHub Pages is not enabled and no public URL exists.

## One-time source push

Use the companion `OPTIX_LAB_RELEASE_HANDOFF.zip` package. It contains the exact source archive and `Finish-OptixLab-SourcePush.ps1`. On Windows 10/11 with Git for Windows and Node.js 24 or newer:

1. Extract the ZIP into a normal writable folder.
2. Open PowerShell in the extracted folder.
3. Run:

   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass
   .\Finish-OptixLab-SourcePush.ps1
   ```

4. Complete the normal Git Credential Manager GitHub sign-in if prompted. Never paste tokens or API keys into chat or the script.

The script fetches the latest feature branch, refuses a dirty worktree or wrong repository, verifies the source archive SHA-256 and safe archive paths, overlays the app source while preserving the reviewed `vendor/three/` files, verifies required source/vendor/workflow files, runs `npm ci --ignore-scripts` and `npm run check`, removes any obsolete bootstrap/import scaffolding, commits and pushes only `feat/optix-foundation-upgrade`. It does not merge, publish, change Pages settings or touch `main`.

## After the source push

1. Check GitHub Actions. The `OPTIX LAB CI` workflow must pass on the feature branch; inspect any failure before proceeding.
2. Open a review PR from `feat/optix-foundation-upgrade` to `main`. Review the complete diff, source inventory, MIT license, third-party notices and security notes.
3. An owner/admin must open repository **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**. The workflow uses Node.js 24-compatible action releases: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5` and `actions/deploy-pages@v5`. The Pages artifact step includes hidden files so `dist/.nojekyll` is deployed. `configure-pages` keeps its default `enablement: false` with scoped `pages: read`; it does not attempt to enable Pages using `GITHUB_TOKEN`.
4. Merge only after PR review and the agreed QA gates. The Pages deploy job is restricted to `main` and requests `pages: write` plus `id-token: write`.
5. Verify the returned Pages URL from a logged-out browser, including the `/Optix-Lab/` path, same-origin Three.js assets, all 17 sections, WebGL fallback and mobile widths.
6. Capture genuine screenshots and a short demo recording from that exact deployed commit. Update launch copy only after those checks.

## Release gates which need an external environment

- Real browser interaction, responsive, accessibility and E2E QA. The current agent container blocks page navigation (`ERR_BLOCKED_BY_ADMINISTRATOR`); no screenshot or browser pass is claimed.
- Real Groq/OpenRouter connectivity using a user-owned, restricted credential configured locally; never send a key in chat.
- Real Ollama/LM Studio checks with a local service running.
- Asset provenance review, final PR approval, Pages setting selection and final go/no-go.

A green local test run is not remote CI, a PR review, browser QA or a public deployment.
