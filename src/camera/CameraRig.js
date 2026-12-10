// OPTIX LAB — CameraRig: the single public entry for the 3D camera + lens (see CONTRACTS.md §5).
// Mechanics: lens groups follow ZoomDesign positions (mm → world units /10) with critically-damped smoothing,
// iris blades pivot to the exact opening for N, exploded view separates parts along logical directions,
// cutaway uses a clipping plane with machined caps, ghost mode makes housings translucent.
import * as THREE from 'three';
import { createMaterials } from './Materials.js';
import { buildBody } from './CameraBody.js';
import { buildLens, buildIris, poseIris, irisRadius, IRIS } from './LensAssembly.js';
import { capGeometry } from './Geometry.js';
import { getLensConfiguration } from '../optics/ZoomDesign.js';
import { SENSOR_FORMATS } from '../optics/SensorModel.js';

const NAMES = {
  body: 'Camera body', grip: 'Hand grip', evf: 'Electronic viewfinder', topControls: 'Top controls', mount: 'Body mount',
  contacts: 'Electronic contacts', sensor: 'Image sensor', shutter: 'Focal-plane shutter', barrel: 'Lens barrel', hood: 'Petal lens hood',
  zoomRing: 'Zoom ring', focusRing: 'Focus ring', markings: 'Focal-length & distance scales', frontGlass: 'Front protective element',
  G1: 'G1 · front positive group', G2: 'G2 · negative variator', G3: 'G3 · relay group', ois: 'OIS shift element', stop: 'Aperture stop',
  blades: 'Iris diaphragm blades', G4: 'G4 · focus group', G5: 'G5 · rear group', focusMotor: 'Linear focus motor', zoomCam: 'Zoom cam barrel',
};
const CATEGORY = {
  body: 'body', grip: 'body', evf: 'body', topControls: 'body', mount: 'mechanical', contacts: 'electronic', sensor: 'imaging', shutter: 'mechanical',
  barrel: 'mechanical', hood: 'mechanical', zoomRing: 'mechanical', focusRing: 'mechanical', markings: 'mechanical', frontGlass: 'optical',
  G1: 'optical', G2: 'optical', G3: 'optical', ois: 'optical', stop: 'mechanical', blades: 'mechanical', G4: 'optical', G5: 'optical',
  focusMotor: 'electronic', zoomCam: 'mechanical',
};
const INTERNAL = new Set(['G2', 'G3', 'ois', 'stop', 'blades', 'G4', 'G5', 'focusMotor', 'zoomCam', 'sensor', 'shutter', 'contacts']);
const LABELLED = ['frontGlass', 'G1', 'G2', 'blades', 'G3', 'ois', 'G4', 'G5', 'focusMotor', 'zoomCam', 'sensor', 'mount', 'barrel', 'zoomRing', 'focusRing', 'hood', 'body'];
const OIS_VISUAL_GAIN = 3;   // OIS element motion exaggerated ×3 so sub-millimetre shifts are visible
const SHAKE_VISUAL_GAIN = 6; // hand-shake rotation exaggerated ×6 for visibility

