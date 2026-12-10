// OPTIX LAB — sequential spherical/plane refracting-surface ray tracer.
// Coordinates: x is the optical axis (light travels +x); y/z are transverse (mm).
// Radius convention: R > 0 means the sphere centre lies to the right of the surface vertex.
// This is geometric meridional/conical ray tracing in a rotationally symmetric system;
// it is not a diffraction, coating, polarisation, or full commercial prescription solver.

export const SURFACE_RAY_SCHEMA_VERSION = 1;
export const MAX_REFRACTING_SURFACES = 16;
export const MAX_RAY_FAN_COUNT = 512;

const EPS = 1e-10;
const MAX_ABS_COORDINATE_MM = 1e7;

const MATERIALS = Object.freeze({
  'N-BK7': Object.freeze({
    id: 'N-BK7',
    name: 'SCHOTT N-BK7',
    sellmeierB: [1.03961212, 0.231792344, 1.01046945],
    sellmeierC: [0.00600069867, 0.0200179144, 103.560653],
    // Shared tabulated wavelength window used by both included glasses; avoids extrapolation.
    wavelengthRangeNm: [404.7, 1970.1],
    source: 'SCHOTT optical glass data / N-BK7 data sheet',
    sourceUrl: 'https://us.shop.schott.com/advanced-optics/en/Optical-Glass/SCHOTT-N-BK7/c/glass-SCHOTT%20N-BK7%C2%AE',
  }),
  'N-SF5': Object.freeze({
    id: 'N-SF5',
    name: 'SCHOTT N-SF5',
    sellmeierB: [1.524818890, 0.187085527, 1.427290150],
    sellmeierC: [0.011254756, 0.0588995392, 129.14167500],
    wavelengthRangeNm: [404.7, 1970.1],
    source: 'SCHOTT optical glass data / N-SF5 data sheet',
    sourceUrl: 'https://us.shop.schott.com/advanced-optics/en/Optical-Glass/N-SF5/c/glass-N-SF5',
  }),
});

export const DISPERSION_MATERIALS = Object.freeze(Object.values(MATERIALS).map(material => ({
  ...material,
  sellmeierB: [...material.sellmeierB],
  sellmeierC: [...material.sellmeierC],
  wavelengthRangeNm: [...material.wavelengthRangeNm],
})));

const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const length = v => Math.hypot(v.x, v.y, v.z);
const scale = (v, s) => ({ x: v.x * s, y: v.y * s, z: v.z * s });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const normalize = v => {
  const n = length(v);
  if (!Number.isFinite(n) || n <= EPS) throw new RangeError('Ray direction must be non-zero and finite.');
  return scale(v, 1 / n);
};

/** Return the Sellmeier refractive index for a supported SCHOTT glass and wavelength in nm. */
export function sellmeierIndex(wavelengthNm, materialId = 'N-BK7') {
  const material = MATERIALS[materialId];
  if (!material) throw new RangeError(`Unsupported glass material: ${materialId}.`);
  const [minNm, maxNm] = material.wavelengthRangeNm;
  if (!isFiniteNumber(wavelengthNm) || wavelengthNm < minNm || wavelengthNm > maxNm) {
    throw new RangeError(`${materialId} model is limited to ${minNm}–${maxNm} nm; wavelength was not extrapolated.`);
  }
  const lambdaUmSquared = (wavelengthNm / 1000) ** 2;
  let nSquared = 1;
  for (let i = 0; i < 3; i++) {
    const denominator = lambdaUmSquared - material.sellmeierC[i];
    if (Math.abs(denominator) < EPS) throw new RangeError('Wavelength is too close to a Sellmeier pole.');
    nSquared += material.sellmeierB[i] * lambdaUmSquared / denominator;
  }
  if (!(nSquared > 0) || !Number.isFinite(nSquared)) throw new RangeError('Sellmeier calculation produced a non-physical index.');
  return Math.sqrt(nSquared);
}

/** Apply sourced Sellmeier glass data to surfaces marked with a supported material ID. */
export function surfaceSystemAtWavelength(input, wavelengthNm) {
  const system = validateSurfaceSystem(input);
  return {
    ...system,
    wavelengthNm,
    surfaces: system.surfaces.map(surface => ({
      ...surface,
      nAfter: MATERIALS[surface.materialId] ? sellmeierIndex(wavelengthNm, surface.materialId) : surface.nAfter,
    })),
  };
}

