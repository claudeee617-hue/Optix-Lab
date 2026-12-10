# OPTIX LAB pure optics API reference (pre-release)

> This is a source-level API guide, not a stable npm package contract. The public API may change until the owner selects a license, the test suite and types are complete, and a versioning policy is adopted. Do not publish this as `@optix-lab/core` yet.

## Module boundary

Calculation modules live under `src/optics/` and do not depend on DOM nodes or Three.js. Lengths are generally millimetres; angular inputs are radians unless noted. The barrel is `src/optics/index.js`.

## Main calculation modules

| Module | Primary exports / purpose | Assumptions |
|---|---|---|
| `ThinLensModel.js` | Gaussian thin-lens conjugate and construction rays | Real-is-positive sign convention; ideal thin lens |
| `RayTracer.js` | Paraxial ray state, translation/thin-lens matrices, system analysis | ABCD first-order/paraxial model |
| `DepthOfField.js` | Hyperfocal, near/far limits and blur helpers | Thin lens and selected CoC |
| `ExposureModel.js` | EV100/exposure-equivalence and preview helpers | Educational exposure model, not RAW sensor simulation |
| `SensorModel.js` | Sensor dimensions, crop/FOV, pixel pitch, Bayer sampling | Nominal format dimensions and idealised sampling |
| `AberrationModel.js` | Educational aberration helpers and singlet Snell traces | Some previews are illustrative; exact traces limited to implemented singlet paths |
| `StabilizationModel.js` | Deterministic shake and first-order OIS response | Simplified estimator/actuator model |
| `FirstOrderLensDesigner.js` | Thin-lens train definition, ABCD system values, ray heights, clipping, A/B comparison | Thin elements, paraxial rays, no glass/surface prescription |
| `SurfaceRayTracer.js` | Sequential plane/spherical surface tracing, vector Snell refraction, TIR and geometric spot/focus metrics | Sourced Sellmeier models for selected glasses; finite sampled rays/focus sweep; no diffraction PSF/MTF |
| `ZoomDesign.js` | Five-group educational 24–70 mm zoom model | Illustrative thin-group model, not a commercial design |

## Example: thin lens

```js
import { solveThinLens } from './src/optics/ThinLensModel.js';

const image = solveThinLens({ f: 50, u: 2000, h: 12 });
// Lengths are millimetres. Inspect the module for exact input/output shape.
console.log(image);
```

## Example: first-order lens design

```js
import { analyseLensDesign, compareLensDesigns } from './src/optics/FirstOrderLensDesigner.js';

const designA = {
  schemaVersion: 1, title: 'Single 100 mm lens',
  objectDistance: 300, objectHeight: 10, rayCount: 7,
  elements: [{ id: 'L1', z: 0, f: 100, clearRadius: 20 }],
};
const result = analyseLensDesign(designA);
const designB = { ...designA, elements: [{ ...designA.elements[0], f: 150 }] };
const comparison = compareLensDesigns(designA, designB);
console.log(result.eflMm, comparison.deltaBMinusA.eflMm);
```

The code's JSDoc and exported validators are authoritative for precise shapes and ranges. Invalid designs are rejected instead of clamped silently.

## Example: sequential surfaces

```js
import { traceSequentialRay, surfaceSystemAtWavelength } from './src/optics/SurfaceRayTracer.js';

const system = { schemaVersion: 1, surfaces: [
  { id: 'front', x: 0, radiusMm: 80, clearRadiusMm: 12, nAfter: 1.5, materialId: 'N-BK7' },
  { id: 'back', x: 8, radiusMm: -80, clearRadiusMm: 12, nAfter: 1, materialId: 'custom' },
] };
const green = surfaceSystemAtWavelength(system, 587.6);
const trace = traceSequentialRay({
  ray: { x: -20, y: 2, z: 0, dx: 1, dy: 0, dz: 0 },
  surfaces: green.surfaces,
});
console.log(trace.status, green.surfaces[0].nAfter);
```

Use the model validators and read `docs/physics-models.md` before relying on a result. Spot values are geometric RMS values, not diffraction metrics.

## Stability and publishing gate

Before extracting a package: confirm the license, define semantic versioning, add declaration files, test Node/browser module resolution, document units on every public function, keep backwards-compatibility tests and validate examples from a clean clone. No npm package has been published.
