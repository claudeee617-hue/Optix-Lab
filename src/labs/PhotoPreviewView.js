// OPTIX LAB — PhotoPreviewView
// Simulated photograph of a three-layer scene (foreground foliage, midground product on a plinth,
// background colonnade with string lights) as seen through the 24–70 mm lens on the selected sensor.
//
// MODEL (documented simplification):
//  • Each layer is a flat billboard at its distance d (mm from sensor). Magnification m = f/(d−f).
//  • Per-layer defocus = blur-circle diameter from DepthOfField.blurDiameter(), drawn as a Gaussian
//    (σ ≈ 0.3·diameter). Point lights are drawn as aperture-shaped discs of that diameter (bokeh), with
//    constant energy (brightness ∝ 1/area).
//  • Exposure: ExposureModel.exposureOffsetStops → linear gain 2^stops, hard clip at sensor white.
//    White balance: per-channel gains. ISO adds luminance noise. Hand-held motion blur follows the
//    reciprocal rule (angular shake ≈ 0.03 rad/s; OIS divides it by 8).
//  • Aberrations are illustrative image-space effects scaled by state.aberrationStrength, not a full
//    wave-optics simulation.
import * as O from '../optics/index.js';
import {
  C, MONO, SANS, HiDPICanvas, text, mono, roundRect, aperturePolygon, pathPoly, fmtDist, fmtShutter, fmtN,
  clamp, rng, makeCanvas, drawBlurred, frameScheduler, safe,
} from './canvasUtils.js';

const FORMATS_FALLBACK = { FF: { name: 'Full frame', w: 36, h: 24 }, APSC: { name: 'APS-C', w: 23.5, h: 15.6 }, MFT: { name: 'Micro Four Thirds', w: 17.3, h: 13 }, '1in': { name: '1-inch', w: 13.2, h: 8.8 } };
const AB_KEYS = ['abSpherical', 'abChromatic', 'abComa', 'abAstigmatism', 'abFieldCurvature', 'abBarrel', 'abPincushion', 'abVignetting', 'abFlare'];
const SHAKE_RATE = 0.03; // rad/s typical hand-held angular velocity (reciprocal-rule calibration)

const srgb2lin = v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const lin2srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const LIN = new Float32Array(256).map((_, i) => srgb2lin(i / 255));

// ---------------------------------------------------------------------------------------------
// Procedural layer painting. Each layer: { canvas, x0, y0, mmPerPx, lights:[{x,y,r,color,power}] }
// Physical coordinates in mm, origin on the optical axis, +y up. Camera height above floor = 1500 mm.
// ---------------------------------------------------------------------------------------------
function paintBackground() {
  const x0 = -16000, x1 = 16000, y0 = -6000, y1 = 11000, res = 10;
  const W = (x1 - x0) / res, H = (y1 - y0) / res;
  const cv = makeCanvas(W, H), g = cv.getContext('2d'), R = rng(7);
  const X = x => (x - x0) / res, Y = y => (y1 - y) / res;
  const lights = [];
  // plaza floor (below camera: floor at y = −1500)
  const fl = g.createLinearGradient(0, Y(-1500), 0, H);
  fl.addColorStop(0, '#2a2622'); fl.addColorStop(1, '#0d0c0b');
  g.fillStyle = fl; g.fillRect(0, Y(-1500), W, H - Y(-1500));
  g.strokeStyle = 'rgba(255,190,120,0.06)'; g.lineWidth = 1;
  for (let k = 0; k < 14; k++) { const y = Y(-1500) + Math.pow(k / 14, 1.8) * (H - Y(-1500)); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // facade
  const top = 7600, base = -1500;
  const fg = g.createLinearGradient(0, Y(top), 0, Y(base));
  fg.addColorStop(0, '#3a2f29'); fg.addColorStop(0.55, '#2b231f'); fg.addColorStop(1, '#1a1512');
  g.fillStyle = fg; g.fillRect(X(-15000), Y(top), (30000) / res, (top - base) / res);
  // cornice
  g.fillStyle = '#4a3d33'; g.fillRect(X(-15200), Y(top + 250), 30400 / res, 40);
  g.fillStyle = '#5c4b3e'; g.fillRect(X(-15200), Y(3300), 30400 / res, 16);
  // ground-floor arches
  const archW = 2300, pitch = 3200;
  for (let cx = -14400; cx <= 14400; cx += pitch) {
    const left = cx - archW / 2, h = 3000, r = archW / 2;
    const ig = g.createLinearGradient(0, Y(base + h + r), 0, Y(base));
    const warm = R() > 0.25;
    ig.addColorStop(0, warm ? '#ffcf86' : '#4a6a8a'); ig.addColorStop(0.45, warm ? '#c9792e' : '#22364a'); ig.addColorStop(1, warm ? '#3a1d0a' : '#0c141c');
    g.fillStyle = ig; g.beginPath();
    g.moveTo(X(left), Y(base)); g.lineTo(X(left), Y(base + h - r));
    g.arc(X(cx), Y(base + h - r), r / res, Math.PI, 0); g.lineTo(X(left + archW), Y(base)); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,220,170,0.25)'; g.lineWidth = 3; g.stroke();
    // interior figures / lamps
    if (warm) { lights.push({ x: cx + (R() - 0.5) * 600, y: base + h - r - 200 + R() * 300, r: 90, color: [255, 196, 120], power: 1.4 }); }
    // columns
    g.fillStyle = '#3d322b'; g.fillRect(X(cx + archW / 2 + 60), Y(3300), (pitch - archW - 120) / res, (3300 - base) / res);
    g.fillStyle = 'rgba(255,200,140,0.08)'; g.fillRect(X(cx + archW / 2 + 60), Y(3300), 6, (3300 - base) / res);
  }
  // upper windows
  for (let cx = -14400; cx <= 14400; cx += 1600) {
    for (const wy of [4300, 5900]) {
      const lit = R();
      const c = lit > 0.55 ? '#ffd28a' : lit > 0.35 ? '#c58a4a' : '#1d2a36';
      g.fillStyle = c; g.fillRect(X(cx - 380), Y(wy + 1000), 76, 100);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(X(cx - 4), Y(wy + 1000), 8, 100); g.fillRect(X(cx - 380), Y(wy + 520), 76, 6);
      if (lit > 0.75) lights.push({ x: cx + (R() - 0.5) * 400, y: wy + 400, r: 70, color: [255, 210, 150], power: 0.8 });
    }
  }
  // string lights (catenaries) — main bokeh sources
  for (let cx = -14400; cx < 14400; cx += pitch) {
    const xa = cx + archW / 2 + 200, xb = xa + pitch, ya = 2950;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, x = xa + (xb - xa) * t, y = ya - Math.sin(Math.PI * t) * 520;
      const hue = R();
      lights.push({ x, y, r: 55, color: hue > 0.8 ? [255, 150, 90] : hue > 0.65 ? [120, 210, 255] : [255, 214, 150], power: 1 });
    }
    g.strokeStyle = 'rgba(20,14,10,0.9)'; g.lineWidth = 2; g.beginPath();
    for (let k = 0; k <= 16; k++) { const t = k / 16; const x = xa + (xb - xa) * t, y = ya - Math.sin(Math.PI * t) * 520; k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); }
    g.stroke();
  }
  // lamp posts (one is the flare source)
  for (const lx of [-6200, 4800]) {
    g.fillStyle = '#121212'; g.fillRect(X(lx - 40), Y(2600), 8, (2600 + 1500) / res);
    g.fillStyle = '#ffe9c4'; g.beginPath(); g.arc(X(lx), Y(2650), 9, 0, Math.PI * 2); g.fill();
    lights.push({ x: lx, y: 2650, r: 120, color: [255, 236, 200], power: 4, flare: lx > 0 });
  }
  return { canvas: cv, x0, y0, x1, y1, mmPerPx: res, lights, name: 'bg' };
}