/** Validate a sequential list of rotationally symmetric spherical or plane surfaces. */
export function validateSurfaceSystem(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Surface system must be an object.');
  if (input.schemaVersion !== SURFACE_RAY_SCHEMA_VERSION) throw new RangeError('Unsupported surface-system schema version.');
  if (!Array.isArray(input.surfaces) || input.surfaces.length < 1 || input.surfaces.length > MAX_REFRACTING_SURFACES) {
    throw new RangeError(`Surface system must contain 1–${MAX_REFRACTING_SURFACES} surfaces.`);
  }
  let previousX = -Infinity;
  const ids = new Set();
  const surfaces = input.surfaces.map((surface, index) => {
    if (!surface || typeof surface !== 'object' || Array.isArray(surface)) throw new TypeError(`Surface ${index + 1} is invalid.`);
    const id = typeof surface.id === 'string' && /^[a-zA-Z0-9_-]{1,24}$/.test(surface.id) ? surface.id : `S${index + 1}`;
    if (ids.has(id)) throw new RangeError(`Duplicate surface id: ${id}.`);
    ids.add(id);
    const x = surface.x;
    if (!isFiniteNumber(x) || Math.abs(x) > MAX_ABS_COORDINATE_MM || x <= previousX) throw new RangeError(`Surface ${id} x must be finite and strictly increasing.`);
    previousX = x;
    const radiusMm = surface.radiusMm === null || surface.radiusMm === 'plane' ? Infinity : surface.radiusMm;
    if (radiusMm !== Infinity && (!isFiniteNumber(radiusMm) || Math.abs(radiusMm) < 0.1 || Math.abs(radiusMm) > 1e7)) {
      throw new RangeError(`${id} radius must be a signed finite value with |R| ≥ 0.1 mm, or null for a plane.`);
    }
    const clearRadiusMm = surface.clearRadiusMm;
    if (!isFiniteNumber(clearRadiusMm) || clearRadiusMm < 0.1 || clearRadiusMm > 500) throw new RangeError(`${id} clear radius must be between 0.1 and 500 mm.`);
    const nAfter = surface.nAfter;
    if (!isFiniteNumber(nAfter) || nAfter < 1 || nAfter > 3) throw new RangeError(`${id} refractive index must be at least 1 and at most 3.`);
    return {
      id,
      x,
      radiusMm,
      clearRadiusMm,
      nAfter,
      materialId: typeof surface.materialId === 'string' ? surface.materialId.slice(0, 32) : 'custom',
    };
  });
  return { schemaVersion: SURFACE_RAY_SCHEMA_VERSION, title: String(input.title ?? 'Spherical surface system').slice(0, 80), surfaces };
}

function intersectSurface(ray, surface) {
  if (surface.radiusMm === Infinity) {
    if (Math.abs(ray.dx) <= EPS) return { status: 'missed-surface' };
    const t = (surface.x - ray.x) / ray.dx;
    if (t < -EPS) return { status: 'missed-surface' };
    return { status: 'hit', t: Math.max(0, t), point: add({ x: ray.x, y: ray.y, z: ray.z }, scale({ x: ray.dx, y: ray.dy, z: ray.dz }, Math.max(0, t))), normal: { x: -1, y: 0, z: 0 } };
  }

  const centre = { x: surface.x + surface.radiusMm, y: 0, z: 0 };
  const origin = { x: ray.x, y: ray.y, z: ray.z };
  const offset = subtract(origin, centre);
  const direction = { x: ray.dx, y: ray.dy, z: ray.dz };
  const b = dot(offset, direction);
  const c = dot(offset, offset) - surface.radiusMm ** 2;
  const discriminant = b * b - c;
  if (discriminant < -EPS) return { status: 'missed-surface' };
  const root = Math.sqrt(Math.max(0, discriminant));
  // Choose the spherical branch containing the vertex, not the far side of the sphere.
  const t = surface.radiusMm > 0 ? -b - root : -b + root;
  if (t < -EPS || !Number.isFinite(t)) return { status: 'missed-surface' };
  const point = add(origin, scale(direction, Math.max(0, t)));
  let normal = normalize(subtract(point, centre));
  if (dot(normal, direction) > 0) normal = scale(normal, -1);
  return { status: 'hit', t: Math.max(0, t), point, normal };
}

