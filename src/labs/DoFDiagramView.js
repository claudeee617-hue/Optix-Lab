// OPTIX LAB — DoFDiagramView: top-down depth-of-field diagram on a logarithmic distance axis.
// Uses DepthOfField.computeDoF / blurDiameter (thin-lens DoF model, distances measured from the sensor).
import * as O from '../optics/index.js';
import { C, HiDPICanvas, clear, text, mono, panel, fmtDist, fmtN, clamp, frameScheduler, safe } from './canvasUtils.js';

const DMIN = 300, DMAX = 100000;

export class DoFDiagramView {
  constructor(container, ctx) {
    this.ctx = ctx; this.state = ctx.state.all;
    this._draw = frameScheduler(() => this._render());
    this.hc = new HiDPICanvas(container, () => this._draw());
    this._render();
  }
  render(state) { this.state = state || this.ctx.state.all; this._draw(); }
  update() {}
  resize() { this.hc.resize(); this._draw(); }
  dispose() { this._draw.cancel(); this.hc.dispose(); }

  _coc() {
    const s = this.state;
    return s.cocMode === 'manual' ? s.coc : safe(O, 'cocForFormat', [s.sensorFormat], 0.03);
  }

  _render() {
    const s = this.state, hc = this.hc, g = hc.begin(), w = hc.w, h = hc.h;
    clear(g, w, h);
    const left = 70, right = w - 24, axisY = Math.round(h * 0.52);
    const X = d => left + (Math.log(clamp(d, DMIN, DMAX)) - Math.log(DMIN)) / (Math.log(DMAX) - Math.log(DMIN)) * (right - left);
    const c = this._coc();
    const dof = safe(O, 'computeDoF', [{ f: s.focalLength, N: s.fNumber, s: s.focusDistance, c }], () => {
      const f = s.focalLength, H = f * f / (s.fNumber * c) + f, S = s.focusDistance;
      const near = S * (H - f) / (H + S - 2 * f), far = S >= H ? Infinity : S * (H - f) / (H - S);
      return { hyperfocal: H, near, far, total: far - near, front: S - near, behind: far - S };
    });

    // grid: decades
    g.lineWidth = 1;
    for (const d of [300, 500, 1000, 2000, 3000, 5000, 10000, 20000, 50000, 100000]) {
      const x = X(d) + 0.5;
      g.strokeStyle = [1000, 10000, 100000].includes(d) ? C.gridStrong : C.grid;
      g.beginPath(); g.moveTo(x, 34); g.lineTo(x, h - 46); g.stroke();
      mono(g, d === 100000 ? '∞' : d >= 1000 ? `${d / 1000} m` : `${d / 1000}`, x, h - 30, { size: 9.5, color: C.dim, align: 'center' });
    }
    text(g, 'DISTANCE FROM SENSOR (log scale)', (left + right) / 2, h - 12, { size: 9, color: C.faint, align: 'center', weight: 600 });

    // DoF band
    const xn = X(dof.near), xf = isFinite(dof.far) ? X(dof.far) : right + 10;
    const band = g.createLinearGradient(xn, 0, xf, 0);
    band.addColorStop(0, 'rgba(55,215,255,0.04)'); band.addColorStop(0.5, 'rgba(55,215,255,0.16)'); band.addColorStop(1, 'rgba(55,215,255,0.04)');
    g.fillStyle = band; g.fillRect(xn, 40, xf - xn, h - 92);
    g.strokeStyle = 'rgba(55,215,255,0.65)'; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(xn + 0.5, 40); g.lineTo(xn + 0.5, h - 52); g.stroke();
    if (isFinite(dof.far)) { g.beginPath(); g.moveTo(xf + 0.5, 40); g.lineTo(xf + 0.5, h - 52); g.stroke(); }
    g.setLineDash([]);
    const close = xf - xn < 150;
    mono(g, `near ${fmtDist(dof.near)}`, xn - 4, 50, { size: 10, color: C.cyan, align: 'right', bg: 'rgba(7,9,12,0.85)' });
    mono(g, `far ${isFinite(dof.far) ? fmtDist(dof.far) : '∞'}`, Math.min(xf + 4, right - 70), close ? 66 : 50, { size: 10, color: C.cyan, bg: 'rgba(7,9,12,0.85)' });

    // optical axis + camera
    g.strokeStyle = C.axis; g.beginPath(); g.moveTo(20, axisY + 0.5); g.lineTo(right, axisY + 0.5); g.stroke();
    g.fillStyle = '#1b222b'; g.strokeStyle = C.glassEdge; g.lineWidth = 1;
    g.fillRect(14, axisY - 16, 30, 32); g.strokeRect(14.5, axisY - 15.5, 29, 31);
    g.fillStyle = '#2a333e'; g.fillRect(44, axisY - 11, 16 + s.focalLength / 10, 22);
    text(g, `${Math.round(s.focalLength)}mm ${fmtN(s.fNumber)}`, 14, axisY + 30, { size: 9.5, color: C.dim });
    // view cone (horizontal FOV)
    const fov = safe(O, 'fieldOfView', [s.focalLength, s.sensorFormat], () => ({ h: 2 * Math.atan(18 / s.focalLength) })).h;
    g.fillStyle = 'rgba(255,174,66,0.05)'; g.beginPath(); g.moveTo(60, axisY);
    const spread = Math.min(1, Math.tan(fov / 2) * 1.2) * (h * 0.42);
    g.lineTo(right, axisY - spread); g.lineTo(right, axisY + spread); g.closePath(); g.fill();

    // focus plane
    const xs = X(s.focusDistance);
    g.save(); g.strokeStyle = C.amber; g.lineWidth = 2; g.shadowColor = C.amber; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(xs, 36); g.lineTo(xs, h - 52); g.stroke(); g.restore();
    mono(g, `focus ${fmtDist(s.focusDistance)}`, xs, 28, { size: 10.5, color: C.amber, align: 'center', weight: 600, bg: 'rgba(7,9,12,0.85)' });

    // hyperfocal
    if (dof.hyperfocal < DMAX) {
      const xh = X(dof.hyperfocal);
      g.fillStyle = C.violet; g.beginPath(); g.moveTo(xh, axisY - 6); g.lineTo(xh + 5, axisY); g.lineTo(xh, axisY + 6); g.lineTo(xh - 5, axisY); g.fill();
      mono(g, `H ${fmtDist(dof.hyperfocal)}`, xh, axisY + 20, { size: 9.5, color: C.violet, align: 'center' });
    }

    // objects with blur-circle glyphs
    const objs = [['Foreground', s.fgDistance, C.green, -1], ['Subject', s.midDistance, C.text, 1], ['Background', s.bgDistance, C.orange, -1]];
    const maxR = Math.min(34, h * 0.12);
    for (const [name, d, col, side] of objs) {
      const x = X(d);
      const b = Math.abs(safe(O, 'blurDiameter', [{ f: s.focalLength, N: s.fNumber, s: s.focusDistance, d }], 0));
      const sharp = b <= c;
      const y = axisY + side * (h * 0.2);
      g.strokeStyle = col; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(x, axisY); g.lineTo(x, y); g.stroke(); g.globalAlpha = 1;
      // blur circle glyph: radius ∝ sqrt(b/c), capped
      const r = clamp(3 + Math.sqrt(b / c) * 3.2, 3, maxR);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, sharp ? col : `${col}`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.globalAlpha = sharp ? 1 : 0.55; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
      const nameY = side < 0 ? y - r - 8 : y + r + 16;
      const detY = side < 0 ? y + r + 14 : y + r + 30;
      text(g, name, x, nameY, { size: 10.5, color: col, align: 'center', weight: 600, bg: 'rgba(7,9,12,0.7)' });
      mono(g, `${fmtDist(d)} · ${(b * 1000).toFixed(0)} µm ${sharp ? '✓ sharp' : `· ${(b / c).toFixed(1)}× CoC`}`, x, detY, { size: 9, color: sharp ? C.green : C.dim, align: 'center', bg: 'rgba(7,9,12,0.7)' });
    }

    // readout panel
    const pw = 200, ph = 96, px = 10, py = 10;
    panel(g, px, py, pw, ph, { title: 'Depth of field' });
    const rows = [
      ['Total DoF', isFinite(dof.far) ? fmtDist(dof.far - dof.near) : '∞'],
      ['In front / behind', `${fmtDist(dof.front ?? s.focusDistance - dof.near)} / ${isFinite(dof.far) ? fmtDist(dof.behind ?? dof.far - s.focusDistance) : '∞'}`],
      ['Hyperfocal H', fmtDist(dof.hyperfocal)],
      ['Circle of confusion', `${(c * 1000).toFixed(1)} µm`],
    ];
    rows.forEach(([k, v], i) => { text(g, k, px + 10, py + 34 + i * 16, { size: 10, color: C.dim }); mono(g, v, px + pw - 10, py + 34 + i * 16, { size: 10, color: C.text, align: 'right' }); });
  }
}
export default DoFDiagramView;
