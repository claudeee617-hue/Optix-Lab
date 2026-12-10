import { solveThinLens, principalRays } from '../src/optics/ThinLensModel.js';

const result = solveThinLens({ f: 50, u: 2000, h: 12 });
const rays = principalRays({ f: 50, u: 2000, h: 12 });
console.log('Thin-lens image distance (mm):', result.v.toFixed(3));
console.log('Magnification:', result.m.toFixed(5));
console.log('Principal ray families:', rays.map(ray => ray.kind).join(', '));