function refract(direction, normal, nIncident, nTransmitted) {
  const eta = nIncident / nTransmitted;
  const cosIncident = -dot(normal, direction);
  const k = 1 - eta * eta * (1 - cosIncident * cosIncident);
  if (k < -EPS) return { status: 'total-internal-reflection', discriminant: k };
  const factor = eta * cosIncident - Math.sqrt(Math.max(0, k));
  return { status: 'refracted', direction: normalize(add(scale(direction, eta), scale(normal, factor))) };
}

/** Trace one ray sequentially through surfaces. Ray direction is normalised internally. */
export function traceSequentialRay({ ray, surfaces: rawSurfaces, nIncident = 1 }) {
  const system = validateSurfaceSystem({ schemaVersion: SURFACE_RAY_SCHEMA_VERSION, surfaces: rawSurfaces });
  if (!ray || typeof ray !== 'object') throw new TypeError('Ray is required.');
  for (const key of ['x', 'y', 'z']) if (!isFiniteNumber(ray[key]) || Math.abs(ray[key]) > MAX_ABS_COORDINATE_MM) throw new RangeError(`Ray ${key} coordinate is invalid.`);
  for (const key of ['dx', 'dy', 'dz']) if (!isFiniteNumber(ray[key])) throw new RangeError(`Ray ${key} direction ${key} is invalid.`);
  if (!isFiniteNumber(nIncident) || nIncident < 1 || nIncident > 3) throw new RangeError('Incident refractive index must be between 1 and 3.');
  let direction = normalize({ x: ray.dx, y: ray.dy, z: ray.dz });
  if (direction.x <= EPS) throw new RangeError('Sequential tracing requires light to travel in the +x direction.');
  let point = { x: ray.x, y: ray.y, z: ray.z };
  let currentIndex = nIncident;
  const points = [{ ...point, surfaceId: null, n: currentIndex }];
  const surfaces = [];
  for (const surface of system.surfaces) {
    const hit = intersectSurface({ ...point, dx: direction.x, dy: direction.y, dz: direction.z }, surface);
    if (hit.status !== 'hit') return { status: 'missed-surface', failedSurface: surface.id, points, surfaces, exitDirection: direction, finalIndex: currentIndex };
    const radialHeightMm = Math.hypot(hit.point.y, hit.point.z);
    if (radialHeightMm > surface.clearRadiusMm + EPS) {
      points.push({ ...hit.point, surfaceId: surface.id, n: currentIndex, clipped: true });
      return { status: 'aperture-clipped', failedSurface: surface.id, points, surfaces, exitDirection: direction, finalIndex: currentIndex, clippedAt: surface.id, radialHeightMm, clearRadiusMm: surface.clearRadiusMm };
    }
    const result = refract(direction, hit.normal, currentIndex, surface.nAfter);
    points.push({ ...hit.point, surfaceId: surface.id, n: currentIndex });
    surfaces.push({ id: surface.id, incidenceIndex: currentIndex, transmittedIndex: surface.nAfter, radialHeightMm, incidenceAngleRad: Math.acos(Math.min(1, Math.max(-1, -dot(hit.normal, direction)))) });
    if (result.status !== 'refracted') {
      return { status: 'total-internal-reflection', failedSurface: surface.id, points, surfaces, exitDirection: direction, finalIndex: currentIndex, discriminant: result.discriminant };
    }
    point = hit.point;
    direction = result.direction;
    currentIndex = surface.nAfter;
    if (direction.x <= EPS) return { status: 'reversed', failedSurface: surface.id, points, surfaces, exitDirection: direction, finalIndex: currentIndex };
  }
  return { status: 'complete', points, surfaces, exitDirection: direction, finalIndex: currentIndex, lastPoint: point };
}

/** Extend a successfully traced ray to a plane x = sensorPlaneX. */
export function intersectSensorPlane(trace, sensorPlaneX) {
  if (!trace || trace.status !== 'complete') return null;
  if (!isFiniteNumber(sensorPlaneX) || sensorPlaneX <= trace.lastPoint.x) throw new RangeError('Sensor plane must be downstream of the last refracting surface.');
  const t = (sensorPlaneX - trace.lastPoint.x) / trace.exitDirection.x;
  return {
    x: sensorPlaneX,
    y: trace.lastPoint.y + trace.exitDirection.y * t,
    z: trace.lastPoint.z + trace.exitDirection.z * t,
  };
}

