// OPTIX LAB — Inspector: context panel with controls (ControlSpec), live readouts, info and component cards.
import { icon } from './Icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b) => a === b || (a !== null && b !== null && a !== '' && b !== '' && !isNaN(Number(a)) && !isNaN(Number(b)) && Number(a) === Number(b));

// Ordered optical path used by the component card strip (light enters from the left).
const PATH = [
  ['frontGlass', 'F'], ['G1', 'G1'], ['G2', 'G2'], ['stop', 'STOP'], ['G3', 'G3'], ['G4', 'G4'], ['G5', 'G5'], ['sensor', 'SENSOR'],
];
const PATH_ALIAS = { blades: 'stop', ois: 'G3', focusMotor: 'G4', zoomCam: 'G2', hood: 'frontGlass', shutter: 'sensor', mount: 'G5', contacts: 'G5' };

export class Inspector {
  constructor(el, ctx) {
    this.el = el; this.ctx = ctx;
    this.section = null;
    this._bindings = [];
    this._raf = 0;
    this._dirtyAll = false;
    el.innerHTML = `
      <div class="insp-head">
        <div class="ih-text"><div class="ih-kicker" data-k>Inspector</div><h3 data-t>—</h3></div>
        <button class="icon-btn insp-close-drawer" aria-label="Close inspector">${icon('close')}</button>
      </div>
      <div class="insp-scroll">
        <div data-comp></div>
        <div data-custom></div>
        <div data-controls></div>
        <div class="readouts" data-readouts></div>
        <div data-info></div>
      </div>`;
    this.$k = el.querySelector('[data-k]');
    this.$t = el.querySelector('[data-t]');
    this.$comp = el.querySelector('[data-comp]');
    this.$custom = el.querySelector('[data-custom]');
    this.$controls = el.querySelector('[data-controls]');
    this.$readouts = el.querySelector('[data-readouts]');
    this.$info = el.querySelector('[data-info]');
    this.$scroll = el.querySelector('.insp-scroll');
    el.querySelector('.insp-close-drawer').addEventListener('click', () => document.body.classList.remove('inspector-open'));

    /** Host element for custom panels (ExperimentPanel). Present when section.experiments is true. */
    this.experimentsHost = null;

    this._off = ctx.state.subscribe((s, keys) => this._onState(s, keys));
  }

  // ---------- public ----------
  showSection(section) {
    this.section = section;
    this._bindings = [];
    this.$k.textContent = section.group || 'Inspector';
    this.$t.textContent = section.title || section.label || '';
    this.$controls.innerHTML = '';
    this.$custom.innerHTML = '';
    this.experimentsHost = null;
    if (section.experiments) {
      this.experimentsHost = document.createElement('div');
      this.experimentsHost.className = 'experiments-host';
      this.$custom.appendChild(this.experimentsHost);
    }
    this._renderControls(section.controls || []);
    this._readoutNodes = null;
    this.$readouts.innerHTML = '';
    this._renderReadouts();
    this._infoOpen = section.infoOpen ?? true;
    this._renderInfo(true);
    this.$scroll.scrollTop = 0;
  }

  /** Mount an arbitrary element at the top of the scroll area (cleared on next showSection). */
  mountCustom(node) { this.$custom.innerHTML = ''; if (node) this.$custom.appendChild(node); return this.$custom; }

