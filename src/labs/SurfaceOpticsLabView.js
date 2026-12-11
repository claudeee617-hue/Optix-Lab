// OPTIX LAB — sequential spherical-surface optics lab.
// All indices, refraction, ray intersections and geometric spot metrics come from pure optics modules.
import {
  sellmeierIndex, analyseGeometricSpot, analyseChromaticFocus, surfaceSystemJSON,
} from '../optics/SurfaceRayTracer.js';

const WAVELENGTHS = [486.1, 587.6, 656.3];
const DEFAULTS = Object.freeze({
  material: 'N-BK7', R1: 60, R2: -60, thickness: 10, aperture: 14,
  objectDistance: 250, sensorDistance: 62, wavelength: 587.6,
});

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wavelengthColor(nm) {
  if (nm < 510) return '#70a9ff';
  if (nm < 610) return '#69e6b3';
  return '#ff8b7f';
}

function finiteInput(input, min, max, label) {
  const value = Number(input.value);
  if (!Number.isFinite(value) || value < min || value > max) throw new RangeError(`${label} must be between ${min} and ${max}.`);
  return value;
}

export class SurfaceOpticsLabView {
  constructor(host, ctx) {
    this.host = host;
    this.ctx = ctx;
    this.params = { ...DEFAULTS };
    this.result = null;
    this.focusResult = null;
    this.time = 0;
    this._reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._build();
    this.calculate();
    this._resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    this._resizeObserver?.observe(this.canvas.parentElement);
  }

  _build() {
    this.host.innerHTML = `
      <div class="surface-optics-view">
        <div class="surface-optics-toolbar">
          <div><strong>Sequential surface ray tracer</strong><small>Spherical/plane interfaces · vector Snell law · millimetres</small></div>
          <div class="surface-optics-actions">
            <button class="btn sm" type="button" data-reset>Reset preset</button>
            <button class="btn sm" type="button" data-export>Export surface JSON</button>
          </div>
        </div>
        <div class="surface-optics-grid">
          <section class="surface-optics-visual" aria-label="Sequential ray-tracing diagram">
            <header><strong>Ray propagation</strong><span data-status role="status" aria-live="polite">Calculating…</span></header>
            <canvas data-canvas aria-label="Ray diagram through two spherical refracting surfaces"></canvas>
            <div class="surface-optics-legend"><span><i class="surface-key blue"></i>Blue / F line</span><span><i class="surface-key green"></i>Green / d line</span><span><i class="surface-key red"></i>Red / C line</span><span><i class="surface-key particle"></i>Photon animation</span></div>
          </section>
          <section class="surface-optics-controls" aria-label="Surface and object configuration">
            <div class="surface-optics-heading"><b>Glass and wavelength</b><span>Input</span></div>
            <label>Material<select data-field="material"><option value="N-BK7">SCHOTT N-BK7 · crown</option><option value="N-SF5">SCHOTT N-SF5 · flint</option></select></label>
            <label>Trace wavelength<select data-field="wavelength"><option value="486.1">486.1 nm · F line</option><option value="587.6">587.6 nm · d line</option><option value="656.3">656.3 nm · C line</option></select></label>
            <div class="surface-optics-heading"><b>Spherical surfaces</b><span>Radii in mm</span></div>
            <div class="surface-optics-input-pair">
              <label>Front radius R₁<input type="number" min="-10000" max="10000" step="1" data-field="R1" /></label>
              <label>Rear radius R₂<input type="number" min="-10000" max="10000" step="1" data-field="R2" /></label>
              <label>Centre thickness<input type="number" min="0.5" max="200" step="0.5" data-field="thickness" /></label>
              <label>Clear semi-aperture<input type="number" min="1" max="100" step="0.5" data-field="aperture" /></label>
            </div>
            <p class="surface-optics-help">R &gt; 0: centre of curvature lies to the right of the surface vertex. R &lt; 0: centre lies to the left. A positive front and negative rear radius form a simple biconvex teaching element.</p>
            <div class="surface-optics-heading"><b>Object and image plane</b><span>mm</span></div>
            <div class="surface-optics-input-pair">
              <label>Object distance<input type="number" min="2" max="100000" step="1" data-field="objectDistance" /></label>
              <label>Sensor distance after rear vertex<input type="number" min="0.5" max="1000" step="0.5" data-field="sensorDistance" /></label>
            </div>
            <button class="btn primary" type="button" data-run>Trace rays & analyse</button>
            <div class="surface-optics-provenance"><b>Material provenance</b><span data-material-index>Sellmeier index is calculated locally.</span><a href="https://www.schott.com/en-gb/products/optical-glass-p1000267" target="_blank" rel="noopener noreferrer">SCHOTT optical glass data</a></div>
          </section>
        </div>
        <section class="surface-optics-results">
          <div class="surface-optics-heading"><b>GEOMETRIC IMAGE / SPOT SUMMARY</b><span>CALCULATED LOCALLY</span></div>
          <div class="surface-optics-metrics" data-metrics></div>
          <p class="surface-optics-note" data-limitations></p>
        </section>
        <section class="surface-optics-results">
          <div class="surface-optics-heading"><b>CHROMATIC FOCUS COMPARISON</b><span>F / d / C LINES</span></div>
          <div class="surface-optics-focus-table" data-focus-table></div>
          <p class="surface-optics-note" data-focus-note>Best focus is selected from a discrete sensor-plane sweep. It is not a continuous optimisation or diffraction-limited PSF.</p>
        </section>
      </div>`;

    this.canvas = this.host.querySelector('[data-canvas]');
    this.g = this.canvas.getContext('2d');
    this.status = this.host.querySelector('[data-status]');
    this.host.querySelectorAll('[data-field]').forEach(input => {
      const key = input.dataset.field;
      input.value = this.params[key];
      input.addEventListener('change', () => {
        if (key === 'material') this.params.material = input.value;
        else this.params[key] = Number(input.value);
        this.calculate();
      });
    });
    this.host.querySelector('[data-run]').addEventListener('click', () => this.calculate());
    this.host.querySelector('[data-reset]').addEventListener('click', () => {
      this.params = { ...DEFAULTS };
      for (const input of this.host.querySelectorAll('[data-field]')) input.value = this.params[input.dataset.field];
      this.calculate();
      this._toast('Reference lens parameters restored.');
    });
    this.host.querySelector('[data-export]').addEventListener('click', () => {
      try { download('optix-spherical-surface-system.json', surfaceSystemJSON(this.surfaceSystem), 'application/json'); this._toast('Surface system exported.'); }
      catch (error) { this._toast(error.message, 'warn'); }
    });
  }

