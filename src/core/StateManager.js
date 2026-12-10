// OPTIX LAB — StateManager
// Single source of truth for simulation + UI state. Flat key/value store.
// Units: lengths in MILLIMETRES, angles in RADIANS (UI converts to degrees), time in SECONDS.

export const DEFAULT_STATE = Object.freeze({
  // navigation
  section: 'overview',
  selectedComponent: null,      // component id from LensAssembly / CameraModel, or null

  // lens / exposure (mm, seconds)
  focalLength: 50,              // 24..70
  fNumber: 2.8,                 // 1.4..22 (1/3 stops allowed); the reference zoom is limited to f/2.8 wide open
  focusDistance: 2500,          // subject-plane distance from SENSOR plane, mm. 380 (MFD) .. 100000 (≈∞)
  focusMode: 'MF',              // 'MF' | 'AF-S' | 'AF-C'
  focusPeaking: false,
  afTarget: 'mid',              // 'fg' | 'mid' | 'bg' | 'moving'
  sensorFormat: 'FF',           // 'FF' | 'APSC' | 'MFT' | '1in'
  cocMode: 'auto',              // 'auto' (diag/1500) | 'manual'
  coc: 0.030,                   // mm, used when cocMode === 'manual'
  shutter: 1 / 125,             // seconds
  iso: 100,
  whiteBalance: 5500,           // camera WB setting, kelvin
  sceneEV: 10,                  // scene luminance as EV100 that would give correct exposure (10 ≈ bright overcast; f/2.8 · 1/125 · ISO 100 ≈ EV 9.9)
  sceneLightTemp: 5500,         // kelvin of scene illumination

  // photography scene distances (mm from sensor)
  fgDistance: 1200,
  midDistance: 2500,
  bgDistance: 9000,

  // aperture shape
  bladeCount: 9,                // 0 = perfectly circular, otherwise 5|7|9|11
  bladeCurvature: 0.6,          // 0 = straight blades, 1 = fully rounded

  // stabilisation
  ois: false,
  shakeAmplitude: 0.25,         // degrees peak (UI unit, documented exception)
  shakeFrequency: 4,            // Hz

  // aberrations (booleans) + global strength 0..1
  abSpherical: false, abChromatic: false, abComa: false, abAstigmatism: false,
  abFieldCurvature: false, abBarrel: false, abPincushion: false, abVignetting: false, abFlare: false,
  aberrationStrength: 0.7,
  aberrationCompare: false,     // split before/after view

  // thin-lens ray lab
  lensType: 'convex',           // 'convex' | 'concave'
  thinF: 100,                   // mm (magnitude; sign applied by lensType)
  objectDistance: 300,          // mm, > 0
  objectHeight: 25,             // mm
  rayMode: 'thin',              // 'thin' | 'system' | 'spherical' | 'chromatic'
  showRays: { parallel: true, chief: true, focal: true, marginal: true },

  // 3D view
  viewMode: 'assembled',        // 'assembled' | 'exploded' | 'cutaway'
  explodeAmount: 0,             // 0..1 (animated)
  explodeDistance: 1,           // 0.3..2 multiplier
  ghostMode: false,
  lightPath: false,             // 3D light rays through the lens
  showLabels: true,

  // animation
  playing: true,
  animSpeed: 1,
  reducedMotion: false,
});

export class StateManager {
  constructor(initial = {}) {
    this._state = { ...DEFAULT_STATE, ...initial };
    this._subs = new Set(); // { keys:Set|null, fn }
    this._batching = 0;
    this._pending = new Set();
  }
  get(key) { return this._state[key]; }
  get all() { return this._state; }

  /** set({key: value, ...}) — notifies subscribers once per call with the set of changed keys. */
  set(patch, source = 'ui') {
    const changed = [];
    for (const [k, v] of Object.entries(patch)) {
      if (!(k in this._state)) console.warn(`[State] unknown key "${k}"`);
      if (this._state[k] !== v) { this._state[k] = v; changed.push(k); }
    }
    if (!changed.length) return;
    if (this._batching) { changed.forEach(k => this._pending.add(k)); return; }
    this._emit(new Set(changed), source);
  }
  batch(fn) {
    this._batching++;
    try { fn(); } finally {
      if (--this._batching === 0 && this._pending.size) {
        const keys = new Set(this._pending); this._pending.clear(); this._emit(keys, 'batch');
      }
    }
  }
  _emit(keys, source) {
    for (const s of [...this._subs]) {
      if (!s.keys || [...keys].some(k => s.keys.has(k))) {
        try { s.fn(this._state, keys, source); } catch (e) { console.error('[State] subscriber error', e); }
      }
    }
  }
  /** subscribe(fn) or subscribe(['key1','key2'], fn). Returns unsubscribe. */
  subscribe(keysOrFn, maybeFn) {
    const entry = typeof keysOrFn === 'function'
      ? { keys: null, fn: keysOrFn }
      : { keys: new Set(keysOrFn), fn: maybeFn };
    this._subs.add(entry);
    return () => this._subs.delete(entry);
  }
  reset(keys) {
    const patch = {};
    (keys || Object.keys(DEFAULT_STATE)).forEach(k => { patch[k] = DEFAULT_STATE[k]; });
    this.set(patch, 'reset');
  }
}

/** Tiny event bus for one-shot UI events (not state): 'component:select', 'toast', 'screenshot', 'experiment:step' … */
export class EventBus {
  constructor() { this._h = new Map(); }
  on(evt, fn) { if (!this._h.has(evt)) this._h.set(evt, new Set()); this._h.get(evt).add(fn); return () => this._h.get(evt).delete(fn); }
  emit(evt, payload) { (this._h.get(evt) || []).forEach(fn => { try { fn(payload); } catch (e) { console.error(`[Bus] ${evt}`, e); } }); }
}