  /** info: COMPONENTS entry (optionally with .id) or null to hide. */
  showComponent(info) {
    if (!info) { this.$comp.innerHTML = ''; return; }
    const id = info.id || '';
    const pathId = PATH.some(p => p[0] === id) ? id : PATH_ALIAS[id];
    const props = (info.properties || []).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('');
    const strip = PATH.map(([pid, lab]) => `<div class="ps ${pid === 'sensor' ? 'sensor' : ''} ${pid === pathId ? 'on' : ''}">${lab}</div>`).join('');
    const order = info.opticalPathOrder != null ? `Position in optical path: <b>${esc(info.opticalPathOrder)}</b>` : (pathId ? '' : 'Mechanical / electronic part — not in the optical path.');
    this.$comp.innerHTML = `
      <article class="comp-card" aria-live="polite">
        <div class="comp-head">
          <div><h4>${esc(info.name)}</h4><span class="chip ${info.category === 'Mechanical' || info.category === 'Electronics' ? 'amber' : ''}">${esc(info.category || 'Component')}</span></div>
          <button class="icon-btn" aria-label="Close component card" data-tip="Deselect">${icon('close')}</button>
        </div>
        <div class="comp-body">
          <p class="fn">${esc(info.function || '')}</p>
          ${info.details ? `<p>${esc(info.details)}</p>` : ''}
          ${props ? `<table class="props">${props}</table>` : ''}
          <div class="path-strip"><span class="ps-light">light ▸</span>${strip}</div>
          <div class="path-caption">${order}</div>
        </div>
      </article>`;
    this.$comp.querySelector('.icon-btn').addEventListener('click', () => this.ctx.bus.emit('component:select', { id: null }));
    this.$scroll.scrollTo({ top: 0, behavior: 'smooth' });
  }

  dispose() { this._off && this._off(); cancelAnimationFrame(this._raf); }

