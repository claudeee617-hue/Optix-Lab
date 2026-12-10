import { createProviderAdapter, PROVIDERS } from '../ai/providers/OpenAICompatibleAdapter.js';
import { buildTutorMessages } from '../ai/AIContextBuilder.js';
import { createLocalProxyAdapter } from '../ai/providers/LocalProxyAdapter.js';
import { redactSensitiveText, buildProviderPrivacySummary } from '../ai/privacy/AIPrivacy.js';

export class OptixAITutor {
  constructor(ctx) {
    this.ctx = ctx;
    this.apiKey = '';
    this.providerId = 'groq';
    this.mode = 'direct';
    this.model = '';
    this.adapter = createProviderAdapter(this.providerId);
    this.history = [];
    this.controller = null;
    this.busy = false;
    this.models = [];
    this._build();
    this._setAdapter();
  }

  _build() {
    this.root = document.createElement('div');
    this.root.className = 'optix-ai-overlay';
    this.root.hidden = true;
    this.root.innerHTML = `
      <section class="optix-ai-panel" role="dialog" aria-modal="true" aria-labelledby="optix-ai-title">
        <header><div><strong id="optix-ai-title">OPTIX AI TUTOR</strong><small>Optional · Bring your own provider key</small></div><button class="icon-btn" data-close aria-label="Close AI tutor">×</button></header>
        <div class="optix-ai-security"><b data-security-title>Direct BYOK security notice</b><p data-security-copy>Your key is kept in this page's memory only and is sent directly to the provider you select—not to an OPTIX LAB server. Page JavaScript, browser extensions or injected scripts may be able to inspect it. Provider prompts are subject to that provider's own terms and data policies. Use a restricted, revocable key. For sensitive use, run the optional localhost proxy.</p></div>
        <div class="optix-ai-setup">
          <label>Connection mode<select data-mode><option value="direct">Direct BYOK (advanced)</option><option value="local-proxy">Local proxy (recommended for sensitive keys)</option></select></label>
          <label>Provider<select data-provider><option value="groq">Groq</option><option value="openrouter">OpenRouter</option><option value="ollama">Ollama (local)</option><option value="lmstudio">LM Studio (local)</option></select></label>
          <label data-key-label>API key<input data-key type="password" autocomplete="off" spellcheck="false" placeholder="Paste your own API key" /></label>
          <div class="optix-ai-model-row"><label>Model ID<input data-model list="optix-ai-model-options" autocomplete="off" placeholder="Load models or enter an ID" /><datalist id="optix-ai-model-options"></datalist></label><button class="btn sm" data-test type="button">Test & load models</button></div>
          <div class="optix-ai-consent"><label><input type="checkbox" data-consent /> <span data-consent-copy>I understand the selected provider receives my prompt and key, and I accept direct browser BYOK exposure.</span></label><label><input type="checkbox" data-context checked /> Include current simulation values in tutor context</label></div>
          <div class="optix-ai-status" data-status role="status" aria-live="polite">Not connected. AI is optional; the optics lab works without it.</div>
        </div>
        <div class="optix-ai-messages" data-messages aria-live="polite"><p class="optix-ai-empty">Ask about the currently selected optics lab, an equation, or a simulation result.</p></div>
        <form class="optix-ai-compose" data-form><textarea data-question rows="2" maxlength="4000" placeholder="Ask an optics question…" aria-label="Your optics question"></textarea><div><button class="btn sm" data-disconnect type="button">Forget key</button><button class="btn sm" data-cancel type="button" disabled>Cancel</button><button class="btn primary sm" data-send type="submit" disabled>Ask OPTIX AI</button></div></form>
      </section>`;
    document.body.appendChild(this.root);
    this.providerInput = this.root.querySelector('[data-provider]');
    this.modeInput = this.root.querySelector('[data-mode]');
    this.keyLabel = this.root.querySelector('[data-key-label]');
    this.securityTitle = this.root.querySelector('[data-security-title]');
    this.securityCopy = this.root.querySelector('[data-security-copy]');
    this.consentCopy = this.root.querySelector('[data-consent-copy]');
    this.keyInput = this.root.querySelector('[data-key]');
    this.modelInput = this.root.querySelector('[data-model]');
    this.consentInput = this.root.querySelector('[data-consent]');
    this.contextInput = this.root.querySelector('[data-context]');
    this.status = this.root.querySelector('[data-status]');
    this.messages = this.root.querySelector('[data-messages]');
    this.question = this.root.querySelector('[data-question]');
    this.sendButton = this.root.querySelector('[data-send]');
    this.testButton = this.root.querySelector('[data-test]');
    this.cancelButton = this.root.querySelector('[data-cancel]');
    this.root.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.root.addEventListener('click', e => { if (e.target === this.root) this.close(); });
    this.providerInput.addEventListener('change', () => {
      this.providerId = this.providerInput.value;
      this.apiKey = ''; this.keyInput.value = '';
      this.models = []; this.modelInput.value = '';
      this.root.querySelector('#optix-ai-model-options').replaceChildren();
      this.consentInput.checked = false;
      this._setAdapter();
      this._status(`${PROVIDERS[this.providerId].label} selected. Review the connection notice and confirm before connecting.`, 'muted');
      this._sync();
    });
    this.modeInput.addEventListener('change', () => {
      this.mode = this.modeInput.value;
      this.apiKey = ''; this.keyInput.value = '';
      this.model = ''; this.modelInput.value = '';
      this.models = [];
      this.root.querySelector('#optix-ai-model-options').replaceChildren();
      this.consentInput.checked = false;
      this._setAdapter();
      this._status(this.mode === 'direct' ? 'Direct browser key mode selected; read the exposure warning.' : (PROVIDERS[this.providerId].local ? 'Local model selected. Start the Ollama or LM Studio service and the OPTIX loopback proxy.' : 'Local proxy mode selected; configure your own loopback proxy and provider key in the local process environment.'), 'muted');
      this._sync();
    });
    this.keyInput.addEventListener('input', () => { this.apiKey = this.keyInput.value; this._sync(); });
    this.modelInput.addEventListener('input', () => { this.model = this.modelInput.value.trim(); this._sync(); });
    this.consentInput.addEventListener('change', () => this._sync());
    this.testButton.addEventListener('click', () => this.testConnection());
    this.root.querySelector('[data-disconnect]').addEventListener('click', () => this.disconnect());
    this.cancelButton.addEventListener('click', () => this.cancel());
    this.root.querySelector('[data-form]').addEventListener('submit', e => { e.preventDefault(); this.ask(); });
    document.addEventListener('keydown', this._keydown = e => {
      if (this.root.hidden) return;
      if (e.key === 'Escape') { this.close(); return; }
      if (e.key === 'Tab') {
        const focusable = [...this.root.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter(item => !item.hidden);
        if (!focusable.length) { e.preventDefault(); return; }
        const first = focusable[0], last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  _setAdapter() {
    if (this.mode === 'direct' && PROVIDERS[this.providerId]?.local) {
      this.mode = 'local-proxy';
      this.modeInput.value = 'local-proxy';
    }
    this.adapter = this.mode === 'local-proxy'
      ? createLocalProxyAdapter(this.providerId)
      : createProviderAdapter(this.providerId);
    this.keyLabel.hidden = this.mode !== 'direct';
    this.securityTitle.textContent = this.mode === 'direct' ? 'Direct browser BYOK security notice' : 'User-run local proxy notice';
    this.securityCopy.textContent = buildProviderPrivacySummary({ provider: PROVIDERS[this.providerId].label, mode: this.mode });
    this.consentCopy.textContent = this.mode === 'direct'
      ? 'I understand the selected provider receives my prompt and key, and I accept direct browser BYOK exposure.'
      : 'I understand my local proxy forwards prompts/context to the selected provider, and I trust the local process configured on this device.';
  }

  toggle() { this.root.hidden ? this.open() : this.close(); }
  open() { this.previousFocus = document.activeElement; this.root.hidden = false; this.question.focus(); }
  close() { this.cancel(); this.root.hidden = true; this.previousFocus?.focus?.(); }

  _status(message, kind = 'muted') {
    this.status.textContent = message;
    this.status.dataset.kind = kind;
  }

  _sync() {
    const credentialReady = this.mode === 'local-proxy' || !!this.apiKey.trim();
    const valid = !this.busy && credentialReady && !!this.model.trim() && this.consentInput.checked;
    this.sendButton.disabled = !valid;
    this.testButton.disabled = this.busy || !credentialReady || !this.consentInput.checked;
    this.cancelButton.disabled = !this.busy;
    this.providerInput.disabled = this.busy;
    this.modeInput.disabled = this.busy;
    this.keyInput.disabled = this.busy || this.mode !== 'direct';
    this.modelInput.disabled = this.busy;
    this.contextInput.disabled = this.busy;
  }

  async testConnection() {
    if (!this.consentInput.checked) { this._status('Review and accept the selected connection-mode notice first.', 'warn'); return; }
    if (this.mode === 'direct' && !this.apiKey.trim()) { this._status('Enter your own API key.', 'warn'); return; }
    this.controller = new AbortController();
    this.busy = true; this._sync(); this._status(`Checking ${PROVIDERS[this.providerId].label} and requesting its model list…`, 'busy');
    const timeout = setTimeout(() => this.controller?.abort(new DOMException('Request timed out.', 'TimeoutError')), 20_000);
    try {
      const result = await this.adapter.testConnection({ ...(this.mode === 'direct' ? { apiKey: this.apiKey } : {}), signal: this.controller.signal });
      this.models = result.models;
      const datalist = this.root.querySelector('#optix-ai-model-options');
      datalist.replaceChildren(...this.models.map(model => { const option = document.createElement('option'); option.value = model.id; option.label = model.label; return option; }));
      this._status(`Connected. ${result.modelCount} model IDs returned by ${PROVIDERS[this.providerId].label}. Choose one or enter an ID manually.`, 'success');
    } catch (error) {
      this._status(error.name === 'AbortError' ? 'Connection test cancelled or timed out.' : redactSensitiveText(error.message, this.apiKey), 'warn');
    } finally {
      clearTimeout(timeout); this.controller = null; this.busy = false; this._sync();
    }
  }

  async ask() {
    if ((this.mode === 'direct' && !this.apiKey.trim()) || !this.model.trim() || !this.consentInput.checked || this.busy) return;
    const question = this.question.value.trim();
    if (!question) return;
    this.question.value = '';
    this._appendMessage('user', question);
    this.history.push({ role: 'user', content: question });
    const context = this.contextInput.checked;
    if (this.history.length > 30) this.history.splice(0, this.history.length - 30);
    const messages = buildTutorMessages(question, this.ctx.state.all, context, this.history.slice(-24, -1));
    const responseNode = this._appendMessage('assistant', '');
    this.controller = new AbortController(); this.busy = true; this._sync();
    this._status(`Asking ${PROVIDERS[this.providerId].label}…`, 'busy');
    const timeout = setTimeout(() => this.controller?.abort(new DOMException('Request timed out.', 'TimeoutError')), 90_000);
    let answer = '';
    try {
      answer = await this.adapter.chat({
        ...(this.mode === 'direct' ? { apiKey: this.apiKey } : {}), model: this.model, messages, signal: this.controller.signal,
        onDelta: delta => { responseNode.textContent += delta; this.messages.scrollTop = this.messages.scrollHeight; },
      });
      this.history.push({ role: 'assistant', content: answer });
      this._status('Response complete. Simulation values remain calculated by the local optics engine.', 'success');
    } catch (error) {
      const safeError = redactSensitiveText(error.message, this.apiKey);
      responseNode.textContent = error.name === 'AbortError' ? 'Request cancelled.' : safeError;
      this._status(error.name === 'AbortError' ? 'Request cancelled.' : safeError, 'warn');
    } finally {
      clearTimeout(timeout); this.controller = null; this.busy = false; this._sync();
    }
  }

  _appendMessage(role, content) {
    this.messages.querySelector('.optix-ai-empty')?.remove();
    const item = document.createElement('article'); item.className = `optix-ai-message ${role}`;
    const label = document.createElement('b'); label.textContent = role === 'user' ? 'YOU' : 'OPTIX AI';
    const body = document.createElement('p'); body.textContent = content;
    item.append(label, body); this.messages.appendChild(item);
    while (this.messages.querySelectorAll('.optix-ai-message').length > 60) this.messages.querySelector('.optix-ai-message')?.remove();
    this.messages.scrollTop = this.messages.scrollHeight;
    return body;
  }

  cancel() { if (this.controller) this.controller.abort(); }

  disconnect() {
    this.cancel();
    this.apiKey = ''; this.model = ''; this.models = []; this.history = [];
    this.keyInput.value = ''; this.modelInput.value = ''; this.consentInput.checked = false;
    this.root.querySelector('#optix-ai-model-options').replaceChildren();
    this.messages.replaceChildren(Object.assign(document.createElement('p'), { className: 'optix-ai-empty', textContent: 'Disconnected. Your key and conversation history were held in page memory only and have been cleared.' }));
    this._status(`Disconnected. ${this.mode === 'direct' ? 'The page-memory key' : 'The active conversation'} and chat history have been cleared. Local proxy environment keys remain under your local control.`, 'muted');
    this._sync();
  }

  dispose() { this.cancel(); document.removeEventListener('keydown', this._keydown); this.root.remove(); this.apiKey = ''; this.history = []; }
}
