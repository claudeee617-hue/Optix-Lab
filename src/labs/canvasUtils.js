// OPTIX LAB — shared 2D canvas helpers for lab views (HiDPI, palette, drawing primitives).

export const C = {
  bg0: '#07090c', bg1: '#0b0f14', bg2: '#11161d', panel: 'rgba(14,19,26,0.86)',
  grid: 'rgba(80,140,170,0.09)', gridStrong: 'rgba(80,160,200,0.2)', axis: 'rgba(160,200,220,0.45)',
  text: '#d7e3ea', dim: '#7f93a1', faint: '#4b5b66',
  cyan: '#37d7ff', blue: '#3b82ff', amber: '#ffae42', orange: '#ff7a1a', red: '#ff4d5e', green: '#3ddc97', violet: '#a78bfa',
  glass: 'rgba(90,190,255,0.16)', glassEdge: 'rgba(140,220,255,0.75)',
};
export const MONO = "'IBM Plex Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
export const SANS = "'IBM Plex Sans', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Creates a HiDPI canvas filling `container`; calls onResize(w,h) (CSS px) when size changes. */
export class HiDPICanvas {
  constructor(container, onResize, { className = 'lab-canvas' } = {}) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = className;
    Object.assign(this.canvas.style, { width: '100%', height: '100%', display: 'block' });
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.w = 1; this.h = 1; this.dpr = 1;
    this.onResize = onResize;
    this._ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    this._ro && this._ro.observe(container);
    this.resize();
  }
  resize() {
    const r = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h && dpr === this.dpr && this.canvas.width) return false;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.onResize && this.onResize(w, h);
    return true;
  }
  begin() { this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); return this.ctx; }
  dispose() { this._ro && this._ro.disconnect(); this.canvas.remove(); }
}

export function clear(ctx, w, h, bg = C.bg0) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, bg); g.addColorStop(1, C.bg1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

export function drawGrid(ctx, w, h, step = 24, major = 5) {
  ctx.save(); ctx.lineWidth = 1;
  let i = 0;
  for (let x = 0.5; x < w; x += step, i++) { ctx.strokeStyle = i % major ? C.grid : C.gridStrong; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  i = 0;
  for (let y = 0.5; y < h; y += step, i++) { ctx.strokeStyle = i % major ? C.grid : C.gridStrong; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.restore();
}

export function text(ctx, str, x, y, { color = C.text, size = 11, font = SANS, align = 'left', baseline = 'alphabetic', weight = 400, bg = null } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = baseline;
  if (bg) {
    const m = ctx.measureText(str), pw = m.width + 8, ph = size + 6;
    let bx = x - 4; if (align === 'center') bx = x - pw / 2; else if (align === 'right') bx = x - pw + 4;
    let by = y - size - 1; if (baseline === 'middle') by = y - ph / 2; else if (baseline === 'top') by = y - 3;
    ctx.fillStyle = bg; roundRect(ctx, bx, by, pw, ph, 3); ctx.fill();
  }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.restore();
}
export const mono = (ctx, str, x, y, o = {}) => text(ctx, str, x, y, { font: MONO, ...o });

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function panel(ctx, x, y, w, h, { title = null, r = 6 } = {}) {
  ctx.save();
  ctx.fillStyle = C.panel; roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(80,180,220,0.22)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  if (title) text(ctx, title.toUpperCase(), x + 10, y + 16, { color: C.dim, size: 9.5, weight: 600 });
}

export function arrow(ctx, x1, y1, x2, y2, { color = C.text, width = 2, head = 8, dashed = false } = {}) {
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
  if (dashed) ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath(); ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(a - 0.4), y2 - head * Math.sin(a - 0.4));
  ctx.lineTo(x2 - head * Math.cos(a + 0.4), y2 - head * Math.sin(a + 0.4)); ctx.closePath();
  if (dashed) { ctx.globalAlpha = 0.6; } ctx.fill();
  ctx.restore();
}

/** Engineering dimension line between two points with label. */
export function dimension(ctx, x1, x2, y, label, { color = C.dim } = {}) {
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x1, y - 5); ctx.lineTo(x1, y + 5); ctx.moveTo(x2, y - 5); ctx.lineTo(x2, y + 5); ctx.stroke();
  const dir = x2 > x1 ? 1 : -1, hd = 5;
  ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
  if (Math.abs(x2 - x1) > 14) {
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x1 + dir * hd, y - 3); ctx.lineTo(x1 + dir * hd, y + 3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x2, y); ctx.lineTo(x2 - dir * hd, y - 3); ctx.lineTo(x2 - dir * hd, y + 3); ctx.fill();
  }
  ctx.restore();
  mono(ctx, label, (x1 + x2) / 2, y - 6, { color, size: 10, align: 'center', bg: 'rgba(7,9,12,0.8)' });
}

