# Static deployment and rollback runbook

## Current state (11 December 2026)

- The full application source was merged to `main` via PR #1 at `24ac4ab29082807f1071201e75bfeed0dbf5e0a8`. GitHub CI passed on `main` and the Pages deployment completed successfully.
- GitHub Pages is configured with **Source = GitHub Actions** and the production site is live: https://claudeee617-hue.github.io/Optix-Lab/. Deployment run: https://github.com/claudeee617-hue/Optix-Lab/actions/runs/48622164264. Initial logged-out desktop smoke test passed for base path, app shell and 3D camera rendering; full interaction/mobile QA remains open.
- The Pages workflow builds and validates the static site, then deploys only when the ref is `main`.

## Preconditions

- Full source is merged to `main`; main-branch CI and Pages deployment pass. Full visual, responsive and accessibility QA is not yet complete.
- `npm ci` and `npm run check` pass from a fresh checkout with the vendored Three.js runtime and addons present.
- The candidate has been tested under the final `/Optix-Lab/` path, including the service-worker scope and every asset URL.
- Browser, keyboard, mobile, reduced-motion, WebGL fallback and offline-cache QA are recorded.
- The MIT project license and third-party asset provenance have been reviewed.

## GitHub Pages via Actions

1. Repository **Settings → Pages → Build and deployment → Source** is already set to **GitHub Actions** (verified 11 December 2026). The workflow intentionally does not try to enable Pages using `GITHUB_TOKEN`.
2. The build job has `contents: read` and `pages: read`; it checks out source, installs, runs all checks, configures Pages metadata and uploads `dist/`.
3. The deploy job is guarded by `github.ref == 'refs/heads/main'` and has `pages: write` and `id-token: write`. Do not remove this guard without a reviewed reason.
4. The workflow uses Node.js 24-compatible actions (`checkout@v7`, `setup-node@v7`, `configure-pages@v6`, `upload-pages-artifact@v5`, and `deploy-pages@v5`). It includes hidden files in the Pages artifact so `dist/.nojekyll` is preserved. See the official [GitHub Pages custom workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows) and [deployment action](https://github.com/actions/deploy-pages).
5. Open the returned Pages URL in a logged-out browser and complete the end-to-end smoke test. Do not add the URL to README until it resolves externally.

The successful deployment is verified by run [48622164264](https://github.com/claudeee617-hue/Optix-Lab/actions/runs/48622164264) and the logged-out browser smoke test. For future releases, a workflow file alone is not evidence of deployment success.

## Rollback

1. Identify the last known-good `main` commit and the Pages workflow run that produced its artifact.
2. Prefer a normal revert commit for a bad application change; do not force-push `main`.
3. Re-run CI on the revert and deploy the known-good tree through the normal Pages workflow.
4. Increment `CACHE_NAME` in `sw.js` on the rollback release so service workers replace the incompatible app-shell cache. Confirm the new worker activates and the previous cache is removed.
5. Verify the live site and key assets from a fresh browser session. If the artifact itself is wrong, use deployment history only after confirming the commit and provenance.
6. Record the incident, affected commit, workflow run, rollback commit, user-visible impact and follow-up issue.

Never use a force push or delete the source branch as the default rollback mechanism.