  // ---------- state ----------
  _onState(s, keys) {
    for (const b of this._bindings) if (keys.has(b.key)) b.update(s[b.key]);
    if (!this._raf) this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      this._renderReadouts();
      if (this.section && typeof this.section.info === 'function') this._renderInfo(false);
    });
  }

  // ---------- controls ----------
  _renderControls(specs) {
    let row = null;
    for (const spec of specs) {
      if (spec.type === 'button') {
        if (!row) { row = document.createElement('div'); row.className = 'ctrl-btn-row'; this.$controls.appendChild(row); }
        row.appendChild(this._button(spec));
        continue;
      }
      row = null;
      const node = this._control(spec);
      if (node) this.$controls.appendChild(node);
    }
  }

  _labelHTML(spec) {
    return `<span class="ctrl-label">${esc(spec.label || '')}${spec.tip ? ` <span class="tip-i" data-tip="${esc(spec.tip)}" tabindex="0" aria-label="${esc(spec.tip)}">i</span>` : ''}</span>`;
  }

  _control(spec) {
    const st = this.ctx.state;
    const wrap = document.createElement('div');
    switch (spec.type) {
      case 'heading': wrap.className = 'ctrl-heading'; wrap.textContent = spec.label || ''; return wrap;
      case 'note': wrap.className = 'ctrl-note'; wrap.innerHTML = spec.html || ''; return wrap;
      case 'slider': return this._slider(spec);
      case 'toggle': {
        const lab = document.createElement('label');
        lab.className = 'toggle';
        lab.innerHTML = `${this._labelHTML(spec)}<span class="switch"><input type="checkbox" role="switch"><span class="knob"></span></span>`;
        const inp = lab.querySelector('input');
        inp.setAttribute('aria-label', spec.label || spec.key);
        inp.checked = !!st.get(spec.key);
        inp.addEventListener('change', () => st.set({ [spec.key]: inp.checked }));
        this._bindings.push({ key: spec.key, update: v => { inp.checked = !!v; } });
        return lab;
      }
      case 'select': {
        wrap.className = 'ctrl';
        wrap.innerHTML = `<div class="ctrl-top">${this._labelHTML(spec)}</div><select class="select"></select>`;
        const sel = wrap.querySelector('select');
        sel.setAttribute('aria-label', spec.label || spec.key);
        const opts = spec.options || [];
        sel.innerHTML = `<option value="" data-ph>— choose —</option>` + opts.map((o, i) => `<option value="${i}">${esc(o.label)}</option>`).join('');
        const sync = v => {
          const i = opts.findIndex(o => same(o.value, v));
          sel.value = i < 0 ? '' : String(i);
        };
        sync(st.get(spec.key));
        sel.addEventListener('change', () => st.set({ [spec.key]: sel.value === '' ? null : opts[+sel.value].value }));
        this._bindings.push({ key: spec.key, update: sync });
        return wrap;
      }
      case 'segmented': {
        wrap.className = 'ctrl';
        wrap.innerHTML = `<div class="ctrl-top">${this._labelHTML(spec)}</div><div class="seg full" role="radiogroup"></div>`;
        const seg = wrap.querySelector('.seg');
        seg.setAttribute('aria-label', spec.label || spec.key);
        const btns = (spec.options || []).map(o => {
          const b = document.createElement('button');
          b.type = 'button';
          b.setAttribute('role', 'radio');
          b.textContent = o.label;
          if (o.tip) b.dataset.tip = o.tip;
          b.addEventListener('click', () => st.set({ [spec.key]: o.value }));
          seg.appendChild(b);
          return [b, o];
        });
        const sync = v => btns.forEach(([b, o]) => { const on = same(o.value, v); b.classList.toggle('active', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
        sync(st.get(spec.key));
        this._bindings.push({ key: spec.key, update: sync });
        return wrap;
      }
      default: return null;
    }
  }

  _button(spec) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn sm ${spec.variant || ''}`;
    b.textContent = spec.label;
    if (spec.tip) b.dataset.tip = spec.tip;
    b.addEventListener('click', () => this.ctx.bus.emit('action', { id: spec.action, ...(spec.payload || {}) }));
    return b;
  }

  _slider(spec) {
    const st = this.ctx.state;
    const wrap = document.createElement('div');
    wrap.className = 'ctrl';
    wrap.innerHTML = `<div class="ctrl-top">${this._labelHTML(spec)}<span class="ctrl-value" aria-live="off"></span></div><input type="range" class="range">`;
    const inp = wrap.querySelector('input');
    const out = wrap.querySelector('.ctrl-value');
    inp.setAttribute('aria-label', spec.label || spec.key);
    const vals = Array.isArray(spec.values) && spec.values.length ? spec.values : null;
    const log = !vals && spec.scale === 'log' && spec.min > 0;
    let toPos, fromPos;
    if (vals) {
      inp.min = 0; inp.max = vals.length - 1; inp.step = 1;
      toPos = v => { let bi = 0, bd = Infinity; vals.forEach((x, i) => { const d = Math.abs(Math.log(Math.abs(x) + 1e-9) - Math.log(Math.abs(v) + 1e-9)); if (d < bd) { bd = d; bi = i; } }); return bi; };
      fromPos = p => vals[Math.round(p)];
    } else if (log) {
      inp.min = 0; inp.max = 1000; inp.step = 1;
      const a = Math.log(spec.min), b = Math.log(spec.max);
      toPos = v => Math.round(((Math.log(Math.min(spec.max, Math.max(spec.min, v))) - a) / (b - a)) * 1000);
      fromPos = p => { const v = Math.exp(a + (p / 1000) * (b - a)); const mag = Math.pow(10, Math.floor(Math.log10(v)) - 2); return Math.round(v / mag) * mag; };
    } else {
      inp.min = spec.min ?? 0; inp.max = spec.max ?? 1; inp.step = spec.step ?? 'any';
      toPos = v => v;
      fromPos = p => +p;
    }
    const fmt = v => {
      if (spec.format) { try { return spec.format(v); } catch { /* fallthrough */ } }
      const n = typeof v === 'number' ? (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(2)) : v;
      return `${n}${spec.unit ? `<span class="unit">${esc(spec.unit)}</span>` : ''}`;
    };
    const paint = () => {
      const p = ((+inp.value - +inp.min) / ((+inp.max - +inp.min) || 1)) * 100;
      inp.style.setProperty('--p', `${p}%`);
    };
    const show = v => { const s = fmt(v); if (spec.format) out.textContent = s; else out.innerHTML = s; };
    let ticks = null;
    if (vals && vals.length <= 12) {
      ticks = document.createElement('div');
      ticks.className = 'ticks';
      ticks.innerHTML = vals.map(v => `<span>${esc(this._shortTick(spec, v))}</span>`).join('');
      wrap.appendChild(ticks);
    }
    const sync = v => {
      if (v === undefined || v === null) return;
      inp.value = toPos(v);
      paint(); show(v);
      if (ticks) [...ticks.children].forEach((t, i) => t.classList.toggle('on', i === +inp.value));
    };
    sync(st.get(spec.key));
    inp.addEventListener('input', () => {
      const v = fromPos(+inp.value);
      paint(); show(v);
      if (ticks) [...ticks.children].forEach((t, i) => t.classList.toggle('on', i === +inp.value));
      st.set({ [spec.key]: v });
    });
    this._bindings.push({ key: spec.key, update: v => { if (document.activeElement !== inp) sync(v); else show(v); } });
    return wrap;
  }

  _shortTick(spec, v) {
    if (spec.key === 'fNumber') return String(v);
    if (spec.key === 'shutter') return v >= 1 ? `${v}″` : `${Math.round(1 / v)}`;
    if (spec.key === 'iso') return v >= 1000 ? `${v / 1000}k` : String(v);
    try { return spec.format ? String(spec.format(v)).replace(/<[^>]+>/g, '') : String(v); } catch { return String(v); }
  }

  // ---------- readouts ----------
  _renderReadouts() {
    const sec = this.section;
    if (!sec || typeof sec.readouts !== 'function') { this.$readouts.innerHTML = ''; this.$readouts.hidden = true; return; }
    let rows;
    try { rows = sec.readouts(this.ctx.state.all) || []; } catch (e) { console.error('[Inspector] readouts', e); rows = []; }
    this.$readouts.hidden = !rows.length;
    if (!this._readoutNodes || this._readoutNodes.length !== rows.length) {
      this.$readouts.innerHTML = rows.map(r => `<div class="readout${r.wide ? ' wide' : ''}"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}><div class="r-label"></div><div class="r-value"><span class="v"></span><span class="r-unit"></span></div></div>`).join('');
      this._readoutNodes = [...this.$readouts.children].map(n => ({ n, l: n.querySelector('.r-label'), v: n.querySelector('.v'), u: n.querySelector('.r-unit'), last: null }));
    }
    rows.forEach((r, i) => {
      const o = this._readoutNodes[i];
      const val = String(r.value ?? '—');
      if (o.l.textContent !== r.label) o.l.textContent = r.label;
      if (o.u.textContent !== (r.unit || '')) o.u.textContent = r.unit || '';
      if (o.last !== val) {
        o.v.textContent = val;
        if (o.last !== null) { o.n.classList.remove('flash'); void o.n.offsetWidth; o.n.classList.add('flash'); }
        o.last = val;
      }
      if (r.tip) o.n.dataset.tip = r.tip;
      o.n.classList.toggle('wide', !!r.wide);
    });
  }

  // ---------- info ----------
  _renderInfo(force) {
    const sec = this.section;
    const info = sec && (typeof sec.info === 'function' ? (() => { try { return sec.info(this.ctx.state.all); } catch (e) { console.error(e); return ''; } })() : sec.info);
    if (!info) { this.$info.innerHTML = ''; this._infoHTML = ''; return; }
    if (!force && info === this._infoHTML) return;
    const det = this.$info.querySelector('details');
    const open = det ? det.open : this._infoOpen;
    if (det && !force) { det.querySelector('.info-body').innerHTML = info; this._infoHTML = info; return; }
    this.$info.innerHTML = `<details class="info-block" ${open ? 'open' : ''}><summary>${icon('bulb')}How it works</summary><div class="info-body">${info}</div></details>`;
    this._infoHTML = info;
  }
}