/** Draws a lens silhouette (convex if f>0 else concave) centred at (x, cy), half-height hh (px). */
export function lensShape(ctx, x, cy, hh, f, { thick = null, fill = C.glass, stroke = C.glassEdge } = {}) {
  const t = thick ?? Math.max(6, Math.min(18, hh * 0.28));
  ctx.save(); ctx.beginPath();
  if (f >= 0) {
    ctx.moveTo(x, cy - hh);
    ctx.quadraticCurveTo(x + t * 1.2, cy, x, cy + hh);
    ctx.quadraticCurveTo(x - t * 1.2, cy, x, cy - hh);
  } else {
    const e = t * 0.75;
    ctx.moveTo(x - e, cy - hh); ctx.lineTo(x + e, cy - hh);
    ctx.quadraticCurveTo(x + e * 0.1 - 0, cy, x + e, cy + hh);
    ctx.lineTo(x - e, cy + hh);
    ctx.quadraticCurveTo(x - e * 0.1, cy, x - e, cy - hh);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(x - t, cy - hh, x + t, cy + hh);
  g.addColorStop(0, 'rgba(140,220,255,0.28)'); g.addColorStop(0.5, fill); g.addColorStop(1, 'rgba(60,130,255,0.22)');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.restore();
}

/** Glowing polyline. pts=[[x,y],...] */
export function glowLine(ctx, pts, { color = C.amber, width = 1.6, glow = 8, dashed = false, alpha = 1 } = {}) {
  if (pts.length < 2) return;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.shadowColor = color; ctx.shadowBlur = dashed ? 0 : glow;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.restore();
}

/** Point along a polyline at fraction s∈[0,1] of its length. */
export function pointAlong(pts, s) {
  let L = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); L += l; }
  let d = ((s % 1) + 1) % 1 * L;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) { const k = seg[i] ? d / seg[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; }
    d -= seg[i];
  }
  return pts[0];
}

export function pulse(ctx, x, y, color = C.amber, r = 3) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  g.addColorStop(0, '#fff'); g.addColorStop(0.25, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** Aperture outline as array of [x,y] on unit circle-ish shape. blades 0 = circle. curvature 0..1 rounds edges. */
export function aperturePolygon(blades, curvature = 0, rot = 0, samples = 12) {
  const pts = [];
  if (!blades) { for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a)]); } return pts; }
  const step = (Math.PI * 2) / blades, apo = Math.cos(step / 2);
  for (let i = 0; i < blades; i++) {
    const a0 = rot + i * step;
    for (let j = 0; j < samples; j++) {
      const a = a0 + (j / samples) * step;
      const local = a - a0 - step / 2;
      const rPoly = apo / Math.cos(local);
      const r = rPoly + (1 - rPoly) * curvature;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  return pts;
}
export function pathPoly(ctx, pts, cx, cy, s) {
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * s, cy + y * s) : ctx.moveTo(cx + x * s, cy + y * s))); ctx.closePath();
}

export const fmtDist = mm => (!isFinite(mm) || mm > 99000 ? '∞' : mm >= 1000 ? `${(mm / 1000).toFixed(mm >= 10000 ? 1 : 2)} m` : `${Math.round(mm)} mm`);
export const fmtShutter = t => (t >= 1 ? `${t.toFixed(t >= 10 ? 0 : 1)}″` : `1/${Math.round(1 / t)}`);
export const fmtN = N => `f/${N >= 10 ? N.toFixed(0) : (+N.toFixed(1)).toString()}`;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Deterministic PRNG for procedural painting. */
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function makeCanvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' && false ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  c.width = w; c.height = h; return c;
}

export const FILTER_SUPPORTED = (() => {
  try { const c = document.createElement('canvas').getContext('2d'); c.filter = 'blur(2px)'; return c.filter === 'blur(2px)'; } catch { return false; }
})();
const _blurTmp = { c: null };
/** drawImage with gaussian blur sigma (px, in destination space). Falls back to down/up-sampling where ctx.filter is unsupported (older Safari). */
export function drawBlurred(ctx, img, dx, dy, dw, dh, sigma, { alpha = 1, composite = null } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (composite) ctx.globalCompositeOperation = composite;
  if (sigma < 0.35) { ctx.drawImage(img, dx, dy, dw, dh); ctx.restore(); return; }
  if (FILTER_SUPPORTED) {
    ctx.filter = `blur(${sigma.toFixed(2)}px)`;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    const s = Math.max(0.02, 1 / (1 + sigma * 0.9));
    const tw = Math.max(1, Math.round(Math.abs(dw) * s)), th = Math.max(1, Math.round(Math.abs(dh) * s));
    if (!_blurTmp.c) _blurTmp.c = document.createElement('canvas');
    const t = _blurTmp.c; if (t.width < tw || t.height < th) { t.width = Math.max(t.width, tw); t.height = Math.max(t.height, th); }
    const tc = t.getContext('2d'); tc.clearRect(0, 0, tw, th); tc.imageSmoothingQuality = 'high'; tc.drawImage(img, 0, 0, tw, th);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(t, 0, 0, tw, th, dx, dy, dw, dh);
  }
  ctx.restore();
}

/** Coalesces many redraw requests into one per animation frame. */
export function frameScheduler(fn) {
  let id = 0;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f => setTimeout(f, 16));
  const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  const s = () => { if (!id) id = raf(() => { id = 0; fn(); }); };
  s.cancel = () => { if (id) caf(id); id = 0; };
  return s;
}

/** Safely call an optics function; logs once and returns fallback if missing/throws. */
const _warned = new Set();
export function safe(O, name, args, fallback) {
  try {
    const fn = O && O[name];
    if (typeof fn !== 'function') throw new Error(`optics.${name} missing`);
    return fn(...args);
  } catch (e) {
    if (!_warned.has(name)) { _warned.add(name); console.warn('[labs] optics', name, e.message); }
    return typeof fallback === 'function' ? fallback() : fallback;
  }
}
