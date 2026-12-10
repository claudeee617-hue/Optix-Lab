// Provider-neutral Server-Sent Events parser for OpenAI-compatible chat streams.
export async function consumeSSE(stream, { onDelta = () => {}, signal } = {}) {
  if (!stream?.getReader) throw new TypeError('Streaming response body is unavailable.');
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '', text = '', done = false;
  const dispatch = line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':') || !trimmed.startsWith('data:')) return false;
    const payload = trimmed.slice(5).trimStart();
    if (payload === '[DONE]') { done = true; return true; }
    let event;
    try { event = JSON.parse(payload); }
    catch { throw new SyntaxError('The AI provider returned malformed stream data.'); }
    if (event?.error) throw new Error(event.error.message || 'The AI provider reported a stream error.');
    const delta = event?.choices?.[0]?.delta?.content;
    if (typeof delta === 'string' && delta) { text += delta; onDelta(delta); }
    else if (Array.isArray(delta)) {
      for (const part of delta) if (typeof part?.text === 'string') { text += part.text; onDelta(part.text); }
    }
    return false;
  };
  try {
    while (!done) {
      if (signal?.aborted) throw new DOMException('The request was cancelled.', 'AbortError');
      const { value, done: streamDone } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !streamDone });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) if (dispatch(line)) break;
      if (streamDone) {
        if (buffer.trim()) dispatch(buffer);
        break;
      }
    }
    return text;
  } finally {
    if (!done && signal?.aborted) await reader.cancel().catch(() => {});
    reader.releaseLock?.();
  }
}