function paintMid() {
  const x0 = -700, x1 = 700, y0 = -1500, y1 = 800, res = 1.25;
  const W = Math.round((x1 - x0) / res), H = Math.round((y1 - y0) / res);
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const X = x => (x - x0) / res, Y = y => (y1 - y) / res, S = v => v / res;
  const lights = [];
  // plinth
  const pw = 620, ptop = -360;
  const pg = g.createLinearGradient(X(-pw / 2), 0, X(pw / 2), 0);
  pg.addColorStop(0, '#0d1116'); pg.addColorStop(0.5, '#1d252e'); pg.addColorStop(1, '#0a0d11');
  g.fillStyle = pg; g.fillRect(X(-pw / 2), Y(ptop), S(pw), S(ptop + 1500));
  g.fillStyle = '#37d7ff'; g.globalAlpha = 0.85; g.fillRect(X(-pw / 2), Y(ptop - 40), S(pw), S(8)); g.globalAlpha = 1;
  g.fillStyle = '#2a3440'; g.beginPath(); g.ellipse(X(0), Y(ptop), S(pw / 2), S(36), 0, 0, Math.PI * 2); g.fill();
  // soft contact shadow
  const sg = g.createRadialGradient(X(0), Y(ptop), 0, X(0), Y(ptop), S(240));
  sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sg; g.beginPath(); g.ellipse(X(0), Y(ptop), S(250), S(30), 0, 0, Math.PI * 2); g.fill();
  // cradle
  g.fillStyle = '#1a1f26'; g.beginPath(); g.moveTo(X(-120), Y(ptop)); g.lineTo(X(-70), Y(ptop + 70)); g.lineTo(X(70), Y(ptop + 70)); g.lineTo(X(120), Y(ptop)); g.fill();
  // the product: a lens seen front-on
  const cx = X(0), cy = Y(ptop + 70 + 200), R0 = S(200);
  const body = g.createRadialGradient(cx - R0 * 0.3, cy - R0 * 0.4, R0 * 0.1, cx, cy, R0);
  body.addColorStop(0, '#3b434d'); body.addColorStop(0.7, '#14181d'); body.addColorStop(1, '#07090b');
  g.fillStyle = body; g.beginPath(); g.arc(cx, cy, R0, 0, Math.PI * 2); g.fill();
  // knurled ring
  g.save(); g.translate(cx, cy);
  for (let a = 0; a < 180; a++) { g.rotate((Math.PI * 2) / 180); g.fillStyle = a % 2 ? '#22282f' : '#0f1216'; g.fillRect(R0 * 0.86, -1.2, R0 * 0.12, 2.4); }
  g.restore();
  g.strokeStyle = '#ff7a1a'; g.lineWidth = S(5); g.beginPath(); g.arc(cx, cy, R0 * 0.8, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#2b333c'; g.lineWidth = S(10); g.beginPath(); g.arc(cx, cy, R0 * 0.72, 0, Math.PI * 2); g.stroke();
  // engraved ring text (original)
  g.save(); g.translate(cx, cy); g.fillStyle = '#c9d3da'; g.font = `600 ${S(16)}px ${SANS}`; g.textAlign = 'center';
  const label = 'OPTIX 24–70 mm  1:2.8  Ø82  ·  OPTIX LAB  ·';
  [...label].forEach((ch, i) => { g.save(); g.rotate(-Math.PI / 2 + (i / label.length) * Math.PI * 2); g.fillText(ch, 0, -R0 * 0.62); g.restore(); });
  g.restore();
  // glass with multicoat reflections
  const gr = R0 * 0.56;
  const gl = g.createRadialGradient(cx + gr * 0.2, cy + gr * 0.25, gr * 0.05, cx, cy, gr);
  gl.addColorStop(0, '#0b1830'); gl.addColorStop(0.6, '#08101e'); gl.addColorStop(1, '#03060c');
  g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, gr, 0, Math.PI * 2); g.fill();
  const coat = (rx, ry, rr, col, a) => { const q = g.createRadialGradient(cx + rx, cy + ry, 0, cx + rx, cy + ry, rr); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = q; g.beginPath(); g.arc(cx + rx, cy + ry, rr, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; };
  coat(-gr * 0.35, -gr * 0.35, gr * 0.45, '#7b4dff', 0.55);
  coat(gr * 0.3, -gr * 0.15, gr * 0.3, '#3ddc97', 0.45);
  coat(gr * 0.1, gr * 0.35, gr * 0.22, '#ffae42', 0.4);
  coat(0, 0, gr * 0.15, '#37d7ff', 0.35);
  // catchlights (bokeh candidates when defocused)
  g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(cx - gr * 0.45, cy - gr * 0.5, gr * 0.12, gr * 0.06, -0.6, 0, Math.PI * 2); g.fill();
  lights.push({ x: (cx - gr * 0.45) * res + x0, y: y1 - (cy - gr * 0.5) * res, r: 14, color: [235, 245, 255], power: 0.9 });
  // rim highlight
  g.strokeStyle = 'rgba(200,230,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R0 - 1, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
  return { canvas: cv, x0, y0, x1, y1, mmPerPx: res, lights, name: 'mid', focusPoint: { x: 0, y: ptop + 270 } };
}

function paintForeground() {
  const x0 = -1400, x1 = 1400, y0 = -1600, y1 = 1300, res = 2;
  const W = (x1 - x0) / res, H = (y1 - y0) / res;
  const cv = makeCanvas(W, H), g = cv.getContext('2d'), R = rng(21);
  const X = x => (x - x0) / res, Y = y => (y1 - y) / res;
  const lights = [];
  const leaf = (x, y, len, ang, wid) => {
    g.save(); g.translate(X(x), Y(y)); g.rotate(ang);
    const L = len / res, Wd = wid / res;
    const lg = g.createLinearGradient(0, -Wd, 0, Wd);
    lg.addColorStop(0, '#2f6b3a'); lg.addColorStop(0.5, '#1c4a27'); lg.addColorStop(1, '#0c2414');
    g.fillStyle = lg; g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(L * 0.3, -Wd, L * 0.75, -Wd * 0.9, L, 0); g.bezierCurveTo(L * 0.75, Wd * 0.9, L * 0.3, Wd, 0, 0); g.fill();
    g.strokeStyle = 'rgba(255,174,66,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(L * 0.3, -Wd, L * 0.75, -Wd * 0.9, L, 0); g.stroke(); // amber rim light
    g.strokeStyle = 'rgba(160,220,160,0.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(2, 0); g.lineTo(L * 0.92, 0); g.stroke();
    g.restore();
  };
  // branch from upper-left
  g.strokeStyle = '#2a1d14'; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(X(-1400), Y(1050)); g.bezierCurveTo(X(-1000), Y(820), X(-600), Y(560), X(-230), Y(420)); g.stroke();
  g.lineWidth = 4;
  for (let i = 0; i < 26; i++) {
    const t = i / 26, bx = -1400 + (1170) * t, by = 1050 - 630 * t + (R() - 0.5) * 40;
    const side = i % 2 ? 1 : -1;
    leaf(bx, by, 170 + R() * 120, side * (0.6 + R() * 0.7) + 0.4, 40 + R() * 25);
    if (R() > 0.7) lights.push({ x: bx + 60 * side, y: by - 40, r: 10, color: [220, 255, 230], power: 0.5 });
  }
  // plant bottom-right
  for (let i = 0; i < 34; i++) {
    const bx = 250 + R() * 1100, ang = -Math.PI / 2 + (R() - 0.5) * 1.6;
    leaf(bx, -1600, 600 + R() * 650, ang, 45 + R() * 30);
  }
  for (let i = 0; i < 6; i++) lights.push({ x: 350 + R() * 900, y: -900 + R() * 400, r: 10, color: [210, 255, 220], power: 0.5 });
  return { canvas: cv, x0, y0, x1, y1, mmPerPx: res, lights, name: 'fg', focusPoint: { x: -500, y: 600 } };
}

/** Sobel edge mask (red, alpha) for focus peaking — computed lazily per layer. */
function edgeMap(layer) {
  const src = layer.canvas, s = 0.5;
  const w = Math.max(2, Math.round(src.width * s)), h = Math.max(2, Math.round(src.height * s));
  const tmp = makeCanvas(w, h), t = tmp.getContext('2d'); t.drawImage(src, 0, 0, w, h);
  const d = t.getImageData(0, 0, w, h).data, out = t.createImageData(w, h), o = out.data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) * (d[i * 4 + 3] / 255);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - 1] - L[i + w - 1];
    const gy = L[i + w - 1] + 2 * L[i + w] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - w] - L[i - w + 1];
    const m = Math.hypot(gx, gy);
    if (m > 90) { o[i * 4] = 255; o[i * 4 + 1] = 40; o[i * 4 + 2] = 70; o[i * 4 + 3] = Math.min(255, m * 0.9); }
  }
  t.putImageData(out, 0, 0);
  return tmp;
}

