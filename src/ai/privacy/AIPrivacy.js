// Credential redaction for UI-visible errors. Never persist or log provider secrets.
export function redactSensitiveText(value, secret = '') {
  let safe = String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  if (typeof secret === 'string' && secret.length >= 4) safe = safe.split(secret).join('[redacted]');
  safe = safe.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');
  safe = safe.replace(/([?&](?:api[_-]?key|token|secret)=)[^&\s]+/gi, '$1[redacted]');
  return safe.slice(0, 1000);
}

export function buildProviderPrivacySummary({ provider, mode }) {
  const name = String(provider || 'selected provider').slice(0, 80);
  if (mode === 'local-proxy' && /Ollama|LM Studio/i.test(name)) {
    return `Your prompt and optional local simulation context pass through your own loopback proxy to the ${name} service on this device. No OPTIX-hosted service receives the request. Keep the local model service bound to loopback and do not expose its port on a public network.`;
  }
  if (mode === 'local-proxy') {
    return `Your prompt and optional local simulation context pass through your own loopback proxy before reaching ${name}. The proxy reads its user-configured key from the local process environment; OPTIX LAB does not receive it. The provider receives your request and applies its own data policy.`;
  }
  return `Your prompt, selected context and user-entered key are sent by this browser directly to ${name}. The page can access the in-memory key; browser extensions or injected scripts may inspect it. OPTIX LAB does not receive the key. Review the provider's data policy.`;
}