  _readParams() {
    const read = key => this.host.querySelector(`[data-field="${key}"]`);
    return {
      material: this.host.querySelector('[data-field="material"]').value,
      wavelength: finiteInput(read('wavelength'), 404.7, 1970.1, 'Wavelength'),
      R1: finiteInput(read('R1'), -10000, 10000, 'Front radius'),
      R2: finiteInput(read('R2'), -10000, 10000, 'Rear radius'),
      thickness: finiteInput(read('thickness'), 0.5, 200, 'Centre thickness'),
      aperture: finiteInput(read('aperture'), 1, 100, 'Clear semi-aperture'),
      objectDistance: finiteInput(read('objectDistance'), 2, 100000, 'Object distance'),
      sensorDistance: finiteInput(read('sensorDistance'), 0.5, 1000, 'Sensor distance'),
    };
  }

  calculate() {
    this.result = null;
    this.focusResult = null;
    this.surfaceSystem = null;
    try {
      this.params = this._readParams();
      const p = this.params;
      if (Math.abs(p.R1) < 0.1 || Math.abs(p.R2) < 0.1) throw new RangeError('Surface radius magnitude must be at least 0.1 mm.');
      if (p.thickness >= Math.min(Math.abs(p.R1), Math.abs(p.R2)) * 2) throw new RangeError('Centre thickness is too large relative to the selected spherical radii.');
      const index = sellmeierIndex(p.wavelength, p.material);
      this.surfaceSystem = {
        schemaVersion: 1,
        title: `${p.material} spherical teaching element`,
        surfaces: [
          { id: 'front', x: 0, radiusMm: p.R1, clearRadiusMm: p.aperture, nAfter: index, materialId: p.material },
          { id: 'rear', x: p.thickness, radiusMm: p.R2, clearRadiusMm: p.aperture * 1.35, nAfter: 1, materialId: 'air' },
        ],
      };
      const object = { x: -p.objectDistance, y: 0, z: 0 };
      const sensorPlaneX = p.thickness + p.sensorDistance;
      this.result = analyseGeometricSpot({ surfaces: this.surfaceSystem.surfaces, object, sensorPlaneX, rings: 3, spokes: 12 });
      const minPlane = p.thickness + 5;
      const maxPlane = p.thickness + Math.max(100, p.sensorDistance * 2);
      const sensorPlanesMm = Array.from({ length: 28 }, (_, i) => minPlane + (maxPlane - minPlane) * i / 27);
      this.focusResult = analyseChromaticFocus({ surfaceSystem: this.surfaceSystem, object, sensorPlanesMm, wavelengthsNm: WAVELENGTHS, rings: 2, spokes: 8 });
      this.host.querySelector('[data-material-index]').textContent = `${p.material}: n(${p.wavelength.toFixed(1)} nm) = ${index.toFixed(7)}. Data-table model window: 404.7–1970.1 nm.`;
      this.host.querySelector('[data-metrics]').innerHTML = [
        ['Refractive index', index.toFixed(6), 'n'],
        ['Transmitted rays', `${this.result.transmittedRayCount}/${this.result.rayCount}`, 'rays'],
        ['Clipped rays', this.result.clippedRayCount, 'rays'],
        ['Geometric RMS spot', this.result.rmsRadiusMm === null ? '—' : this.result.rmsRadiusMm.toFixed(4), 'mm'],
        ['Spot centroid y', this.result.centroidMm ? this.result.centroidMm.y.toFixed(4) : '—', 'mm'],
        ['Sensor plane', sensorPlaneX.toFixed(2), 'mm'],
      ].map(([label, value, unit]) => `<div><span>${label}</span><b>${value} <small>${unit}</small></b></div>`).join('');
      this.host.querySelector('[data-limitations]').textContent = this.result.limitations.join(' ');
      this.host.querySelector('[data-focus-table]').innerHTML = `<table><thead><tr><th>Wavelength</th><th>Material index</th><th>Sampled best focus</th><th>Minimum RMS</th><th>Scan limit</th></tr></thead><tbody>${this.focusResult.results.map(item => {
        const n = sellmeierIndex(item.wavelengthNm, p.material);
        return `<tr><td>${item.wavelengthNm.toFixed(1)} nm</td><td>${n.toFixed(7)}</td><td>${item.best ? item.best.sensorPlaneX.toFixed(2) : '—'} mm</td><td>${item.best ? item.best.rmsRadiusMm.toFixed(4) : '—'} mm</td><td>${item.scanLimitReached ? 'Yes' : 'No'}</td></tr>`;
      }).join('')}</tbody></table>`;
      this.host.querySelector('[data-focus-note]').textContent = `Sampled longitudinal focus spread: ${Number.isFinite(this.focusResult.longitudinalFocusSpreadMm) ? this.focusResult.longitudinalFocusSpreadMm.toFixed(2) : '—'} mm across the F/d/C lines. ${this.focusResult.limitations.join(' ')}`;
      this.status.textContent = `${this.result.transmittedRayCount} transmitted · ${this.result.clippedRayCount} clipped · ${p.wavelength.toFixed(1)} nm`;
      this.draw();
    } catch (error) {
      this.result = null; this.focusResult = null; this.status.textContent = `Model input rejected: ${error.message}`;
      const errorBox = document.createElement('div');
      errorBox.className = 'surface-optics-error';
      errorBox.textContent = error.message;
      this.host.querySelector('[data-metrics]').replaceChildren(errorBox);
      this.host.querySelector('[data-focus-table]').replaceChildren();
      this.host.querySelector('[data-focus-note]').textContent = 'Correct the parameters to calculate a chromatic focus comparison.';
      this.draw();
    }
  }

