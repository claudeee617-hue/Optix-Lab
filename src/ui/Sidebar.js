// OPTIX LAB — Sidebar navigation
import { icon, logoMark } from './Icons.js';
import { loadProgress } from './ExperimentPanel.js';
import { EXPERIMENTS } from '../content/experiments.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Sidebar {
  constructor(el, ctx, sections) {
    this.el = el; this.ctx = ctx; this.sections = sections;
    this._offs = [];
    this.render();
    this._offs.push(ctx.state.subscribe(['section'], s => this.setActive(s.section)));
    this._offs.push(ctx.bus.on('experiment:progress', () => this.updateProgress()));
    this.setActive(ctx.state.get('section'));
    this.updateProgress();

    // scrim shared with inspector drawer (mobile)
    this.scrim = document.querySelector('.scrim');
    if (!this.scrim) {
      this.scrim = document.createElement('div');
      this.scrim.className = 'scrim';
      document.body.appendChild(this.scrim);
    }
    this.scrim.addEventListener('click', () => document.body.classList.remove('nav-open', 'inspector-open'));
    this._onKey = e => { if (e.key === 'Escape') document.body.classList.remove('nav-open', 'inspector-open'); };
    document.addEventListener('keydown', this._onKey);
    try { if (localStorage.getItem('optix.sidebarCollapsed') === '1') document.getElementById('app')?.classList.add('sidebar-collapsed'); } catch { /* storage unavailable */ }
  }

  render() {
    const groups = [];
    for (const s of this.sections) {
      let g = groups.find(x => x.name === (s.group || ''));
      if (!g) groups.push(g = { name: s.group || '', items: [] });
      g.items.push(s);
    }
    this.el.innerHTML = `
      <div class="brand">${logoMark()}<div class="brand-text"><div class="brand-name">OPTIX <b>LAB</b></div><div class="brand-tag">Explore Light · Understand Optics</div></div></div>
      <nav class="nav" role="navigation" aria-label="Sections">
        ${groups.map(g => `<div class="nav-group" role="group" aria-label="${esc(g.name)}">
          ${g.name ? `<div class="nav-group-label">${esc(g.name)}</div>` : ''}
          ${g.items.map(s => `<button class="nav-item" data-section="${esc(s.id)}" data-tip="${esc(s.label)}" aria-label="${esc(s.label)}">${icon(s.icon || s.id)}<span>${esc(s.label)}</span>${s.id === 'experiments' ? '<b class="nav-badge" data-exp-badge></b>' : ''}</button>`).join('')}
        </div>`).join('')}
      </nav>
      <div class="sidebar-foot">
        <div class="progress-mini" data-tip="Guided experiments completed"><span class="label">Experiments</span><span class="val" data-exp-val>0/0</span></div>
        <div class="meter"><span data-exp-meter></span></div>
        <button class="collapse-btn" aria-label="Collapse sidebar">${icon('chevronLeft')}<span>Collapse</span></button>
      </div>`;
    this.items = [...this.el.querySelectorAll('.nav-item')];
    this.items.forEach((b, i) => {
      b.addEventListener('click', () => this.go(b.dataset.section));
      b.addEventListener('keydown', e => {
        let j = null;
        if (e.key === 'ArrowDown') j = (i + 1) % this.items.length;
        else if (e.key === 'ArrowUp') j = (i - 1 + this.items.length) % this.items.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = this.items.length - 1;
        if (j !== null) { e.preventDefault(); this.items[j].focus(); }
      });
    });
    this.el.querySelector('.collapse-btn').addEventListener('click', () => {
      const app = document.getElementById('app');
      app?.classList.toggle('sidebar-collapsed');
      try { localStorage.setItem('optix.sidebarCollapsed', app?.classList.contains('sidebar-collapsed') ? '1' : '0'); } catch { /* ignore */ }
      window.dispatchEvent(new Event('resize'));
    });
  }

  go(id) {
    document.body.classList.remove('nav-open');
    if (this.ctx.openSection) this.ctx.openSection(id);
    else this.ctx.state.set({ section: id });
  }

  setActive(id) {
    this.items.forEach(b => {
      const on = b.dataset.section === id;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  updateProgress() {
    const prog = loadProgress();
    const total = EXPERIMENTS.length;
    const done = EXPERIMENTS.filter(e => prog[e.id]?.done).length;
    const v = this.el.querySelector('[data-exp-val]');
    if (v) v.textContent = `${done}/${total}`;
    const m = this.el.querySelector('[data-exp-meter]');
    if (m) m.style.width = `${total ? (done / total) * 100 : 0}%`;
    const b = this.el.querySelector('[data-exp-badge]');
    if (b) b.textContent = done ? `${done}/${total}` : '';
  }

  dispose() { this._offs.forEach(f => f()); document.removeEventListener('keydown', this._onKey); }
}
