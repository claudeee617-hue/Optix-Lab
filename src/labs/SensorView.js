// OPTIX LAB — SensorView: photosite grid with Bayer RGGB colour-filter array, raw mosaic and bilinear
// demosaicing; format overlays to scale (crop factor, equivalent focal length); microlens/photodiode cross-section.
import * as O from '../optics/index.js';
import { C, HiDPICanvas, clear, drawGrid, text, mono, panel, roundRect, fmtN, clamp, frameScheduler, rng } from './canvasUtils.js';

const IMG_W = 120, IMG_H = 80;          // sample image resolution (photosites)
const VIEW_W = 24, VIEW_H = 16;         // photosites shown in the magnified grid
const MODES = [['scene', 'Scene (optical image)'], ['cfa', 'Colour filter array'], ['raw', 'Raw mosaic'], ['demosaic', 'Demosaiced']];
const CFA_RGB = { R: [255, 70, 80], G: [70, 220, 120], B: [70, 120, 255] };

export class SensorView {
  constructor(container, ctx) {
    this.ctx = ctx; this.state = ctx.state.all; this.t = 0;
    this.mode = 'cfa';
    this.center = { x: 58, y: 40 };
    this._draw = frameScheduler(() => this._render());
    this.hc = new HiDPICanvas(container, () => this._draw());
    this._buildImage();
    const cv = this.hc.canvas;
    this._onMove = e => this._pointer(e, false);
    this._onDown = e => this._pointer(e, true);
    cv.addEventListener('pointermove', this._onMove);
    cv.addEventListener('pointerdown', this._onDown);
    this._render();
  }
  render(state) { this.state = state || this.ctx.state.all; this._draw(); }
  update(dt, t) { if (dt > 0) { this.t = t; this._draw(); } }
  resize() { this.hc.resize(); this._draw(); }
  dispose() { this._draw.cancel(); this.hc.canvas.removeEventListener('pointermove', this._onMove); this.hc.canvas.removeEventListener('pointerdown', this._onDown); this.hc.dispose(); }

  /** Procedural sample image: sky gradient, sun, hills, a colour chart and a fine stripe target (shows demosaic artefacts). */
  _buildImage() {
    const c = document.createElement('canvas'); c.width = IMG_W; c.height = IMG_H;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, IMG_H * 0.6); sky.addColorStop(0, '#1c4f9c'); sky.addColorStop(1, '#f2a35a');
    g.fillStyle = sky; g.fillRect(0, 0, IMG_W, IMG_H);
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(92, 20, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2d5a33'; g.beginPath(); g.moveTo(0, 52); g.quadraticCurveTo(30, 36, 64, 50); g.quadraticCurveTo(90, 60, 120, 44); g.lineTo(120, 80); g.lineTo(0, 80); g.fill();
    const chart = ['#735244', '#c29682', '#627a9d', '#576c43', '#8580b1', '#67bdaa', '#d67e2c', '#505ba6', '#c15a63', '#5e3c6c', '#9dbc40', '#e0a32e', '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1'];
    chart.forEach((col, i) => { g.fillStyle = col; g.fillRect(6 + (i % 6) * 7, 56 + Math.floor(i / 6) * 7, 6, 6); });
    for (let x = 0; x < 30; x++) { g.fillStyle = x % 2 ? '#f4f4f4' : '#141414'; g.fillRect(84 + x, 58, 1, 18); }  // 1-px stripes (Nyquist)
    g.fillStyle = '#ffffff'; g.font = 'bold 9px sans-serif'; g.fillText('OPTIX', 50, 72);
    const d = g.getImageData(0, 0, IMG_W, IMG_H).data;
    this.rgb = new Float32Array(IMG_W * IMG_H * 3);
    for (let i = 0; i < IMG_W * IMG_H; i++) for (let k = 0; k < 3; k++) this.rgb[i * 3 + k] = d[i * 4 + k] / 255;
    this.mos = O.mosaic(this.rgb, IMG_W, IMG_H);
    this.dem = O.demosaicBilinear(this.mos, IMG_W, IMG_H);
    this.thumb = c;
  }

