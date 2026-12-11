# Third-party notices

## Three.js 0.160.0

- Project: https://threejs.org/
- Source tag: https://github.com/mrdoob/three.js/tree/r160
- License: MIT
- Upstream license: `vendor/three/LICENSE`
- Vendored paths: `vendor/three/build/three.module.min.js`, `vendor/three/examples/jsm/`

Three.js is a separate third-party component. The OPTIX LAB project license does not replace or modify the upstream Three.js license. The local import map points to this vendored 0.160.0 runtime and the OrbitControls and RoomEnvironment addons.

Other third-party code, datasets, fonts, photographs and icons must be added here only after their exact source and license have been verified.

## IBM Plex Sans and IBM Plex Mono

- Project: https://github.com/IBM/plex
- Distribution used: the `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono` npm packages (version 5.x), Latin subset, weights 400, 500 and 600 as WOFF2.
- License: SIL Open Font License 1.1.
- Upstream licenses: `vendor/fonts/LICENSE-IBM-Plex-Sans.txt` and `vendor/fonts/LICENSE-IBM-Plex-Mono.txt`.
- Vendored paths: `vendor/fonts/*.woff2`, referenced from `src/styles/premium.css`.

The fonts are served from the same origin, so the interface makes no request to a font CDN.

## Google model-viewer — RoomEnvironment source provenance

- Project: https://github.com/google/model-viewer
- Source file referenced by the upstream Three.js r160 addon: https://github.com/google/model-viewer/blob/master/packages/model-viewer/src/three-components/EnvironmentScene.ts
- License: Apache-2.0 (the upstream repository's license is included at `vendor/three/GOOGLE-MODEL-VIEWER-LICENSE`).
- Acknowledgement: Three.js documents `RoomEnvironment` as based on Google model-viewer's `EnvironmentScene`; the vendored Three.js addon retains that source URL in its header. The actual addon file is included from Three.js r160 and is also covered by the Three.js MIT license above.

## SCHOTT optical glass data

- Materials: N-BK7 and N-SF5 Sellmeier coefficients used by the Surface Optics / aberration educational models.
- Primary sources: official SCHOTT product data and data sheets linked in `docs/physics-models.md`.
- Scope: published numerical glass coefficients and product identifiers are attributed; no SCHOTT photographs, product graphics or documentation pages are embedded in the app. See the model window and limitations in `docs/physics-models.md`.

## Project-authored interface asset inventory

- `public/icons/optix-mark.svg` is the project icon present in the source tree.
- The reviewed source bundle contains no bundled third-party photographs, font files or external icon pack. The 3D camera scene and interface graphics are constructed by application code at runtime.
