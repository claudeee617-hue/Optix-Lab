// OPTIX LAB — StabilizationView: hand-shake → image displacement on the sensor, with and without
// optical image stabilisation. Both simulations run every frame (same shake signal) so they can be compared.
// Model: image shift = f·tan(angle) (StabilizationModel.imageShift); the OIS controller (gyro → decentred
// lens group) has finite bandwidth and travel, so a residual remains.
import * as O from '../optics/index.js';
import { C, HiDPICanvas, clear, text, mono, panel, clamp, frameScheduler, safe } from './canvasUtils.js';

const WINDOW = 4; // seconds shown

export class StabilizationView {
  constructor(container, ctx) {
    this.ctx = ctx; this.state = ctx.state.all;
    this._draw = frameScheduler(() => this._render());
    this.hc = new HiDPICanvas(container, () => this._draw());
    this.buf = [];        // { t, offX, offY, onX, onY } in µm
    this.simT = 0;
    this._makeController();
    this._prev = null;
    this._render();
  }
  _makeController() {
    const Ctl = O.OISController;
    try { this.ctl = Ctl ? new Ctl({ sensitivity: 1.2, bandwidthHz: 12, maxShiftMm: 0.6 }) : null; } catch (e) { console.warn('[labs] OISController', e); this.ctl = null; }
  }
  render(state) { this.state = state || this.ctx.state.all; this._draw(); }
  resize() { this.hc.resize(); this._draw(); }
  dispose() { this._draw.cancel(); this.hc.dispose(); }

  /** Reset traces (e.g. when shake parameters change a lot). */
  clear() { this.buf = []; this._prev = null; this._makeController(); }

  update(dt) {
    if (!(dt > 0)) return;
    const s = this.state, f = s.focalLength;
    // sub-step for stable controller dynamics
    const steps = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / steps;
    let last = null;
    for (let i = 0; i < steps; i++) {
      this.simT += h;
      const a = safe(O, 'simulateShake', [this.simT, { amplitudeDeg: s.shakeAmplitude, frequency: s.shakeFrequency }], () => {
        const A = s.shakeAmplitude * Math.PI / 180, w = 2 * Math.PI * s.shakeFrequency, t = this.simT;
        return { pitch: A * (0.7 * Math.sin(w * t) + 0.3 * Math.sin(2.3 * w * t + 1)), yaw: A * (0.6 * Math.sin(0.8 * w * t + 2) + 0.4 * Math.sin(1.9 * w * t)) };
      });
      const prev = this._prev || a;
      const rates = { pitch: (a.pitch - prev.pitch) / h, yaw: (a.yaw - prev.yaw) / h };
      this._prev = a;
      const offX = safe(O, 'imageShift', [f, a.yaw], () => f * Math.tan(a.yaw));
      const offY = safe(O, 'imageShift', [f, a.pitch], () => f * Math.tan(a.pitch));
      let res = { x: offX * 0.1, y: offY * 0.1 }, el = { x: 0, y: 0 };
      if (this.ctl) {
        try {
          const r = this.ctl.step(h, rates, f, a);
          if (r && r.residual) res = r.residual;
          if (r && r.elementShift) el = r.elementShift;
        } catch (e) { console.warn('[labs] OIS step', e); this.ctl = null; }
      }
      last = { a, el, offX, offY, res };
    }
    if (!last) return;
    this.buf.push({ t: this.simT, offX: last.offX * 1000, offY: last.offY * 1000, onX: last.res.x * 1000, onY: last.res.y * 1000 });
    while (this.buf.length && this.buf[0].t < this.simT - WINDOW) this.buf.shift();
    this.lastEl = last.el; this.lastA = last.a;
    if (this.ctx.onOIS) { try { this.ctx.onOIS(s.ois ? last.el : { x: 0, y: 0 }, last.a, !!s.ois); } catch (e) { console.warn(e); } }
    this._draw();
  }

  _rms(key1, key2) {
    if (!this.buf.length) return 0;
    let acc = 0; for (const b of this.buf) acc += b[key1] * b[key1] + b[key2] * b[key2];
    return Math.sqrt(acc / this.buf.length);
  }