  _pointer(e, down) {
    const r = this.hc.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (down) for (const t of this.tabs || []) if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) { this.mode = t.id; this._draw(); return; }
    const th = this.thumbRect;
    if (th && x >= th.x && x <= th.x + th.w && y >= th.y && y <= th.y + th.h && (down || e.buttons || e.pointerType === 'mouse')) {
      this.center = { x: clamp(((x - th.x) / th.w) * IMG_W, VIEW_W / 2, IMG_W - VIEW_W / 2), y: clamp(((y - th.y) / th.h) * IMG_H, VIEW_H / 2, IMG_H - VIEW_H / 2) };
      this._draw();
    }
  }

  _render() {
    const ctx = this.hc.begin(), w = this.hc.w, h = this.hc.h;
    clear(ctx, w, h); drawGrid(ctx, w, h, 24, 5);
    const s = this.state;
    const rightW = clamp(w * 0.36, 220, 360);
    const gx = 14, gy = 44, gw = w - rightW - 34, gh = h - gy - 14;

    // ---- tabs ----
    this.tabs = [];
    let tx = gx;
    ctx.font = `600 11px Inter, system-ui, sans-serif`;
    for (const [id, lab] of MODES) {
      const tw = ctx.measureText(lab).width + 20;
      const on = this.mode === id;
      roundRect(ctx, tx, 12, tw, 24, 6);
      ctx.fillStyle = on ? 'rgba(55,215,255,0.16)' : 'rgba(17,22,29,0.9)'; ctx.fill();
      ctx.strokeStyle = on ? 'rgba(55,215,255,0.6)' : 'rgba(80,110,130,0.35)'; ctx.stroke();
      text(ctx, lab, tx + 10, 28, { color: on ? '#e8fbff' : C.dim, size: 11, weight: 600 });
      this.tabs.push({ id, x: tx, y: 12, w: tw, h: 24 });
      tx += tw + 6;
    }

    // ---- magnified photosite grid ----
    const cell = Math.max(4, Math.floor(Math.min(gw / VIEW_W, gh / VIEW_H)));
    const ox = gx + Math.floor((gw - cell * VIEW_W) / 2), oy = gy + Math.floor((gh - cell * VIEW_H) / 2);
    const x0 = Math.round(this.center.x - VIEW_W / 2), y0 = Math.round(this.center.y - VIEW_H / 2);
    for (let j = 0; j < VIEW_H; j++) for (let i = 0; i < VIEW_W; i++) {
      const X = x0 + i, Yy = y0 + j, idx = Yy * IMG_W + X;
      const cfa = O.bayerColorAt(X, Yy);
      let col;
      if (this.mode === 'scene') col = [this.rgb[idx * 3], this.rgb[idx * 3 + 1], this.rgb[idx * 3 + 2]].map(v => v * 255);
      else if (this.mode === 'cfa') { const v = this.mos[idx]; col = CFA_RGB[cfa].map(c => c * (0.15 + 0.85 * v)); }
      else if (this.mode === 'raw') col = [this.mos[idx] * 255, this.mos[idx] * 255, this.mos[idx] * 255];
      else col = [this.dem[idx * 3], this.dem[idx * 3 + 1], this.dem[idx * 3 + 2]].map(v => v * 255);
      ctx.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
      ctx.fillRect(ox + i * cell, oy + j * cell, cell - 1, cell - 1);
      if (this.mode === 'cfa' && cell >= 18) mono(ctx, cfa, ox + i * cell + cell / 2, oy + j * cell + cell / 2 + 4, { color: 'rgba(255,255,255,0.55)', size: 9, align: 'center' });
    }
    ctx.strokeStyle = 'rgba(55,215,255,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(ox - 0.5, oy - 0.5, cell * VIEW_W + 1, cell * VIEW_H + 1);
    const cap = { scene: 'The continuous optical image the lens projects onto the sensor.', cfa: 'Each photosite sits under one filter: R G / G B (RGGB). Brightness = light through that filter.', raw: 'What the sensor actually records: one number per photosite, with no colour.', demosaic: 'Bilinear demosaicing estimates the two missing colours from neighbours. Note the false colour on the 1-px stripes.' }[this.mode];
    text(ctx, cap, gx, h - 8, { color: C.dim, size: 10.5 });

    // ---- right column ----
    const rx = w - rightW - 10;
    // thumbnail + window
    const thH = Math.min(120, (rightW - 20) * (IMG_H / IMG_W), h * 0.3);
    const thW = thH * (IMG_W / IMG_H);
    panel(ctx, rx, 12, rightW, thH + 34);
    text(ctx, 'Sample frame · drag to inspect', rx + 10, 28, { color: C.text, size: 10.5, weight: 600 });
    const th = { x: rx + 10, y: 36, w: thW, h: thH };
    this.thumbRect = th;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(this.thumb, th.x, th.y, th.w, th.h); ctx.imageSmoothingEnabled = true;
    ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.5;
    ctx.strokeRect(th.x + (x0 / IMG_W) * th.w, th.y + (y0 / IMG_H) * th.h, (VIEW_W / IMG_W) * th.w, (VIEW_H / IMG_H) * th.h);

    // format overlay
    const fy = 12 + thH + 44, wantMicro = h > 520, fh = clamp(h - fy - 72 - (wantMicro ? 150 : 0), 56, 180);
    panel(ctx, rx, fy, rightW, fh);
    text(ctx, 'Sensor formats to scale', rx + 10, fy + 16, { color: C.text, size: 10.5, weight: 600 });
    const scale = Math.min((rightW - 24) / 36, (fh - 40) / 24);
    const fcx = rx + rightW / 2, fcy = fy + 22 + (fh - 22) / 2;
    const order = ['FF', 'APSC', 'MFT', '1in'];
    for (const id of order) {
      const f = O.SENSOR_FORMATS[id], on = id === s.sensorFormat;
      const ww = f.w * scale, hh = f.h * scale;
      ctx.strokeStyle = on ? C.cyan : 'rgba(150,175,190,0.35)'; ctx.lineWidth = on ? 2 : 1;
      if (on) { ctx.fillStyle = 'rgba(55,215,255,0.1)'; ctx.fillRect(fcx - ww / 2, fcy - hh / 2, ww, hh); }
      ctx.strokeRect(fcx - ww / 2, fcy - hh / 2, ww, hh);
      mono(ctx, id === '1in' ? '1″' : id === 'APSC' ? 'APS-C' : id, fcx - ww / 2 + 3, fcy - hh / 2 + 10, { color: on ? C.cyan : C.faint, size: 8.5 });
    }
    const f = O.SENSOR_FORMATS[s.sensorFormat] || O.SENSOR_FORMATS.FF;
    const fov = O.fieldOfView(s.focalLength, s.sensorFormat);
    // stats
    const sy = fy + fh + 8;
    panel(ctx, rx, sy, rightW, 52);
    mono(ctx, `${f.w}×${f.h} mm · crop ×${O.cropFactor(s.sensorFormat).toFixed(2)}`, rx + 10, sy + 20, { color: C.text, size: 10.5 });
    mono(ctx, `${Math.round(s.focalLength)} mm ≡ ${Math.round(O.equivalentFocalLength(s.focalLength, s.sensorFormat))} mm FF · HFOV ${(fov.h * 180 / Math.PI).toFixed(1)}°`, rx + 10, sy + 38, { color: C.dim, size: 10 });

    // microlens cross-section
    const my = sy + 60, mh = h - my - 12;
    if (wantMicro && mh > 60) this._microlens(ctx, rx, my, rightW, Math.min(mh, 190), s);
  }

  _microlens(ctx, x, y, w, h, s) {
    panel(ctx, x, y, w, h);
    text(ctx, 'Photosite cross-section', x + 10, y + 16, { color: C.text, size: 10.5, weight: 600 });
    const n = 4, pw = (w - 24) / n, base = y + h - 12;
    const cone = Math.atan(1 / (2 * Math.max(1.4, s.fNumber)));   // half-angle of the light cone for f/N
    for (let i = 0; i < n; i++) {
      const px = x + 12 + i * pw, cx = px + pw / 2;
      const cfa = O.bayerColorAt(i, 0);
      // photodiode well
      ctx.fillStyle = '#1d2a33'; ctx.fillRect(px + 4, base - 16, pw - 8, 16);
      ctx.fillStyle = 'rgba(55,215,255,0.25)'; ctx.fillRect(px + 10, base - 12, pw - 20, 10);
      // colour filter
      ctx.fillStyle = `rgba(${CFA_RGB[cfa].join(',')},0.75)`; ctx.fillRect(px + 2, base - 24, pw - 4, 7);
      // microlens dome
      ctx.beginPath(); ctx.ellipse(cx, base - 24, pw / 2 - 2, Math.min(14, pw * 0.3), 0, Math.PI, 0);
      ctx.fillStyle = 'rgba(140,220,255,0.22)'; ctx.fill(); ctx.strokeStyle = C.glassEdge; ctx.lineWidth = 1; ctx.stroke();
      // incoming light cone (f-number dependent)
      const topY = y + 26, len = base - 24 - topY;
      const spread = Math.tan(cone) * len;
      const g = ctx.createLinearGradient(0, topY, 0, base - 24);
      g.addColorStop(0, 'rgba(255,174,66,0)'); g.addColorStop(1, 'rgba(255,174,66,0.45)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - spread, topY); ctx.lineTo(cx + spread, topY); ctx.lineTo(cx + 2, base - 22); ctx.lineTo(cx - 2, base - 22); ctx.closePath(); ctx.fill();
      mono(ctx, cfa, cx, base - 30 - Math.min(14, pw * 0.3), { color: C.text, size: 9, align: 'center' });
    }
    mono(ctx, `light cone ±${(cone * 180 / Math.PI).toFixed(1)}° at ${fmtN(s.fNumber)}`, x + w - 10, y + 16, { color: C.amber, size: 9, align: 'right' });
  }
}