export class CameraRig {
  constructor(ctx) {
    this.ctx = ctx;
    this.sm = ctx.scene;
    this.anim = ctx.anim;
    this.mats = createMaterials();
    this.registry = new Map();   // id → Object3D[]
    this.caps = [];
    this.group = new THREE.Group(); this.group.name = 'CameraRig';
    this.shakeGroup = new THREE.Group(); this.group.add(this.shakeGroup);
    this.introGroup = new THREE.Group(); this.shakeGroup.add(this.introGroup);

    const reg = (id, obj, primary = false) => {
      obj.userData.componentId = id;
      if (!this.registry.has(id)) this.registry.set(id, []);
      const list = this.registry.get(id);
      if (primary) list.unshift(obj); else list.push(obj);
    };
    const cutCaps = (parent, poly) => {
      for (const sign of [1, -1]) {
        const cap = new THREE.Mesh(capGeometry(poly, sign), this.mats.m.cap);
        cap.visible = false; cap.userData.noPick = true;
        parent.add(cap); this.caps.push(cap);
      }
    };

    // ---- body ----
    this.bodyExp = new THREE.Group(); this.introGroup.add(this.bodyExp);
    this.body = buildBody({ mats: this.mats, reg, cutCaps });
    this.bodyExp.add(this.body.root);

    // ---- lens ----
    this.lens = buildLens({ mats: this.mats, reg, cutCaps });
    this.introGroup.add(this.lens.root);
    this.exploders = { body: { group: this.bodyExp, offset: new THREE.Vector3(0, 0, -9), delay: 0.1 }, ...this.lens.exploders };
    // body internals come forward out of the body so they read as separate parts (offsets are relative to the body)
    const P = this.body.parts;
    const sub = (name, obj, off, delay) => { this.exploders[name] = { group: obj, base: obj.position.clone(), offset: new THREE.Vector3(...off), delay }; };
    sub('sensorOut', P.sensor, [0, 0, 4.5], 0.32);
    sub('shutterOut', P.shutter, [0, -3.2, 5], 0.34);
    sub('mountOut', P.mount, [0, 0, 3], 0.28);
    sub('contactsOut', P.contacts, [0, -4.4, 3], 0.3);
    sub('topOut', P.top, [0, 2.6, 0], 0.36);

    // ---- focus motor (fixed stator coil around G4 travel + moving magnet on G4 carrier) ----
    const motorExp = new THREE.Group(); this.lens.root.add(motorExp);
    this.exploders.focusMotor = { group: motorExp, offset: new THREE.Vector3(0, -5.2, 3.4), delay: 0.2 };
    const motor = new THREE.Group(); motorExp.add(motor);
    const coilMat = this.mats.m.copper;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.07, 10, 96), coilMat);
    for (let i = 0; i < 9; i++) { const c = coil.clone(); c.position.z = 3.95 + i * 0.21; motor.add(c); }
    const rodGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.2, 12).rotateX(Math.PI / 2);
    for (const a of [0.9, 0.9 + Math.PI]) { const rod = new THREE.Mesh(rodGeo, this.mats.m.chrome); rod.position.set(Math.cos(a) * 1.78, Math.sin(a) * 1.78, 4.8); motor.add(rod); }
    reg('focusMotor', motor, true);
    // magnet ring rides on G4
    const g4 = this.lens.groupObjs.G4;
    const magnet = new THREE.Mesh(new THREE.TorusGeometry(g4.rMax + 0.2, 0.08, 10, 64), this.mats.m.magnet);
    magnet.userData.componentId = 'focusMotor';
    g4.group.add(magnet);

    // ---- iris ----
    this.iris = buildIris(this.lens.bladesGroup, this.mats, 9, 0.6);
    this.bladeCount = 9; this.bladeCurvature = 0.6;

    this.sm.scene.add(this.group);
    this.sm.addPickable(this.group);

    // ---- mechanical state (current → target, smoothed) ----
    this.cfg = getLensConfiguration(50, 2500);
    this.mechCur = null; this.mechTgt = null;
    this.irisCur = null; this.irisTgt = irisRadius(this.cfg, 2.8);
    this.N = 2.8;
    this.explodeAmount = 0;
    this.explodeDistance = 1;
    this.viewMode = 'assembled';
    this.clipTarget = 60; this.mats.clipPlane.constant = 60;
    this.labelsVisible = true;
    this.selected = null;
    this.ghost = false; this._autoGhost = false;
    this.ois = { x: 0, y: 0 };
    this.applyLensConfiguration(this.cfg, { animate: false });

    // ---- highlight ----
    this.hlMat = new THREE.MeshBasicMaterial({ color: 0x37d7ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.hlOverlays = [];

    // ---- light path ----
    this.rayGroup = new THREE.Group(); this.rayGroup.visible = false; this.introGroup.add(this.rayGroup);
    this.rayMats = {
      marginal: new THREE.MeshBasicMaterial({ color: 0xffae42, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
      axial: new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
      chief: new THREE.MeshBasicMaterial({ color: 0x37d7ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
      oblique: new THREE.MeshBasicMaterial({ color: 0x3b82ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
      pulse: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
    };
    this.pulseGeo = new THREE.SphereGeometry(0.07, 10, 8);
    this.rayPaths = [];

    // ---- labels ----
    this.labelLayer = document.getElementById('labels-layer');
    this.labels = new Map();
    if (this.labelLayer) {
      for (const id of LABELLED) {
        const el = document.createElement('div');
        el.className = 'part-label'; el.dataset.id = id;
        el.innerHTML = `<span class="dot"></span><span class="name">${NAMES[id]}</span>`;
        el.addEventListener('click', () => this.ctx.state.set({ selectedComponent: id }));
        this.labelLayer.appendChild(el);
        this.labels.set(id, el);
      }
    }
    this._v = new THREE.Vector3(); this._box = new THREE.Box3();

    this._last = performance.now();
    this._removeUpdater = this.sm.addUpdater(dt => this.update(dt));
  }

  // ------------------------------------------------------------------ API
  listComponents() { return Object.keys(NAMES).map(id => ({ id, name: NAMES[id], category: CATEGORY[id] })); }
  getComponent(id) { const l = this.registry.get(id); return l ? l[0] : null; }

  applyLensConfiguration(cfg, { animate = true } = {}) {
    this.cfg = cfg;
    const g = Object.fromEntries(cfg.groups.map(x => [x.id, x.z / 10]));
    this.mechTgt = { ...g, stop: cfg.stop.z / 10, inner: g.G1, zoomRot: this.lens.KZ * (cfg.focalLength - 24), focusRot: this.lens.KF * (isFinite(cfg.focusDistance) ? Math.min(1, 380 / cfg.focusDistance) : 0) };
    this.irisTgt = irisRadius(cfg, this.N);
    if (!animate || !this.mechCur) { this.mechCur = { ...this.mechTgt }; this._applyMech(); this.irisCur = this.irisTgt; poseIris(this.iris.blades, this.irisCur); }
  }

  setFNumber(N, { animate = true } = {}) {
    this.N = N;
    this.irisTgt = irisRadius(this.cfg, N);
    if (!animate || this.irisCur === null) { this.irisCur = this.irisTgt; poseIris(this.iris.blades, this.irisCur); }
  }

  setBladeCount(n) {
    n = +n || 0;
    if (n === this.bladeCount && this.iris) return;
    this.bladeCount = n;
    this.iris = buildIris(this.lens.bladesGroup, this.mats, n, this.bladeCurvature);
    poseIris(this.iris.blades, this.irisCur ?? this.irisTgt);
    this._refreshHighlight();
  }
  setBladeCurvature(c) {
    this.bladeCurvature = c;
    if (!this.bladeCount) return;
    this.iris.blades.curv = c;
    poseIris(this.iris.blades, this.irisCur ?? this.irisTgt);
  }

  setViewMode(mode) {
    this.viewMode = mode;
    const cut = mode === 'cutaway';
    this.clipTarget = cut ? 0 : 60;
    this.caps.forEach(c => { c.visible = cut; });
    this.explode(mode === 'exploded');
    this._updateAutoGhost();
  }
  setExplodeDistance(k) { this.explodeDistance = k; this._applyExplode(); }
  explode(on) {
    return this.anim.tween(this, { explodeAmount: on ? 1 : 0 }, { duration: on ? 1.8 : 1.4, ease: 'inOutCubic', key: 'rig-explode', onUpdate: () => this._applyExplode() }).finished;
  }

  setGhost(on) { this.ghost = !!on; this._updateAutoGhost(); }
  _updateAutoGhost() {
    this._autoGhost = !!this.selected && INTERNAL.has(this.selected) && this.viewMode === 'assembled';
    this.mats.setGhost(this.ghost || this._autoGhost);
  }

  setLabelsVisible(on) { this.labelsVisible = !!on; }
  setLightPath(on) {
    this.rayGroup.visible = !!on;
    this.mats.m.sensor.emissiveIntensity = on ? 0.35 : 0;
  }

  /** rays from traceConfiguration(): points {z (mm in front of sensor), y (mm)}. Drawn in the meridional YZ plane and the XZ plane. */
  updateLightPath(rays) {
    for (const c of [...this.rayGroup.children]) { this.rayGroup.remove(c); if (c.geometry !== this.pulseGeo) c.geometry.dispose(); }
    this.rayPaths = [];
    const planes = [[0, 1], [1, 0]];   // (x,y) direction of the ray "height"
    for (const ray of rays) {
      for (const [px, py] of planes) {
        if (px && ray.kind !== 'marginal' && ray.kind !== 'axial') continue; // field rays only in the YZ plane
        const pts = ray.points.map(p => new THREE.Vector3((p.y / 10) * px, (p.y / 10) * py, p.z / 10));
        if (pts.length < 2) continue;
        const curve = new THREE.CurvePath();
        for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(pts[i - 1]) > 1e-4) curve.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
        if (!curve.curves.length) continue;
        const radius = ray.kind === 'marginal' || ray.kind === 'chief' ? 0.028 : 0.018;
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, pts.length * 12), radius, 6, false), this.rayMats[ray.kind] || this.rayMats.axial);
        tube.renderOrder = 10; tube.userData.noPick = true;
        this.rayGroup.add(tube);
        if (ray.kind === 'marginal' || ray.kind === 'chief') {
          const pulse = new THREE.Mesh(this.pulseGeo, this.rayMats.pulse);
          pulse.renderOrder = 11; pulse.userData.noPick = true;
          this.rayGroup.add(pulse);
          this.rayPaths.push({ curve, pulse, phase: Math.random() });
        }
      }
    }
  }

  setOISShift(xMm, yMm) { this.ois = { x: xMm, y: yMm }; }
  setShake(pitch, yaw) { this.shakeGroup.rotation.set(-pitch * SHAKE_VISUAL_GAIN, yaw * SHAKE_VISUAL_GAIN, 0); }

  setSensorFormat(fmt) {
    const f = SENSOR_FORMATS[fmt] || SENSOR_FORMATS.FF;
    this.body.setSensorArea(f.w, f.h);
  }

  highlight(id) {
    this.selected = id || null;
    this._refreshHighlight();
    this._updateAutoGhost();
  }
  _refreshHighlight() {
    for (const o of this.hlOverlays) o.parent && o.parent.remove(o);
    this.hlOverlays = [];
    if (!this.selected) return;
    for (const root of this.registry.get(this.selected) || []) {
      root.traverse(o => {
        if (!o.isMesh || o.isInstancedMesh || o.userData.noPick || o.userData.hl || !o.visible) return;
        const ov = new THREE.Mesh(o.geometry, this.hlMat);
        ov.userData.hl = true; ov.userData.noPick = true; ov.renderOrder = 5;
        o.add(ov); this.hlOverlays.push(ov);
      });
    }
  }

  playIntro() {
    if (this.anim.reducedMotion) return Promise.resolve();
    const g = this.introGroup;
    const s = { y: -4, ry: -0.9, sc: 0.86, lens: 6 };
    const apply = () => {
      g.position.y = s.y; g.rotation.y = s.ry; g.scale.setScalar(s.sc);
      for (const id of ['G1', 'G2', 'G3', 'G4', 'G5', 'stop']) this.lens.exploders[id].group.position.z = (this.lens.exploders[id].offset.z * this.explodeAmount * this.explodeDistance) + s.lens * (id === 'G1' ? 1 : id === 'G2' ? 0.7 : 0.4);
    };
    apply();
    this._introActive = true;
    return this.anim.tween(s, { y: 0, ry: 0, sc: 1, lens: 0 }, { duration: 2.4, ease: 'outCubic', key: 'rig-intro', ignorePause: true, onUpdate: apply, onComplete: () => { this._introActive = false; this._applyExplode(); } }).finished;
  }

  // ------------------------------------------------------------------ per-frame
  update() {
    const now = performance.now();
    const realDt = Math.min(0.1, (now - this._last) / 1000); this._last = now;
    const dt = realDt * (this.anim.speed || 1);
    const k = 1 - Math.exp(-9 * dt);    // smoothing: ~110 ms time constant (mechanical motion follows controls)

    // lens mechanics
    let moved = false;
    for (const key of Object.keys(this.mechTgt)) {
      const d = this.mechTgt[key] - this.mechCur[key];
      if (Math.abs(d) > 1e-5) { this.mechCur[key] += d * k; moved = true; }
    }
    if (moved) this._applyMech();
    if (this.irisCur !== null && Math.abs(this.irisTgt - this.irisCur) > 1e-4) {
      this.irisCur += (this.irisTgt - this.irisCur) * Math.min(1, k * 0.9);
      poseIris(this.iris.blades, this.irisCur);
      this.lens.actuatorGroup.rotation.z = -(IRIS.RMAX - this.irisCur) * 0.9;
    }
    // OIS element
    const oh = this.lens.groupObjs.G3.subs.ois;
    if (oh) { oh.position.x += ((this.ois.x / 10) * OIS_VISUAL_GAIN - oh.position.x) * Math.min(1, k * 3); oh.position.y += ((this.ois.y / 10) * OIS_VISUAL_GAIN - oh.position.y) * Math.min(1, k * 3); }
    // cutaway plane
    const cp = this.mats.clipPlane;
    if (Math.abs(cp.constant - this.clipTarget) > 1e-3) cp.constant += (this.clipTarget - cp.constant) * Math.min(1, k * 0.6);
    // highlight pulse
    this.hlMat.opacity = 0.18 + 0.16 * (0.5 + 0.5 * Math.sin(now / 260));
    // zoom cam glow
    this.lens.zoomCam.userData.slotMat.emissiveIntensity = 0.5 + 0.3 * Math.sin(now / 500);
    // light pulses
    if (this.rayGroup.visible && !this.anim.paused) {
      for (const r of this.rayPaths) { r.phase = (r.phase + dt * 0.45) % 1; r.curve.getPointAt(r.phase, r.pulse.position); }
    }
    this._updateLabels();
  }

  _applyMech() {
    const c = this.mechCur, L = this.lens;
    for (const id of ['G1', 'G2', 'G3', 'G4', 'G5']) L.mech[id].position.z = c[id];
    L.mech.stop.position.z = c.stop;
    L.mech.inner.position.z = c.inner;
    L.zoomRingGroup.rotation.z = c.zoomRot; L.zoomBand.rotation.z = c.zoomRot; L.zoomCam.rotation.z = c.zoomRot * 0.8;
    L.focusRingGroup.rotation.z = c.focusRot; L.focusBand.rotation.z = c.focusRot;
  }

  _applyExplode() {
    if (this._introActive) return;
    const A = this.explodeAmount, K = this.explodeDistance;
    for (const e of Object.values(this.exploders)) {
      const t = Math.min(1, Math.max(0, (A * 1.35 - e.delay) / 1.0));
      const s = t * t * (3 - 2 * t);
      e.group.position.copy(e.offset).multiplyScalar(s * K);
      if (e.base) e.group.position.add(e.base);
    }
  }

  _updateLabels() {
    if (!this.labelLayer) return;
    const show = this.labelsVisible && (this.viewMode !== 'assembled' || this.selected);
    const cam = this.sm.camera, el = this.sm.renderer.domElement;
    const w = el.clientWidth, h = el.clientHeight;
    for (const [id, lab] of this.labels) {
      const visible = show && (this.viewMode !== 'assembled' ? (this.viewMode === 'exploded' || !['body', 'hood'].includes(id)) : id === this.selected);
      if (!visible) { if (lab.style.display !== 'none') lab.style.display = 'none'; continue; }
      const obj = this.getComponent(id);
      if (!obj) continue;
      this._box.setFromObject(obj);
      if (this._box.isEmpty()) continue;
      this._box.getCenter(this._v); this._v.y = this._box.max.y;
      this._v.project(cam);
      if (this._v.z > 1 || Math.abs(this._v.x) > 1.05 || Math.abs(this._v.y) > 1.05) { lab.style.display = 'none'; continue; }
      lab.style.display = '';
      lab.style.transform = `translate(${((this._v.x + 1) / 2) * w}px, ${((1 - this._v.y) / 2) * h}px)`;
      lab.classList.toggle('selected', id === this.selected);
    }
  }

  dispose() {
    this._removeUpdater && this._removeUpdater();
    this.sm.removePickable(this.group);
    this.sm.scene.remove(this.group);
    this.group.traverse(o => { if (o.geometry && o.geometry !== this.pulseGeo) o.geometry.dispose(); });
    this.mats.dispose(); this.body.disposeOwn(); this.lens.disposeOwn();
    Object.values(this.rayMats).forEach(m => m.dispose()); this.hlMat.dispose(); this.pulseGeo.dispose();
    this.labels.forEach(l => l.remove());
  }
}