  _render() {
    const s = this.state, hc = this.hc, g = hc.begin(), w = hc.w, h = hc.h;
    clear(g, w, h);
    const trailW = Math.min(220, h - 20), plotL = 56, plotR = w - trailW - 30, plotT = 26, plotB = h - 30;
    const midY = (plotT + plotB) / 2;
    // scale: max of off amplitude
    let mx = 5; for (const b of this.buf) mx = Math.max(mx, Math.abs(b.offX), Math.abs(b.offY));
    mx = Math.ceil(mx / 10) * 10;
    const Y = v => midY - (v / mx) * (plotB - plotT) / 2;
    const X = t => plotR - (this.simT - t) / WINDOW * (plotR - plotL);
    // grid
    g.strokeStyle = C.grid; g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) { const y = Math.round(midY + i * (plotB - plotT) / 4) + 0.5; g.beginPath(); g.moveTo(plotL, y); g.lineTo(plotR, y); g.stroke(); mono(g, `${(-i * mx / 2).toFixed(0)}`, plotL - 6, y + 3, { size: 9, color: C.dim, align: 'right' }); }
    for (let k = 0; k <= WINDOW; k++) { const x = Math.round(plotL + k / WINDOW * (plotR - plotL)) + 0.5; g.beginPath(); g.moveTo(x, plotT); g.lineTo(x, plotB); g.stroke(); mono(g, `${k - WINDOW}s`, x, plotB + 14, { size: 9, color: C.dim, align: 'center' }); }
    text(g, 'image shift on sensor (µm)', plotL, plotT - 10, { size: 9.5, color: C.dim, weight: 600 });
    const line = (key, col, width, dash) => {
      if (this.buf.length < 2) return;
      g.save(); g.strokeStyle = col; g.lineWidth = width; if (dash) g.setLineDash(dash);
      g.beginPath(); this.buf.forEach((b, i) => { const x = X(b.t), y = Y(b[key]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.restore();
    };
    const offA = s.ois ? 0.45 : 1;
    line('offX', `rgba(255,174,66,${offA})`, 1.6); line('offY', `rgba(255,122,26,${offA * 0.8})`, 1.2, [4, 3]);
    line('onX', s.ois ? C.cyan : 'rgba(55,215,255,0.4)', 1.8); line('onY', s.ois ? C.blue : 'rgba(59,130,255,0.4)', 1.3, [4, 3]);
    // legend
    const lg = [['OIS OFF  X', C.amber], ['OIS OFF  Y', C.orange], ['OIS ON  X', C.cyan], ['OIS ON  Y', C.blue]];
    lg.forEach(([k, c], i) => { g.fillStyle = c; g.fillRect(plotL + 8 + i * 92, plotB - 14, 12, 3); text(g, k, plotL + 24 + i * 92, plotB - 10, { size: 9, color: C.dim }); });

    // sensor trail (2D)
    const tx = w - trailW - 14, ty = (h - trailW) / 2, tc = trailW / 2;
    panel(g, tx, ty, trailW, trailW, { title: 'Sensor-plane image point' });
    const cx = tx + tc, cy = ty + tc + 8, sc = (tc - 18) / mx;
    g.strokeStyle = C.grid; g.beginPath(); g.moveTo(tx + 10, cy); g.lineTo(tx + trailW - 10, cy); g.moveTo(cx, ty + 24); g.lineTo(cx, ty + trailW - 8); g.stroke();
    // pixel pitch reference: ~6 µm (24 MP full frame)
    const pp = 6 * sc; if (pp > 2) { g.strokeStyle = 'rgba(255,255,255,0.18)'; g.strokeRect(cx - pp / 2, cy - pp / 2, pp, pp); }
    const trail = (kx, ky, col) => {
      const n = this.buf.length; if (n < 2) return;
      for (let i = 1; i < n; i++) {
        const a = this.buf[i - 1], b = this.buf[i];
        g.strokeStyle = col.replace('A', (i / n).toFixed(2)); g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(cx + a[kx] * sc, cy - a[ky] * sc); g.lineTo(cx + b[kx] * sc, cy - b[ky] * sc); g.stroke();
      }
      const L = this.buf[n - 1]; g.fillStyle = col.replace('A', '1'); g.beginPath(); g.arc(cx + L[kx] * sc, cy - L[ky] * sc, 3, 0, Math.PI * 2); g.fill();
    };
    trail('offX', 'offY', 'rgba(255,174,66,A)');
    trail('onX', 'onY', 'rgba(55,215,255,A)');
    mono(g, '□ ≈ 1 pixel (6 µm)', tx + 10, ty + trailW - 8, { size: 8.5, color: C.faint });

    // readouts
    const rOff = this._rms('offX', 'offY'), rOn = this._rms('onX', 'onY');
    const gainStops = rOn > 0.01 ? Math.log2(rOff / rOn) : 0;
    panel(g, plotL + 6, plotT + 4, 214, 74, { title: s.ois ? 'OIS ON' : 'OIS OFF (comparison trace shown)' });
    const rows = [['RMS blur, OIS off', `${rOff.toFixed(1)} µm`], ['RMS blur, OIS on', `${rOn.toFixed(1)} µm`], ['Benefit', `≈ ${gainStops.toFixed(1)} stops`]];
    rows.forEach(([k, v], i) => { text(g, k, plotL + 16, plotT + 36 + i * 14, { size: 9.5, color: C.dim }); mono(g, v, plotL + 210, plotT + 36 + i * 14, { size: 9.5, color: i === 2 ? C.green : C.text, align: 'right' }); });
    if (this.lastEl) mono(g, `element shift ${(this.lastEl.x * 1000).toFixed(0)}, ${(this.lastEl.y * 1000).toFixed(0)} µm`, plotR, plotT - 10, { size: 9.5, color: s.ois ? C.cyan : C.faint, align: 'right' });
    if (!this.buf.length) text(g, 'Press play to start the hand-shake simulation', (plotL + plotR) / 2, midY, { size: 12, color: C.dim, align: 'center' });
  }
}
export default StabilizationView;
