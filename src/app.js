// OPTIX LAB — Application orchestrator (Lead Architect).
// Wires State ⇄ Optics ⇄ 3D rig ⇄ Lab views ⇄ UI. Simulation maths lives in src/optics; rendering elsewhere.
import { StateManager, EventBus, DEFAULT_STATE } from './core/StateManager.js';
import { AnimationManager } from './core/AnimationManager.js';
import { SECTIONS, SECTION_BY_ID, derive, fmtN, fmtDist } from './content/sections.js';
import { getLensConfiguration, traceConfiguration } from './optics/index.js';
import { Sidebar } from './ui/Sidebar.js';
import { Inspector } from './ui/Inspector.js';
import { BottomBar } from './ui/BottomBar.js';
import { Tooltips } from './ui/Tooltips.js';
import { Toasts } from './ui/Toasts.js';
import { ExperimentPanel } from './ui/ExperimentPanel.js';
import { TopbarActions } from './ui/TopbarActions.js';
import { OptixAITutor } from './ui/OptixAITutor.js';
import { COMPONENTS } from './content/components.js';
import { EXPERIMENTS } from './content/experiments.js';
import { PRESETS } from './content/challenges.js';
import { parseExperimentConfig, stringifyExperimentConfig, createExperimentShareUrl, parseExperimentShareFragment, createExperimentReport, createExperimentCSV } from './export/ExperimentSerializer.js';

const LAB_LOADERS = {
  photo: () => import('./labs/PhotoPreviewView.js').then(m => m.PhotoPreviewView),
  ray: () => import('./labs/RayDiagramView.js').then(m => m.RayDiagramView),
  dof: () => import('./labs/DoFDiagramView.js').then(m => m.DoFDiagramView),
  sensor: () => import('./labs/SensorView.js').then(m => m.SensorView),
  stab: () => import('./labs/StabilizationView.js').then(m => m.StabilizationView),
  aperture: () => import('./labs/ApertureView.js').then(m => m.ApertureView),
  lensDesigner: () => import('./labs/FirstOrderLensDesignerView.js').then(m => m.FirstOrderLensDesignerView),
  surfaceOptics: () => import('./labs/SurfaceOpticsLabView.js').then(m => m.SurfaceOpticsLabView),
};

const TOUR = [
  ['frontGlass', 'Light first meets the protective front element, which is coated to cut reflections.'],
  ['G1', 'G1, a strong positive group with a cemented achromatic doublet, collects the light.'],
  ['G2', 'G2, the negative variator, moves to change the focal length.'],
  ['blades', 'The iris diaphragm sets the f-number. Its blades pivot to shrink the opening.'],
  ['G3', 'G3 re-converges the beam. Its floating element provides optical stabilisation.'],
  ['G4', 'G4 is the light internal-focus group, moved by a linear motor.'],
  ['G5', 'G5 flattens the field and sets the exit angle onto the sensor.'],
  ['sensor', 'The sensor samples the image through a Bayer filter, one colour per photosite.'],
];

export class OptixApp {
  constructor() {
    this.state = new StateManager();
    this._shareLoadError = null;
    try {
      const shared = parseExperimentShareFragment(window.location.hash);
      if (shared) {
        const safeSection = SECTION_BY_ID[shared.sourceLab] ? shared.sourceLab : 'overview';
        this.state.set({ ...shared.patch, section: safeSection }, 'share-link');
        history.replaceState(null, '', `${location.pathname}${location.search}`);
      }
    } catch (error) { this._shareLoadError = error; }
    this.bus = new EventBus();
    this.anim = new AnimationManager();
    this.ctx = { state: this.state, bus: this.bus, anim: this.anim, scene: null, cam: null, rig: null, openSection: id => this.openSection(id) };
    this.views = {};          // key -> instance
    this.viewHosts = {};      // key -> HTMLElement
    this.activeLab = null;
    this._tourToken = 0;
    this._renderQueued = false;
  }

