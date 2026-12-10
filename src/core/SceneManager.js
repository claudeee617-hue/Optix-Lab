// OPTIX LAB — SceneManager
// Owns renderer, scene, perspective camera, OrbitControls, lighting, environment, render loop,
// resize, picking and screenshot capture.
//
// WORLD CONVENTIONS (shared by every 3D module):
//   1 world unit = 10 mm.  Helper: mm(x) = x / 10.
//   Optical axis = world +Z. SENSOR PLANE at z = 0. The lens extends toward +Z;
//   front element is at the largest z. Light travels in the -Z direction (object → sensor).
//   +Y is up, +X is to the camera's left when viewed from the front (right-handed).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const MM = 0.1;               // world units per millimetre
export const mm = x => x * MM;

export class SceneManager {
  constructor(container, anim) {
    this.container = container;
    this.anim = anim;
    this._updaters = new Set();
    this.pickables = new Set();
    this.ok = false;

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
    } catch (e) {
      this.error = e; return;
    }
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.localClippingEnabled = true;          // used by cutaway / cross-section
    container.appendChild(r.domElement);
    r.domElement.classList.add('viewport-canvas');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090c);
    this.scene.fog = new THREE.Fog(0x07090c, 60, 160);

    const pmrem = new THREE.PMREMGenerator(r);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
    this.camera.position.set(-28, 14, 34);

    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 120;
    this.controls.target.set(0, 0, 4);

    this._buildLights();
    this._buildStage();

    this.raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._downAt = null;
    r.domElement.addEventListener('pointerdown', e => { this._downAt = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => this._onPointerUp(e));
    r.domElement.addEventListener('pointermove', e => this._onPointerMove(e));
    this.onPick = null;   // (componentId|null, object|null, event) => void
    this.onHover = null;  // (componentId|null) => void

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.resize();

    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
    this.ok = true;
    r.setAnimationLoop(this._loop);
  }

  _buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x8fb8ff, 0x0a0a0f, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-20, 30, 25);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 100 });
    key.shadow.bias = -0.0004;
    s.add(key);
    const rim = new THREE.DirectionalLight(0x37d7ff, 1.4);  // cyan rim
    rim.position.set(25, 10, -25);
    s.add(rim);
    const warm = new THREE.PointLight(0xff9a3c, 20, 60, 2);  // amber accent
    warm.position.set(15, -6, 20);
    s.add(warm);
    this.lights = { key, rim, warm };
  }

  _buildStage() {
    const g = new THREE.CircleGeometry(60, 96);
    const m = new THREE.MeshStandardMaterial({ color: 0x0b0e13, metalness: 0.2, roughness: 0.55 });
    const floor = new THREE.Mesh(g, m);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -6.2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const grid = new THREE.PolarGridHelper(40, 16, 10, 96, 0x12303a, 0x0d1a20);
    grid.position.y = -6.19;
    this.scene.add(grid);
    this.stage = { floor, grid };
  }

  /** Register per-frame callback fn(dt, time). dt already includes anim speed/pause. Returns remover. */
  addUpdater(fn) { this._updaters.add(fn); return () => this._updaters.delete(fn); }

  /** Make an Object3D (and its descendants) pickable. componentId resolved from the nearest userData.componentId. */
  addPickable(obj) { this.pickables.add(obj); }
  removePickable(obj) { this.pickables.delete(obj); }

  _hit(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this.raycaster.intersectObjects([...this.pickables], true);
    for (const h of hits) {
      if (!h.object.visible || h.object.userData.noPick) continue;
      let o = h.object;
      while (o && !o.userData.componentId) o = o.parent;
      if (o) return { id: o.userData.componentId, object: o, point: h.point };
    }
    return null;
  }
  _onPointerUp(e) {
    if (!this._downAt) return;
    const moved = Math.hypot(e.clientX - this._downAt[0], e.clientY - this._downAt[1]);
    this._downAt = null;
    if (moved > 5) return; // was a drag
    const hit = this._hit(e);
    this.onPick && this.onPick(hit ? hit.id : null, hit ? hit.object : null, e);
  }
  _onPointerMove(e) {
    if (e.buttons) return;
    const now = performance.now();
    if (now - (this._lastHover || 0) < 60) return;
    this._lastHover = now;
    const hit = this._hit(e);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    this.onHover && this.onHover(hit ? hit.id : null, e);
  }

  /** Part of the viewport (px from the bottom) covered by an overlay such as the lab panel.
   *  The projection is shifted so the camera's aim point sits in the middle of the uncovered area. */
  setBottomInset(px) { this.bottomInset = Math.max(0, px || 0); this.resize(); }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    const inset = Math.min(this.bottomInset || 0, h * 0.75);
    if (inset > 0) {
      const fullH = h + inset;
      this.camera.aspect = w / fullH;
      this.camera.setViewOffset(w, fullH, 0, inset, w, h);
    } else {
      this.camera.aspect = w / h;
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  _loop() {
    const realDt = this.clock.getDelta();
    this.anim.update(realDt);
    const dt = this.anim.paused ? 0 : Math.min(realDt, 0.1) * this.anim.speed;
    for (const fn of [...this._updaters]) { try { fn(dt, this.anim.time); } catch (e) { console.error('[Scene] updater', e); } }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Returns a PNG data URL of the current 3D view. */
  screenshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this._ro.disconnect();
    this.scene.traverse(o => {
      o.geometry && o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    this.renderer.dispose();
  }
}

/** Utility: WebGL availability check before constructing SceneManager. */
export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2')) || !!c.getContext('webgl');
  } catch { return false; }
}