  draw() {
    if (!this.g) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, rect.width || 640), height = Math.max(220, rect.height || 320);
    this.canvas.width = Math.round(width * dpr); this.canvas.height = Math.round(height * dpr);
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#070c13'; g.fillRect(0, 0, width, height);
    for (let x = 0; x < width; x += 28) for (let y = 0; y < height; y += 28) {
      g.fillStyle = 'rgba(137,171,204,.06)'; g.fillRect(x, y, 1, 1);
    }
    if (!this.result || !this.surfaceSystem) {
      g.fillStyle = '#9daebe'; g.font = '12px ui-monospace, monospace'; g.fillText('Enter a valid two-surface system to trace rays.', 18, 28); return;
    }
    const p = this.params;
    const traces = this.result.rays;
    const tracePoints = traces.flatMap(ray => ray.trace.points);
    const minX = -p.objectDistance - 20;
    const maxX = p.thickness + Math.max(p.sensorDistance + 18, 85);
    const heights = tracePoints.map(point => point.y);
    const minY = Math.min(-p.aperture * 1.3, ...heights, -4);
    const maxY = Math.max(p.aperture * 1.3, ...heights, 4);
    const pad = { left: 26, right: 22, top: 24, bottom: 26 };
    const sx = x => pad.left + (x - minX) / (maxX - minX) * (width - pad.left - pad.right);
    const sy = y => height / 2 - y / Math.max(16, maxY - minY) * (height - pad.top - pad.bottom);
    // Axis and field grid.
    g.strokeStyle = 'rgba(143,171,198,.42)'; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(pad.left, sy(0)); g.lineTo(width - pad.right, sy(0)); g.stroke(); g.setLineDash([]);
    // Object point.
    const objectX = -p.objectDistance;
    g.strokeStyle = '#f4c66d'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(objectX), sy(0)); g.lineTo(sx(objectX), sy(2)); g.stroke();
    g.fillStyle = '#f4c66d'; g.beginPath(); g.arc(sx(objectX), sy(0), 3.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#cad5df'; g.font = '9px ui-monospace, monospace'; g.fillText('OBJECT', sx(objectX) - 16, height - 8);
    // Glass envelope between the spherical surfaces, plus glass outline.
    const surfaceX = (surface, y) => {
      const radius = Math.abs(surface.radiusMm);
      const radicand = Math.max(0, radius * radius - y * y);
      return surface.x + Math.sign(surface.radiusMm) * (radius - Math.sqrt(radicand));
    };
    const front = this.surfaceSystem.surfaces[0], rear = this.surfaceSystem.surfaces[1];
    const aperture = Math.min(p.aperture, Math.abs(p.R1) * 0.95, Math.abs(p.R2) * 0.95);
    const glassPoints = [];
    for (let i = 0; i <= 40; i++) { const y = -aperture + 2 * aperture * i / 40; glassPoints.push({ x: surfaceX(front, y), y }); }
    for (let i = 40; i >= 0; i--) { const y = -aperture + 2 * aperture * i / 40; glassPoints.push({ x: surfaceX(rear, y), y }); }
    g.beginPath(); glassPoints.forEach((point, i) => i ? g.lineTo(sx(point.x), sy(point.y)) : g.moveTo(sx(point.x), sy(point.y))); g.closePath();
    g.fillStyle = 'rgba(93,176,221,.12)'; g.fill(); g.strokeStyle = 'rgba(113,197,236,.7)'; g.lineWidth = 1.4; g.stroke();
    // Sensor plane.
    const sensorX = p.thickness + p.sensorDistance;
    g.strokeStyle = '#f5c96f'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(sensorX), sy(-p.aperture * 1.2)); g.lineTo(sx(sensorX), sy(p.aperture * 1.2)); g.stroke();
    g.fillStyle = '#f5c96f'; g.fillText('SENSOR', sx(sensorX) - 16, 14);
    // Ray families at the selected wavelength.
    const color = wavelengthColor(p.wavelength);
    const sensorPoint = ray => {
      const trace = ray.trace;
      if (trace.status !== 'complete') return null;
      const t = (sensorX - trace.lastPoint.x) / trace.exitDirection.x;
      if (!(t >= 0) || !Number.isFinite(t)) return null;
      return { x: sensorX, y: trace.lastPoint.y + trace.exitDirection.y * t, z: trace.lastPoint.z + trace.exitDirection.z * t };
    };
    traces.forEach((ray, index) => {
      const points = [...ray.trace.points];
      const final = sensorPoint(ray);
      if (final) points.push(final);
      g.beginPath(); points.forEach((point, i) => i ? g.lineTo(sx(point.x), sy(point.y)) : g.moveTo(sx(point.x), sy(point.y)));
      g.strokeStyle = ray.trace.status === 'complete' ? `${color}cc` : 'rgba(255,174,103,.6)';
      g.lineWidth = 1.1; g.stroke();
      if (!this._reducedMotion && points.length > 1 && final) {
        const phase = (this.time * 0.38 + index / traces.length) % 1;
        const position = phase * (points.length - 1);
        const segment = Math.min(points.length - 2, Math.floor(position));
        const f = position - segment, a = points[segment], b = points[segment + 1];
        g.fillStyle = '#fff5d5'; g.shadowColor = color; g.shadowBlur = 9; g.beginPath();
        g.arc(sx(a.x + (b.x - a.x) * f), sy(a.y + (b.y - a.y) * f), 2.6, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      }
    });
    // Right-aligned so it never runs into the OBJECT label at the lower left.
    g.fillStyle = '#9dafc0'; g.font = '10px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'right';
    g.fillText(`${p.material} · ${p.wavelength.toFixed(1)} nm`, width - 12, height - 8);
    g.textAlign = 'left';
  }

  update(dt) { if (!this._reducedMotion && this.result) { this.time += Math.min(dt, 0.05); this.draw(); } }
  render() { this.resize(); this.draw(); }
  resize() { this.draw(); }
  _toast(text, kind = 'success') { this.ctx.bus.emit('toast', { text, kind }); }
  dispose() { this._resizeObserver?.disconnect(); }
}
