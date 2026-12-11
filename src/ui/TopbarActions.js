// OPTIX LAB — Topbar actions: nav/inspector drawer toggles, ghost/labels/light-path toggles,
// photography presets menu (emits action 'preset' {name}), screenshot and fullscreen.
import { icon } from './Icons.js';
import { PRESETS } from '../content/challenges.js';

const TOGGLES = [
  ['ghostMode', 'ghost', 'Ghost (X-ray) mode'],
  ['showLabels', 'labels', 'Component labels'],
  ['lightPath', 'light', 'Light path through the lens'],
];

export class TopbarActions {
  constructor(el, ctx) {
    this.el = el; this.ctx = ctx;
    const st = ctx.state;
    el.innerHTML = `
      <div class="tb-group">
        ${TOGGLES.map(([k, ic, tip]) => `<button class="icon-btn hide-sm" data-toggle="${k}" aria-pressed="false" aria-label="${tip}" data-tip="${tip}">${icon(ic)}</button>`).join('')}
      </div>
      <span class="tb-sep hide-sm" aria-hidden="true"></span>
      <div class="tb-group">
        <div class="menu-wrap">
          <button class="btn sm" data-presets aria-haspopup="menu" aria-expanded="false" data-tip="Photography presets set real lens & exposure parameters">${icon('presets')}<span class="hide-sm">Presets</span></button>
          <div class="menu" role="menu" hidden>
            <div class="menu-title">Photography presets</div>
            ${Object.entries(PRESETS).map(([k, p]) => `<button role="menuitem" data-preset="${k}">${p.label}<small>${p.summary || ''}</small></button>`).join('')}
          </div>
        </div>
        <button class="btn sm" data-ai type="button" aria-label="Open OPTIX AI tutor" data-tip="Optional AI tutor; bring your own key">AI Tutor</button>
      </div>
      <span class="tb-sep" aria-hidden="true"></span>
      <div class="tb-group">
        <button class="btn sm hide-sm" data-share type="button" aria-label="Create a safe share link" data-tip="Copies a link containing simulation settings only">Share</button>
        <div class="menu-wrap">
          <button class="btn sm" data-export-menu aria-haspopup="menu" aria-expanded="false" data-tip="Reports, exports and import">Export<svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
          <div class="menu" role="menu" hidden>
            <div class="menu-title">Share, export and import</div>
            <button role="menuitem" data-share-item type="button" aria-label="Create a safe share link">Copy share link<small>Settings only</small></button>
            <button role="menuitem" data-report type="button" aria-label="Export experiment report">Experiment report<small>Markdown</small></button>
            <button role="menuitem" data-csv type="button" aria-label="Export experiment parameters as CSV">Parameters<small>CSV</small></button>
            <button role="menuitem" data-export type="button" aria-label="Export experiment configuration">Settings<small>JSON</small></button>
            <button role="menuitem" data-import type="button" aria-label="Import experiment configuration">Import settings<small>JSON</small></button>
            <button role="menuitem" data-shot type="button" aria-label="Capture screenshot">Screenshot<small>Image</small></button>
          </div>
        </div>
        <input class="visually-hidden" data-import-file type="file" accept="application/json,.json" tabindex="-1" aria-label="Choose OPTIX LAB experiment JSON file" />
        <button class="icon-btn" data-full aria-label="Toggle full screen" data-tip="Full screen">${icon('fullscreen')}</button>
        <button class="icon-btn drawer-toggle" data-drawer aria-label="Open inspector" data-tip="Inspector">${icon('sliders')}</button>
      </div>`;

    // hamburger lives at the start of the topbar
    const topbar = el.closest('.topbar') || document.getElementById('topbar');
    if (topbar && !topbar.querySelector('.nav-toggle')) {
      const hb = document.createElement('button');
      hb.className = 'icon-btn nav-toggle';
      hb.setAttribute('aria-label', 'Open navigation');
      hb.innerHTML = icon('menu');
      hb.addEventListener('click', () => { document.body.classList.toggle('nav-open'); document.body.classList.remove('inspector-open'); });
      topbar.insertBefore(hb, topbar.firstChild);
    }

    el.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => st.set({ [b.dataset.toggle]: !st.get(b.dataset.toggle) })));
    this.menus = [...el.querySelectorAll('.menu-wrap')].map(w => ({ btn: w.querySelector('[aria-haspopup]'), menu: w.querySelector('.menu') }));
    for (const m of this.menus) {
      m.btn.addEventListener('click', e => { e.stopPropagation(); this.toggleMenu(m, m.menu.hidden); });
      m.menu.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
        ctx.bus.emit('action', { id: 'preset', name: b.dataset.preset });
        this.toggleMenu(m, false);
      }));
      m.menu.querySelectorAll('[data-share-item],[data-report],[data-csv],[data-export],[data-import],[data-shot]').forEach(b => b.addEventListener('click', () => this.toggleMenu(m, false)));
      m.menu.addEventListener('keydown', e => {
        const items = [...m.menu.querySelectorAll('[role=menuitem]')];
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        if (e.key === 'Escape') { this.toggleMenu(m, false); m.btn.focus(); }
      });
    }
    this._docClick = e => { for (const m of this.menus) if (!m.menu.hidden && !m.menu.contains(e.target)) this.toggleMenu(m, false); };
    document.addEventListener('click', this._docClick);
    el.querySelector('[data-ai]').addEventListener('click', () => ctx.bus.emit('action', { id: 'ai-tutor' }));
    el.querySelectorAll('[data-share],[data-share-item]').forEach(b => b.addEventListener('click', () => ctx.bus.emit('action', { id: 'share-config' })));
    el.querySelector('[data-report]').addEventListener('click', () => ctx.bus.emit('action', { id: 'report-config' }));
    el.querySelector('[data-csv]').addEventListener('click', () => ctx.bus.emit('action', { id: 'csv-config' }));
    el.querySelector('[data-export]').addEventListener('click', () => ctx.bus.emit('action', { id: 'export-config' }));
    const importInput = el.querySelector('[data-import-file]');
    el.querySelector('[data-import]').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (file) ctx.bus.emit('action', { id: 'import-config', file });
      importInput.value = '';
    });
    el.querySelector('[data-shot]').addEventListener('click', () => ctx.bus.emit('action', { id: 'screenshot' }));
    el.querySelector('[data-full]').addEventListener('click', () => ctx.bus.emit('action', { id: 'fullscreen' }));
    el.querySelector('[data-drawer]').addEventListener('click', () => { document.body.classList.toggle('inspector-open'); document.body.classList.remove('nav-open'); });

    this._off = st.subscribe(TOGGLES.map(t => t[0]), s => this.sync(s));
    this.sync(st.all);
  }
  toggleMenu(m, open) {
    if (open) for (const other of this.menus) if (other !== m && !other.menu.hidden) this.toggleMenu(other, false);
    m.menu.hidden = !open;
    m.btn.setAttribute('aria-expanded', String(open));
    if (open) m.menu.querySelector('[role=menuitem]')?.focus();
  }
  sync(s) {
    this.el.querySelectorAll('[data-toggle]').forEach(b => b.setAttribute('aria-pressed', String(!!s[b.dataset.toggle])));
  }
  dispose() { this._off && this._off(); document.removeEventListener('click', this._docClick); }
}
