// OPTIX LAB — versioned, secret-free experiment configuration format.
import { DEFAULT_STATE } from '../core/StateManager.js';
import { SENSOR_FORMATS } from '../optics/SensorModel.js';

export const EXPERIMENT_SCHEMA_VERSION = 1;
export const MAX_EXPERIMENT_BYTES = 100_000;

// Only reproducible simulation parameters are exported. UI state, progress,
// chat history, provider credentials, and private notes are intentionally omitted.
export const EXPERIMENT_PARAMETER_KEYS = Object.freeze([
  'focalLength', 'fNumber', 'focusDistance', 'focusMode', 'focusPeaking', 'afTarget',
  'sensorFormat', 'cocMode', 'coc', 'shutter', 'iso', 'whiteBalance', 'sceneEV',
  'sceneLightTemp', 'fgDistance', 'midDistance', 'bgDistance', 'bladeCount',
  'bladeCurvature', 'ois', 'shakeAmplitude', 'shakeFrequency', 'abSpherical',
  'abChromatic', 'abComa', 'abAstigmatism', 'abFieldCurvature', 'abBarrel',
  'abPincushion', 'abVignetting', 'abFlare', 'aberrationStrength', 'aberrationCompare',
  'lensType', 'thinF', 'objectDistance', 'objectHeight', 'rayMode', 'showRays',
  'viewMode', 'explodeDistance', 'ghostMode', 'lightPath', 'showLabels',
]);

const ENUMS = {
  focusMode: ['MF', 'AF-S', 'AF-C'],
  afTarget: ['fg', 'mid', 'bg', 'moving'],
  sensorFormat: Object.keys(SENSOR_FORMATS),
  cocMode: ['auto', 'manual'],
  bladeCount: [0, 5, 7, 9, 11],
  lensType: ['convex', 'concave'],
  rayMode: ['thin', 'system', 'spherical', 'chromatic'],
  viewMode: ['assembled', 'exploded', 'cutaway'],
};

const RANGES = {
  focalLength: [24, 70], fNumber: [1.4, 22], focusDistance: [380, 100_000],
  coc: [0.001, 1], shutter: [1 / 8000, 30], iso: [25, 204_800],
  whiteBalance: [1_000, 40_000], sceneEV: [-5, 30], sceneLightTemp: [1_000, 40_000],
  fgDistance: [100, 100_000], midDistance: [100, 100_000], bgDistance: [100, 1_000_000],
  bladeCurvature: [0, 1], shakeAmplitude: [0, 5], shakeFrequency: [0.1, 30],
  aberrationStrength: [0, 1], thinF: [1, 2_000], objectDistance: [1, 100_000],
  objectHeight: [0.1, 500], explodeDistance: [0.3, 2],
};

const BOOLEAN_KEYS = EXPERIMENT_PARAMETER_KEYS.filter(key => typeof DEFAULT_STATE[key] === 'boolean');

function cloneJSON(value) {
  return JSON.parse(JSON.stringify(value));
}