/** Create a deterministic object-point ray fan through a pupil disk and measure its geometric spot. */
export function analyseGeometricSpot({ surfaces: rawSurfaces, object, sensorPlaneX, rings = 4, spokes = 16, nIncident = 1 }) {
  const system = validateSurfaceSystem({ schemaVersion: SURFACE_RAY_SCHEMA_VERSION, surfaces: rawSurfaces });
  if (!object || !['x', 'y', 'z'].every(key => isFiniteNumber(object[key]))) throw new TypeError('Object point x/y/z must be finite.');
  if (!Number.isInteger(rings) || rings < 1 || rings > 8 || !Number.isInteger(spokes) || spokes < 4 || spokes > 64) throw new RangeError('Spot sampling must use 1–8 rings and 4–64 spokes.');
  const first = system.surfaces[0];
  if (object.x >= first.x) throw new RangeError('Object point must be before the first surface.');
  if (!isFiniteNumber(sensorPlaneX) || sensorPlaneX <= system.surfaces.at(-1).x) throw new RangeError('Sensor plane must be downstream of all surfaces.');
  const pupilRadius = first.clearRadiusMm;
  const rays = [];
  const samples = [{ y: 0, z: 0 }];
  for (let ring = 1; ring <= rings; ring++) {
    const radius = pupilRadius * ring / rings;
    const count = ring === rings ? spokes : spokes;
    for (let spoke = 0; spoke < count; spoke++) {
      const angle = 2 * Math.PI * spoke / count;
      samples.push({ y: radius * Math.cos(angle), z: radius * Math.sin(angle) });
    }
  }
  for (let i = 0; i < samples.length; i++) {
    const target = { x: first.x, y: samples[i].y, z: samples[i].z };
    const direction = normalize(subtract(target, object));
    const trace = traceSequentialRay({ ray: { ...object, dx: direction.x, dy: direction.y, dz: direction.z }, surfaces: system.surfaces, nIncident });
    const intercept = intersectSensorPlane(trace, sensorPlaneX);
    rays.push({ id: `R${i + 1}`, trace, intercept });
  }
  const valid = rays.filter(ray => ray.intercept);
  if (valid.length) {
    const meanY = valid.reduce((sum, ray) => sum + ray.intercept.y, 0) / valid.length;
    const meanZ = valid.reduce((sum, ray) => sum + ray.intercept.z, 0) / valid.length;
    const rmsRadiusMm = Math.sqrt(valid.reduce((sum, ray) => sum + (ray.intercept.y - meanY) ** 2 + (ray.intercept.z - meanZ) ** 2, 0) / valid.length);
    return {
      sensorPlaneX,
      rayCount: rays.length,
      transmittedRayCount: valid.length,
      clippedRayCount: rays.filter(ray => ray.trace.status === 'aperture-clipped').length,
      missedRayCount: rays.filter(ray => ray.trace.status === 'missed-surface').length,
      totalInternalReflectionCount: rays.filter(ray => ray.trace.status === 'total-internal-reflection').length,
      centroidMm: { y: meanY, z: meanZ },
      rmsRadiusMm,
      rays,
      limitations: ['Geometric spot from a finite meridional/radial ray sample; not a diffraction PSF or MTF.', 'Ideal rotationally symmetric spherical/plane surfaces; no coatings, polarisation, glass absorption, manufacturing tolerances or non-sequential stray rays.', 'Material index is constant for each trace and assumes the stated wavelength.'],
    };
  }
  return { sensorPlaneX, rayCount: rays.length, transmittedRayCount: 0, clippedRayCount: rays.filter(ray => ray.trace.status === 'aperture-clipped').length, missedRayCount: rays.filter(ray => ray.trace.status === 'missed-surface').length, totalInternalReflectionCount: rays.filter(ray => ray.trace.status === 'total-internal-reflection').length, centroidMm: null, rmsRadiusMm: null, rays, limitations: ['No ray reached the sensor plane; the design may be fully clipped, missed, or internally reflected.'] };
}

