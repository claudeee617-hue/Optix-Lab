// OPTIX LAB — CameraController: named view presets with automatic framing, and smooth fly-to.
// Each preset gives a viewing DIRECTION (pos − target), an aim point, and the radius of the region that must
// stay in view. The distance is computed from the real visible viewport (width, height, and the part covered
// by the lab panel), so the whole camera is framed in any window size.
import * as THREE from 'three';

// Camera body is centred near the origin; the lens extends toward +Z (see SceneManager conventions).
// Cutaways remove the x < 0 half, so views that show internals look from +x.
export const VIEW_PRESETS = {
  hero:     { pos: [40, 16, 20],  target: [0, 0.5, 5.5], r: 13 },   // ¾ front view (shows the cut-open side)
  front:    { pos: [8, 5, 44],    target: [0, 0.5, 6],  r: 11 },
  side:     { pos: [44, 7, 8],    target: [0, 0, 6.5],  r: 13 },
  rear:     { pos: [-12, 10, -40], target: [0, 0.5, 3], r: 12 },
  top:      { pos: [6, 46, 8],    target: [0, 0, 6],    r: 13 },
  lens:     { pos: [40, 13, 20],  target: [0, 0, 7],    r: 11.5 },
  aperture: { pos: [20, 9, 34],   target: [0, 0, 6.5],  r: 12 },
  exploded: { pos: [52, 22, 30],  target: [0, 2.5, 8],  r: 27 },
  sensor:   { pos: [26, 12, 24],  target: [0, 0, 3],    r: 12.5 },
};

export class CameraController {
  constructor(sceneManager, anim) {
    this.sm = sceneManager; this.anim = anim;
    this.current = 'hero';
    // once the user orbits by hand, stop re-framing automatically on resize
    sceneManager.controls.addEventListener?.('start', () => { if (!this._flying) this.current = null; });
  }

  /** Distance at which a sphere of radius r fits the visible part of the viewport (with margin). */
  fitDistance(r, margin = 1.25) {
    const sm = this.sm, cam = sm.camera;
    const w = Math.max(1, sm.container.clientWidth), h = Math.max(1, sm.container.clientHeight);
    const inset = Math.min(sm.bottomInset || 0, h * 0.75);
    const fullH = h + inset;
    const t = Math.tan((cam.fov * Math.PI) / 360);
    const tV = t * (h / fullH), tH = t * (w / fullH);       // half-angle tangents of the uncovered area
    const tMin = Math.min(tV, tH);
    return Math.min(140, (r * margin) / Math.sin(Math.atan(tMin)));
  }

  _resolve(p) {
    if (!p.r) return p;
    const dir = new THREE.Vector3(...p.pos).sub(new THREE.Vector3(...p.target)).normalize();
    const d = this.fitDistance(p.r);
    const pos = new THREE.Vector3(...p.target).add(dir.multiplyScalar(d));
    return { pos: [pos.x, pos.y, pos.z], target: p.target };
  }

  /** goTo(presetName | {pos, target, r?}, duration seconds) → Promise */
  goTo(preset, duration = 1.2) {
    const raw = typeof preset === 'string' ? VIEW_PRESETS[preset] : preset;
    if (!raw) return Promise.resolve();
    this.current = typeof preset === 'string' ? preset : null;
    const p = this._resolve(raw);
    const cam = this.sm.camera, ctl = this.sm.controls;
    ctl.maxDistance = Math.max(120, this.fitDistance(30) * 1.3);
    const s = { px: cam.position.x, py: cam.position.y, pz: cam.position.z, tx: ctl.target.x, ty: ctl.target.y, tz: ctl.target.z };
    const to = { px: p.pos[0], py: p.pos[1], pz: p.pos[2], tx: p.target[0], ty: p.target[1], tz: p.target[2] };
    this._flying = true;
    return this.anim.tween(s, to, {
      duration, ease: 'inOutCubic', key: 'camera-fly', ignorePause: true,
      onUpdate: o => { cam.position.set(o.px, o.py, o.pz); ctl.target.set(o.tx, o.ty, o.tz); },
      onComplete: () => { this._flying = false; },
    }).finished;
  }

  /** Re-frame the current preset after the viewport changes size (window resize, lab panel, sidebar). */
  refit(duration = 0.5) { if (this.current) return this.goTo(this.current, duration); return Promise.resolve(); }

  /** Fly so that a world-space object fills the view, approaching from the current side. */
  focusObject(object3d, duration = 1.0, distanceScale = 1) {
    const box = new THREE.Box3().setFromObject(object3d);
    if (box.isEmpty()) return Promise.resolve();
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 2.5) * distanceScale;
    const dir = this.sm.camera.position.clone().sub(this.sm.controls.target).normalize();
    if (dir.lengthSq() < 1e-6) dir.set(0.6, 0.3, 0.7).normalize();
    const d = this.fitDistance(r * 1.6);
    const pos = c.clone().add(dir.multiplyScalar(d));
    this.current = null;
    return this.goTo({ pos: pos.toArray(), target: c.toArray() }, duration);
  }
}