// ---------------------------------------------------------------------------------------------
export class PhotoPreviewView {
  constructor(container, ctx) {
    this.ctx = ctx;
    this.state = ctx.state.all;
    this.container = container;
    this.root = document.createElement('div');
    Object.assign(this.root.style, { position: 'relative', width: '100%', height: '100%' });
    container.appendChild(this.root);
    this._draw = frameScheduler(() => this._render());
    this.hc = new HiDPICanvas(this.root, () => this._draw());
    this.layers = { bg: paintBackground(), mid: paintMid(), fg: paintForeground() };
    this.work = makeCanvas(2, 2); this.work2 = makeCanvas(2, 2); this.fxc = makeCanvas(2, 2); this.outA = makeCanvas(2, 2); this.outB = makeCanvas(2, 2);
    this.t = 0;
    this.split = 0.5;
    this.hist = new Uint32Array(64);
    this.af = null;               // AF-S pull animation
    this.afLocked = 0;            // seconds of "locked" indicator remaining
    this.orb = { x: 0, d: 3000 };
    this._dragging = false;
    const cv = this.hc.canvas;
    this._onDown = e => { if (this.state.aberrationCompare && this._frame) { this._dragging = true; this._setSplit(e); } };
    this._onMove = e => { if (this._dragging) this._setSplit(e); };
    this._onUp = () => { this._dragging = false; };
    cv.addEventListener('pointerdown', this._onDown); window.addEventListener('pointermove', this._onMove); window.addEventListener('pointerup', this._onUp);
    this._offBus = ctx.bus && ctx.bus.on('action', a => { if (a && a.id === 'af-trigger') this.triggerAF(); });
    this._render();
  }

  _setSplit(e) {
    const r = this.hc.canvas.getBoundingClientRect(), f = this._frame;
    this.split = clamp((e.clientX - r.left - f.x) / f.w, 0.05, 0.95); this._draw();
  }

  render(state) { this.state = state || this.ctx.state.all; this._draw(); }
  resize() { this.hc.resize(); this._draw(); }

