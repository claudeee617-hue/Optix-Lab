// OPTIX LAB — AnimationManager
// Pausable, speed-scalable tween + ticker system shared by every animated module.
// (GSAP-style API, implemented in-house so pause/resume/speed/reduced-motion are global and consistent.)

export const Ease = {
  linear: t => t,
  inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};

export class AnimationManager {
  constructor() {
    this.speed = 1;
    this.paused = false;
    this.reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._tweens = new Set();
    this._tickers = new Set();
    this.time = 0; // simulation time in seconds (affected by speed & pause)
  }

  /**
   * tween(target, toProps, opts) — animates numeric props of target.
   * opts: { duration (s), ease (fn|name), delay, onUpdate(target,t), onComplete, key, ignorePause }
   * A tween with the same `key` replaces the running one. Returns a handle { cancel(), finished:Promise }.
   */
  tween(target, toProps, opts = {}) {
    const ease = typeof opts.ease === 'function' ? opts.ease : (Ease[opts.ease] || Ease.inOutCubic);
    if (opts.key) for (const tw of this._tweens) if (tw.key === opts.key) { tw.done = true; this._tweens.delete(tw); }
    const from = {};
    for (const k of Object.keys(toProps)) from[k] = target[k];
    let resolve;
    const finished = new Promise(r => (resolve = r));
    const tw = {
      key: opts.key, target, from, to: toProps, ease,
      duration: this.reducedMotion ? 0 : Math.max(0, opts.duration ?? 0.8),
      delay: this.reducedMotion ? 0 : (opts.delay || 0),
      t: 0, onUpdate: opts.onUpdate, onComplete: opts.onComplete, ignorePause: !!opts.ignorePause,
      done: false, resolve,
    };
    this._tweens.add(tw);
    if (tw.duration === 0 && tw.delay === 0) this._step(tw, 1e9);
    return { cancel: () => { tw.done = true; this._tweens.delete(tw); resolve(false); }, finished };
  }

  /** addTicker(fn(dt, time)) — called every frame with speed-scaled dt (0 while paused). Returns remover. */
  addTicker(fn) { this._tickers.add(fn); return () => this._tickers.delete(fn); }

  cancelAll(prefix) {
    for (const tw of [...this._tweens]) if (!prefix || (tw.key && tw.key.startsWith(prefix))) { tw.done = true; this._tweens.delete(tw); tw.resolve(false); }
  }

  /** Called once per frame by SceneManager with real dt in seconds. */
  update(realDt) {
    const dt = Math.min(realDt, 0.1) * this.speed;
    const simDt = this.paused ? 0 : dt;
    this.time += simDt;
    for (const tw of [...this._tweens]) this._step(tw, tw.ignorePause ? dt : simDt);
    for (const fn of [...this._tickers]) { try { fn(simDt, this.time); } catch (e) { console.error('[Anim] ticker', e); } }
  }

  _step(tw, dt) {
    if (tw.done) return;
    if (tw.delay > 0) { tw.delay -= dt; if (tw.delay > 0) return; dt = -tw.delay; tw.delay = 0; }
    tw.t = tw.duration === 0 ? 1 : Math.min(1, tw.t + dt / tw.duration);
    const e = tw.ease(tw.t);
    for (const k of Object.keys(tw.to)) tw.target[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
    tw.onUpdate && tw.onUpdate(tw.target, e);
    if (tw.t >= 1) { tw.done = true; this._tweens.delete(tw); tw.onComplete && tw.onComplete(); tw.resolve(true); }
  }
}
