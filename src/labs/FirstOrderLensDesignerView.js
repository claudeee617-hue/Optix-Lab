// OPTIX LAB — interactive first-order thin-lens train designer.
// Rendering is educational; all optical numbers come from the pure optics module.
import {
  MAX_LENS_ELEMENTS, analyseLensDesign, compareLensDesigns, exportLensDesign, importLensDesign, lensDesignCSV, lensDesignSVG,
} from '../optics/FirstOrderLensDesigner.js';

const DEFAULT_DESIGN = Object.freeze({
  schemaVersion: 1,
  title: 'Three-element teaching lens',
  objectDistance: 450,
  objectHeight: 12,
  rayCount: 9,
  elements: [
    { id: 'L1', z: 0, f: 90, clearRadius: 18 },
    { id: 'L2', z: 25, f: -140, clearRadius: 14 },
    { id: 'L3', z: 58, f: 110, clearRadius: 12 },
  ],
});

const PRESETS = {
  single: { title: 'Single converging element', objectDistance: 300, objectHeight: 10, rayCount: 9, elements: [{ id: 'L1', z: 0, f: 100, clearRadius: 20 }] },
  relay: { title: 'Positive-negative relay', objectDistance: 450, objectHeight: 12, rayCount: 9, elements: [{ id: 'L1', z: 0, f: 90, clearRadius: 18 }, { id: 'L2', z: 25, f: -140, clearRadius: 14 }, { id: 'L3', z: 58, f: 110, clearRadius: 12 }] },
  tele: { title: 'Telephoto teaching arrangement', objectDistance: 1400, objectHeight: 18, rayCount: 11, elements: [{ id: 'L1', z: 0, f: 160, clearRadius: 24 }, { id: 'L2', z: 42, f: -85, clearRadius: 18 }] },
  diverging: { title: 'Diverging element', objectDistance: 250, objectHeight: 8, rayCount: 9, elements: [{ id: 'L1', z: 0, f: -120, clearRadius: 20 }] },
};

