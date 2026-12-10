// OPTIX LAB — ApertureView: front view of the iris diaphragm, side-view light cone, transmission bar,
// full-stop ladder and pupil readouts. N = f / D, where D is the ENTRANCE PUPIL diameter (the image of
// the physical stop seen through the front groups). Physical stop = D / pupilMagnification.
import * as O from '../optics/index.js';
import { C, HiDPICanvas, clear, text, mono, panel, aperturePolygon, pathPoly, fmtN, clamp, frameScheduler, safe, lerp } from './canvasUtils.js';

const STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];

export class ApertureView {
  constructor(container, ctx) {
    this.ctx = ctx; this.state = ctx.state.all;
    this._draw = frameScheduler(() => this._render());
    this.hc = new HiDPICanvas(container, () => this._draw());
    this.shownN = this.state.fNumber; // animated blade position
    this.t = 0;
    this._render();
  }
  render(state) { this.state = state || this.ctx.state.all; this._draw(); }
  update(dt, t) {
    this.t = t ?? this.t + dt;
    const target = this.state.fNumber;
    if (Math.abs(Math.log(this.shownN / target)) > 0.002) {
      this.shownN = Math.exp(lerp(Math.log(this.shownN), Math.log(target), 1 - Math.exp(-dt * 9)));
      this._draw();
    } else if (this.shownN !== target) { this.shownN = target; this._draw(); }
    else if (dt > 0) this._draw(); // light flow animation
  }
  resize() { this.hc.resize(); this._draw(); }
  dispose() { this._draw.cancel(); this.hc.dispose(); }

  _render() {
    const s = this.state, hc = this.hc, g = hc.begin(), w = hc.w, h = hc.h;
    clear(g, w, h);
    const f = s.focalLength, N = this.shownN;
    const cfg = safe(O, 'getLensConfiguration', [f, s.focusDistance], null);
    const pm = cfg && cfg.pupilMagnification ? cfg.pupilMagnification : 1.15;
    const D = f / s.fNumber, Dstop = cfg && cfg.stop && cfg.stop.diameter ? cfg.stop.diameter(s.fNumber) : D / pm;
    const Dmax = f / 1.4;

    // ---- iris front view ----
    const R = Math.min(h * 0.36, w * 0.18), cx = R + 34, cy = h * 0.44;
    const openFrac = clamp((f / N) / Dmax, 0.02, 1);   // opening relative to f/1.4 at this focal length
    const rOpen = R * 0.86 * openFrac;
    // housing
    const hg = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.2, cx, cy, R * 1.15);
    hg.addColorStop(0, '#2a323c'); hg.addColorStop(1, '#0a0d11');
    g.fillStyle = hg; g.beginPath(); g.arc(cx, cy, R * 1.12, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(140,220,255,0.35)'; g.lineWidth = 1.2; g.stroke();
    // blades = dark disk with aperture hole
    const blades = s.bladeCount || 0;
    const rot = -Math.PI / 2 + (1 - openFrac) * 0.9;  // blades rotate as they close
    const poly = aperturePolygon(blades, s.bladeCurvature ?? 0.6, rot);
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2);
    poly.slice().reverse().forEach(([x, y], i) => (i ? g.lineTo(cx + x * rOpen, cy + y * rOpen) : g.moveTo(cx + x * rOpen, cy + y * rOpen)));
    g.closePath();
    const bg = g.createRadialGradient(cx, cy, rOpen, cx, cy, R);
    bg.addColorStop(0, '#20262e'); bg.addColorStop(1, '#0d1014');
    g.fillStyle = bg; g.fill('evenodd');
    // blade edges (curved arcs from each opening vertex to the rim)
    if (blades) {
      g.clip('evenodd');
      for (let i = 0; i < blades; i++) {
        const a = rot + (i / blades) * Math.PI * 2;
        const vx = cx + Math.cos(a) * rOpen / Math.cos(Math.PI / blades), vy = cy + Math.sin(a) * rOpen / Math.cos(Math.PI / blades);
        const ex = cx + Math.cos(a + 1.1) * R, ey = cy + Math.sin(a + 1.1) * R;
        const mx = cx + Math.cos(a + 0.45) * (rOpen + R) * 0.62, my = cy + Math.sin(a + 0.45) * (rOpen + R) * 0.62;
        g.strokeStyle = 'rgba(160,190,210,0.22)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(vx, vy); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      }
    }
    g.restore();
    // light through opening
    const lg = g.createRadialGradient(cx, cy, 0, cx, cy, rOpen);
    lg.addColorStop(0, 'rgba(255,214,150,0.95)'); lg.addColorStop(1, 'rgba(255,140,40,0.55)');
    pathPoly(g, poly, cx, cy, rOpen); g.fillStyle = lg; g.save(); g.shadowColor = C.amber; g.shadowBlur = 18; g.fill(); g.restore();
    g.strokeStyle = 'rgba(255,240,210,0.8)'; g.lineWidth = 1; pathPoly(g, poly, cx, cy, rOpen); g.stroke();
    // diameter dimension
    g.strokeStyle = C.cyan; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - rOpen, cy + R * 1.22); g.lineTo(cx + rOpen, cy + R * 1.22); g.stroke();
    g.beginPath(); g.moveTo(cx - rOpen, cy + R * 1.22 - 4); g.lineTo(cx - rOpen, cy + R * 1.22 + 4); g.moveTo(cx + rOpen, cy + R * 1.22 - 4); g.lineTo(cx + rOpen, cy + R * 1.22 + 4); g.stroke();
    mono(g, `entrance pupil D = ${D.toFixed(1)} mm`, cx, cy + R * 1.22 + 16, { size: 10, color: C.cyan, align: 'center' });
    text(g, `${blades ? `${blades}-blade` : 'circular'} iris · front view`, cx, 22, { size: 10, color: C.dim, align: 'center', weight: 600 });
    mono(g, fmtN(s.fNumber), cx, cy + 5, { size: Math.max(12, R * 0.18), color: '#0b0f14', align: 'center', weight: 700 });