  // ---- distances & helpers ----
  _fmt() { const F = O.SENSOR_FORMATS || FORMATS_FALLBACK; return F[this.state.sensorFormat] || F.FF; }
  _coc() { const s = this.state; return s.cocMode === 'manual' ? s.coc : safe(O, 'cocForFormat', [s.sensorFormat], () => { const f = this._fmt(); return Math.hypot(f.w, f.h) / 1500; }); }
  _blurMm(d) {
    const s = this.state;
    return Math.abs(safe(O, 'blurDiameter', [{ f: s.focalLength, N: s.fNumber, s: s.focusDistance, d }], () => {
      const f = s.focalLength, A = f / s.fNumber; return A * Math.abs(d - s.focusDistance) / d * f / (s.focusDistance - f);
    }));
  }
  _orbVisible() { return this.state.focusMode === 'AF-C' || this.state.afTarget === 'moving'; }
  _targetDistance(key) {
    const s = this.state;
    return key === 'fg' ? s.fgDistance : key === 'bg' ? s.bgDistance : key === 'moving' ? this.orb.d : s.midDistance;
  }

  triggerAF() {
    const s = this.state;
    if (s.focusMode === 'MF') { this.ctx.bus && this.ctx.bus.emit('toast', { text: 'Manual focus: turn the focus ring (slider) instead.', kind: 'info' }); return; }
    const to = this._targetDistance(s.afTarget);
    this.af = { from: s.focusDistance, to, t: 0, dur: 0.45 };
    this._draw();
  }

  update(dt, t) {
    this.t = t ?? this.t + dt;
    const s = this.state;
    let dirty = false;
    if (this._orbVisible() && dt > 0) {
      const tt = this.t;
      this.orb.d = 1700 + 2600 * (0.5 + 0.5 * Math.sin(tt * 0.45));
      this.orb.x = 520 * Math.sin(tt * 0.31);
      dirty = true;
    }
    if (this.af) {
      const a = this.af; a.t += dt / a.dur;
      const e = a.t >= 1 ? 1 : 1 - Math.pow(1 - a.t, 3) + Math.sin(a.t * Math.PI) * 0.06; // slight overshoot = CDAF-like settle
      const fd = a.from + (a.to - a.from) * e;
      if (a.t >= 1) { this.af = null; this.afLocked = 1.4; }
      this.ctx.state.set({ focusDistance: Math.round(clamp(fd, 380, 100000)) }, 'af');
      dirty = true;
    } else if (s.focusMode === 'AF-C' && dt > 0) {
      const target = this._targetDistance(s.afTarget);
      const fd = s.focusDistance + (target - s.focusDistance) * (1 - Math.exp(-dt * 5));
      if (Math.abs(fd - s.focusDistance) > 1) this.ctx.state.set({ focusDistance: Math.round(clamp(fd, 380, 100000)) }, 'af');
    }
    if (this.afLocked > 0) { this.afLocked -= dt; dirty = true; }
    if (dirty) this._draw();
  }

  dispose() {
    this._draw.cancel();
    this._offBus && this._offBus();
    this.hc.canvas.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointermove', this._onMove); window.removeEventListener('pointerup', this._onUp);
    this.hc.dispose(); this.root.remove();
  }

  // ---- geometry ----
  _layout() {
    const { w, h } = this.hc;
    const F = this._fmt(), aspect = F.w / F.h;
    const hud = 54, pad = 12;
    let fw = w - pad * 2, fh = fw / aspect;
    if (fh > h - hud - pad * 2) { fh = h - hud - pad * 2; fw = fh * aspect; }
    fw = Math.max(40, fw); fh = Math.max(30, fh);
    const fx = (w - fw) / 2, fy = pad + Math.max(0, (h - hud - pad * 2 - fh) / 2);
    const rw = Math.round(Math.min(fw * this.hc.dpr, 1100)), rh = Math.round(rw / aspect);
    return { x: fx, y: fy, w: fw, h: fh, rw, rh, F, hudY: fy + fh + 8 };
  }

