// OPTIX LAB — ExperimentPanel: guided experiments, photography challenges and knowledge checks.
// Goals are checked live against simulation state; progress persists in localStorage (falls back to memory).
import { icon } from './Icons.js';
import { CHALLENGES } from '../content/challenges.js';

const KEY = 'optix-lab.progress.v1';
let memory = {};

export function loadProgress() {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : { ...memory }; } catch { return { ...memory }; }
}
function saveProgress(p) {
  memory = { ...p };
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable: keep in memory */ }
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const OPS = {
  '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b,
  '==': (a, b) => a == b || (typeof b === 'number' && Math.abs(+a - b) < 1e-9), '!=': (a, b) => a != b,
};
const goalsOf = g => (!g ? [] : Array.isArray(g) ? g : [g]);
const goalMet = (g, s) => goalsOf(g).every(x => (OPS[x.op] || OPS['=='])(s[x.key], x.value));
const goalText = g => goalsOf(g).map(x => `${x.key} ${x.op} ${typeof x.value === 'number' ? +x.value.toFixed(4) : x.value}`).join(' & ');
/** Patch that satisfies a goal (used in Guided mode when the step has no explicit `set`). */
function patchFor(g) {
  const p = {};
  for (const x of goalsOf(g)) {
    if (x.op === '==' ) p[x.key] = x.value;
    else if (x.op === '>=' || x.op === '<=') p[x.key] = p[x.key] ?? x.value;
    else if (x.op === '>') p[x.key] = p[x.key] ?? x.value * 1.05 + 1e-3;
    else if (x.op === '<') p[x.key] = p[x.key] ?? x.value * 0.95;
    else if (x.op === '!=' && typeof x.value === 'boolean') p[x.key] = !x.value;
  }
  return p;
}

export class ExperimentPanel {
  constructor(host, ctx, experiments) {
    this.host = host; this.ctx = ctx; this.list = experiments;
    this.el = document.createElement('div'); this.el.className = 'experiment-panel';
    host.appendChild(this.el);
    this.progress = loadProgress();
    this.view = 'list'; this.tab = 'experiments';
    this.cur = null; this.step = 0; this.guided = true;
    this._off = ctx.state.subscribe(s => this._onState(s));
    this.renderList();
  }

  dispose() { this._off && this._off(); this.el.remove(); }