/** Scan a finite sensor-plane range for the minimum sampled geometric RMS spot radius. */
export function scanGeometricBestFocus({ surfaceSystem: rawSystem, object, sensorPlanesMm, wavelengthNm, rings = 3, spokes = 12, nIncident = 1 }) {
  if (!Array.isArray(sensorPlanesMm) || sensorPlanesMm.length < 3 || sensorPlanesMm.length > 100) throw new RangeError('Best-focus scan requires 3–100 candidate sensor planes.');
  const system = surfaceSystemAtWavelength(rawSystem, wavelengthNm);
  const lastX = system.surfaces.at(-1).x;
  const planes = sensorPlanesMm.map(value => {
    if (!isFiniteNumber(value) || value <= lastX) throw new RangeError('Every candidate sensor plane must be downstream of all surfaces.');
    return value;
  });
  let best = null;
  const samples = planes.map(sensorPlaneX => {
    const spot = analyseGeometricSpot({ surfaces: system.surfaces, object, sensorPlaneX, rings, spokes, nIncident });
    const row = { sensorPlaneX, rmsRadiusMm: spot.rmsRadiusMm, transmittedRayCount: spot.transmittedRayCount, clippedRayCount: spot.clippedRayCount };
    if (Number.isFinite(spot.rmsRadiusMm) && (!best || spot.rmsRadiusMm < best.rmsRadiusMm)) best = { ...row, spot };
    return row;
  });
  return { wavelengthNm, best, samples, scanLimitReached: !!best && (best.sensorPlaneX === planes[0] || best.sensorPlaneX === planes.at(-1)) };
}

/** Compare the sampled geometric best-focus plane across wavelengths. */
export function analyseChromaticFocus({ surfaceSystem, object, sensorPlanesMm, wavelengthsNm = [486.1, 587.6, 656.3], rings = 3, spokes = 12 }) {
  if (!Array.isArray(wavelengthsNm) || wavelengthsNm.length < 2 || wavelengthsNm.length > 9) throw new RangeError('Choose between 2 and 9 wavelengths.');
  const seen = new Set();
  const results = wavelengthsNm.map(wavelengthNm => {
    if (!isFiniteNumber(wavelengthNm) || seen.has(wavelengthNm)) throw new RangeError('Wavelengths must be unique finite values in nm.');
    seen.add(wavelengthNm);
    return scanGeometricBestFocus({ surfaceSystem, object, sensorPlanesMm, wavelengthNm, rings, spokes });
  });
  const valid = results.filter(item => item.best);
  const focusPositions = valid.map(item => item.best.sensorPlaneX);
  return {
    results,
    longitudinalFocusSpreadMm: focusPositions.length > 1 ? Math.max(...focusPositions) - Math.min(...focusPositions) : null,
    limitations: ['Best focus is the minimum RMS radius among the supplied discrete sensor-plane samples; it is not a continuous optimisation.', 'Geometric ray spot is not a diffraction PSF or MTF.', 'Results are restricted to the selected Sellmeier data and model wavelength window.'],
  };
}

/** Trace one validated surface prescription at several wavelengths; material indices are recalculated locally. */
export function analyseChromaticSpots({ surfaceSystem, object, sensorPlaneX, wavelengthsNm = [486.1, 587.6, 656.3], rings = 4, spokes = 16, nIncident = 1 }) {
  if (!Array.isArray(wavelengthsNm) || wavelengthsNm.length < 2 || wavelengthsNm.length > 9) {
    throw new RangeError('Choose between 2 and 9 wavelengths.');
  }
  const seen = new Set();
  const results = wavelengthsNm.map(wavelengthNm => {
    if (!isFiniteNumber(wavelengthNm) || seen.has(wavelengthNm)) throw new RangeError('Wavelengths must be unique finite values in nm.');
    seen.add(wavelengthNm);
    const system = surfaceSystemAtWavelength(surfaceSystem, wavelengthNm);
    const spot = analyseGeometricSpot({ surfaces: system.surfaces, object, sensorPlaneX, rings, spokes, nIncident });
    return { wavelengthNm, spot };
  });
  const focus = results.filter(item => item.spot.centroidMm);
  const centroids = focus.map(item => ({ wavelengthNm: item.wavelengthNm, ...item.spot.centroidMm }));
  return {
    results,
    centroidSpreadMm: centroids.length > 1 ? Math.hypot(
      Math.max(...centroids.map(item => item.y)) - Math.min(...centroids.map(item => item.y)),
      Math.max(...centroids.map(item => item.z)) - Math.min(...centroids.map(item => item.z)),
    ) : null,
    limitations: ['Each wavelength is traced independently using the selected Sellmeier model.', 'This output is a geometric chromatic spot comparison, not a calibrated spectral image or diffraction MTF.', 'Glass coefficient provenance and the conservative 404.7–1970.1 nm computation window are recorded with each supported material.'],
  };
}

export function surfaceSystemJSON(surfaceSystem) {
  const system = validateSurfaceSystem(surfaceSystem);
  return JSON.stringify(system, null, 2);
}
