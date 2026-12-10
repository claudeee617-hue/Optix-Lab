# Repository audit — 11 December 2026

- Repository: https://github.com/claudeee617-hue/Optix-Lab
- Visibility/default branch: public / `main`
- `main`: `24ac4ab29082807f1071201e75bfeed0dbf5e0a8` (complete app merge).
- Feature branch: `feat/optix-foundation-upgrade`; full source commit: `e7c3ff210309cc43164382c8bb3f6dc4f9e374f2`.
- The feature branch contains the owner-approved MIT `LICENSE`, Three.js 0.160.0 runtime (`vendor/three/build/three.module.min.js`), OrbitControls, RoomEnvironment and upstream MIT notice. The temporary partial `.bootstrap/` fragments and import workflow have been removed.
- The complete application source is now pushed to the feature branch. `OPTIX LAB CI` passed for both the branch push and pull-request events. [PR #1](https://github.com/claudeee617-hue/Optix-Lab/pull/1) is open against `main`. GitHub Pages is configured to use GitHub Actions (verified 11 December 2026); no production deployment, release or live URL exists yet.
- The complete source transfer was performed from the owner's Windows environment using the checksum-verifying `Finish-OptixLab-SourcePush.ps1` handoff script. The feature branch now includes the source, CI workflow, Pages workflow and vendored Three.js runtime/addons.

## Local source

- Supplied ZIP: 43 files; 418,758 uncompressed bytes. ZIP integrity and safe-path checks passed.
- Local candidate inventory: 125 files in the source archive; see `source-inventory.csv` for the tracked source/configuration/documentation inventory. Generated `dist`, `node_modules` and VCS metadata are excluded.
- The source import map uses same-origin paths under `vendor/three/`; the archive excludes the large vendored files because they already exist on the feature branch and the handoff script explicitly verifies and preserves them.
- The Windows PowerShell handoff script verified the archive, ran `npm ci` and `npm run check`, and pushed the feature branch; PR #1 then merged it to `main`.

A passing CI run does not mean a PR has been reviewed/merged, browser QA has passed or Pages has deployed.