  // ---- render ----
  _render() {
    const s = this.state, hc = this.hc, g = hc.begin();
    const L = this._layout(); this._frame = L;
    g.clearRect(0, 0, hc.w, hc.h);
    g.fillStyle = C.bg0; g.fillRect(0, 0, hc.w, hc.h);
    for (const c of [this.work, this.work2, this.fxc, this.outA, this.outB]) if (c.width !== L.rw || c.height !== L.rh) { c.width = L.rw; c.height = L.rh; }

    const abOn = AB_KEYS.some(k => s[k]);
    const after = this._renderFrame(L, s, true, this.outB);
    let before = null;
    if (s.aberrationCompare && abOn) before = this._renderFrame(L, s, false, this.outA);

    // frame shadow + image
    g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 24; g.fillStyle = '#000'; g.fillRect(L.x, L.y, L.w, L.h); g.restore();
    g.imageSmoothingQuality = 'high';
    g.drawImage(after, L.x, L.y, L.w, L.h);
    if (before) {
      const sx = L.w * this.split;
      g.save(); g.beginPath(); g.rect(L.x, L.y, sx, L.h); g.clip(); g.drawImage(before, L.x, L.y, L.w, L.h); g.restore();
      g.save(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.shadowColor = C.cyan; g.shadowBlur = 10;
      g.beginPath(); g.moveTo(L.x + sx, L.y); g.lineTo(L.x + sx, L.y + L.h); g.stroke(); g.restore();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(L.x + sx, L.y + L.h / 2, 9, 0, Math.PI * 2); g.fill();
      mono(g, '⟨ ⟩', L.x + sx, L.y + L.h / 2 + 3.5, { color: '#000', size: 9, align: 'center' });
      text(g, 'BEFORE · ideal lens', L.x + 10, L.y + 20, { size: 11, weight: 600, bg: 'rgba(0,0,0,0.55)' });
      text(g, 'AFTER · with aberrations', L.x + L.w - 10, L.y + 20, { size: 11, weight: 600, align: 'right', bg: 'rgba(0,0,0,0.55)', color: C.amber });
    }
    this._overlays(g, L, s);
    if (s.section === 'bokeh' || s.section === 'aperture') this._bokehInset(g, L, s, after);
    this._hud(g, L, s);
  }

  /** Magnified crop of out-of-focus background highlights so the aperture shape is legible at any panel size. */
  _bokehInset(g, L, s, img) {
    const bg = this.layers && this.layers.bg;
    if (!bg) return;
    const k = L.rw / L.F.w, f = s.focalLength, p = (f / Math.max(s.bgDistance - f, 1)) * k;
    let best = null;
    for (const li of bg.lights) {
      if (li.power > 2) continue;
      const x = L.rw / 2 + li.x * p, y = L.rh / 2 - li.y * p;
      if (x < L.rw * 0.15 || x > L.rw * 0.85 || y < L.rh * 0.08 || y > L.rh * 0.7) continue;
      const score = Math.abs(x - L.rw * 0.55) + Math.abs(y - L.rh * 0.3);
      if (!best || score < best.score) best = { x, y, score };
    }
    if (!best) best = { x: L.rw * 0.55, y: L.rh * 0.3 };
    const blurPx = this._blurMm(s.bgDistance) * k;
    const crop = clamp(Math.max(blurPx * 3.2, L.rw * 0.09), L.rw * 0.08, L.rw * 0.4);
    const size = Math.min(L.h * 0.46, L.w * 0.34);
    const cx = clamp(best.x - crop / 2, 0, L.rw - crop), cy = clamp(best.y - crop / 2, 0, L.rh - crop);
    const ix = L.x + 10, iy = L.y + L.h - size - 10;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 14; g.fillStyle = '#000'; g.fillRect(ix, iy, size, size); g.shadowBlur = 0;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, cx, cy, crop, crop, ix, iy, size, size);
    g.strokeStyle = C.cyan; g.lineWidth = 1.5; g.strokeRect(ix + 0.5, iy + 0.5, size - 1, size - 1);
    const sx = L.w / L.rw;
    g.strokeStyle = 'rgba(55,215,255,0.7)'; g.lineWidth = 1; g.setLineDash([4, 3]);
    g.strokeRect(L.x + cx * sx, L.y + cy * sx, crop * sx, crop * sx); g.setLineDash([]);
    g.restore();
    const shape = s.bladeCount ? `${s.bladeCount}-blade${s.bladeCurvature > 0.5 ? ' · rounded' : ''}` : 'circular';
    mono(g, `BOKEH ×${(size / (crop * sx)).toFixed(1)} · ${shape}`, ix + 6, iy + 14, { size: 9.5, color: C.cyan, bg: 'rgba(0,0,0,0.6)' });
  }

