// OPTIX LAB — StabilizationModel.js
// Simplified optical image stabilisation (OIS).
//   Hand shake: deterministic sum of sinusoids (pitch & yaw), amplitude in degrees, dominant frequency in Hz.
//   Image displacement on the sensor for a camera rotation θ:  Δ = f · tan θ   (mm)
//   OIS: gyro measures angular rate → integrated angle estimate (first-order low-pass = sensor/actuator bandwidth)
//        element shift s = Δ_est / S, where S = decentering sensitivity (image mm per element mm), clamped to ±maxShift.
//        Residual image motion = Δ_true − S·s. A phase-lead term (gyro rate × loop time constant) offsets most of the lag.
// APPROXIMATIONS: small angles, rigid-body rotation about the entrance pupil, ideal linear actuator with first-order lag,
// no gyro drift/noise, no translation (shift) shake. Real systems use PID loops and Kalman filtering.

const D2R = Math.PI / 180;

/**
 * Deterministic hand-shake angles at time t.
 * @param {number} t seconds
 * @param {{amplitudeDeg:number, frequency:number}} p peak amplitude (degrees), dominant frequency (Hz)
 * @returns {{pitch:number, yaw:number}} radians
 */
export function simulateShake(t, { amplitudeDeg = 0.25, frequency = 4 } = {}) {
  const A = amplitudeDeg * D2R, w = 2 * Math.PI * frequency;
  return {
    pitch: A * (0.62 * Math.sin(w * t) + 0.25 * Math.sin(2.31 * w * t + 1.1) + 0.13 * Math.sin(0.37 * w * t + 0.4)),
    yaw: A * (0.55 * Math.sin(0.83 * w * t + 2.0) + 0.3 * Math.sin(1.93 * w * t + 0.3) + 0.15 * Math.sin(0.29 * w * t + 2.7)),
  };
}

/** Image shift on the sensor (mm) for focal length f (mm) and rotation angle (rad). */
export function imageShift(f, angle) { return f * Math.tan(angle); }

/** Approximate stops of stabilisation from RMS blur ratio (blur halves per stop of shutter-time). */
export function stabilizationStops(rmsOff, rmsOn) { return rmsOn > 1e-9 ? Math.max(0, Math.log2(rmsOff / rmsOn)) : 6; }

export class OISController {
  /**
   * @param {{sensitivity?:number, bandwidthHz?:number, maxShiftMm?:number}} p
   *   sensitivity S (image mm per element mm, default 1.2), loop bandwidth (Hz), mechanical stroke limit (mm)
   */
  constructor({ sensitivity = 1.2, bandwidthHz = 12, maxShiftMm = 0.6, lead = 0.9 } = {}) {
    this.lead = lead; // 0 = pure lag, 1 = full first-order lead compensation
    this.S = sensitivity; this.bw = bandwidthHz; this.max = maxShiftMm;
    this.reset();
  }
  reset() { this.true = { pitch: 0, yaw: 0 }; this.est = { pitch: 0, yaw: 0 }; this.shift = { x: 0, y: 0 }; }

  /**
   * Advance the controller.
   * @param {number} dt seconds
   * @param {{pitch:number, yaw:number}} rates angular rates from the gyro (rad/s)
   * @param {number} f focal length (mm)
   * @param {{pitch:number, yaw:number}} [trueAngles] actual angles if known (else integrated from rates)
   * @returns {{elementShift:{x:number,y:number}, residual:{x:number,y:number}, uncorrected:{x:number,y:number}}} mm
   */
  step(dt, rates, f, trueAngles) {
    if (trueAngles) this.true = { ...trueAngles };
    else { this.true.pitch += rates.pitch * dt; this.true.yaw += rates.yaw * dt; }
    // first-order lag: estimate follows the true angle with time constant 1/(2π·bw)
    const k = 1 - Math.exp(-2 * Math.PI * this.bw * dt);
    this.est.pitch += (this.true.pitch - this.est.pitch) * k;
    this.est.yaw += (this.true.yaw - this.est.yaw) * k;
    // phase-lead: the gyro rate is available without lag, so predict ahead by the loop time constant
    const tau = 1 / (2 * Math.PI * this.bw);
    const py = this.est.yaw + rates.yaw * tau * this.lead, pp = this.est.pitch + rates.pitch * tau * this.lead;
    const clamp = v => Math.max(-this.max, Math.min(this.max, v));
    this.shift = { x: clamp(imageShift(f, py) / this.S), y: clamp(imageShift(f, pp) / this.S) };
    const ux = imageShift(f, this.true.yaw), uy = imageShift(f, this.true.pitch);
    return { elementShift: { ...this.shift }, residual: { x: ux - this.S * this.shift.x, y: uy - this.S * this.shift.y }, uncorrected: { x: ux, y: uy } };
  }
}
