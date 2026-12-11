// OPTIX LAB — BottomBar: playback, view presets, assembly mode, capture, fullscreen, status.
import { icon } from './Icons.js';

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];
const VIEWS = [['hero', '3/4'], ['front', 'Front'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Top']];
const MODES = [['assembled', 'Assembled', 'assembled'], ['exploded', 'Exploded', 'explode'], ['cutaway', 'Cutaway', 'cutaway']];

export class BottomBar {
  constructor(el, ctx) {
    this.el = el; this.ctx = ctx;
    const st = ctx.state;
    el.innerHTML = `
      <div class="bb-group">
        <button class="icon-btn" data-play aria-label="Play / pause" data-tip="Play / pause animations (Space)"></button>
        <button class="icon-btn" data-reset aria-label="Reset" data-tip="Reset this lab">${icon('reset')}</button>
        <div class="seg bb-hide-sm" data-speed role="radiogroup" aria-label="Animation speed">
          ${SPEEDS.map(s => `<button type="button" role="radio" data-v="${s}">${s}×</button>`).join('')}
        </div>
      </div>
      <div class="bb-sep bb-hide-sm"></div>
      <div class="bb-group bb-hide-sm">
        <span class="bb-label">View</span>
        <div class="seg" data-views role="group" aria-label="Camera view">
          ${VIEWS.map(([p, l]) => `<button type="button" data-preset="${p}" data-tip="${l} view">${l}</button>`).join('')}
        </div>
      </div>
      <div class="bb-sep"></div>
      <div class="bb-group">
        <div class="seg" data-modes role="radiogroup" aria-label="Assembly mode">
          ${MODES.map(([m, l]) => `<button type="button" role="radio" data-mode="${m}" data-tip="${l} view of the lens">${l}</button>`).join('')}
        </div>
        <input type="range" class="range bb-hide-sm" data-explode min="0.3" max="2" step="0.05" style="width:90px" aria-label="Exploded distance" data-tip="Exploded distance">
      </div>
      <div class="bb-sep bb-hide-sm bb-dup"></div>
      <div class="bb-group bb-dup">
        <button class="icon-btn" data-shot aria-label="Capture screenshot" data-tip="Capture screenshot">${icon('screenshot')}</button>
        <button class="icon-btn" data-full aria-label="Toggle full screen" data-tip="Full screen (F)">${icon('fullscreen')}</button>
      </div>
      <div class="bb-status" data-status-wrap><span class="status-dot"></span><span class="status-text" data-status>Ready</span></div>`;

    const $ = s => el.querySelector(s);
    this.$play = $('[data-play]');
    this.$status = $('[data-status]');
    this.$wrap = $('[data-status-wrap]');
    this.$play.addEventListener('click', () => st.set({ playing: !st.get('playing') }));
    $('[data-reset]').addEventListener('click', () => ctx.bus.emit('action', { id: 'reset' }));
    el.querySelectorAll('[data-speed] button').forEach(b => b.addEventListener('click', () => st.set({ animSpeed: +b.dataset.v })));
    el.querySelectorAll('[data-views] button').forEach(b => b.addEventListener('click', () => {
      ctx.bus.emit('action', { id: 'view', preset: b.dataset.preset });
      el.querySelectorAll('[data-views] button').forEach(x => x.classList.toggle('active', x === b));
    }));
    el.querySelectorAll('[data-modes] button').forEach(b => b.addEventListener('click', () => ctx.bus.emit('action', { id: 'viewMode', mode: b.dataset.mode })));
    this.$explode = $('[data-explode]');
    this.$explode.addEventListener('input', () => { this._paintRange(); st.set({ explodeDistance: +this.$explode.value }); });
    $('[data-shot]').addEventListener('click', () => ctx.bus.emit('action', { id: 'screenshot' }));
    $('[data-full]').addEventListener('click', () => ctx.bus.emit('action', { id: 'fullscreen' }));

    this._onKey = e => {
      const tag = (e.target && e.target.tagName) || '';
      if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') { e.preventDefault(); st.set({ playing: !st.get('playing') }); }
      else if (e.key === 'f' || e.key === 'F') ctx.bus.emit('action', { id: 'fullscreen' });
    };
    document.addEventListener('keydown', this._onKey);

    this._off = st.subscribe(['playing', 'animSpeed', 'viewMode', 'explodeDistance'], s => this.sync(s));
    this.sync(st.all);
  }

  _paintRange() {
    const r = this.$explode;
    r.style.setProperty('--p', `${((+r.value - r.min) / (r.max - r.min)) * 100}%`);
  }

  sync(s) {
    this.$play.innerHTML = icon(s.playing ? 'pause' : 'play');
    this.$play.setAttribute('aria-pressed', s.playing ? 'false' : 'true');
    this.$wrap.classList.toggle('paused', !s.playing);
    this.el.querySelectorAll('[data-speed] button').forEach(b => { const on = +b.dataset.v === +s.animSpeed; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); });
    this.el.querySelectorAll('[data-modes] button').forEach(b => { const on = b.dataset.mode === s.viewMode; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); });
    if (document.activeElement !== this.$explode) this.$explode.value = s.explodeDistance;
    this._paintRange();
  }

  setStatus(text) { this.$status.textContent = text; this.$status.parentElement.title = text; }

  dispose() { this._off && this._off(); document.removeEventListener('keydown', this._onKey); }
}
