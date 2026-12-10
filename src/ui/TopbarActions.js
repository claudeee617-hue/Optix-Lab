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
      ${TOGGLES.map(([k, ic, tip]) => `<button class="icon-btn hide-sm" data-toggle="${k}" aria-pressed="false" aria-label="${tip}" data-tip="${tip}">${icon(ic)}</button>`).join('')}
      <div class="menu-wrap">
        <button class="btn sm" data-presets aria-haspopup="menu" aria-expanded="false" data-tip="Photography presets set real lens & exposure parameters">${icon('presets')}<span class="hide-sm">Presets</span></button>
        <div class="menu" role="menu" hidden>
          <div class="menu-title">Photography presets</div>
          ${Object.entries(PRESETS).map(([k, p]) => `<button role="menuitem" data-preset="${k}">${p.label}<small>${p.summary || ''}</small></button>`).join('')}
        </div>
      </div>
      <button class="btn sm" data-ai type="button" aria-label="Open OPTIX AI tutor" data-tip="Optional AI tutor; bring your own key">AI Tutor</button>
      <button class="btn sm" data-share type="button" aria-label="Create a safe share link" data-tip="Copies a link containing simulation settings only">Share</button>
      <button class="btn sm" data-report type="button" aria-label="Export experiment report">Report</button>
      <button class="btn sm hide-sm" data-csv type="button" aria-label="Export experiment parameters as CSV">CSV</button>
      <button class="icon-btn" data-export type="button" aria-label="Export experiment configuration" data-tip="Export reproducible experiment settings">${icon('download')}</button>
      <button class="icon-btn" data-import type="button" aria-label="Import experiment configuration" data-tip="Import a validated OPTIX LAB configuration">${icon('upload')}</button>
      <input class="visually-hidden" data-import-file type="file" accept="application/json,.json" tabindex="-1" aria-label="Choose OPTIX LAB experiment JSON file" />
      <button class="icon-btn hide-sm" data-shot aria-label="Capture screenshot" data-tip="Capture screenshot">${icon('screenshot')}</button>
      <button class="icon-btn" data-full aria-label="Toggle full screen" data-tip="Full screen">${icon('fullscreen')}</button>
      <button class="icon-btn drawer-toggle" data-drawer aria-label="Open inspector" data-tip="Inspector">${icon('sliders')}</button>`;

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
    const menuBtn = el.querySelector('[data-presets]');
    this.menu = el.querySelector('.menu');
    menuBtn.addEventListener('click', e => { e.stopPropagation(); this.toggleMenu(); });
    this.menu.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
      ctx.bus.emit('action', { id: 'preset', name: b.dataset.preset });
      this.toggleMenu(false);
    }));
    this.menu.addEventListener('keydown', e => {
      const items = [...this.menu.querySelectorAll('[role=menuitem]')];
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      if (e.key === 'Escape') { this.toggleMenu(false); menuBtn.focus(); }
    });
    this._docClick = e => { if (!this.menu.hidden && !this.menu.contains(e.target)) this.toggleMenu(false); };
    document.addEventListener('click', this._docClick);
    el.querySelector('[data-ai]').addEventListener('click', () => ctx.bus.emit('action', { id: 'ai-tutor' }));
    el.querySelector('[data-share]').addEventListener('click', () => ctx.bus.emit('action', { id: 'share-config' }));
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
  toggleMenu(force) {
    const open = force ?? this.menu.hidden;
    this.menu.hidden = !open;
    this.el.querySelector('[data-presets]').setAttribute('aria-expanded', String(open));
    if (open) this.menu.querySelector('[role=menuitem]')?.focus();
  }
  sync(s) {
    this.el.querySelectorAll('[data-toggle]').forEach(b => b.setAttribute('aria-pressed', String(!!s[b.dataset.toggle])));
  }
  dispose() { this._off && this._off(); document.removeEventListener('click', this._docClick); }
}