function fmt(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : '∞';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>\"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[character]));
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class FirstOrderLensDesignerView {
  constructor(host, ctx) {
    this.host = host;
    this.ctx = ctx;
    this.design = structuredClone(DEFAULT_DESIGN);
    this.compareDesign = null;
    this.syncCompareInputs = false;
    this.time = 0;
    this._build();
    this._calculate();
    this._resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    this._resizeObserver?.observe(this.canvas.parentElement);
    this._reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  _build() {
    this.host.innerHTML = `
      <div class="lens-design-view">
        <div class="lens-design-toolbar">
          <div><strong>First-order lens designer</strong><small>Ideal thin elements · paraxial rays · millimetres</small></div>
          <div class="lens-design-actions">
            <label class="lens-design-select">Preset A <select data-preset aria-label="Load educational lens preset"><option value="relay">Positive-negative relay</option><option value="single">Single converging lens</option><option value="tele">Telephoto teaching arrangement</option><option value="diverging">Diverging element</option></select></label>
            <label class="lens-design-select">Compare B <select data-compare-preset aria-label="Choose a second design to compare"><option value="none">Off</option><option value="single">Single converging lens</option><option value="relay">Positive-negative relay</option><option value="tele">Telephoto teaching arrangement</option><option value="diverging">Diverging element</option></select></label>
            <button class="btn sm" type="button" data-add>Add element</button>
            <button class="btn sm" type="button" data-export>Export JSON</button>
            <button class="btn sm" type="button" data-csv>Export ray CSV</button>
            <button class="btn sm" type="button" data-svg>Export ray SVG</button>
            <button class="btn sm" type="button" data-import>Import</button>
            <input type="file" accept="application/json,.json" data-file class="visually-hidden" aria-label="Import lens design JSON" />
          </div>
        </div>
        <div class="lens-design-grid">
          <section class="lens-design-visual" aria-label="Paraxial ray diagram">
            <div class="lens-design-visual-head"><strong>Ray path</strong><span data-ray-status class="muted">Calculating…</span></div>
            <canvas data-canvas aria-label="Interactive first-order lens ray diagram"></canvas>
            <div class="lens-design-legend"><span><i class="ray-key ray-real"></i>Propagating ray</span><span><i class="ray-key ray-virtual"></i>Virtual extension</span><span><i class="ray-key ray-particle"></i>Animated photons</span></div>
          </section>
          <section class="lens-design-config" aria-label="Lens design settings">
            <div class="lens-design-section-head"><strong>Object and sampling</strong><span>Input</span></div>
            <div class="lens-design-inputs">
              <label>Object distance <span>mm</span><input type="number" min="1" max="1000000" step="1" data-object-distance /></label>
              <label>Object height <span>mm</span><input type="number" min="-10000" max="10000" step="0.5" data-object-height /></label>
              <label>Ray count <span>odd</span><select data-ray-count>${[3,5,7,9,11,13,15,17,19,21].map(v => `<option value="${v}">${v} rays</option>`).join('')}</select></label>
            </div>
            <div class="lens-design-section-head"><strong>Optical elements</strong><span data-element-count>3 elements</span></div>
            <div class="lens-design-elements" data-elements></div>
            <p class="lens-design-help">Positive focal length = converging element. Negative = diverging. Position is measured from the first element, along light travel (+Z).</p>
          </section>
        </div>
        <section class="lens-design-results">
          <div class="lens-design-section-head"><strong>First-order results</strong><span>CALCULATED LOCALLY</span></div>
          <div class="lens-design-metrics" data-metrics></div>
          <div class="lens-design-table-wrap"><table class="lens-design-table"><thead><tr><th>Ray</th><th>Element</th><th>Position (mm)</th><th>Height (mm)</th><th>Clipped here</th></tr></thead><tbody data-ray-table></tbody></table></div>
          <p class="lens-design-note" data-limitations>Model limitations are shown after calculation.</p>
        </section>
        <section class="lens-design-comparison" data-comparison hidden>
          <div class="lens-design-section-head"><strong>Lens A/B comparison</strong><span>Δ = B − A</span></div>
          <div class="lens-design-compare-actions">
            <button class="btn sm" type="button" data-copy-a-to-b>Copy A to B</button>
            <button class="btn sm" type="button" data-swap-ab>Swap A / B</button>
            <label><input type="checkbox" data-sync-ab /> Synchronise object distance, height and ray count</label>
          </div>
          <div data-comparison-metrics class="lens-design-compare-table"></div>
          <p class="lens-design-note">Both configurations use the same first-order thin-element model. Infinite or undefined differences are shown as —; no optimisation score is implied.</p>
        </section>
      </div>`;
    this.canvas = this.host.querySelector('[data-canvas]');
    this.g = this.canvas.getContext('2d');
    this.elementsHost = this.host.querySelector('[data-elements]');
    this.host.querySelector('[data-preset]').addEventListener('change', e => {
      const next = PRESETS[e.target.value];
      if (next) { this.design = structuredClone({ schemaVersion: 1, ...next }); this._renderInputs(); this._calculate(); }
    });
    this.host.querySelector('[data-compare-preset]').addEventListener('change', e => {
      const preset = e.target.value;
      this.compareDesign = preset === 'none' ? null : structuredClone({ schemaVersion: 1, ...PRESETS[preset] });
      this._renderComparison();
      this._calculate();
    });
    this.host.querySelector('[data-copy-a-to-b]').addEventListener('click', () => {
      this.compareDesign = structuredClone(this.design);
      this.host.querySelector('[data-compare-preset]').value = 'none';
      this._renderComparison();
      this._toast('Design A copied to comparison B.');
    });
    this.host.querySelector('[data-swap-ab]').addEventListener('click', () => {
      if (!this.compareDesign) return;
      const previousA = this.design;
      this.design = this.compareDesign;
      this.compareDesign = previousA;
      this._renderInputs();
      this._calculate();
      this._toast('Designs A and B swapped.');
    });
    this.host.querySelector('[data-sync-ab]').addEventListener('change', e => {
      this.syncCompareInputs = e.target.checked;
      if (this.syncCompareInputs && this.compareDesign) {
        this.compareDesign.objectDistance = this.design.objectDistance;
        this.compareDesign.objectHeight = this.design.objectHeight;
        this.compareDesign.rayCount = this.design.rayCount;
        this._renderComparison();
      }
    });
    this.host.querySelector('[data-add]').addEventListener('click', () => this._addElement());
    this.host.querySelector('[data-object-distance]').addEventListener('change', e => this._setTopLevel('objectDistance', Number(e.target.value)));
    this.host.querySelector('[data-object-height]').addEventListener('change', e => this._setTopLevel('objectHeight', Number(e.target.value)));
    this.host.querySelector('[data-ray-count]').addEventListener('change', e => this._setTopLevel('rayCount', Number(e.target.value)));
    this.host.querySelector('[data-export]').addEventListener('click', () => {
      try { download('optix-lens-design.json', exportLensDesign(this.design), 'application/json'); this._toast('Lens design exported.'); }
      catch (error) { this._toast(error.message, 'warn'); }
    });
    this.host.querySelector('[data-csv]').addEventListener('click', () => {
      try { download('optix-ray-heights.csv', lensDesignCSV(this.result), 'text/csv;charset=utf-8'); this._toast('Ray-height CSV exported.'); }
      catch (error) { this._toast(error.message, 'warn'); }
    });
    this.host.querySelector('[data-svg]').addEventListener('click', () => {
      try { download('optix-paraxial-ray-diagram.svg', lensDesignSVG(this.result), 'image/svg+xml;charset=utf-8'); this._toast('Paraxial ray SVG exported.'); }
      catch (error) { this._toast(error.message, 'warn'); }
    });
    const file = this.host.querySelector('[data-file]');
    this.host.querySelector('[data-import]').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const selected = file.files?.[0];
      if (!selected) return;
      try {
        const next = importLensDesign(await selected.text());
        this.design = next; this._renderInputs(); this._calculate(); this._toast('Lens design imported.');
      } catch (error) { this._toast(`Import rejected: ${error.message}`, 'warn'); }
      finally { file.value = ''; }
    });
    this._renderInputs();
  }

  _renderInputs() {
    const d = this.design;
    this.host.querySelector('[data-object-distance]').value = d.objectDistance;
    this.host.querySelector('[data-object-height]').value = d.objectHeight;
    this.host.querySelector('[data-ray-count]').value = d.rayCount;
    this.elementsHost.innerHTML = d.elements.map((item, i) => `
      <article class="lens-design-element" data-element-index="${i}">
        <header><b>${item.id}</b><span>${item.f > 0 ? 'Converging' : 'Diverging'}</span><button type="button" class="icon-btn" data-remove="${i}" aria-label="Remove ${item.id}" ${d.elements.length <= 1 ? 'disabled' : ''}>×</button></header>
        <div class="lens-design-inputs three">
          <label>Focal length <span>mm</span><input type="number" step="1" min="-100000" max="100000" data-field="f" data-index="${i}" value="${item.f}" /></label>
          <label>Position <span>mm</span><input type="number" step="1" min="0" max="100000" data-field="z" data-index="${i}" value="${item.z}" /></label>
          <label>Aperture radius <span>mm</span><input type="number" step="0.5" min="0.1" max="500" data-field="clearRadius" data-index="${i}" value="${item.clearRadius}" /></label>
        </div>
      </article>`).join('');
    this.host.querySelector('[data-element-count]').textContent = `${d.elements.length} element${d.elements.length === 1 ? '' : 's'}`;
    this.host.querySelector('[data-add]').disabled = d.elements.length >= MAX_LENS_ELEMENTS;
    this.host.querySelector('[data-preset]').value = Object.keys(PRESETS).find(key => JSON.stringify(PRESETS[key].elements) === JSON.stringify(d.elements)) || '';
    this.host.querySelector('[data-preset]').value ||= 'relay';
    this.elementsHost.querySelectorAll('[data-field]').forEach(input => input.addEventListener('change', e => {
      const index = Number(e.target.dataset.index), key = e.target.dataset.field;
      this.design.elements[index][key] = Number(e.target.value);
      if (key === 'z') this.design.elements.sort((a, b) => a.z - b.z);
      this._renderInputs(); this._calculate();
    }));
    this.elementsHost.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', e => {
      const index = Number(e.currentTarget.dataset.remove);
      if (this.design.elements.length > 1) { this.design.elements.splice(index, 1); this._renderInputs(); this._calculate(); }
    }));
  }

  _setTopLevel(key, value) {
    this.design[key] = value;
    if (this.syncCompareInputs && this.compareDesign && ['objectDistance', 'objectHeight', 'rayCount'].includes(key)) this.compareDesign[key] = value;
    this._calculate();
  }

  _addElement() {
    if (this.design.elements.length >= MAX_LENS_ELEMENTS) return;
    const last = this.design.elements.at(-1);
    const index = this.design.elements.length + 1;
    this.design.elements.push({ id: `L${index}`, z: last.z + 25, f: index % 2 ? 100 : -140, clearRadius: Math.max(4, last.clearRadius - 1) });
    this._renderInputs(); this._calculate();
  }

  _calculate() {
    try {
      this.result = analyseLensDesign(this.design);
      this.host.querySelector('[data-ray-status]').textContent = this.result.vignettedRayCount
        ? `${this.result.vignettedRayCount}/${this.result.rays.length} rays clipped` : 'No aperture clipping';
      this.host.querySelector('[data-metrics]').innerHTML = [
        ['Effective focal length', fmt(this.result.eflMm), 'mm'],
        ['Back focal distance', fmt(this.result.bfdMm), 'mm'],
        ['Front focal distance', fmt(this.result.ffdMm), 'mm'],
        ['Image distance', fmt(this.result.imageDistanceMm), 'mm'],
        ['Magnification', fmt(this.result.magnification, 4), '×'],
        ['Image type', this.result.imageType, ''],
      ].map(([label, value, unit]) => `<div class="lens-design-metric"><span>${label}</span><b>${value} <small>${unit}</small></b></div>`).join('');
      this.host.querySelector('[data-ray-table]').innerHTML = this.result.rayHeightTable.map(element => element.rays.map(ray =>
        `<tr><td>${ray.rayId}</td><td>${element.elementId}</td><td>${fmt(element.zMm)}</td><td>${ray.heightMm === null ? '—' : fmt(ray.heightMm)}</td><td>${ray.vignetted ? 'Yes' : 'No'}</td></tr>`).join('')).join('');
      this.host.querySelector('[data-limitations]').textContent = this.result.limitations.join(' ');
      this._renderComparison();
      this.draw();
    } catch (error) {
      this.result = null;
      this.host.querySelector('[data-ray-status]').textContent = `Invalid design: ${error.message}`;
      const errorBox = document.createElement('div');
      errorBox.className = 'lens-design-error';
      errorBox.textContent = error.message;
      this.host.querySelector('[data-metrics]').replaceChildren(errorBox);
      this.host.querySelector('[data-ray-table]').innerHTML = '';
      this._renderComparison();
      this.draw();
    }
  }

  _renderComparison() {
    const panel = this.host.querySelector('[data-comparison]');
    if (!panel) return;
    panel.hidden = !this.compareDesign;
    if (!this.compareDesign || !this.result) return;
    try {
      const comparison = compareLensDesigns(this.design, this.compareDesign);
      const rows = [
        ['Effective focal length', 'eflMm', 'mm'],
        ['Back focal distance', 'bfdMm', 'mm'],
        ['Front focal distance', 'ffdMm', 'mm'],
        ['Image distance', 'imageDistanceMm', 'mm'],
        ['Magnification', 'magnification', '×'],
        ['Image height', 'imageHeightMm', 'mm'],
        ['Vignetted ray count', 'vignettedRayCount', 'rays'],
      ];
      const val = (v, unit) => Number.isFinite(v) ? `${v.toFixed(unit === '×' ? 4 : 2)} ${unit}` : '—';
      panel.querySelector('[data-comparison-metrics]').innerHTML = `<table><thead><tr><th>Metric</th><th>A · ${escapeHtml(comparison.A.design.title)}</th><th>B · ${escapeHtml(comparison.B.design.title)}</th><th>Δ B − A</th></tr></thead><tbody>${rows.map(([label, key, unit]) => {
        const a = key === 'vignettedRayCount' ? comparison.A[key] : comparison.A[key];
        const b = key === 'vignettedRayCount' ? comparison.B[key] : comparison.B[key];
        const delta = comparison.deltaBMinusA[key];
        return `<tr><th>${label}</th><td>${val(a, unit)}</td><td>${val(b, unit)}</td><td>${delta === null ? '—' : `${delta > 0 ? '+' : ''}${val(delta, unit)}`}</td></tr>`;
      }).join('')}</tbody></table>`;
    } catch (error) {
      panel.querySelector('[data-comparison-metrics]').textContent = `Comparison unavailable: ${error.message}`;
    }
  }

  draw() {
    if (!this.g) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, rect.width || 640), height = Math.max(220, rect.height || 320);
    this.canvas.width = Math.round(width * dpr); this.canvas.height = Math.round(height * dpr);
    const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    g.fillStyle = '#080d14'; g.fillRect(0, 0, width, height);
    for (let x = 0; x < width; x += 28) for (let y = 0; y < height; y += 28) {
      g.fillStyle = 'rgba(135,170,205,.07)'; g.fillRect(x, y, 1, 1);
    }
    const result = this.result;
    if (!result) { g.fillStyle = '#9aaec1'; g.fillText('Enter valid lens parameters to calculate rays.', 22, 34); return; }
    const allPoints = result.rays.flatMap(ray => ray.points);
    const minZ = Math.min(-this.design.objectDistance, ...allPoints.map(p => p.z));
    const maxZ = Math.max(...allPoints.map(p => p.z), this.design.elements.at(-1).z + 40);
    const minY = Math.min(-4, ...allPoints.map(p => p.y)), maxY = Math.max(4, ...allPoints.map(p => p.y));
    const pad = { l: 28, r: 26, t: 24, b: 28 };
    const sx = z => pad.l + (z - minZ) / Math.max(1, maxZ - minZ) * (width - pad.l - pad.r);
    const spanY = Math.max(10, maxY - minY) * 1.3;
    const sy = y => height / 2 - (y / spanY) * (height - pad.t - pad.b);
    // Optical axis.
    g.strokeStyle = 'rgba(151,177,202,.48)'; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(pad.l, sy(0)); g.lineTo(width - pad.r, sy(0)); g.stroke(); g.setLineDash([]);
    // Object plane and object arrow.
    const objectZ = this.design.elements[0].z - this.design.objectDistance;
    g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(objectZ), sy(0)); g.lineTo(sx(objectZ), sy(this.design.objectHeight)); g.stroke();
    g.fillStyle = '#f2c46d'; g.beginPath(); g.arc(sx(objectZ), sy(this.design.objectHeight), 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c1cedb'; g.font = '10px ui-monospace, monospace'; g.fillText('OBJECT', sx(objectZ) - 18, height - 8);
    // Rays and virtual extensions.
    const rayColors = ['#54d8ff', '#8ebcff', '#d1a6ff', '#71e4bb', '#ffc96b'];
    result.rays.forEach((ray, index) => {
      const color = rayColors[index % rayColors.length];
      const pts = ray.points;
      for (let j = 0; j < pts.length - 1; j++) {
        const a = pts[j], b = pts[j + 1];
        g.strokeStyle = b.virtual ? `${color}99` : color;
        g.lineWidth = 1.35; g.setLineDash(b.virtual ? [4, 4] : []);
        g.beginPath(); g.moveTo(sx(a.z), sy(a.y)); g.lineTo(sx(b.z), sy(b.y)); g.stroke();
      }
      g.setLineDash([]);
      if (!this._reducedMotion && pts.length > 1) {
        const total = pts.length - 1, phase = ((this.time * 0.55 + index / result.rays.length) % 1) * total;
        const seg = Math.min(total - 1, Math.floor(phase)), t = phase - seg;
        const a = pts[seg], b = pts[seg + 1];
        if (a && b && !b.virtual) {
          g.fillStyle = '#fff3cd'; g.shadowColor = color; g.shadowBlur = 9; g.beginPath(); g.arc(sx(a.z + (b.z - a.z) * t), sy(a.y + (b.y - a.y) * t), 3.2, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
        }
      }
    });
    // Thin lens symbols.
    const labelRowEnds = [-Infinity, -Infinity, -Infinity];
    this.design.elements.forEach((element, index) => {
      const x = sx(element.z), color = element.f > 0 ? '#63d7ff' : '#e2a8ff';
      g.strokeStyle = color; g.lineWidth = 2.2; g.beginPath();
      g.moveTo(x, sy(-element.clearRadius)); g.lineTo(x, sy(element.clearRadius)); g.stroke();
      g.beginPath(); g.arc(x, sy(0), 4, 0, Math.PI * 2); g.fillStyle = color; g.fill();
      // Place each label on the first row where it does not run into the previous label.
      g.fillStyle = '#cad6e2'; g.font = '11px "IBM Plex Mono", ui-monospace, monospace';
      const label = `${element.id} · ${element.f > 0 ? '+' : ''}${element.f} mm`, labelX = x - 26, labelW = g.measureText(label).width;
      let row = labelRowEnds.findIndex(end => end + 8 <= labelX);
      if (row < 0) row = index % labelRowEnds.length;
      labelRowEnds[row] = labelX + labelW;
      g.fillText(label, labelX, 14 + row * 13);
    });
    if (Number.isFinite(result.imageDistanceMm)) {
      const imageZ = result.imageZMm;
      if (imageZ >= minZ && imageZ <= maxZ) {
        g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(imageZ), sy(0)); g.lineTo(sx(imageZ), sy(result.imageHeightMm)); g.stroke();
        g.fillStyle = '#f2c46d'; g.font = '10px ui-monospace, monospace'; g.fillText(`${result.imageType.toUpperCase()} IMAGE`, sx(imageZ) - 34, height - 8);
      }
    }
  }

  update(dt) { if (!this._reducedMotion && this.result) { this.time += Math.min(dt, 0.05); this.draw(); } }
  render() { this.resize(); this.draw(); }
  resize() { this.draw(); }
  _toast(text, kind = 'success') { this.ctx.bus.emit('toast', { text, kind }); }
  dispose() { this._resizeObserver?.disconnect(); }
}
