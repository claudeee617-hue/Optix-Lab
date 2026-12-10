# Developer examples

The examples in `examples/` run directly on Node.js 20.11+ and use only the pure optics modules.

```bash
npm run examples:check
```

- `examples/thin-lens.mjs` demonstrates the Gaussian thin-lens equation and principal ray families.
- `examples/first-order-design.mjs` analyses a multi-element paraxial lens train, compares a second design and exports its ray-height table as CSV.
- `examples/surface-refraction.mjs` applies a sourced N-BK7 dispersion value and traces a ray through spherical surfaces.

These are learning examples, not production design prescriptions. Public API names/units follow the source JSDoc and remain pre-release until a stable package and license are agreed.