  /** Renders one photograph into `out` (work-resolution canvas). withAb=false disables aberrations. */
  _renderFrame(L, s, withAb, out) {
    const ab = k => withAb && s[k];
    const str = s.aberrationStrength ?? 0.7;
    const W = L.rw, H = L.rh, k = W / L.F.w;     // work px per sensor-mm
    const f = s.focalLength;
    const g = this.work.getContext('2d');
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // sky + horizon floor (infinite distance planes)
    const sky = g.createLinearGradient(0, 0, 0, H / 2);
    sky.addColorStop(0, '#0b1426'); sky.addColorStop(0.6, '#2a2a45'); sky.addColorStop(1, '#6a4a48');
    g.fillStyle = sky; g.fillRect(0, 0, W, H / 2 + 1);
    const flo = g.createLinearGradient(0, H / 2, 0, H); flo.addColorStop(0, '#2a2622'); flo.addColorStop(1, '#100e0d');
    g.fillStyle = flo; g.fillRect(0, H / 2, W, H / 2);

    const proj = (d) => { const m = f / Math.max(d - f, 1); return m * k; }; // px per physical mm at distance d
    const drawLayer = (layer, d, extraBlur = 0) => {
      const p = proj(d), blurPx = this._blurMm(d) * k;
      const dx = W / 2 + layer.x0 * p, dy = H / 2 - layer.y1 * p, dw = (layer.x1 - layer.x0) * p, dh = (layer.y1 - layer.y0) * p;
      drawBlurred(g, layer.canvas, dx, dy, dw, dh, blurPx * 0.3 + extraBlur);
      layer._draw = { dx, dy, dw, dh, blurPx };
      this._lights(g, layer.lights, d, p, blurPx, W, H, s, ab('abComa') ? str : 0);
    };
    drawLayer(this.layers.bg, s.bgDistance);
    if (this._orbVisible() && this.orb.d > s.midDistance) this._drawOrb(g, W, H, proj, k);
    drawLayer(this.layers.mid, s.midDistance);
    if (this._orbVisible() && this.orb.d <= s.midDistance) this._drawOrb(g, W, H, proj, k);
    drawLayer(this.layers.fg, s.fgDistance);
    g.restore();

    // ---- optical aberrations that need blurred copies ----
    let src = this.work;
    const fx = this.fxc.getContext('2d');
    const radialOverlay = (painter, inner = 0.35) => {
      fx.save(); fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, W, H);
      painter(fx);
      fx.globalCompositeOperation = 'destination-in';
      const rg = fx.createRadialGradient(W / 2, H / 2, Math.hypot(W, H) * 0.5 * inner, W / 2, H / 2, Math.hypot(W, H) * 0.5);
      rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,1)');
      fx.fillStyle = rg; fx.fillRect(0, 0, W, H); fx.restore();
      g.drawImage(this.fxc, 0, 0);
    };
    if (ab('abFieldCurvature')) radialOverlay(c => drawBlurred(c, this.work, 0, 0, W, H, 2 + 7 * str), 0.25);
    if (ab('abAstigmatism')) radialOverlay(c => {
      const n = 7, ang = 0.012 * str;
      for (let i = 0; i < n; i++) { c.save(); c.globalAlpha = 1 / (i + 1); c.translate(W / 2, H / 2); c.rotate((i - (n - 1) / 2) * ang); c.translate(-W / 2, -H / 2); c.drawImage(this.work, 0, 0); c.restore(); }
    }, 0.3);
    if (ab('abSpherical')) { drawBlurred(g, this.work, 0, 0, W, H, 6 + 10 * str, { alpha: 0.35 * str + 0.1, composite: 'screen' }); }

    // ---- hand-held motion blur (reciprocal rule) ----
    const crop = (O.cropFactor ? safe(O, 'cropFactor', [s.sensorFormat], 1) : 36 / L.F.w);
    const blurMm = f * SHAKE_RATE * s.shutter * (s.ois ? 1 / 8 : 1);
    const mPx = blurMm * k;
    if (mPx > 0.8) {
      const w2 = this.work2.getContext('2d'); w2.setTransform(1, 0, 0, 1, 0, 0); w2.clearRect(0, 0, W, H);
      const n = Math.min(14, 3 + Math.round(mPx / 2));
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1) - 0.5;
        w2.globalAlpha = 1 / (i + 1);
        w2.drawImage(this.work, t * mPx, Math.sin(t * 3) * mPx * 0.35);
      }
      w2.globalAlpha = 1; src = this.work2;
    }
    this._motionPx = mPx; this._crop = crop;

    // ---- pixel pipeline: exposure, WB, clipping, distortion, lateral CA, vignetting, noise, histogram ----
    const stops = safe(O, 'exposureOffsetStops', [{ N: s.fNumber, t: s.shutter, iso: s.iso, sceneEV: s.sceneEV }], () => Math.log2((s.shutter * s.iso / 100) / (s.fNumber * s.fNumber)) + s.sceneEV);
    this._stops = stops;
    const gain = Math.pow(2, stops);
    const wb = safe(O, 'whiteBalanceGains', [s.whiteBalance, s.sceneLightTemp], { r: 1, g: 1, b: 1 });
    const luts = [wb.r, wb.g, wb.b].map(cg => { const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = Math.round(lin2srgb(Math.min(1, LIN[i] * gain * cg)) * 255); return t; });
    const noise = safe(O, 'noiseLevel', [s.iso], () => clamp(Math.log2(s.iso / 100) / 8, 0, 1)) * 34 + Math.max(0, -stops) * 2;
    const sctx = src.getContext('2d');
    const id = sctx.getImageData(0, 0, W, H), sd = id.data;
    const od = (out.getContext('2d')).createImageData(W, H), o = od.data;
    const k1 = ab('abBarrel') ? -0.22 * str : ab('abPincushion') ? 0.18 * str : 0;
    const ca = ab('abChromatic') ? 0.012 * str : 0;
    const vig = ab('abVignetting');
    const cx = W / 2, cy = H / 2, rn = 1 / Math.hypot(cx, cy);
    const halfDiagMm = Math.hypot(L.F.w, L.F.h) / 2;
    const vigStrength = vig ? (0.35 + 0.65 * clamp(2.8 / s.fNumber, 0, 1)) * str : 0;
    const R = rng(Math.floor(this.t * 30) + 3);
    const hist = this.hist; hist.fill(0);
    const remap = k1 !== 0 || ca !== 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        let r, gg, b;
        const dx = x - cx, dy = y - cy;
        const r2 = (dx * dx + dy * dy) * rn * rn;
        if (remap) {
          const sc = 1 + k1 * r2;
          const sR = sc * (1 + ca * Math.sqrt(r2)), sB = sc * (1 - ca * Math.sqrt(r2));
          const pick = (scl, ch) => { const xs = Math.round(cx + dx * scl), ys = Math.round(cy + dy * scl); return (xs < 0 || ys < 0 || xs >= W || ys >= H) ? 0 : sd[(ys * W + xs) * 4 + ch]; };
          r = pick(sR, 0); gg = pick(sc, 1); b = pick(sB, 2);
        } else { r = sd[i]; gg = sd[i + 1]; b = sd[i + 2]; }
        r = luts[0][r]; gg = luts[1][gg]; b = luts[2][b];
        if (vigStrength) {
          const th = Math.atan(Math.sqrt(r2) * halfDiagMm / f);
          const c4 = Math.pow(Math.cos(th), 4);
          const v = Math.pow(1 - vigStrength * (1 - c4 * (1 - 0.6 * r2 * r2)), 0.45);
          r *= v; gg *= v; b *= v;
        }
        if (noise > 0.5) { const n = (R() + R() + R() - 1.5) * noise; r += n; gg += n; b += n; }
        o[i] = r; o[i + 1] = gg; o[i + 2] = b; o[i + 3] = 255;
        if ((x & 3) === 0 && (y & 3) === 0) hist[Math.min(63, ((o[i] * 0.3 + o[i + 1] * 0.59 + o[i + 2] * 0.11) / 4) | 0)]++;
      }
    }
    const oc = out.getContext('2d'); oc.putImageData(od, 0, 0);
    if (ab('abFlare')) this._flare(oc, W, H, proj, s, str);
    return out;
  }

  _lights(g, lights, d, p, blurPx, W, H, s, coma) {
    if (!lights || !lights.length) return;
    const poly = aperturePolygon(s.bladeCount, s.bladeCurvature ?? 0.6, -Math.PI / 2);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      const x = W / 2 + L.x * p, y = H / 2 - L.y * p;
      if (x < -200 || y < -200 || x > W + 200 || y > H + 200) continue;
      const core = Math.max(1.2, L.r * 2 * p);
      const D = Math.max(core, blurPx);
      const energy = clamp((core * core) / (D * D), 0.04, 1) * L.power;
      const [r, gg, b] = L.color;
      if (D <= core * 1.3) {
        const rg = g.createRadialGradient(x, y, 0, x, y, core * 2.2);
        rg.addColorStop(0, `rgba(255,255,255,${Math.min(1, 0.9 * L.power)})`);
        rg.addColorStop(0.3, `rgba(${r},${gg},${b},${Math.min(1, 0.7 * L.power)})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y, core * 2.2, 0, Math.PI * 2); g.fill();
      } else {
        // aperture-shaped disc with slightly brighter rim (typical of spherically under-corrected lenses)
        const rad = D / 2;
        g.save();
        if (coma) {
          const dx = x - W / 2, dy = y - H / 2, rr = Math.hypot(dx, dy) / Math.hypot(W / 2, H / 2);
          const ang = Math.atan2(dy, dx);
          g.translate(x, y); g.rotate(ang); g.scale(1 + coma * rr * 1.2, 1 - coma * rr * 0.25); g.rotate(-ang); g.translate(-x, -y);
        }
        pathPoly(g, poly, x, y, rad);
        const a = Math.min(0.85, energy * 1.6);
        const rg = g.createRadialGradient(x, y, 0, x, y, rad);
        rg.addColorStop(0, `rgba(${r},${gg},${b},${a * 0.75})`);
        rg.addColorStop(0.85, `rgba(${r},${gg},${b},${a})`);
        rg.addColorStop(1, `rgba(${Math.min(255, r + 30)},${Math.min(255, gg + 30)},${Math.min(255, b + 30)},${a * 1.1})`);
        g.fillStyle = rg; g.fill();
        g.restore();
      }
    }
    g.restore();
  }

  _drawOrb(g, W, H, proj, k) {
    const d = this.orb.d, p = proj(d), x = W / 2 + this.orb.x * p, y = H / 2 - (-520) * p, R = 140 * p;
    const blur = this._blurMm(d) * k * 0.3;
    const c = makeCanvas(Math.ceil(R * 3 + 4), Math.ceil(R * 3 + 4)), q = c.getContext('2d'), m = c.width / 2;
    const body = q.createRadialGradient(m - R * 0.35, m - R * 0.4, R * 0.1, m, m, R);
    body.addColorStop(0, '#e9f2f7'); body.addColorStop(0.6, '#8aa0ad'); body.addColorStop(1, '#2b3640');
    q.fillStyle = body; q.beginPath(); q.arc(m, m, R, 0, Math.PI * 2); q.fill();
    q.strokeStyle = '#37d7ff'; q.lineWidth = Math.max(1, R * 0.12); q.beginPath(); q.ellipse(m, m, R * 1.25, R * 0.32, 0, 0, Math.PI * 2); q.stroke();
    q.fillStyle = '#0b1220'; q.beginPath(); q.arc(m + R * 0.25, m - R * 0.05, R * 0.32, 0, Math.PI * 2); q.fill();
    q.fillStyle = '#ffae42'; q.beginPath(); q.arc(m + R * 0.25, m - R * 0.05, R * 0.14, 0, Math.PI * 2); q.fill();
    drawBlurred(g, c, x - m, y - m, c.width, c.height, blur);
    this._orbScreen = { x, y, R };
  }

  _flare(g, W, H, proj, s, str) {
    const p = proj(s.bgDistance), lamp = this.layers.bg.lights.find(l => l.flare);
    if (!lamp) return;
    const lx = W / 2 + lamp.x * p, ly = H / 2 - lamp.y * p;
    const inFrame = lx > -W * 0.2 && lx < W * 1.2 && ly > -H * 0.2 && ly < H * 1.2;
    if (!inFrame) return;
    g.save(); g.globalCompositeOperation = 'screen';
    // veiling glare
    const vg = g.createRadialGradient(lx, ly, 0, lx, ly, Math.hypot(W, H) * 0.7);
    vg.addColorStop(0, `rgba(255,220,170,${0.35 * str})`); vg.addColorStop(1, `rgba(255,200,150,${0.08 * str})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // ghosts along the line through the image centre (reflections between element surfaces)
    const poly = aperturePolygon(s.bladeCount, s.bladeCurvature ?? 0.6, -Math.PI / 2);
    const ghosts = [[-0.4, 0.05, '120,255,200'], [-0.9, 0.09, '170,120,255'], [-1.3, 0.035, '255,170,90'], [0.45, 0.02, '120,200,255'], [-1.7, 0.13, '90,160,255']];
    for (const [t, size, col] of ghosts) {
      const gx = W / 2 + (lx - W / 2) * t, gy = H / 2 + (ly - H / 2) * t, r = size * W * (0.6 + 2.8 / s.fNumber * 0.4);
      pathPoly(g, poly, gx, gy, r);
      const gg = g.createRadialGradient(gx, gy, 0, gx, gy, r);
      gg.addColorStop(0, `rgba(${col},${0.05 * str})`); gg.addColorStop(0.8, `rgba(${col},${0.18 * str})`); gg.addColorStop(1, `rgba(${col},${0.32 * str})`);
      g.fillStyle = gg; g.fill();
    }
    // starburst from diffraction at blade edges (2·n spikes for odd n)
    const n = s.bladeCount ? (s.bladeCount % 2 ? s.bladeCount * 2 : s.bladeCount) : 0;
    if (n) { g.strokeStyle = `rgba(255,240,210,${0.5 * str * clamp(s.fNumber / 11, 0.2, 1)})`; g.lineWidth = 1.2;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + Math.cos(a) * W * 0.12, ly + Math.sin(a) * W * 0.12); g.stroke(); } }
    g.restore();
  }

  _overlays(g, L, s) {
    const sx = L.w / L.rw;
    // focus peaking on layers whose blur is within the circle of confusion
    if (s.focusPeaking) {
      const coc = this._coc();
      for (const key of ['bg', 'mid', 'fg']) {
        const layer = this.layers[key], d = layer._draw;
        if (!d || this._blurMm(this._targetDistance(key)) > coc) continue;
        if (!layer.edges) layer.edges = edgeMap(layer);
        g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
        g.globalCompositeOperation = 'lighter';
        g.drawImage(layer.edges, L.x + d.dx * sx, L.y + d.dy * sx, d.dw * sx, d.dh * sx);
        g.restore();
      }
      text(g, 'PEAKING', L.x + 10, L.y + L.h - 10, { size: 10, weight: 700, color: C.red, bg: 'rgba(0,0,0,0.5)' });
    }
    // AF points / box
    const box = (x, y, sz, col, label) => {
      g.save(); g.strokeStyle = col; g.lineWidth = 1.6; g.shadowColor = col; g.shadowBlur = 6;
      const c = sz * 0.3;
      for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.beginPath(); g.moveTo(x + ax * sz, y + ay * sz - ay * c); g.lineTo(x + ax * sz, y + ay * sz); g.lineTo(x + ax * sz - ax * c, y + ay * sz); g.stroke();
      }
      g.restore();
      if (label) mono(g, label, x, y - sz - 6, { color: col, size: 9.5, align: 'center', bg: 'rgba(0,0,0,0.5)' });
    };
    const k = L.rw / L.F.w, f = s.focalLength;
    const toScreen = (X, Y, d) => { const p = f / Math.max(d - f, 1) * k; return [L.x + (L.rw / 2 + X * p) * sx, L.y + (L.rh / 2 - Y * p) * sx]; };
    g.save(); g.beginPath(); g.rect(L.x, L.y, L.w, L.h); g.clip();
    if (s.focusMode === 'MF') {
      const cx = L.x + L.w / 2, cy = L.y + L.h / 2;
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.stroke();
    } else {
      let pos;
      if (s.afTarget === 'moving' && this._orbScreen) pos = [L.x + this._orbScreen.x * sx, L.y + this._orbScreen.y * sx];
      else if (s.afTarget === 'fg') pos = toScreen(this.layers.fg.focusPoint.x, this.layers.fg.focusPoint.y, s.fgDistance);
      else if (s.afTarget === 'bg') pos = toScreen(1600, 2500, s.bgDistance);
      else pos = toScreen(0, this.layers.mid.focusPoint.y, s.midDistance);
      pos = [clamp(pos[0], L.x + 30, L.x + L.w - 30), clamp(pos[1], L.y + 30, L.y + L.h - 30)];
      const locked = this.afLocked > 0 || s.focusMode === 'AF-C';
      const inFocus = this._blurMm(this._targetDistance(s.afTarget)) <= this._coc();
      const col = this.af ? C.amber : locked && inFocus ? C.green : 'rgba(255,255,255,0.8)';
      box(pos[0], pos[1], 22, col, this.af ? 'AF…' : s.focusMode === 'AF-C' ? (inFocus ? 'AF-C TRACKING' : 'AF-C ACQUIRING') : this.afLocked > 0 ? 'AF-S LOCK' : 'AF-S · half-press');
      // AF point grid
      g.fillStyle = 'rgba(255,255,255,0.14)';
      for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) g.fillRect(L.x + L.w / 2 + i * L.w * 0.11 - 2, L.y + L.h / 2 + j * L.h * 0.15 - 2, 4, 4);
    }
    g.restore();
    // frame border + format label
    g.strokeStyle = 'rgba(120,200,240,0.35)'; g.lineWidth = 1; g.strokeRect(L.x + 0.5, L.y + 0.5, L.w - 1, L.h - 1);
    // histogram
    const hw = Math.min(150, L.w * 0.26), hh = 46, hx = L.x + L.w - hw - 10, hy = L.y + 10 + (s.aberrationCompare ? 18 : 0);
    g.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(g, hx, hy, hw, hh, 4); g.fill();
    let mx = 1; for (const v of this.hist) mx = Math.max(mx, v);
    g.fillStyle = 'rgba(220,235,245,0.75)';
    const bw = hw / 64;
    for (let i = 0; i < 64; i++) { const v = Math.sqrt(this.hist[i] / mx) * (hh - 8); g.fillRect(hx + i * bw, hy + hh - 4 - v, Math.max(1, bw - 0.3), v); }
    if (this.hist[63] / mx > 0.05) mono(g, 'CLIP', hx + hw - 4, hy + 11, { color: C.red, size: 9, align: 'right' });
    if (this.hist[0] / mx > 0.25) mono(g, 'CRUSH', hx + 4, hy + 11, { color: C.blue, size: 9 });
    // exposure warning banner
    const st = this._stops ?? 0;
    if (Math.abs(st) >= 1) text(g, st > 0 ? `OVEREXPOSED  +${st.toFixed(1)} EV` : `UNDEREXPOSED  ${st.toFixed(1)} EV`, L.x + L.w / 2, L.y + 22, { size: 11, weight: 700, align: 'center', color: st > 0 ? C.amber : C.blue, bg: 'rgba(0,0,0,0.6)' });
    if (this._motionPx > 1.5) text(g, `CAMERA SHAKE ≈ ${(this._motionPx * L.F.w / L.rw * 1000).toFixed(0)} µm${s.ois ? ' (OIS on)' : ''}`, L.x + 10, L.y + L.h - (s.focusPeaking ? 28 : 10), { size: 10, weight: 700, color: C.amber, bg: 'rgba(0,0,0,0.55)' });
  }

  _hud(g, L, s) {
    const y = L.hudY, x0 = Math.max(12, L.x - 60), w = Math.min(this.hc.w - 24, L.w + 120);
    g.fillStyle = 'rgba(10,14,19,0.9)'; roundRect(g, x0, y, w, 38, 6); g.fill();
    g.strokeStyle = 'rgba(55,215,255,0.18)'; g.stroke();
    const items = [
      ['SHUTTER', fmtShutter(s.shutter)], ['APERTURE', fmtN(s.fNumber)], ['ISO', String(s.iso)],
      ['FOCAL', `${Math.round(s.focalLength)} mm`], ['FOCUS', fmtDist(s.focusDistance)], ['MODE', s.focusMode], ['WB', `${s.whiteBalance} K`],
    ];
    const meterW = Math.min(170, w * 0.26);
    const avail = w - meterW - 20;
    const n = Math.max(3, Math.min(items.length, Math.floor(avail / 64)));
    const cw = avail / n;
    items.slice(0, n).forEach(([k, v], i) => {
      const cx = x0 + 10 + i * cw;
      text(g, k, cx, y + 14, { size: 8.5, color: C.dim, weight: 600 });
      mono(g, v, cx, y + 30, { size: cw < 60 ? 10 : 12, color: i === 1 ? C.cyan : C.text, weight: 600 });
    });
    // EV meter −3..+3
    const mx = x0 + w - meterW - 8, my = y + 22;
    g.strokeStyle = C.dim; g.lineWidth = 1;
    for (let i = -9; i <= 9; i++) { const tx = mx + (i + 9) / 18 * meterW, th = i % 3 === 0 ? 7 : 3; g.beginPath(); g.moveTo(tx, my - th); g.lineTo(tx, my); g.stroke(); }
    for (const v of [-3, 0, 3]) mono(g, v > 0 ? `+${v}` : String(v), mx + (v + 3) / 6 * meterW, my + 12, { size: 8.5, color: C.dim, align: 'center' });
    const st = clamp(this._stops ?? 0, -3.3, 3.3);
    const nx = mx + (st + 3) / 6 * meterW;
    g.fillStyle = Math.abs(st) < 0.34 ? C.green : st > 0 ? C.amber : C.blue;
    g.beginPath(); g.moveTo(nx, my - 9); g.lineTo(nx - 5, my - 17); g.lineTo(nx + 5, my - 17); g.closePath(); g.fill();
    text(g, 'EXPOSURE', mx, y + 10, { size: 8, color: C.dim, weight: 600 });
  }
}

export default PhotoPreviewView;