    // ---- side view light cone ----
    const sx0 = cx + R * 1.4 + 20, sx1 = w - 230, sy = cy;
    if (sx1 - sx0 > 120) {
      const stopX = sx0 + (sx1 - sx0) * 0.35, sensorX = sx1;
      const halfOpen = Math.max(1.5, rOpen * 0.9);
      g.strokeStyle = C.axis; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(sx0, sy); g.lineTo(sensorX + 10, sy); g.stroke(); g.setLineDash([]);
      // incoming parallel bundle clipped by stop
      const flow = (this.t * 0.6) % 1;
      const n = 9;
      for (let i = 0; i < n; i++) {
        const yy = sy + (i / (n - 1) - 0.5) * 2 * (R * 0.86);
        const pass = Math.abs(yy - sy) <= halfOpen;
        g.strokeStyle = pass ? 'rgba(255,174,66,0.85)' : 'rgba(255,174,66,0.18)'; g.lineWidth = pass ? 1.4 : 1;
        g.beginPath(); g.moveTo(sx0, yy); g.lineTo(stopX, yy);
        if (pass) g.lineTo(sensorX, sy);
        g.stroke();
        if (pass) {
          const px = lerp(stopX, sensorX, flow), py = lerp(yy, sy, flow);
          g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(px, py, 1.6, 0, Math.PI * 2); g.fill();
        }
      }
      // cone fill
      g.fillStyle = 'rgba(255,174,66,0.10)'; g.beginPath(); g.moveTo(stopX, sy - halfOpen); g.lineTo(sensorX, sy); g.lineTo(stopX, sy + halfOpen); g.fill();
      // diaphragm blades (side)
      g.fillStyle = '#56616d';
      g.fillRect(stopX - 2, sy - R * 0.95, 4, R * 0.95 - halfOpen); g.fillRect(stopX - 2, sy + halfOpen, 4, R * 0.95 - halfOpen);
      // sensor
      g.fillStyle = '#16304a'; g.fillRect(sensorX, sy - R * 0.6, 6, R * 1.2);
      g.strokeStyle = C.cyan; g.strokeRect(sensorX + 0.5, sy - R * 0.6 + 0.5, 5, R * 1.2);
      const cone = Math.atan(halfOpen / (sensorX - stopX));
      text(g, 'stop', stopX, sy - R * 0.95 - 6, { size: 9.5, color: C.dim, align: 'center' });
      text(g, 'sensor', sensorX + 3, sy + R * 0.6 + 14, { size: 9.5, color: C.dim, align: 'center' });
      mono(g, `cone half-angle ≈ ${(Math.atan(1 / (2 * s.fNumber)) * 180 / Math.PI).toFixed(1)}°  (θ = atan(1/2N))`, (stopX + sensorX) / 2, sy + R * 0.95 + 4, { size: 9.5, color: C.amber, align: 'center' });
      void cone;
    }

