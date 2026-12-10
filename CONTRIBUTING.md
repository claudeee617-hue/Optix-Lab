# Contributing to OPTIX LAB

Thanks for helping improve camera-optics education. Keep changes small, scientifically honest and easy to reproduce.

## Development setup

- Node.js 20.11 or newer.
- Clone the repository and run `npm ci`.
- Run `npm run dev` and open the local URL printed by the server.
- Before a pull request, run `npm run check`. It performs syntax checks, common provider-secret pattern scanning, the unit suite, runnable example checks, a static build and built-artifact path validation.

## Branches and pull requests

Use focused branches such as `fix/aperture-control`, `docs/model-assumptions` or `feat/experiment-export`. Explain the observed problem, intended change, test coverage and any model limitations. Do not include build output, local environment files, API keys or personal experiment notes.

## Physics changes

- Preserve unit conventions and sign conventions unless the change explicitly migrates them.
- Document the equation, assumptions and valid input range.
- Add at least one analytical or hand-computable reference test and edge-case tests.
- Keep calculations in `src/optics/`, independent of DOM, Three.js and AI.
- Do not replace a computed physical result with an illustrative animation or a hard-coded curve.
- Cite material data, units, valid wavelength ranges and licenses; never invent Abbe numbers or glass constants.

## UI and simulation changes

- Use `StateManager` for shared simulation state.
- Make every visible control perform its labelled action and provide feedback.
- Keep the current vanilla JavaScript and Three.js architecture.
- Support keyboard focus, narrow layouts and reduced motion where applicable.
- Dispose observers, listeners, geometries, materials and textures owned by a view/scene.
- Record exact browser, viewport and steps for manual QA. An untested control must remain marked NOT TESTED.

## AI and credential safety

- Keep AI optional; no shared project-owned provider key is accepted.
- Never commit keys or real `.env` files. The direct browser mode is inherently inspectable by the page runtime; document this clearly and prefer the user-run local proxy for sensitive keys.
- Mock provider requests in tests. Do not make CI depend on live provider accounts.

## New labs and experiments

Read `docs/architecture.md`. Add lab views under `src/labs/`, pure calculations under `src/optics/`, and learning copy under `src/content/`. State whether each output is calculated, approximate or illustrative.

## Tests

Use Node's built-in test runner for pure modules (`tests/unit/*.test.js`). Run `npm run check` before requesting review. Browser-only changes must also include a manual or automated browser test record when such a runtime is available.