  // ---------------------------------------------------------------- list
  renderList() {
    this.view = 'list';
    const done = this.list.filter(e => this.progress[e.id]?.done).length;
    const chalDone = CHALLENGES.filter(c => this.progress[`chal:${c.id}`]?.done).length;
    const tabBtn = (id, label) => `<button class="lab-tab ${this.tab === id ? 'active' : ''}" data-tab="${id}" type="button">${label}</button>`;
    let body;
    if (this.tab === 'experiments') {
      body = `<div class="exp-summary"><span>${done}/${this.list.length} complete</span><div class="meter"><span style="width:${(done / this.list.length) * 100}%"></span></div></div>
        <div class="exp-list">${this.list.map((e, i) => `
          <button class="exp-card ${this.progress[e.id]?.done ? 'done' : ''}" data-exp="${esc(e.id)}" type="button">
            <span class="exp-num">${this.progress[e.id]?.done ? '✓' : i + 1}</span>
            <span><div class="exp-title">${esc(e.title)}</div><div class="exp-obj">${esc(e.objective)}</div></span>
            ${icon('chevronRight')}
          </button>`).join('')}</div>`;
    } else {
      const s = this.ctx.state.all;
      body = `<div class="exp-summary"><span>${chalDone}/${CHALLENGES.length} solved</span><div class="meter"><span style="width:${(chalDone / CHALLENGES.length) * 100}%"></span></div></div>
        <p class="muted" style="font-size:11.5px;margin:0 0 10px">Set up the camera to meet each brief. Challenges are checked live against the simulation, from any lab.</p>
        ${CHALLENGES.map(c => { const ok = safeGoal(c, s) || this.progress[`chal:${c.id}`]?.done; return `
          <div class="chal ${ok ? 'done' : ''}" data-chal="${esc(c.id)}">
            <div class="chal-top">${ok ? icon('trophy') : icon('target')}<b>${esc(c.title)}</b>${ok ? '<span class="chip">solved</span>' : `<button class="btn sm ghost" data-hint="${esc(c.id)}" type="button">Hint</button>`}</div>
            <p>${esc(c.brief)}</p><p class="hint warn" hidden>${esc(c.hint)}</p>
          </div>`; }).join('')}`;
    }
    this.el.innerHTML = `<div class="lab-tabs" style="margin-bottom:12px">${tabBtn('experiments', 'Experiments')}${tabBtn('challenges', 'Photo challenges')}</div>${body}`;
    this.el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.renderList(); }));
    this.el.querySelectorAll('[data-exp]').forEach(b => b.addEventListener('click', () => this.open(b.dataset.exp)));
    this.el.querySelectorAll('[data-hint]').forEach(b => b.addEventListener('click', () => { const p = b.closest('.chal').querySelector('.hint'); p.hidden = !p.hidden; }));
  }

  // ---------------------------------------------------------------- run
  open(id) {
    this.cur = this.list.find(e => e.id === id);
    if (!this.cur) return;
    this.view = 'run'; this.step = 0; this.quizAnswers = {};
    this.reset();
    // the app re-mounts this panel above the lab's own controls while an experiment runs
    this.ctx.openSection && this.ctx.openSection(this.cur.section);
    this.renderRun();
  }

  /** Called by the app when the panel is re-attached to a new host. */
  attach(host) { if (this.el.parentNode !== host) host.appendChild(this.el); this.view === 'run' && this.cur ? this.renderRun() : this.renderList(); }

  reset() {
    const e = this.cur;
    if (!e) return;
    this.step = 0;
    this.ctx.state.batch(() => { this.ctx.state.set({ focusMode: 'MF', ...(e.setup || {}) }, 'experiment'); });
    this._applyStep();
    this.renderRun();
  }

  _applyStep() {
    const st = this.cur.steps[this.step];
    if (this.guided && st && (st.set || st.goal)) {
      // guided mode demonstrates the step by driving the simulation, after a short beat
      clearTimeout(this._guideT);
      this._guideT = setTimeout(() => { if (this.cur && this.cur.steps[this.step] === st) { this.ctx.state.set(st.set || patchFor(st.goal), 'experiment'); this._checkGoal(); } }, 900);
    }
  }

  next() {
    if (!this.cur) return;
    if (this.step < this.cur.steps.length) this.step++;
    if (this.step >= this.cur.steps.length) this._complete();
    else this._applyStep();
    this.renderRun();
  }

  _complete() {
    const id = this.cur.id;
    if (!this.progress[id]?.done) {
      this.progress[id] = { done: true, at: Date.now() };
      saveProgress(this.progress);
      this.ctx.bus.emit('toast', { text: `Experiment complete: ${this.cur.title}`, kind: 'success' });
    }
    this.ctx.bus.emit('experiment:progress', { id, step: this.step, done: true });
  }

  _onState(s) {
    if (this.view === 'list' && this.tab === 'challenges') {
      let changed = false;
      for (const c of CHALLENGES) if (!this.progress[`chal:${c.id}`]?.done && safeGoal(c, s)) {
        this.progress[`chal:${c.id}`] = { done: true, at: Date.now() }; changed = true;
        this.ctx.bus.emit('toast', { text: `Challenge solved: ${c.title}`, kind: 'success' });
      }
      if (changed) { saveProgress(this.progress); this.renderList(); }
      return;
    }
    // challenges are also checked in the background from any section
    for (const c of CHALLENGES) if (!this.progress[`chal:${c.id}`]?.done && safeGoal(c, s)) {
      this.progress[`chal:${c.id}`] = { done: true, at: Date.now() }; saveProgress(this.progress);
      this.ctx.bus.emit('toast', { text: `Challenge solved: ${c.title}`, kind: 'success' });
    }
    if (this.view !== 'run' || !this.cur) return;
    this._checkGoal(s);
    this._renderLive(s);
  }

  /** Schedule auto-advance once per step when its goal holds (robust to continuous state changes such as AF-C). */
  _checkGoal(s = this.ctx.state.all) {
    if (this.view !== 'run' || !this.cur) return;
    const st = this.cur.steps[this.step];
    if (!st || !st.goal || !goalMet(st.goal, s) || this._advFor === st) return;
    this._advFor = st;
    clearTimeout(this._advT);
    this._advT = setTimeout(() => {
      this._advFor = null;
      if (!this.cur || this.cur.steps[this.step] !== st) return;
      if (goalMet(st.goal, this.ctx.state.all)) this.next(); else this._checkGoal();
    }, 650);
  }

  _renderLive(s) {
    const g = this.el.querySelector('.step.current .goal');
    const st = this.cur && this.cur.steps[this.step];
    if (g && st && st.goal) g.textContent = `goal: ${goalText(st.goal)} · now: ${goalsOf(st.goal).map(x => fmtVal(s[x.key])).join(', ')}`;
  }

  renderRun() {
    const e = this.cur;
    if (!e) return this.renderList();
    const finished = this.step >= e.steps.length;
    const steps = e.steps.map((st, i) => `
      <li class="step ${i < this.step ? 'done' : i === this.step ? 'current' : ''}">
        ${esc(st.text)}
        ${i === this.step && st.goal ? `<span class="goal">goal: ${esc(goalText(st.goal))}</span>` : ''}
        ${i === this.step && st.hint ? `<span class="hint">Hint: ${esc(st.hint)}</span>` : ''}
      </li>`).join('');
    const quiz = finished ? (e.quiz || []).map((q, qi) => {
      const a = this.quizAnswers[qi];
      return `<div class="quiz-q">${qi + 1}. ${esc(q.q)}</div><div class="quiz-opts">${q.options.map((o, oi) => {
        const cls = a == null ? '' : oi === q.answer ? 'right' : oi === a ? 'wrong' : '';
        return `<button class="quiz-opt ${cls}" data-q="${qi}" data-o="${oi}" ${a != null ? 'disabled' : ''} type="button">${esc(o)}</button>`;
      }).join('')}</div>${a != null ? `<div class="quiz-why">${a === q.answer ? '✓ Correct. ' : '✗ Not quite. '}${esc(q.why)}</div>` : ''}`;
    }).join('') : '';
    const score = Object.entries(this.quizAnswers).filter(([qi, a]) => e.quiz[qi].answer === a).length;
    this.el.innerHTML = `
      <div class="exp-run-head">
        <button class="icon-btn" data-back aria-label="Back to experiments" type="button">${icon('chevronLeft')}</button>
        <h4>${esc(e.title)}</h4>
        ${this.progress[e.id]?.done ? `<span class="chip">${icon('check')} done</span>` : ''}
      </div>
      <p class="exp-objective"><b>Learning objective</b>${esc(e.objective)}</p>
      <div class="exp-modes">
        <div class="seg" role="group" aria-label="Mode">
          <button class="lab-tab ${this.guided ? 'active' : ''}" data-mode="guided" type="button">Guided</button>
          <button class="lab-tab ${!this.guided ? 'active' : ''}" data-mode="free" type="button">Hands-on</button>
        </div>
        <span class="muted" style="font-size:11px">${this.guided ? 'The lab demonstrates each step.' : 'You drive the controls; goals check live.'}</span>
      </div>
      ${finished ? `<div class="complete-banner">${icon('trophy')}<span><b>Experiment complete.</b> Read the explanation, then take the knowledge check.</span></div>` : ''}
      <ol class="steps">${steps}</ol>
      ${finished ? `<div class="exp-explain"><b>Why it works.</b> ${esc(e.explanation)}</div>
        <div class="quiz"><b style="font-size:11px;letter-spacing:.1em;color:var(--cyan)">KNOWLEDGE CHECK ${Object.keys(this.quizAnswers).length ? `· ${score}/${e.quiz.length}` : ''}</b>${quiz}</div>` : ''}
      <div class="exp-actions">
        ${!finished ? `<button class="btn primary sm" data-next type="button">${this.cur.steps[this.step]?.goal ? 'Skip step' : 'Next step'}</button>` : ''}
        <button class="btn sm" data-reset type="button">${icon('reset')} Reset experiment</button>
        <button class="btn sm ghost" data-back type="button">All experiments</button>
      </div>`;
    this.el.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { this.cur = null; this.view = 'list'; this.ctx.openSection && this.ctx.openSection('experiments'); this.renderList(); }));
    this.el.querySelector('[data-next]')?.addEventListener('click', () => this.next());
    this.el.querySelector('[data-reset]').addEventListener('click', () => { this.quizAnswers = {}; this.reset(); });
    this.el.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { this.guided = b.dataset.mode === 'guided'; this._applyStep(); this.renderRun(); }));
    this.el.querySelectorAll('.quiz-opt').forEach(b => b.addEventListener('click', () => { this.quizAnswers[+b.dataset.q] = +b.dataset.o; this.renderRun(); }));
    this._renderLive(this.ctx.state.all);
    this._checkGoal();
  }
}

function safeGoal(c, s) { try { return !!c.goal(s); } catch { return false; } }
function fmtVal(v) { return typeof v === 'number' ? (Math.abs(v) < 1 && v !== 0 ? v.toPrecision(3) : +v.toFixed(2)) : String(v); }
