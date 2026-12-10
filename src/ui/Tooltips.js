// OPTIX LAB — Tooltips: any element with [data-tip] shows #tooltip on hover/focus.
export class Tooltips {
  constructor(tipEl = document.getElementById('tooltip')) {
    this.el = tipEl;
    this._cur = null;
    this._timer = 0;
    this._over = e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) this._show(t, e.type === 'focusin' ? 0 : 280); };
    this._out = e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && (!e.relatedTarget || !t.contains(e.relatedTarget))) this.hide(); };
    document.addEventListener('mouseover', this._over);
    document.addEventListener('mouseout', this._out);
    document.addEventListener('focusin', this._over);
    document.addEventListener('focusout', this._out);
    document.addEventListener('pointerdown', () => this.hide(), true);
    window.addEventListener('scroll', () => this.hide(), true);
  }
  _show(target, delay) {
    if (!this.el) return;
    clearTimeout(this._timer);
    this._cur = target;
    this._timer = setTimeout(() => {
      if (this._cur !== target || !document.contains(target)) return;
      const text = target.getAttribute('data-tip');
      if (!text) return;
      this.el.textContent = text;
      this.el.hidden = false;
      const r = target.getBoundingClientRect();
      const tw = this.el.offsetWidth, th = this.el.offsetHeight;
      let x = r.left + r.width / 2 - tw / 2;
      let y = r.top - th - 8;
      if (y < 6) y = r.bottom + 8;
      x = Math.max(6, Math.min(window.innerWidth - tw - 6, x));
      this.el.style.left = `${x}px`;
      this.el.style.top = `${y}px`;
      requestAnimationFrame(() => this.el.classList.add('show'));
    }, delay);
  }
  hide() {
    clearTimeout(this._timer);
    this._cur = null;
    if (this.el) { this.el.classList.remove('show'); this.el.hidden = true; }
  }
  /** Show a tooltip at a screen position (used for 3D hover). Pass null text to hide. */
  showAt(text, x, y) {
    if (!this.el) return;
    if (!text) { this.hide(); return; }
    this.el.textContent = text;
    this.el.hidden = false;
    this.el.style.left = `${Math.min(window.innerWidth - this.el.offsetWidth - 6, x + 14)}px`;
    this.el.style.top = `${y + 14}px`;
    this.el.classList.add('show');
  }
}
