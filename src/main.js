// OPTIX LAB — entry point
import { OptixApp } from './app.js';

const app = new OptixApp();
window.__optix = app; // handy for debugging / QA
app.start().catch(err => {
  console.error('[OPTIX] fatal start error', err);
  document.body.classList.add('ready');
  const fb = document.getElementById('webgl-fallback');
  if (fb) { fb.hidden = false; document.getElementById('webgl-fallback-msg').textContent = `Startup error: ${err.message}`; }
});


// Progressive app-shell caching. Vendored Three.js is same-origin and can be cached with first-party modules.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  const workerUrl = new URL('../sw.js', import.meta.url);
  const scopeUrl = new URL('../', import.meta.url);
  navigator.serviceWorker.register(workerUrl, { scope: scopeUrl.pathname })
    .catch(error => console.warn('[OPTIX] Offline app-shell registration unavailable:', error.message));
}
