import { derive, fmtDist, fmtN } from '../content/sections.js';

/** Build a small, explicit context snapshot. Never include notes, chats, API keys or user identifiers. */
export function buildOpticsContext(state) {
  const derived = derive(state);
  return {
    activeLab: typeof state.section === 'string' ? state.section : 'overview',
    simulation: {
      focalLengthMm: state.focalLength,
      aperture: fmtN(state.fNumber),
      focusDistance: fmtDist(state.focusDistance),
      sensorFormat: state.sensorFormat,
      shutterSeconds: state.shutter,
      iso: state.iso,
    },
    calculated: {
      circleOfConfusionMm: derived.c,
      nearLimitMm: Number.isFinite(derived.dof.near) ? derived.dof.near : null,
      farLimitMm: Number.isFinite(derived.dof.far) ? derived.dof.far : null,
      hyperfocalMm: Number.isFinite(derived.dof.hyperfocal) ? derived.dof.hyperfocal : null,
      diagonalFieldOfViewDeg: derived.fov.d * 180 / Math.PI,
    },
    modelLimitations: 'Use OPTIX LAB educational, paraxial and illustrative model assumptions. Do not describe its zoom model as a real manufacturer prescription.',
  };
}

export function buildTutorMessages(question, state, includeContext = true, history = []) {
  const safeQuestion = String(question ?? '').trim().slice(0, 4000);
  if (!safeQuestion) throw new TypeError('Type a question first.');
  const system = 'You are OPTIX AI, an optics learning tutor. Explain clearly, use SI/optical units explicitly, distinguish general physics from the supplied simulation values, and never invent a glass prescription or claim this educational model is a professional design solver. The application physics is calculated deterministically; you explain it, never replace it.';
  const context = includeContext ? `\n\nCurrent OPTIX LAB state (computed locally):\n${JSON.stringify(buildOpticsContext(state), null, 2)}` : '';
  const prior = history.slice(-8).map(message => ({ role: message.role, content: String(message.content).slice(0, 4000) }));
  return [{ role: 'system', content: system + context }, ...prior, { role: 'user', content: safeQuestion }];
}
