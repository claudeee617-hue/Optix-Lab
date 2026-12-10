// OPTIX LAB — Photography presets & challenges.
// Every preset is a patch of REAL state keys (see DEFAULT_STATE). Exposures were chosen so that
// camera EV100 = log2(N²/t) − log2(ISO/100) ≈ sceneEV (i.e. correct exposure in the simplified model).

export const PRESETS = {
  bokehDemo: {
    label: 'Creamy bokeh', summary: '70 mm · f/2.8 · close focus',
    patch: { focalLength: 70, fNumber: 2.8, focusDistance: 1200, midDistance: 1200, fgDistance: 700, bgDistance: 25000, shutter: 1 / 125, iso: 400, sceneEV: 8, bladeCount: 7, bladeCurvature: 0.1, focusMode: 'MF' },
  },
  portrait: {
    label: 'Portrait', summary: '70 mm · f/2.8',
    patch: { focalLength: 70, fNumber: 2.8, focusDistance: 2500, midDistance: 2500, fgDistance: 1200, bgDistance: 12000, shutter: 1 / 500, iso: 100, sceneEV: 12, whiteBalance: 5500, sceneLightTemp: 5500, focusMode: 'AF-S', afTarget: 'mid', ois: false, bladeCount: 9, bladeCurvature: 0.8 },
  },
  landscape: {
    label: 'Landscape', summary: '24 mm · f/8',
    patch: { focalLength: 24, fNumber: 8, focusDistance: 2500, fgDistance: 1500, midDistance: 5000, bgDistance: 60000, shutter: 1 / 250, iso: 100, sceneEV: 14, whiteBalance: 5500, sceneLightTemp: 5500, focusMode: 'MF', ois: false },
  },
  macro: {
    label: 'Macro', summary: '70 mm · f/11 · close',
    patch: { focalLength: 70, fNumber: 11, focusDistance: 600, fgDistance: 450, midDistance: 600, bgDistance: 3000, shutter: 1 / 60, iso: 400, sceneEV: 11, whiteBalance: 5500, sceneLightTemp: 5500, focusMode: 'MF', ois: true },
  },
  street: {
    label: 'Street', summary: '35 mm · f/5.6',
    patch: { focalLength: 35, fNumber: 5.6, focusDistance: 3000, fgDistance: 1500, midDistance: 3000, bgDistance: 15000, shutter: 1 / 250, iso: 400, sceneEV: 11, whiteBalance: 5500, sceneLightTemp: 6000, focusMode: 'AF-C', afTarget: 'moving', ois: false },
  },
  lowLight: {
    label: 'Low Light', summary: '24 mm · f/2.8 · ISO 3200',
    patch: { focalLength: 24, fNumber: 2.8, focusDistance: 3000, shutter: 1 / 30, iso: 3200, sceneEV: 3, whiteBalance: 3200, sceneLightTemp: 3200, focusMode: 'AF-S', afTarget: 'mid', ois: true },
  },
  telephoto: {
    label: 'Telephoto', summary: '70 mm · f/4 · 1/1000',
    patch: { focalLength: 70, fNumber: 4, focusDistance: 8000, midDistance: 8000, bgDistance: 40000, shutter: 1 / 1000, iso: 400, sceneEV: 12, whiteBalance: 5500, sceneLightTemp: 5500, focusMode: 'AF-C', afTarget: 'mid', ois: true },
  },
};

/** Simplified exposure offset in stops (+ = overexposed). Mirrors ExposureModel.exposureOffsetStops. */
export function exposureOffset(s) {
  const camEV = Math.log2((s.fNumber * s.fNumber) / s.shutter) - Math.log2(s.iso / 100);
  return s.sceneEV - camEV;
}

const near = (a, b, tol) => Math.abs(a - b) <= tol;

export const CHALLENGES = [
  {
    id: 'isolate', title: 'Isolate the subject',
    brief: 'Make the subject pop against a melted background: long focal length, wide aperture, focus exactly on the subject, background far away.',
    goal: s => s.focalLength >= 60 && s.fNumber <= 2.8 && near(s.focusDistance, s.midDistance, s.midDistance * 0.1) && s.bgDistance >= 8000,
    hint: 'Zoom past 60 mm, open to f/2.8, focus on the subject distance and push the background beyond 8 m.',
  },
  {
    id: 'allsharp', title: 'Front-to-back sharpness',
    brief: 'A landscape where foreground and horizon are both acceptably sharp, using hyperfocal-style focusing.',
    goal: s => s.focalLength <= 28 && s.fNumber >= 8 && s.focusDistance >= 1500 && s.focusDistance <= 5000,
    hint: 'Go wide (≤ 28 mm), stop down to f/8 or more and focus around 1.5–5 m — not at infinity.',
  },
  {
    id: 'freeze', title: 'Freeze the action',
    brief: 'Stop motion with a fast shutter while keeping the exposure correct (within ½ stop).',
    goal: s => s.shutter <= 1 / 1000 + 1e-9 && Math.abs(exposureOffset(s)) <= 0.5,
    hint: 'Set 1/1000 s or faster, then open the aperture or raise ISO until the exposure meter is near 0.',
  },
  {
    id: 'night', title: 'Handheld at night',
    brief: 'In a dark scene (EV ≤ 4), get a correct exposure at a slow handheld shutter with stabilisation on, without exceeding ISO 3200.',
    goal: s => s.sceneEV <= 4 && s.shutter >= 1 / 30 - 1e-9 && s.ois && s.iso <= 3200 && Math.abs(exposureOffset(s)) <= 0.5,
    hint: 'Dim the scene to EV 3–4, enable OIS, use 1/30 s or slower, f/2.8 and ISO 1600–3200.',
  },
  {
    id: 'polygon', title: 'Polygonal bokeh',
    brief: 'Show the iris in your out-of-focus highlights: straight blades, few of them, slightly stopped down.',
    goal: s => (s.bladeCount === 5 || s.bladeCount === 7) && s.bladeCurvature <= 0.2 && s.fNumber >= 4,
    hint: 'Pick 5 or 7 blades, set curvature to straight and stop down to f/4 or beyond.',
  },
  {
    id: 'tracking', title: 'Track a moving subject',
    brief: 'Keep a subject that moves in depth sharp using continuous autofocus.',
    goal: s => s.focusMode === 'AF-C' && s.afTarget === 'moving',
    hint: 'Switch focus mode to AF-C and choose the Moving target in the Focus Lab.',
  },
];