    // ---- right panel: readouts, transmission, stop ladder ----
    const px = w - 216, py = 12, pw = 204;
    const T = safe(O, 'relativeTransmission', [s.fNumber, 1.4], () => (1.4 * 1.4) / (s.fNumber * s.fNumber));
    panel(g, px, py, pw, 150, { title: 'Aperture' });
    const rows = [
      ['f-number N', fmtN(s.fNumber)],
      ['Entrance pupil D = f/N', `${D.toFixed(2)} mm`],
      ['Physical stop (÷ mp)', `${Dstop.toFixed(2)} mm`],
      ['Pupil magnification mp', pm.toFixed(2)],
      ['Light vs f/1.4', `${(T * 100).toFixed(T < 0.1 ? 1 : 0)} %`],
      ['Stops below f/1.4', `${(2 * Math.log2(s.fNumber / 1.4)).toFixed(1)}`],
    ];
    rows.forEach(([k, v], i) => { text(g, k, px + 10, py + 34 + i * 17, { size: 10, color: C.dim }); mono(g, v, px + pw - 10, py + 34 + i * 17, { size: 10, color: i === 0 ? C.cyan : C.text, align: 'right' }); });
    // transmission bar
    const by = py + 162;
    text(g, 'RELATIVE LIGHT (area ∝ 1/N²)', px, by, { size: 9, color: C.dim, weight: 600 });
    g.fillStyle = '#141a21'; g.fillRect(px, by + 6, pw, 10);
    const bgr = g.createLinearGradient(px, 0, px + pw, 0); bgr.addColorStop(0, C.orange); bgr.addColorStop(1, '#ffe2a8');
    g.fillStyle = bgr; g.fillRect(px, by + 6, pw * clamp(T, 0.003, 1), 10);
    // stop ladder
    const ly = by + 34, cw = pw / STOPS.length;
    STOPS.forEach((n, i) => {
      const cur = Math.abs(n - s.fNumber) < 0.05;
      const x = px + i * cw + cw / 2;
      const r = Math.max(2, (cw / 2 - 2) * (1.4 / n));
      g.fillStyle = cur ? C.amber : 'rgba(255,174,66,0.35)'; g.beginPath(); g.arc(x, ly + 10, r, 0, Math.PI * 2); g.fill();
      mono(g, n >= 10 ? String(n) : String(n), x, ly + 32, { size: 9, color: cur ? C.amber : C.dim, align: 'center', weight: cur ? 700 : 400 });
    });
    text(g, 'Each full stop halves the light.', px, ly + 50, { size: 9.5, color: C.faint });
    if (s.fNumber < 2.8 - 1e-6) text(g, 'Reference zoom opens to f/2.8 — wider values shown for comparison.', 14, h - 12, { size: 9.5, color: C.amber });
    else text(g, 'N = f / D uses the entrance pupil (stop as seen from the front), not the bare diaphragm.', 14, h - 12, { size: 9.5, color: C.faint });
  }
}
export default ApertureView;
