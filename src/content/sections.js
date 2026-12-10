// OPTIX LAB — Section definitions (Lead Architect). Glue between state, optics and UI.
import {
  getLensConfiguration, computeDoF, blurDiameter, cocForFormat, SENSOR_FORMATS, cropFactor,
  fieldOfView, equivalentFocalLength, solveThinLens, relativeTransmission, exposureOffsetStops, ev100,
  imageShift, ABERRATIONS,
} from '../optics/index.js';

// ---------- formatting helpers ----------
export const deg = r => (r * 180) / Math.PI;
export const fmtDist = mm => (!isFinite(mm) || mm >= 99000 ? '∞' : mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${Math.round(mm)} mm`);
export const fmtShutter = t => (t >= 1 ? `${+t.toFixed(1)} s` : `1/${Math.round(1 / t)} s`);
export const fmtN = N => `f/${+N.toFixed(1)}`;
const f1 = v => (isFinite(v) ? v.toFixed(1) : '∞');
const f2 = v => (isFinite(v) ? v.toFixed(2) : '∞');

export const F_STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
export const SHUTTERS = [30, 15, 8, 4, 2, 1, 1 / 2, 1 / 4, 1 / 8, 1 / 15, 1 / 30, 1 / 60, 1 / 125, 1 / 250, 1 / 500, 1 / 1000, 1 / 2000, 1 / 4000, 1 / 8000];
export const ISOS = [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600];
export const ZOOM_STOPS = [24, 28, 35, 50, 70];
const MAX_APERTURE = 2.8;

/** Derived optics for current state (single place all readouts use). */
export function derive(s) {
  const cfg = getLensConfiguration(s.focalLength, s.focusDistance);
  const c = s.cocMode === 'manual' ? s.coc : cocForFormat(s.sensorFormat);
  const dof = computeDoF({ f: s.focalLength, N: s.fNumber, s: s.focusDistance, c });
  const fov = fieldOfView(s.focalLength, s.sensorFormat);
  return { cfg, c, dof, fov };
}

// ---------- shared control specs ----------
const C = {
  focal: { type: 'slider', key: 'focalLength', label: 'Focal length', min: 24, max: 70, step: 0.5, unit: 'mm', format: v => `${Math.round(v)} mm`, tip: 'Moves the zoom groups mechanically; changes field of view and magnification.' },
  zoomStops: { type: 'segmented', key: 'focalLength', label: 'Zoom stops', options: ZOOM_STOPS.map(v => ({ value: v, label: `${v}` })) },
  fstop: { type: 'slider', key: 'fNumber', label: 'Aperture', values: F_STOPS, format: fmtN, unit: '', tip: 'N = f / D. Each full stop halves the light.' },
  focus: { type: 'slider', key: 'focusDistance', label: 'Focus distance', min: 380, max: 100000, scale: 'log', format: fmtDist, tip: 'Distance from the sensor plane to the plane of sharp focus.' },
  format: { type: 'segmented', key: 'sensorFormat', label: 'Sensor format', options: Object.entries(SENSOR_FORMATS).map(([k, v]) => ({ value: k, label: k === '1in' ? '1″' : k === 'APSC' ? 'APS-C' : k })) },
  blades: { type: 'segmented', key: 'bladeCount', label: 'Aperture blades', options: [{ value: 0, label: '○' }, { value: 5, label: '5' }, { value: 7, label: '7' }, { value: 9, label: '9' }, { value: 11, label: '11' }], tip: 'Blade count shapes the opening — and therefore the bokeh highlights.' },
  curvature: { type: 'slider', key: 'bladeCurvature', label: 'Blade curvature', min: 0, max: 1, step: 0.05, format: v => (v < 0.05 ? 'straight' : `${Math.round(v * 100)}% rounded`) },
  shutter: { type: 'slider', key: 'shutter', label: 'Shutter speed', values: SHUTTERS, format: fmtShutter },
  iso: { type: 'slider', key: 'iso', label: 'ISO', values: ISOS, format: v => `ISO ${v}` },
};

const apertureNote = s => (s.fNumber < MAX_APERTURE ? `<span class="warn">f/${s.fNumber} is faster than this zoom's f/2.8 maximum — shown as a hypothetical fast lens.</span>` : '');

export const SECTIONS = [
  {
    id: 'overview', label: 'Overview', icon: 'overview', group: 'Laboratory',
    title: 'Overview', subtitle: 'A full-frame mirrorless camera with a 24–70 mm f/2.8 zoom, modelled element by element.',
    view: 'hero', viewMode: 'assembled', lab: null,
    controls: [
      { type: 'button', label: 'Play guided optical tour', action: 'tour', variant: 'primary' },
      { type: 'button', label: 'Replay entrance', action: 'intro', variant: 'ghost' },
      { type: 'heading', label: 'Quick presets' },
      { type: 'button', label: 'Portrait', action: 'preset', payload: { name: 'portrait' }, variant: 'ghost' },
      { type: 'button', label: 'Landscape', action: 'preset', payload: { name: 'landscape' }, variant: 'ghost' },
      { type: 'button', label: 'Low light', action: 'preset', payload: { name: 'lowLight' }, variant: 'ghost' },
    ],
    readouts: s => { const d = derive(s); return [
      { label: 'Focal length', value: Math.round(s.focalLength), unit: 'mm' },
      { label: 'Aperture', value: fmtN(s.fNumber) },
      { label: 'Diagonal FOV', value: f1(deg(d.fov.d)), unit: '°' },
      { label: 'Focus', value: fmtDist(s.focusDistance) },
    ]; },
    info: `<p>OPTIX LAB is an optics bench built around a camera you can take apart. The sidebar leads through the image chain in order: light enters the <b>front group</b>, the <b>zoom groups</b> set the focal length, the <b>diaphragm</b> meters the light, the <b>focus group</b> places the image on the <b>sensor</b>, and the sensor turns photons into pixels.</p>
           <p>Drag to orbit, right-drag to pan, scroll to zoom. Click any part for its engineering card.</p>`,
  },
  {
    id: 'explorer', label: 'Camera Explorer', icon: 'explorer', group: 'Laboratory',
    title: 'Camera Explorer', subtitle: 'Orbit, cut away and disassemble the camera.', view: 'hero', lab: null,
    controls: [
      { type: 'segmented', key: 'viewMode', label: 'View mode', options: [{ value: 'assembled', label: 'Assembled' }, { value: 'exploded', label: 'Exploded' }, { value: 'cutaway', label: 'Cutaway' }] },
      { type: 'slider', key: 'explodeDistance', label: 'Exploded distance', min: 0.3, max: 2, step: 0.05, format: v => `${v.toFixed(2)}×` },
      { type: 'toggle', key: 'ghostMode', label: 'Ghost (X-ray) mode', tip: 'Makes housings translucent so the optics show through.' },
      { type: 'toggle', key: 'showLabels', label: 'Component labels' },
      { type: 'toggle', key: 'lightPath', label: 'Light path', tip: 'Traces real paraxial marginal and chief rays through the current lens state.' },
      { type: 'heading', label: 'Camera' },
      { type: 'button', label: 'Front', action: 'view', payload: { preset: 'front' }, variant: 'ghost' },
      { type: 'button', label: 'Side', action: 'view', payload: { preset: 'side' }, variant: 'ghost' },
      { type: 'button', label: 'Rear', action: 'view', payload: { preset: 'rear' }, variant: 'ghost' },
      { type: 'button', label: 'Top', action: 'view', payload: { preset: 'top' }, variant: 'ghost' },
      { type: 'button', label: 'Reset view', action: 'view', payload: { preset: 'hero' }, variant: 'ghost' },
    ],
    readouts: s => [
      { label: 'Mode', value: s.viewMode },
      { label: 'Selected', value: s.selectedComponent || '—' },
    ],
    info: '<p>Exploded view separates the groups <b>along the optical axis</b> in the order light meets them, so the spacing you see is the real arrangement pulled apart, not decoration.</p>',
  },
  {
    id: 'anatomy', label: 'Lens Anatomy', icon: 'anatomy', group: 'Laboratory',
    title: 'Lens Anatomy', subtitle: 'Five moving groups, an iris, a focus motor and a zoom cam, pulled apart along the optical axis.', view: 'exploded', viewMode: 'exploded', lab: null,
    controls: [
      { type: 'select', key: 'selectedComponent', label: 'Component', options: [
        ['frontGlass', 'Front protective glass'], ['G1', 'G1 — front positive group'], ['G2', 'G2 — negative variator'], ['stop', 'Aperture stop'], ['blades', 'Iris blades'],
        ['G3', 'G3 — relay group'], ['ois', 'OIS element'], ['G4', 'G4 — focus group'], ['G5', 'G5 — rear group'], ['focusMotor', 'Focus motor'], ['zoomCam', 'Zoom cam'],
        ['barrel', 'Barrel'], ['mount', 'Mount'], ['contacts', 'Contacts'], ['sensor', 'Sensor'],
      ].map(([value, label]) => ({ value, label })) },
      { type: 'segmented', key: 'viewMode', label: 'View', options: [{ value: 'assembled', label: 'Assembled' }, { value: 'exploded', label: 'Exploded' }, { value: 'cutaway', label: 'Cutaway' }] },
      { type: 'toggle', key: 'ghostMode', label: 'Ghost mode' },
      { type: 'toggle', key: 'lightPath', label: 'Light path' },
      { type: 'button', label: 'Guided optical tour', action: 'tour', variant: 'primary' },
    ],
    readouts: s => { const g = derive(s).cfg.groups; return g.map(x => ({ label: `${x.id} · f ${x.f > 0 ? '+' : ''}${Math.round(x.f)}`, value: f1(x.z), unit: 'mm' })); },
    info: '<p>Group positions are measured from the sensor plane and come from the paraxial zoom solver. They change live as you zoom and focus.</p>',
  },
  {
    id: 'rays', label: 'Ray Tracing', icon: 'rays', group: 'Optics',
    title: 'Ray Tracing', subtitle: 'Thin-lens construction, the full zoom system, and exact Snell traces.', view: 'side', viewMode: 'cutaway',
    lab: 'ray', labs: [
      { key: 'ray', label: 'Thin lens', patch: { rayMode: 'thin' } },
      { key: 'ray', label: 'Zoom system', patch: { rayMode: 'system' } },
      { key: 'ray', label: 'Spherical', patch: { rayMode: 'spherical' } },
      { key: 'ray', label: 'Chromatic', patch: { rayMode: 'chromatic' } },
    ],
    controls: [
      { type: 'segmented', key: 'rayMode', label: 'Diagram', options: [{ value: 'thin', label: 'Thin' }, { value: 'system', label: 'System' }, { value: 'spherical', label: 'Spherical' }, { value: 'chromatic', label: 'Chromatic' }] },
      { type: 'segmented', key: 'lensType', label: 'Lens type', options: [{ value: 'convex', label: 'Convex (+)' }, { value: 'concave', label: 'Concave (−)' }] },
      { type: 'slider', key: 'thinF', label: 'Focal length |f|', min: 30, max: 250, step: 1, unit: 'mm', format: v => `${v} mm` },
      { type: 'slider', key: 'objectDistance', label: 'Object distance u', min: 20, max: 800, step: 1, format: v => `${v} mm` },
      { type: 'slider', key: 'objectHeight', label: 'Object height', min: 5, max: 60, step: 1, format: v => `${v} mm` },
      { type: 'heading', label: 'System diagram' },
      C.focal, C.fstop, C.focus,
      { type: 'toggle', key: 'lightPath', label: 'Show rays in 3D' },
    ],
    readouts: s => {
      const f = s.lensType === 'concave' ? -s.thinF : s.thinF;
      const r = solveThinLens({ f, u: s.objectDistance });
      return [
        { label: 'f', value: f.toFixed(0), unit: 'mm' },
        { label: 'u', value: s.objectDistance.toFixed(0), unit: 'mm' },
        { label: 'v', value: r.imageType === 'none' ? '∞' : r.v.toFixed(1), unit: 'mm' },
        { label: 'm = −v/u', value: r.imageType === 'none' ? '∞' : r.m.toFixed(2), unit: '×' },
        { label: 'Image', value: r.imageType === 'none' ? 'at infinity' : `${r.imageType}, ${r.orientation}` },
        { label: 'Power', value: r.power.toFixed(1), unit: 'D' },
      ];
    },
    info: `<p><b>Sign convention (real-is-positive):</b> 1/f = 1/u + 1/v, m = −v/u. u &gt; 0 for a real object, v &gt; 0 for a real image on the far side, v &lt; 0 for a virtual image. Convex f &gt; 0, concave f &lt; 0. Negative m means inverted.</p>
           <p>The <b>System</b> diagram is a paraxial (ray-transfer matrix) trace through the five thin groups of the reference zoom. <b>Spherical</b> and <b>Chromatic</b> use exact Snell's-law refraction at spherical surfaces with a Sellmeier glass model.</p>`,
  },
  {
    id: 'aperture', label: 'Aperture Lab', icon: 'aperture', group: 'Optics',
    title: 'Aperture Diaphragm', subtitle: 'Iris blades, f-numbers and how much light gets through.', view: 'aperture', viewMode: 'cutaway',
    lab: 'aperture', labs: [{ key: 'aperture', label: 'Diaphragm' }, { key: 'photo', label: 'Photo preview' }],
    controls: [C.fstop, C.blades, C.curvature, C.focal,
      { type: 'note', html: 'Changing the f-number rotates the actuator ring; each blade pivots on its pin and the opening closes.' }],
    readouts: s => {
      const d = derive(s);
      const D = s.focalLength / s.fNumber;
      return [
        { label: 'f-number', value: fmtN(s.fNumber) },
        { label: 'Entrance pupil D', value: D.toFixed(1), unit: 'mm', tip: 'D = f / N — the apparent opening seen from the front.' },
        { label: 'Physical stop', value: d.cfg.stop.diameter(s.fNumber).toFixed(1), unit: 'mm', tip: 'The real diaphragm opening = D / pupil magnification.' },
        { label: 'Pupil mag.', value: d.cfg.pupilMagnification.toFixed(2), unit: '×' },
        { label: 'Light vs f/1.4', value: (relativeTransmission(s.fNumber, 1.4) * 100).toFixed(1), unit: '%' },
        { label: 'Stops below f/1.4', value: (2 * Math.log2(s.fNumber / 1.4)).toFixed(1) },
        { label: 'DoF (total)', value: fmtDist(d.dof.total) },
      ];
    },
    info: s => `<p><b>N = f / D</b>, where D is the <i>entrance pupil</i>: the image of the physical diaphragm as seen through the front groups. Because the front groups magnify it, the physical blade opening is smaller than D by the pupil magnification.</p><p>Light gathered ∝ D² ∝ 1/N², so each √2 step in N halves the light.</p>${apertureNote(s)}`,
  },
  {
    id: 'focus', label: 'Focus Lab', icon: 'focus', group: 'Optics',
    title: 'Autofocus & Manual Focus', subtitle: 'An internal focus group moves; the sharp plane follows.', view: 'lens', viewMode: 'cutaway',
    lab: 'photo', labs: [{ key: 'photo', label: 'Photo preview' }, { key: 'dof', label: 'Focus plane' }],
    controls: [
      { type: 'segmented', key: 'focusMode', label: 'Focus mode', options: [{ value: 'MF', label: 'MF' }, { value: 'AF-S', label: 'AF-S' }, { value: 'AF-C', label: 'AF-C' }] },
      { type: 'segmented', key: 'afTarget', label: 'AF target', options: [{ value: 'fg', label: 'Foreground' }, { value: 'mid', label: 'Subject' }, { value: 'bg', label: 'Background' }, { value: 'moving', label: 'Moving' }] },
      { type: 'button', label: 'Half-press shutter (AF)', action: 'af-trigger', variant: 'primary' },
      C.focus,
      { type: 'toggle', key: 'focusPeaking', label: 'Focus peaking' },
      C.fstop, C.focal,
    ],
    readouts: s => { const d = derive(s); return [
      { label: 'Mode', value: s.focusMode },
      { label: 'Focus distance', value: fmtDist(s.focusDistance) },
      { label: 'G4 travel', value: d.cfg.focusShift.toFixed(2), unit: 'mm', tip: 'Focus-group displacement from its infinity position.' },
      { label: 'DoF near', value: fmtDist(d.dof.near) },
      { label: 'DoF far', value: fmtDist(d.dof.far) },
    ]; },
    info: '<p>This lens focuses <b>internally</b>: only the light G4 group moves, driven by a linear motor, so the barrel length doesn\'t change. <b>AF-S</b> locks focus once on a half-press; <b>AF-C</b> keeps re-measuring and drives the group to track a moving subject.</p><p>The simulated AF is an idealised contrast/phase result with a motor lag. It is not a model of a specific camera\'s algorithm.</p>',
  },
  {
    id: 'zoom', label: 'Zoom Lab', icon: 'zoom', group: 'Optics',
    title: 'Zoom Mechanism', subtitle: '24–70 mm by moving groups, not by scaling.', view: 'side', viewMode: 'cutaway',
    lab: 'photo', labs: [{ key: 'photo', label: 'Framing' }, { key: 'ray', label: 'Ray system', patch: { rayMode: 'system' } }],
    controls: [C.focal, C.zoomStops, C.format, { type: 'toggle', key: 'lightPath', label: 'Light path in 3D' }],
    readouts: s => { const d = derive(s); const g1 = d.cfg.groups.find(g => g.id === 'G1'); const g24 = getLensConfiguration(24, s.focusDistance).groups.find(g => g.id === 'G1');
      return [
        { label: 'Horizontal FOV', value: f1(deg(d.fov.h)), unit: '°' },
        { label: 'Diagonal FOV', value: f1(deg(d.fov.d)), unit: '°' },
        { label: 'FF-equivalent', value: Math.round(equivalentFocalLength(s.focalLength, s.sensorFormat)), unit: 'mm' },
        { label: 'Subject magnification', value: (s.focalLength / (s.midDistance - s.focalLength)).toFixed(4), unit: '×' },
        { label: 'Achieved EFL', value: d.cfg.efl.toFixed(1), unit: 'mm' },
        { label: 'G1 extension', value: (g1.z - g24.z).toFixed(1), unit: 'mm' },
      ]; },
    info: '<p>The negative <b>G2 variator</b> and the positive groups change their spacing as the zoom ring turns a <b>cam barrel</b>. Changing those separations changes the system\'s effective focal length. The image stays on the sensor because the compensating group moves too. Real 24–70 mm lenses extend at the long end, and so does this one.</p>',
  },
  {
    id: 'dof', label: 'Depth of Field', icon: 'dof', group: 'Imaging',
    title: 'Depth of Field', subtitle: 'Where acceptable sharpness begins and ends.', view: 'hero',
    lab: 'dof', labs: [{ key: 'dof', label: 'Distance map' }, { key: 'photo', label: 'Photo preview' }],
    controls: [C.fstop, C.focal, C.focus, C.format,
      { type: 'segmented', key: 'cocMode', label: 'Circle of confusion', options: [{ value: 'auto', label: 'Auto (d/1500)' }, { value: 'manual', label: 'Manual' }] },
      { type: 'slider', key: 'coc', label: 'CoC (manual)', min: 0.005, max: 0.06, step: 0.001, format: v => `${v.toFixed(3)} mm` },
      { type: 'heading', label: 'Scene' },
      { type: 'slider', key: 'fgDistance', label: 'Foreground', min: 400, max: 5000, scale: 'log', format: fmtDist },
      { type: 'slider', key: 'midDistance', label: 'Subject', min: 600, max: 20000, scale: 'log', format: fmtDist },
      { type: 'slider', key: 'bgDistance', label: 'Background', min: 2000, max: 100000, scale: 'log', format: fmtDist },
    ],
    readouts: s => { const d = derive(s); return [
      { label: 'Near limit', value: fmtDist(d.dof.near) },
      { label: 'Far limit', value: fmtDist(d.dof.far) },
      { label: 'Total DoF', value: fmtDist(d.dof.total) },
      { label: 'Hyperfocal', value: fmtDist(d.dof.hyperfocal) },
      { label: 'CoC used', value: d.c.toFixed(3), unit: 'mm' },
      { label: 'Background blur', value: (blurDiameter({ f: s.focalLength, N: s.fNumber, s: s.focusDistance, d: s.bgDistance }) * 1000).toFixed(0), unit: 'µm' },
    ]; },
    info: '<p>Thin-lens DoF model: H = f²/(N·c) + f; near = s(H−f)/(H+s−2f); far = s(H−f)/(H−s), or ∞ when s ≥ H. Distances are measured from the sensor and treated as distances from the lens. That approximation holds well beyond about 10× the focal length and is a few percent off at close focus.</p>',
  },
  {
    id: 'bokeh', label: 'Bokeh Lab', icon: 'bokeh', group: 'Imaging',
    title: 'Bokeh', subtitle: 'Out-of-focus highlights take the shape of the aperture.', view: 'aperture', viewMode: 'cutaway',
    lab: 'photo', labs: [{ key: 'photo', label: 'Dusk scene' }, { key: 'aperture', label: 'Iris shape' }],
    controls: [
      { type: 'button', label: 'Set up creamy bokeh', action: 'preset', payload: { name: 'bokehDemo' }, variant: 'primary' },
      C.blades, C.curvature, C.fstop, C.focus, C.focal,
      { type: 'slider', key: 'bgDistance', label: 'Background distance', min: 2000, max: 100000, scale: 'log', format: fmtDist }],
    readouts: s => { const b = blurDiameter({ f: s.focalLength, N: s.fNumber, s: s.focusDistance, d: s.bgDistance }); const w = SENSOR_FORMATS[s.sensorFormat].w; return [
      { label: 'Blade shape', value: s.bladeCount ? `${s.bladeCount}-gon` : 'circular' },
      { label: 'Bokeh disc (sensor)', value: (b * 1000).toFixed(0), unit: 'µm' },
      { label: 'Disc / frame width', value: ((b / w) * 100).toFixed(2), unit: '%' },
      { label: 'Aperture', value: fmtN(s.fNumber) },
    ]; },
    info: '<p>A defocused point light makes a blur disc that is a scaled image of the entrance pupil, so straight blades give polygons. Rounded blades keep the opening nearly circular when stopped down. Odd blade counts give as many diffraction spikes as blades on bright points, and even counts give half as many.</p>',
  },
  {
    id: 'photo', label: 'Photo Studio', icon: 'camera', group: 'Imaging',
    title: 'Cinematic Photography Preview', subtitle: 'The exposure triangle, white balance and presets.', view: 'hero',
    lab: 'photo', labs: [{ key: 'photo', label: 'Preview' }],
    controls: [C.shutter, C.iso, C.fstop,
      { type: 'slider', key: 'whiteBalance', label: 'White balance', min: 2500, max: 10000, step: 100, format: v => `${v} K` },
      { type: 'slider', key: 'sceneEV', label: 'Scene brightness', min: 2, max: 16, step: 0.5, format: v => `EV ${v}` },
      { type: 'slider', key: 'sceneLightTemp', label: 'Scene light colour', min: 2500, max: 10000, step: 100, format: v => `${v} K` },
      C.focal, C.focus,
      { type: 'heading', label: 'Presets' },
      ...['portrait', 'landscape', 'macro', 'street', 'lowLight', 'telephoto'].map(n => ({ type: 'button', label: n === 'lowLight' ? 'Low light' : n[0].toUpperCase() + n.slice(1), action: 'preset', payload: { name: n }, variant: 'ghost' })),
    ],
    readouts: s => { const off = exposureOffsetStops({ N: s.fNumber, t: s.shutter, iso: s.iso, sceneEV: s.sceneEV }); return [
      { label: 'Exposure', value: (off > 0 ? '+' : '') + off.toFixed(1), unit: 'EV', tip: '0 = correct; negative = underexposed.' },
      { label: 'Verdict', value: Math.abs(off) <= 0.5 ? 'correct' : off < 0 ? 'under-exposed' : 'over-exposed' },
      { label: 'Camera EV100', value: ev100({ N: s.fNumber, t: s.shutter, iso: s.iso }).toFixed(1) },
      { label: 'Shutter', value: fmtShutter(s.shutter) },
      { label: 'Hand-hold limit', value: `1/${Math.round(s.focalLength)} s`, tip: 'Classic 1/focal-length rule (full frame, no stabilisation).' },
    ]; },
    info: '<p>Exposure model: camera EV100 = log₂(N²/t) − log₂(ISO/100). The offset from the scene EV is the over- or under-exposure in stops. Changing ISO here scales the signal, so higher ISO also adds visible grain. The model is simplified: there\'s no sensor response curve or highlight roll-off.</p>',
  },
  {
    id: 'sensor', label: 'Sensor Lab', icon: 'sensor', group: 'Imaging',
    title: 'Image Sensor', subtitle: 'Photosites, the Bayer filter and demosaicing.', view: 'sensor', viewMode: 'cutaway',
    lab: 'sensor', labs: [{ key: 'sensor', label: 'Sensor' }],
    controls: [C.format, C.focal],
    readouts: s => { const f = SENSOR_FORMATS[s.sensorFormat]; const d = derive(s); return [
      { label: 'Dimensions', value: `${f.w} × ${f.h}`, unit: 'mm' },
      { label: 'Crop factor', value: cropFactor(s.sensorFormat).toFixed(2), unit: '×' },
      { label: 'FF-equivalent', value: Math.round(equivalentFocalLength(s.focalLength, s.sensorFormat)), unit: 'mm' },
      { label: 'Horizontal FOV', value: f1(deg(d.fov.h)), unit: '°' },
      { label: 'Default CoC', value: cocForFormat(s.sensorFormat).toFixed(3), unit: 'mm' },
    ]; },
    info: '<p>Each photosite measures only brightness. A <b>Bayer RGGB</b> filter gives every site one colour, with twice as many green sites to match the eye\'s sensitivity. <b>Demosaicing</b> interpolates the two missing colours at each site; this lab uses bilinear interpolation. A smaller sensor sees a narrower crop of the same image circle, which is the crop factor.</p>',
  },
  {
    id: 'stabilization', label: 'Stabilization', icon: 'stabilization', group: 'Imaging',
    title: 'Optical Image Stabilization', subtitle: 'A floating element shifts to cancel hand shake.', view: 'lens', viewMode: 'cutaway',
    lab: 'stab', labs: [{ key: 'stab', label: 'Image displacement' }],
    controls: [
      { type: 'toggle', key: 'ois', label: 'OIS', tip: 'Gyro-driven lateral shift of the OIS element inside G3.' },
      { type: 'slider', key: 'shakeAmplitude', label: 'Shake amplitude', min: 0.02, max: 0.6, step: 0.01, format: v => `${v.toFixed(2)}°` },
      { type: 'slider', key: 'shakeFrequency', label: 'Shake frequency', min: 1, max: 12, step: 0.5, format: v => `${v} Hz` },
      C.focal, C.shutter,
    ],
    readouts: s => { const a = (s.shakeAmplitude * Math.PI) / 180; return [
      { label: 'OIS', value: s.ois ? 'ON' : 'OFF' },
      { label: 'Peak image shift (no OIS)', value: (imageShift(s.focalLength, a) * 1000).toFixed(0), unit: 'µm' },
      { label: 'Focal length', value: Math.round(s.focalLength), unit: 'mm' },
    ]; },
    info: '<p>A rotation θ of the camera moves the image on the sensor by about <b>f·tan θ</b>, so the same shake hurts more at 70 mm than at 24 mm. Gyros measure the angular rate, and a voice-coil actuator decentres the OIS element by Δ = image shift / S, where S is the decentering sensitivity. A first-order bandwidth limit and a stroke clamp make the correction imperfect, as in real systems. In 3D, the element\'s motion is exaggerated 3× so you can see it.</p>',
  },
  {
    id: 'aberrations', label: 'Aberration Lab', icon: 'aberrations', group: 'Imaging',
    title: 'Lens Aberrations', subtitle: 'Why real lenses need many elements.', view: 'lens', viewMode: 'cutaway',
    lab: 'photo', labs: [{ key: 'photo', label: 'Image effect' }, { key: 'ray', label: 'Spherical (rays)', patch: { rayMode: 'spherical' } }, { key: 'ray', label: 'Chromatic (rays)', patch: { rayMode: 'chromatic' } }],
    controls: [
      ...[['abSpherical', 'Spherical'], ['abChromatic', 'Chromatic'], ['abComa', 'Coma'], ['abAstigmatism', 'Astigmatism'], ['abFieldCurvature', 'Field curvature'], ['abBarrel', 'Barrel distortion'], ['abPincushion', 'Pincushion distortion'], ['abVignetting', 'Vignetting'], ['abFlare', 'Flare & ghosting']]
        .map(([key, label]) => ({ type: 'toggle', key, label })),
      { type: 'slider', key: 'aberrationStrength', label: 'Strength', min: 0, max: 1, step: 0.05, format: v => `${Math.round(v * 100)}%` },
      { type: 'toggle', key: 'aberrationCompare', label: 'Before / after split' },
    ],
    readouts: s => { const on = (ABERRATIONS || []).filter(a => s[a.key]); return on.length ? on.map(a => ({ label: a.name, value: 'ON' })) : [{ label: 'Active', value: 'none' }]; },
    info: s => { const on = (ABERRATIONS || []).filter(a => s[a.key]); return on.length
      ? on.map(a => `<p><b>${a.name}.</b> ${a.cause} <i>Effect:</i> ${a.effect} <i>Correction:</i> ${a.fix} <span class="muted">${a.limitation}</span></p>`).join('')
      : '<p>Toggle an aberration to see its cause, effect and correction. The image effects are physically motivated approximations. The ray tabs show exact Snell traces for spherical and chromatic aberration.</p>'; },
  },
  {
    id: 'lens-designer', label: 'Lens Designer', icon: 'rays', group: 'Engineering',
    title: 'First-Order Lens Designer', subtitle: 'Build a thin-element lens train and inspect paraxial rays and first-order properties.',
    view: 'lens', lab: 'lensDesigner', labs: [{ key: 'lensDesigner', label: 'Lens train' }], labTitle: 'First-Order Lens Designer',
    controls: [], readouts: () => [],
    info: '<p><b>First-order model.</b> Add ideal positive or negative thin-lens elements, set their axial spacing and clear-aperture radii, and inspect ray heights, aperture clipping, effective focal length and conjugate image position.</p><p><b>Limitations.</b> Elements have no centre thickness, curvature, glass index or manufacturing prescription. Rays are paraxial; this is an educational first-order designer, not an optical optimisation or professional prescription solver.</p>',
  },
  {
    id: 'surface-optics', label: 'Surface Optics', icon: 'rays', group: 'Engineering',
    title: 'Surface-Based Optics', subtitle: 'Trace rays through curved glass surfaces using vector Snell refraction and sourced Sellmeier dispersion.',
    view: 'lens', lab: 'surfaceOptics', labs: [{ key: 'surfaceOptics', label: 'Sequential surfaces' }], labTitle: 'Surface Ray Tracing',
    controls: [], readouts: () => [],
    info: '<p><b>Surface model.</b> This lab traces 3D ray directions through sequential spherical surfaces using vector Snell law. N-BK7 and N-SF5 Sellmeier coefficients are sourced from SCHOTT; the included calculation window is conservatively limited to 404.7–1970.1 nm.</p><p><b>Limitations.</b> This is a sequential educational geometric ray tracer. It does not model coatings, polarisation, absorption, manufacturing tolerances, diffraction, a full optical catalogue, non-sequential stray rays or an optimised commercial prescription. Spot values are sampled geometric RMS radii, not MTF/PSF.</p>',
  },
  {
    id: 'experiments', label: 'Experiments', icon: 'experiments', group: 'Learn',
    title: 'Guided Experiments', subtitle: 'Ten hands-on investigations with live feedback.', view: 'hero', lab: null, experiments: true,
    controls: [], readouts: () => [], info: '',
  },
  {
    id: 'about', label: 'About', icon: 'about', group: 'Learn',
    title: 'About OPTIX LAB', subtitle: 'Models, conventions and honest limitations.', view: 'hero', viewMode: 'assembled', lab: null,
    controls: [], readouts: () => [],
    info: `<p><b>Models used.</b> Thin-lens imaging (real-is-positive). Paraxial ray-transfer matrices for a 5-group thin-element zoom solved numerically for 24–70 mm and internal focus to 0.38 m. Exact meridional Snell traces with Sellmeier dispersion for aberration ray diagrams. Thin-lens depth of field with CoC = diagonal/1500. Exposure via EV100. Blackbody-approximation white balance. Bilinear demosaicing. A first-order OIS controller.</p>
           <p><b>Surface analysis.</b> The engineering Surface Optics lab also demonstrates sequential spherical/plane Snell refraction with sourced SCHOTT Sellmeier coefficients and sampled geometric spot metrics. Its conservative model window is 404.7–1970.1 nm.</p>
           <p><b>Not modelled.</b> Real glass prescriptions of any commercial lens, thick-lens principal-plane offsets in the 3D geometry, diffraction, polarisation, sensor noise physics, or actual AF algorithms. Image-preview aberrations are illustrative approximations of the real effects.</p>
           <p><b>Conventions.</b> Optical axis +Z, sensor plane at z = 0, 1 world unit = 10 mm, optics in millimetres and radians.</p>
           <p>Shortcuts: <kbd>Space</kbd> play/pause · <kbd>E</kbd> explode · <kbd>C</kbd> cutaway · <kbd>1–5</kbd> views · <kbd>F</kbd> fullscreen · <kbd>Esc</kbd> deselect.</p>`,
  },
];

export const SECTION_BY_ID = Object.fromEntries(SECTIONS.map(s => [s.id, s]));
