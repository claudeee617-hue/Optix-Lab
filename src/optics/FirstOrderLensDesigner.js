// OPTIX LAB — First-order thin-element lens designer.
// This is an educational paraxial calculator, not a thick-lens prescription solver.
import { ParaxialSystem, multiply, matrixTranslate } from './RayTracer.js';

export const LENS_DESIGN_SCHEMA_VERSION = 1;
export const MAX_LENS_ELEMENTS = 8;

const finite = (value, label, min, max) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${label} must be a finite number between ${min} and ${max}.`);
  }
  return value;
};

/** Validate and normalise a user-authored sequence of ideal thin lenses (all lengths in mm). */
export function validateLensDesign(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Lens design must be an object.');
  if (input.schemaVersion !== LENS_DESIGN_SCHEMA_VERSION) throw new RangeError('Unsupported lens-design schema version.');
  if (!Array.isArray(input.elements) || input.elements.length < 1 || input.elements.length > MAX_LENS_ELEMENTS) {
    throw new RangeError(`A design must contain between 1 and ${MAX_LENS_ELEMENTS} elements.`);
  }
  const ids = new Set();
  let previousZ = -Infinity;
  const elements = input.elements.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new TypeError(`Element ${index + 1} is invalid.`);
    const id = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,24}$/.test(item.id) ? item.id : `L${index + 1}`;
    if (ids.has(id)) throw new RangeError(`Duplicate lens element id: ${id}.`);
    ids.add(id);
    const z = finite(item.z, `${id} position`, 0, 100_000);
    if (z <= previousZ) throw new RangeError('Lens positions must be strictly increasing in light-travel order.');
    previousZ = z;
    const f = finite(item.f, `${id} focal length`, -100_000, 100_000);
    if (Math.abs(f) < 0.1) throw new RangeError(`${id} focal length magnitude must be at least 0.1 mm.`);
    const clearRadius = finite(item.clearRadius, `${id} clear-aperture radius`, 0.1, 500);
    return { id, z, f, clearRadius };
  });
  const objectDistance = finite(input.objectDistance, 'Object distance', 1, 1_000_000);
  const objectHeight = finite(input.objectHeight, 'Object height', -10_000, 10_000);
  const rayCount = input.rayCount ?? 7;
  if (!Number.isInteger(rayCount) || rayCount < 3 || rayCount > 31 || rayCount % 2 === 0) {
    throw new RangeError('Ray count must be an odd integer from 3 to 31.');
  }
  return {
    schemaVersion: LENS_DESIGN_SCHEMA_VERSION,
    title: typeof input.title === 'string' ? input.title.slice(0, 80) : 'Untitled first-order design',
    objectDistance,
    objectHeight,
    rayCount,
    elements,
  };
}

/**
 * Solve paraxial first-order properties and trace a meridional ray fan.
 * Coordinate convention: light travels in +z; the object plane is at z=-objectDistance.
 */
export function analyseLensDesign(rawDesign) {
  const design = validateLensDesign(rawDesign);
  const system = new ParaxialSystem(design.elements, { imageZ: design.elements.at(-1).z });
  const systemMatrix = system.systemMatrix();
  const objectToLast = multiply(systemMatrix, matrixTranslate(design.objectDistance));
  const [A, B] = objectToLast[0];
  const [C, D] = objectToLast[1];
  const epsilon = 1e-12;
  const afocal = Math.abs(C) < epsilon;
  const imageAtInfinity = Math.abs(D) < epsilon;
  const efl = Math.abs(C) < epsilon ? Infinity : -1 / C;
  const bfd = Math.abs(C) < epsilon ? Infinity : -systemMatrix[0][0] / systemMatrix[1][0];
  const ffd = Math.abs(C) < epsilon ? Infinity : -systemMatrix[1][1] / systemMatrix[1][0];
  const imageDistance = imageAtInfinity ? Infinity : -B / D;
  const magnification = imageAtInfinity ? Infinity : A + imageDistance * C;
  const lastZ = design.elements.at(-1).z;
  const imageZ = Number.isFinite(imageDistance) ? lastZ + imageDistance : Infinity;
  const entranceRadius = design.elements[0].clearRadius;
  const rays = [];
  for (let i = 0; i < design.rayCount; i++) {
    const pupilY = -entranceRadius + (2 * entranceRadius * i) / (design.rayCount - 1);
    const slope = (pupilY - design.objectHeight) / design.objectDistance;
    const traced = system.trace({ y: design.objectHeight, u: slope, zStart: design.elements[0].z - design.objectDistance });
    const points = traced.points.map(p => ({ ...p, virtual: false }));
    if (Number.isFinite(imageZ) && imageZ < lastZ - epsilon) {
      const lastPoint = points.at(-1);
      points.push({ z: imageZ, y: lastPoint.y + traced.exitSlope * (imageZ - lastPoint.z), virtual: true });
    } else if (Number.isFinite(imageZ) && imageZ > lastZ + epsilon && points.at(-1).z < imageZ) {
      points.push({ z: imageZ, y: points.at(-1).y + traced.exitSlope * (imageZ - points.at(-1).z), virtual: false });
    }
    rays.push({ id: `R${i + 1}`, entranceHeight: pupilY, points, vignetted: traced.vignetted, vignettedAt: traced.vignettedAt, exitSlope: traced.exitSlope });
  }
  const rayHeightTable = design.elements.map((element, index) => ({
    elementId: element.id,
    zMm: element.z,
    apertureRadiusMm: element.clearRadius,
    rays: rays.map(ray => ({ rayId: ray.id, heightMm: ray.points[index + 1]?.y ?? null, vignetted: ray.vignettedAt === element.id })),
  }));
  const vignettedRayCount = rays.filter(ray => ray.vignetted).length;
  return {
    design,
    matrix: systemMatrix,
    afocal,
    eflMm: efl,
    bfdMm: bfd,
    ffdMm: ffd,
    imageDistanceMm: imageDistance,
    imageZMm: imageZ,
    magnification,
    imageHeightMm: Number.isFinite(magnification) ? magnification * design.objectHeight : Infinity,
    imageType: imageAtInfinity ? 'at-infinity' : imageDistance > 0 ? 'real' : 'virtual',
    rays,
    rayHeightTable,
    vignettedRayCount,
    isParaxialThinElementModel: true,
    limitations: [
      'Ideal thin lenses in air; no centre thickness or surface curvature.',
      'Paraxial slopes and heights; no aberration or diffraction prediction.',
      'Clear apertures are clipping stops; no real glass prescription is implied.',
    ],
  };
}

export function exportLensDesign(design) {
  return JSON.stringify(validateLensDesign(design), null, 2);
}

export function importLensDesign(source) {
  const text = String(source ?? '');
  if (!text.trim() || new TextEncoder().encode(text).length > 100_000) throw new RangeError('Lens-design file is empty or exceeds 100 KB.');
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new SyntaxError('Lens design is not valid JSON.'); }
  return validateLensDesign(parsed);
}

export function lensDesignCSV(result) {
  const header = ['ray_id', 'element_id', 'z_mm', 'height_mm', 'vignetted_at_element'];
  const rows = [header.join(',')];
  for (const element of result.rayHeightTable) for (const ray of element.rays) {
    rows.push([ray.rayId, element.elementId, element.zMm, ray.heightMm ?? '', ray.vignetted ? 'true' : 'false'].join(','));
  }
  return rows.join('\n');
}


/** Build a standalone SVG from calculated paraxial ray coordinates (no embedded scripts or external assets). */
export function lensDesignSVG(result) {
  if (!result || !result.design || !Array.isArray(result.rays) || !Array.isArray(result.design.elements)) {
    throw new TypeError('A calculated first-order lens result is required.');
  }
  const escape = value => String(value).replace(/[&<>\"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&apos;' }[char]));
  const points = result.rays.flatMap(ray => ray.points || []);
  if (!points.length) throw new TypeError('The lens result contains no ray coordinates.');
  const xValues = [...points.map(point => point.z), ...result.design.elements.map(element => element.z), Number.isFinite(result.imageZMm) ? result.imageZMm : 0];
  const yValues = [...points.map(point => point.y), ...result.design.elements.flatMap(element => [-element.clearRadius, element.clearRadius])];
  const xMin = Math.min(-result.design.objectDistance, ...xValues);
  const xMax = Math.max(...xValues, result.design.elements.at(-1).z + 30);
  const yMax = Math.max(1, ...yValues.map(value => Math.abs(value))) * 1.18;
  const width = 1120, height = 640, margin = 70;
  const sx = value => margin + ((value - xMin) / Math.max(1, xMax - xMin)) * (width - margin * 2);
  const sy = value => height / 2 - (value / yMax) * (height * 0.42);
  const lensLines = result.design.elements.map(element => {
    const x = sx(element.z), top = sy(element.clearRadius), bottom = sy(-element.clearRadius);
    return `<line x1="${x}" y1="${top}" x2="${x}" y2="${bottom}" stroke="#94a3b8" stroke-width="8" stroke-linecap="round"/><text x="${x}" y="${height - 24}" fill="#cbd5e1" text-anchor="middle" font-size="14">${escape(element.id)} · ${element.f} mm</text>`;
  }).join('');
  const rays = result.rays.map((ray, index) => {
    const segments = [];
    for (let i = 1; i < ray.points.length; i++) {
      const previous = ray.points[i - 1], current = ray.points[i];
      segments.push(`<line x1="${sx(previous.z)}" y1="${sy(previous.y)}" x2="${sx(current.z)}" y2="${sy(current.y)}" stroke="hsl(${(index * 49) % 360} 82% 64%)" stroke-width="2.2" fill="none"${current.virtual ? ' stroke-dasharray="6 5"' : ''}/>`);
    }
    return segments.join('');
  }).join('');
  const imagePlane = Number.isFinite(result.imageZMm)
    ? `<line x1="${sx(result.imageZMm)}" y1="${margin}" x2="${sx(result.imageZMm)}" y2="${height - margin}" stroke="#f8fafc" stroke-dasharray="4 7" opacity="0.65"/><text x="${sx(result.imageZMm)}" y="${margin - 14}" fill="#f8fafc" text-anchor="middle" font-size="13">Image plane</text>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Paraxial ray diagram for ${escape(result.design.title)}">\n<title>${escape(result.design.title)} — OPTIX LAB first-order ray diagram</title>\n<rect width="100%" height="100%" fill="#0b1220"/>\n<line x1="${margin}" y1="${sy(0)}" x2="${width - margin}" y2="${sy(0)}" stroke="#64748b" stroke-width="1.5"/>\n${lensLines}\n${rays}\n${imagePlane}\n<text x="${margin}" y="30" fill="#e2e8f0" font-size="18">${escape(result.design.title)} · First-order paraxial model</text>\n<text x="${margin}" y="${height - 8}" fill="#94a3b8" font-size="12">Distances and ray heights in mm · geometric/paraxial educational model; not a prescription-grade solver</text>\n</svg>`;
}

/** Compare two independently validated first-order lens designs. Delta = B − A. */
export function compareLensDesigns(designA, designB) {
  const a = analyseLensDesign(designA);
  const b = analyseLensDesign(designB);
  const delta = (left, right) => Number.isFinite(left) && Number.isFinite(right) ? right - left : null;
  return {
    A: a,
    B: b,
    deltaBMinusA: {
      eflMm: delta(a.eflMm, b.eflMm),
      bfdMm: delta(a.bfdMm, b.bfdMm),
      ffdMm: delta(a.ffdMm, b.ffdMm),
      imageDistanceMm: delta(a.imageDistanceMm, b.imageDistanceMm),
      magnification: delta(a.magnification, b.magnification),
      imageHeightMm: delta(a.imageHeightMm, b.imageHeightMm),
      vignettedRayCount: b.vignettedRayCount - a.vignettedRayCount,
    },
    assumptions: [
      'Both designs are independently evaluated using the same real-is-positive sign convention and paraxial thin-lens model.',
      'Comparison deltas are B minus A; null means one or both values are infinite or not defined.',
      'This is a parameter/result comparison, not an optical optimisation or prescription-grade merit function.',
    ],
  };
}