  async start() {
    const $ = id => document.getElementById(id);
    this.el = { app: $('app'), stage: $('stage'), viewport: $('viewport'), labPanel: $('lab-panel'), labBody: $('lab-body'), labTabs: $('lab-tabs'), labTitle: $('lab-title'),
      title: $('section-title'), subtitle: $('section-subtitle'), kicker: $('section-kicker') };
    if (this.anim.reducedMotion) this.state.set({ reducedMotion: true });

    // ---------- UI ----------
    new Tooltips($('tooltip'));
    new Toasts($('toasts'), this.ctx);
    this.sidebar = new Sidebar($('sidebar'), this.ctx, SECTIONS);
    this.inspector = new Inspector($('inspector'), this.ctx);
    this.bottom = new BottomBar($('bottombar'), this.ctx);
    this.topActions = new TopbarActions($('topbar-actions'), this.ctx);
    this.aiTutor = new OptixAITutor(this.ctx);
    $('lab-toggle').addEventListener('click', () => { this.el.labPanel.classList.toggle('expanded'); this._resizeLab(); });

    // ---------- 3D (optional: degrade gracefully) ----------
    await this._init3D();
    if (!this.ctx.scene) {
      // drive animation without a WebGL loop
      let last = performance.now();
      const loop = now => { this.anim.update((now - last) / 1000); last = now; requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    // per-frame lab update
    this.anim.addTicker((dt, t) => { const v = this.views[this.activeLab]; if (v && v.update && !this.el.labPanel.hidden) v.update(dt, t); });

    this._wireState();
    this._wireActions();
    this._wireKeys();

    this.openSection(this.state.get('section'), { immediate: true });
    this._applyLens(true);
    document.body.classList.add('ready');
    if (this._shareLoadError) this.bus.emit('toast', { text: `Shared settings were rejected: ${this._shareLoadError.message}`, kind: 'warn' });
    if (this.ctx.rig) { this.ctx.rig.playIntro && this.ctx.rig.playIntro(); this.ctx.cam.goTo('hero', 2.2); }
    this.bottom.setStatus && this.bottom.setStatus('Ready: the simulation is running');
  }

  async _init3D() {
    const fail = msg => {
      const fb = document.getElementById('webgl-fallback');
      fb.hidden = false; document.getElementById('webgl-fallback-msg').textContent = msg;
      document.body.classList.add('no-webgl');
    };
    try {
      const SM = await import('./core/SceneManager.js');
      if (!SM.webglAvailable()) return fail('WebGL is not available in this browser. The optics labs still work; the 3D camera is hidden.');
      const sm = new SM.SceneManager(this.el.viewport, this.anim);
      if (!sm.ok) return fail(`WebGL initialisation failed (${sm.error?.message || 'unknown'}).`);
      const { CameraController } = await import('./core/CameraController.js');
      const { CameraRig } = await import('./camera/CameraRig.js');
      this.ctx.scene = sm;
      this.ctx.cam = new CameraController(sm, this.anim);
      this.ctx.rig = new CameraRig(this.ctx);
      sm.onPick = id => this.state.set({ selectedComponent: id });
      sm.onHover = id => { this._hoverId = id; };
      this.ctx.onOIS = (shift, angles) => {
        if (this.state.get('section') !== 'stabilization') return;
        this.ctx.rig.setOISShift(shift.x, shift.y);
        this.ctx.rig.setShake(angles.pitch, angles.yaw);
      };
    } catch (e) {
      console.error('[OPTIX] 3D init failed', e);
      fail(`The 3D engine could not be loaded (${e.message}). The optics labs still work.`);
      this.ctx.scene = null; this.ctx.cam = null; this.ctx.rig = null;
    }
  }

  // ---------------- state wiring ----------------
  _wireState() {
    const s = this.state;
    s.subscribe(['section'], st => this.openSection(st.section, { fromState: true }));
    s.subscribe(['focalLength', 'focusDistance'], () => this._applyLens());
    s.subscribe(['fNumber'], st => this._onAperture(st));
    s.subscribe(['playing'], st => { this.anim.paused = !st.playing; this.bottom.setStatus?.(st.playing ? 'Simulation running' : 'Paused'); });
    s.subscribe(['animSpeed'], st => { this.anim.speed = st.animSpeed; });
    s.subscribe(['selectedComponent'], st => this._onSelect(st.selectedComponent));

    const rig = this.ctx.rig;
    if (rig) {
      s.subscribe(['bladeCount'], st => rig.setBladeCount(st.bladeCount));
      s.subscribe(['bladeCurvature'], st => rig.setBladeCurvature(st.bladeCurvature));
      s.subscribe(['viewMode'], st => { rig.setViewMode(st.viewMode); if (st.viewMode === 'exploded' && this.ctx.cam) this.ctx.cam.goTo('exploded', 1.4); });
      s.subscribe(['explodeDistance'], st => rig.setExplodeDistance(st.explodeDistance));
      s.subscribe(['ghostMode'], st => rig.setGhost(st.ghostMode));
      s.subscribe(['showLabels'], st => rig.setLabelsVisible(st.showLabels));
      s.subscribe(['lightPath'], st => { rig.setLightPath(st.lightPath); this._updateLightPath(); });
      s.subscribe(['sensorFormat'], st => rig.setSensorFormat(st.sensorFormat));
      s.subscribe(['ois'], st => { if (!st.ois) rig.setOISShift(0, 0); });
      // initial sync
      const st = s.all;
      rig.setBladeCurvature(st.bladeCurvature); rig.setBladeCount(st.bladeCount); rig.setFNumber(st.fNumber, { animate: false });
      rig.setExplodeDistance(st.explodeDistance); rig.setGhost(st.ghostMode); rig.setLabelsVisible(st.showLabels);
      rig.setLightPath(st.lightPath); rig.setSensorFormat(st.sensorFormat); rig.setViewMode(st.viewMode);
    }
    // any change → re-render active lab (rAF-throttled)
    s.subscribe(() => this._queueLabRender());
  }

  _applyLens(immediate = false) {
    const st = this.state.all;
    this._cfg = getLensConfiguration(st.focalLength, st.focusDistance);
    if (this.ctx.rig) {
      this.ctx.rig.applyLensConfiguration(this._cfg, { animate: !immediate });
      this.ctx.rig.setFNumber(st.fNumber, { animate: !immediate });
    }
    this._updateLightPath();
  }

  _updateLightPath() {
    if (!this.ctx.rig || !this.state.get('lightPath')) return;
    const st = this.state.all;
    const cfg = this._cfg || getLensConfiguration(st.focalLength, st.focusDistance);
    const { fov } = derive(st);
    try { this.ctx.rig.updateLightPath(traceConfiguration(cfg, { N: Math.max(st.fNumber, 2.8), fieldAngle: (fov.d / 2) * 0.7, nRays: 5 })); }
    catch (e) { console.error('[OPTIX] light path', e); }
  }

  _onAperture(st) {
    const rig = this.ctx.rig;
    if (rig) {
      rig.setFNumber(st.fNumber, { animate: true });
      if (['aperture', 'bokeh'].includes(st.section)) {
        if (this.ctx.cam && this.ctx.cam.current !== 'aperture') this.ctx.cam.goTo('aperture', 0.9);
        rig.highlight('blades');
        clearTimeout(this._apHl);
        this._apHl = setTimeout(() => { if (!this.state.get('selectedComponent')) rig.highlight(null); }, 1400);
      }
    }
    this._updateLightPath();
    this.bottom.setStatus?.(`Aperture ${fmtN(st.fNumber)}: entrance pupil ${(st.focalLength / st.fNumber).toFixed(1)} mm`);
  }

  _onSelect(id) {
    const rig = this.ctx.rig;
    rig && rig.highlight(id);
    const info = id ? COMPONENTS[id] : null;
    this.inspector.showComponent(info ? { id, ...info } : null);
    if (id && rig && this.ctx.cam) {
      const obj = rig.getComponent(id);
      if (obj) this.ctx.cam.focusObject(obj, 1.0);
    }
    if (id && info) this.bottom.setStatus?.(`Selected: ${info.name}`);
  }

  // ---------------- sections & lab panel ----------------
  openSection(id, { immediate = false, fromState = false } = {}) {
    const sec = SECTION_BY_ID[id] || SECTIONS[0];
    if (!fromState && this.state.get('section') !== sec.id) { this.state.set({ section: sec.id }); return; } // subscription re-enters
    this._tourToken++;
    this.el.title.textContent = sec.title;
    this.el.subtitle.textContent = sec.subtitle;
    this.el.kicker.textContent = sec.group;
    document.body.dataset.section = sec.id;
    document.body.dataset.group = String(sec.group || '').toLowerCase();
    // Labs and guided experiments leave only a small 3D view, where part labels collide with each other.
    // Hide them while a lab is open and give the person's own choice back when they leave.
    const hideLabels = !!(sec.lab || sec.experiments);
    if (hideLabels && this._labelsStash === undefined) { this._labelsStash = this.state.get('showLabels'); this.state.set({ showLabels: false }); }
    else if (!hideLabels && this._labelsStash !== undefined) { this.state.set({ showLabels: this._labelsStash }); this._labelsStash = undefined; }
    document.title = `${sec.title} — OPTIX LAB`;

    this.inspector.showSection(sec);
    if (sec.experiments) this._mountExperiments();
    else if (this.experiments && this.experiments.view === 'run' && this.experiments.cur) this.experiments.attach(this.inspector.mountCustom(null));

    if (this.ctx.rig) {
      if (sec.viewMode && this.state.get('viewMode') !== sec.viewMode) this.state.set({ viewMode: sec.viewMode });
      if (sec.id !== 'stabilization') { this.ctx.rig.setShake(0, 0); this.ctx.rig.setOISShift(0, 0); }
      if (this.ctx.cam && sec.view) this.ctx.cam.goTo(sec.view, immediate ? 0 : 1.3);
    }
    this._setupLabPanel(sec);
  }

  _mountExperiments() {
    const host = this.inspector.experimentsHost || (this.inspector.mountCustom && this.inspector.mountCustom(document.createElement('div')));
    if (!host) return;
    if (!this.experiments) this.experiments = new ExperimentPanel(host, this.ctx, EXPERIMENTS);
    else { this.experiments.cur = null; this.experiments.view = 'list'; this.experiments.attach(host); }
  }

  _setupLabPanel(sec) {
    const panel = this.el.labPanel;
    const tabs = sec.labs || (sec.lab ? [{ key: sec.lab, label: sec.title }] : []);
    this.el.labTabs.innerHTML = '';
    if (!tabs.length) { panel.hidden = true; this.el.stage.classList.remove('has-lab'); this._showLab(null); this._resizeLab(); return; }
    panel.hidden = false;
    this._resizeLab();
    this.el.stage.classList.add('has-lab');
    this.el.labTitle.textContent = sec.labTitle || 'Lab';
    tabs.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'lab-tab'; b.textContent = t.label; b.type = 'button';
      b.addEventListener('click', () => this._selectTab(tabs, i));
      this.el.labTabs.appendChild(b);
    });
    // default: first tab, unless a ray tab matches current rayMode
    let idx = 0;
    const rm = this.state.get('rayMode');
    if (sec.id === 'rays') idx = Math.max(0, tabs.findIndex(t => t.patch && t.patch.rayMode === rm));
    this._selectTab(tabs, idx);
  }

