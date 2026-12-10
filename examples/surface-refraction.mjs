import { surfaceSystemAtWavelength, traceSequentialRay } from '../src/optics/SurfaceRayTracer.js';

const system = {
  schemaVersion: 1,
  surfaces: [
    { id: 'front', x: 0, radiusMm: 80, clearRadiusMm: 12, nAfter: 1.5, materialId: 'N-BK7' },
    { id: 'back', x: 8, radiusMm: -80, clearRadiusMm: 12, nAfter: 1, materialId: 'custom' },
  ],
};
const green = surfaceSystemAtWavelength(system, 587.6);
const trace = traceSequentialRay({
  ray: { x: -20, y: 2, z: 0, dx: 1, dy: 0, dz: 0 },
  surfaces: green.surfaces,
});
console.log('N-BK7 index at 587.6 nm:', green.surfaces[0].nAfter.toFixed(7));
console.log('Ray trace result:', trace.status);