function validateParameter(key, value) {
  if (key === 'showRays') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('showRays must be an object.');
    const allowed = ['parallel', 'chief', 'focal', 'marginal'];
    const entries = Object.entries(value);
    if (entries.some(([name, v]) => !allowed.includes(name) || typeof v !== 'boolean')) {
      throw new TypeError('showRays contains an unsupported key or non-boolean value.');
    }
    return Object.fromEntries(allowed.map(name => [name, value[name] ?? DEFAULT_STATE.showRays[name]]));
  }
  if (ENUMS[key]) {
    if (!ENUMS[key].includes(value)) throw new RangeError(`${key} has an unsupported value.`);
    return value;
  }
  if (RANGES[key]) {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${key} must be a finite number.`);
    const [min, max] = RANGES[key];
    if (value < min || value > max) throw new RangeError(`${key} must be between ${min} and ${max}.`);
    return value;
  }
  if (BOOLEAN_KEYS.includes(key)) {
    if (typeof value !== 'boolean') throw new TypeError(`${key} must be a boolean.`);
    return value;
  }
  if (key === 'aberrationCompare') {
    if (typeof value !== 'boolean') throw new TypeError(`${key} must be a boolean.`);
    return value;
  }
  throw new TypeError(`Unsupported experiment parameter: ${key}`);
}

/** Build a portable configuration from current application state. */
export function createExperimentConfig(state, { title = 'OPTIX LAB experiment', now = new Date() } = {}) {
  const parameters = {};
  for (const key of EXPERIMENT_PARAMETER_KEYS) {
    if (state[key] !== undefined) parameters[key] = cloneJSON(state[key]);
  }
  return {
    schemaVersion: EXPERIMENT_SCHEMA_VERSION,
    app: 'OPTIX LAB',
    appVersion: '0.1.0',
    title,
    createdAt: now.toISOString(),
    sourceLab: typeof state.section === 'string' ? state.section : 'overview',
    parameters,
    units: {
      focalLength: 'mm', focusDistance: 'mm', coc: 'mm', shutter: 's',
      whiteBalance: 'K', sceneLightTemp: 'K', fgDistance: 'mm', midDistance: 'mm',
      bgDistance: 'mm', shakeAmplitude: 'deg', shakeFrequency: 'Hz', thinF: 'mm',
      objectDistance: 'mm', objectHeight: 'mm',
    },
    modelNotes: [
      'OPTIX LAB is an educational optics application, not a prescription-grade optical-design solver.',
      'The reference zoom and paraxial ray models use documented thin-group approximations.',
      'Illustrative visual effects are not calibrated optical measurements.',
    ],
  };
}

/** Validate a parsed configuration and return only an allow-listed state patch. */
export function validateExperimentConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('Configuration must be a JSON object.');
  if (config.schemaVersion !== EXPERIMENT_SCHEMA_VERSION) throw new RangeError(`Unsupported schema version: ${config.schemaVersion}.`);
  if (config.app !== 'OPTIX LAB') throw new TypeError('This file is not an OPTIX LAB experiment.');
  if (!config.parameters || typeof config.parameters !== 'object' || Array.isArray(config.parameters)) {
    throw new TypeError('Configuration parameters are missing or invalid.');
  }
  const parameters = config.parameters;
  const unknown = Object.keys(parameters).filter(key => !EXPERIMENT_PARAMETER_KEYS.includes(key));
  if (unknown.length) throw new TypeError(`Unsupported parameter(s): ${unknown.join(', ')}.`);
  const patch = {};
  for (const [key, value] of Object.entries(parameters)) patch[key] = validateParameter(key, value);
  return patch;
}

/** Parse a JSON string/Blob payload, enforce a size limit, and validate before state changes. */
export function parseExperimentConfig(input) {
  const source = typeof input === 'string' ? input : String(input ?? '');
  const byteLength = new TextEncoder().encode(source).length;
  if (byteLength === 0 || byteLength > MAX_EXPERIMENT_BYTES) throw new RangeError('Configuration file is empty or exceeds the 100 KB limit.');
  let parsed;
  try { parsed = JSON.parse(source); }
  catch { throw new SyntaxError('The selected file is not valid JSON.'); }
  return validateExperimentConfig(parsed);
}

export function stringifyExperimentConfig(state, options) {
  return JSON.stringify(createExperimentConfig(state, options), null, 2);
}

const SHARE_HASH_PREFIX = '#optix=';
const MAX_SHARE_URL_LENGTH = 4_000;

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded) {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) throw new TypeError('Share link contains invalid characters.');
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encoded.length % 4) % 4);
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** Encode only validated, allow-listed simulation settings into a bounded URL fragment. */
export function createExperimentShareUrl(state, currentUrl = globalThis.location?.href || 'https://optix-lab.invalid/') {
  const config = stringifyExperimentConfig(state);
  const encoded = toBase64Url(config);
  const url = new URL(currentUrl);
  url.hash = `${SHARE_HASH_PREFIX}${encoded}`;
  if (url.href.length > MAX_SHARE_URL_LENGTH) throw new RangeError('This configuration is too large for a share link. Use JSON export instead.');
  return url.href;
}

/** Parse and validate a share fragment; returns a safe patch plus the original source lab. */
export function parseExperimentShareFragment(hash) {
  const value = String(hash || '');
  if (!value.startsWith(SHARE_HASH_PREFIX)) return null;
  const encoded = value.slice(SHARE_HASH_PREFIX.length);
  if (!encoded || encoded.length > MAX_SHARE_URL_LENGTH) throw new RangeError('Share fragment is empty or too large.');
  const source = fromBase64Url(encoded);
  const byteLength = new TextEncoder().encode(source).length;
  if (byteLength > MAX_EXPERIMENT_BYTES) throw new RangeError('Shared configuration exceeds the 100 KB limit.');
  const raw = JSON.parse(source);
  const patch = validateExperimentConfig(raw);
  const sourceLab = typeof raw.sourceLab === 'string' ? raw.sourceLab : 'overview';
  return { patch, sourceLab };
}


/** Export the supported state parameters as a unit-labelled, secret-free CSV table. */
export function createExperimentCSV(state, { now = new Date() } = {}) {
  const config = createExperimentConfig(state, { now });
  const quote = value => {
    const text = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = [
    ['metadata', 'key', 'value', 'unit'],
    ['app', 'name', config.app, ''],
    ['app', 'version', config.appVersion, ''],
    ['experiment', 'schemaVersion', config.schemaVersion, ''],
    ['experiment', 'title', config.title, ''],
    ['experiment', 'createdAt', config.createdAt, 'ISO 8601'],
    ['experiment', 'sourceLab', config.sourceLab, ''],
    ...Object.entries(config.parameters).map(([key, value]) => ['parameter', key, value, config.units[key] || '']),
    ['model', 'limitations', config.modelNotes.join(' | '), ''],
  ];
  return rows.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

/** Create a Markdown report from actual current values and deterministic derived calculations. */
export function createExperimentReport(state, { title = 'OPTIX LAB experiment report', now = new Date() } = {}) {
  const config = createExperimentConfig(state, { title, now });
  const entries = Object.entries(config.parameters);
  const unitMap = config.units;
  const parameterRows = entries.map(([key, value]) => `| ${key} | ${typeof value === 'object' ? JSON.stringify(value) : String(value)} | ${unitMap[key] || '—'} |`).join('\n');
  return `# ${config.title}\n\n- Created: ${config.createdAt}\n- Source lab: ${config.sourceLab}\n- Schema: ${config.schemaVersion}\n\n## Experiment inputs\n\n| Parameter | Value | Unit |\n|---|---:|---|\n${parameterRows}\n\n## Calculation conventions\n\n- Thin-lens equation uses the real-is-positive sign convention.\n- Lengths are expressed in millimetres; shutter time in seconds; colour temperatures in kelvin.\n- Depth-of-field uses the selected circle of confusion.\n- Exposure is calculated with the app's EV100 model.\n\n## Model limitations\n\n${config.modelNotes.map(note => `- ${note}`).join('\n')}\n\nThis report reproduces selected application settings. It does not certify optical performance or represent a commercial lens prescription.\n`;
}