  _selectTab(tabs, i) {
    const t = tabs[i];
    [...this.el.labTabs.children].forEach((b, j) => b.classList.toggle('active', j === i));
    if (t.patch) this.state.set(t.patch);
    this._showLab(t.key);
  }

  async _showLab(key) {
    this.activeLab = key;
    for (const [k, host] of Object.entries(this.viewHosts)) host.hidden = k !== key;
    if (!key) return;
    if (!this.viewHosts[key]) {
      const host = document.createElement('div');
      host.className = `lab-view lab-view-${key}`;
      this.el.labBody.appendChild(host);
      this.viewHosts[key] = host;
      try {
        const Cls = await LAB_LOADERS[key]();
        this.views[key] = new Cls(host, this.ctx);
      } catch (e) {
        console.error(`[OPTIX] lab view ${key} failed`, e);
        const errorBox = document.createElement('div');
        errorBox.className = 'lab-error';
        errorBox.textContent = `This lab view failed to load: ${e.message}`;
        host.replaceChildren(errorBox);
      }
    }
    const v = this.views[key];
    if (v && this.activeLab === key) { this.viewHosts[key].hidden = false; v.resize && v.resize(); v.render(this.state.all); }
  }

  _resizeLab() { requestAnimationFrame(() => { const v = this.views[this.activeLab]; v && v.resize && v.resize(); this._syncInset(); }); }

