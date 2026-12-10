// OPTIX LAB — Toasts: listens to bus 'toast' { text, kind:'info'|'success'|'warn', duration? }
import { icon } from './Icons.js';

export class Toasts {
  constructor(el, ctx) {
    this.el = el || document.getElementById('toasts');
    this.off = ctx.bus.on('toast', p => this.show(p));
  }
  show({ text, kind = 'info', duration = 3200 } = {}) {
    if (!this.el || !text) return;
    while (this.el.children.length >= 4) this.el.firstChild.remove();
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.setAttribute('role', 'status');
    const ic = kind === 'success' ? 'check' : kind === 'warn' ? 'info' : 'bulb';
    t.innerHTML = `${icon(ic)}<span></span>`;
    t.querySelector('svg').style.cssText = `width:16px;height:16px;flex:0 0 16px;color:var(--${kind === 'success' ? 'green' : kind === 'warn' ? 'amber' : 'cyan'})`;
    t.querySelector('span').textContent = text;
    this.el.appendChild(t);
    const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 320); };
    t.addEventListener('click', close);
    setTimeout(close, duration);
  }
  dispose() { this.off && this.off(); }
}
