import { analyseLensDesign, compareLensDesigns, lensDesignCSV } from '../src/optics/FirstOrderLensDesigner.js';

const designA = {
  schemaVersion: 1,
  title: 'Positive-negative relay',
  objectDistance: 450,
  objectHeight: 12,
  rayCount: 9,
  elements: [
    { id: 'L1', z: 0, f: 90, clearRadius: 18 },
    { id: 'L2', z: 25, f: -140, clearRadius: 14 },
    { id: 'L3', z: 58, f: 110, clearRadius: 12 },
  ],
};
const designB = { ...designA, title: 'Relay comparison', elements: designA.elements.map(element => ({ ...element, f: element.f * 1.1 })) };
const result = analyseLensDesign(designA);
const comparison = compareLensDesigns(designA, designB);
console.log('EFL (mm):', result.eflMm.toFixed(4));
console.log('Vignetted rays:', result.vignettedRayCount);
console.log('B − A EFL (mm):', comparison.deltaBMinusA.eflMm?.toFixed(4) ?? 'undefined');
console.log('Ray-height CSV rows:', lensDesignCSV(result).trim().split('\n').length - 1);