  /** Keep the 3D subject centred in the part of the viewport the lab panel does not cover. */
  _syncInset() {
    const sm = this.ctx.scene;
    if (!sm) return;
    const p = this.el.labPanel;
    const covered = p.hidden || p.classList.contains('expanded') ? 0 : Math.round(p.getBoundingClientRect().height + 16);
    const size = `${sm.container.clientWidth}x${sm.container.clientHeight}`;
    if (covered === this._lastInset && size === this._lastSize) return;
    const first = this._lastInset === undefined;
    this._lastInset = covered; this._lastSize = size;
    sm.setBottomInset(covered);
    // keep the whole camera framed when the free viewport area changes
    clearTimeout(this._refitT);
    if (!first && this.ctx.cam) this._refitT = setTimeout(() => this.ctx.cam.refit(0.6), 120);
  }

  _queueLabRender() {
    if (this._renderQueued) return;
    this._renderQueued = true;
    requestAnimationFrame(() => {
      this._renderQueued = false;
      const v = this.views[this.activeLab];
      if (v && !this.el.labPanel.hidden) { try { v.render(this.state.all); } catch (e) { console.error('[OPTIX] lab render', e); } }
    });
  }


  /** Export the current, secret-free simulation settings as a versioned JSON file. */
  exportConfig() {
    try {
      const content = stringifyExperimentConfig(this.state.all, { title: `OPTIX LAB — ${this.state.get('section')}` });
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `optix-lab-${this.state.get('section')}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.bus.emit('toast', { text: 'Experiment configuration exported', kind: 'success' });
    } catch (error) {
      this.bus.emit('toast', { text: `Export failed: ${error.message}`, kind: 'warn' });
    }
  }

  async shareConfig() {
    try {
      const url = createExperimentShareUrl(this.state.all, window.location.href);
      await navigator.clipboard.writeText(url);
      this.bus.emit('toast', { text: 'Safe experiment link copied. It contains settings only, never a key or chat.', kind: 'success' });
    } catch (error) {
      try {
        const url = createExperimentShareUrl(this.state.all, window.location.href);
        window.prompt('Copy this safe OPTIX LAB settings link:', url);
      } catch (fallbackError) {
        this.bus.emit('toast', { text: `Share link unavailable: ${fallbackError.message}`, kind: 'warn' });
      }
    }
  }

  exportCSV() {
    try {
      const csv = createExperimentCSV(this.state.all);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `optix-lab-${this.state.get('section')}-parameters.csv`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.bus.emit('toast', { text: 'Experiment CSV exported.', kind: 'success' });
    } catch (error) { this.bus.emit('toast', { text: `CSV export failed: ${error.message}`, kind: 'warn' }); }
  }

  exportReport() {
    try {
      const report = createExperimentReport(this.state.all);
      const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `optix-lab-${this.state.get('section')}-report.md`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.bus.emit('toast', { text: 'Experiment report exported.', kind: 'success' });
    } catch (error) { this.bus.emit('toast', { text: `Report export failed: ${error.message}`, kind: 'warn' }); }
  }

  /** Validate a selected configuration completely before applying any simulation state. */
  async importConfig(file) {
    if (!file) return;
    try {
      if (file.size > 100_000) throw new RangeError('Configuration file exceeds the 100 KB limit.');
      const patch = parseExperimentConfig(await file.text());
      if (!Object.keys(patch).length) throw new TypeError('The file contains no supported simulation parameters.');
      const apply = window.confirm('Import this OPTIX LAB configuration and replace the current simulation settings?');
      if (!apply) return;
      this.state.set(patch, 'import');
      this.bus.emit('toast', { text: `Imported ${Object.keys(patch).length} simulation settings`, kind: 'success' });
    } catch (error) {
      this.bus.emit('toast', { text: `Import failed: ${error.message}`, kind: 'warn' });
    }
  }

  // ---------------- actions ----------------
  _wireActions() {
    this.bus.on('component:select', p => this.state.set({ selectedComponent: p ? p.id : null }));
    this.bus.on('action', a => {
      const rig = this.ctx.rig, cam = this.ctx.cam;
      switch (a.id) {
        case 'reset': {
          const keep = this.state.get('section');
          this._tourToken++;
          this.anim.cancelAll('tour');
          this.state.reset(Object.keys(DEFAULT_STATE).filter(k => k !== 'section' && k !== 'reducedMotion'));
          const sec = SECTION_BY_ID[keep];
          if (sec.viewMode) this.state.set({ viewMode: sec.viewMode });
          cam && cam.goTo(sec.view || 'hero');
          this.bus.emit('toast', { text: 'Simulation reset to defaults', kind: 'info' });
          break;
        }
        case 'view': cam && cam.goTo(a.preset || 'hero'); break;
        case 'viewMode': this.state.set({ viewMode: a.mode }); break;
        case 'explode': this.state.set({ viewMode: 'exploded' }); break;
        case 'assemble': this.state.set({ viewMode: 'assembled' }); break;
        case 'screenshot': this.screenshot(); break;
        case 'export-config': this.exportConfig(); break;
        case 'share-config': this.shareConfig(); break;
        case 'report-config': this.exportReport(); break;
        case 'csv-config': this.exportCSV(); break;
        case 'import-config': this.importConfig(a.file); break;
        case 'fullscreen': this.toggleFullscreen(); break;
        case 'ai-tutor': this.aiTutor.toggle(); break;
        case 'tour': this.playTour(); break;
        case 'intro': if (rig) { rig.playIntro && rig.playIntro(); cam.goTo('hero', 2.2); } break;
        case 'preset': {
          const p = PRESETS && PRESETS[a.name];
          if (p) { this.state.set(p.patch || p); this.bus.emit('toast', { text: `Preset applied: ${p.label || a.name}`, kind: 'success' }); }
          break;
        }
        default: break; // other ids (e.g. af-trigger) are handled by lab views
      }
    });
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => this._syncInset()); ro.observe(this.el.labPanel); ro.observe(this.el.viewport); }
    document.addEventListener('fullscreenchange', () => { document.body.classList.toggle('is-fullscreen', !!document.fullscreenElement); this._resizeLab(); });
  }

  _wireKeys() {
    const views = ['front', 'side', 'rear', 'top', 'hero'];
    window.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable]')) return;
      const s = this.state;
      if (e.code === 'Space') { e.preventDefault(); s.set({ playing: !s.get('playing') }); }
      else if (e.key === 'e' || e.key === 'E') s.set({ viewMode: s.get('viewMode') === 'exploded' ? 'assembled' : 'exploded' });
      else if (e.key === 'c' || e.key === 'C') s.set({ viewMode: s.get('viewMode') === 'cutaway' ? 'assembled' : 'cutaway' });
      else if (e.key === 'f' || e.key === 'F') this.toggleFullscreen();
      else if (e.key === 'Escape') s.set({ selectedComponent: null });
      else if (/^[1-5]$/.test(e.key) && this.ctx.cam) this.ctx.cam.goTo(views[+e.key - 1]);
    });
  }

  async playTour() {
    const rig = this.ctx.rig, cam = this.ctx.cam;
    if (!rig) { this.bus.emit('toast', { text: 'The guided tour needs the 3D view, which isn\'t available here.', kind: 'warn' }); return; }
    const token = ++this._tourToken;
    this.state.set({ viewMode: 'cutaway', ghostMode: true, lightPath: true, playing: true });
    const wait = s => this.anim.tween({ v: 0 }, { v: 1 }, { duration: s, key: 'tour-wait', ease: 'linear' }).finished;
    this.bottom.setStatus?.('Guided optical tour');
    for (const [id, text] of TOUR) {
      if (token !== this._tourToken) return;
      this.state.set({ selectedComponent: id });
      this.bus.emit('toast', { text, kind: 'info' });
      await wait(this.anim.reducedMotion ? 0.01 : 3.4);
      if (this.anim.reducedMotion) await new Promise(r => setTimeout(r, 2500));
    }
    if (token !== this._tourToken) return;
    this.state.set({ selectedComponent: null, ghostMode: false });
    cam.goTo('hero');
    this.bus.emit('toast', { text: 'Tour complete. Try the Experiments next.', kind: 'success' });
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else (this.el.app.requestFullscreen ? this.el.app.requestFullscreen() : Promise.reject()).catch(() => this.bus.emit('toast', { text: 'Full-screen is blocked in this frame. Open the page in its own tab.', kind: 'warn' }));
  }

  /** Capture dialog: shows the image (right-click/long-press to save works everywhere) plus a download
   *  button (works when the page runs in its own tab; sandboxed viewers may block script downloads). */
  _showCapture(url, name) {
    let dlg = document.getElementById('capture-dialog');
    if (!dlg) {
      dlg = document.createElement('div');
      dlg.id = 'capture-dialog'; dlg.className = 'capture-dialog';
      dlg.innerHTML = `<div class="capture-card" role="dialog" aria-modal="true" aria-label="Screenshot">
        <header><strong>Screenshot captured</strong><button class="icon-btn capture-close" aria-label="Close">✕</button></header>
        <img alt="Captured OPTIX LAB view" />
        <footer><span class="muted">Right-click or long-press the image to save it.</span>
        <button class="btn primary capture-dl" type="button">Download PNG</button></footer></div>`;
      document.body.appendChild(dlg);
      const close = () => { dlg.hidden = true; };
      dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
      dlg.querySelector('.capture-close').addEventListener('click', close);
      window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      dlg.querySelector('.capture-dl').addEventListener('click', () => {
        try { const a = document.createElement('a'); a.download = dlg.dataset.name; a.href = dlg.querySelector('img').src; document.body.appendChild(a); a.click(); a.remove(); }
        catch { this.bus.emit('toast', { text: 'Download blocked here. Right-click the image instead.', kind: 'warn' }); }
      });
    }
    dlg.dataset.name = name;
    dlg.querySelector('img').src = url;
    dlg.hidden = false;
    this.bus.emit('toast', { text: 'Screenshot captured', kind: 'success' });
  }

  /** Composite the 3D viewport and any visible lab canvases into one PNG and download it. */
  screenshot() {
    try {
      const stage = this.el.stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const out = document.createElement('canvas');
      out.width = Math.round(stage.width * dpr); out.height = Math.round(stage.height * dpr);
      const g = out.getContext('2d');
      g.fillStyle = '#07090c'; g.fillRect(0, 0, out.width, out.height);
      if (this.ctx.scene) { this.ctx.scene.screenshot(); g.drawImage(this.ctx.scene.renderer.domElement, 0, 0, out.width, out.height); }
      if (!this.el.labPanel.hidden) {
        this.el.labPanel.querySelectorAll('canvas').forEach(c => {
          if (!c.offsetParent) return;
          const r = c.getBoundingClientRect();
          g.drawImage(c, (r.left - stage.left) * dpr, (r.top - stage.top) * dpr, r.width * dpr, r.height * dpr);
        });
      }
      g.fillStyle = 'rgba(55,215,255,.85)'; g.font = `${12 * dpr}px ui-monospace, monospace`;
      const st = this.state.all;
      g.fillText(`OPTIX LAB · ${Math.round(st.focalLength)} mm · ${fmtN(st.fNumber)} · focus ${fmtDist(st.focusDistance)}`, 14 * dpr, out.height - 14 * dpr);
      this._showCapture(out.toDataURL('image/png'), `optix-lab-${st.section}.png`);
    } catch (e) {
      console.error(e);
      this.bus.emit('toast', { text: `Screenshot failed: ${e.message}`, kind: 'warn' });
    }
  }
}
