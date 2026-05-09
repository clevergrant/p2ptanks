let amp = 0;
let decayPerSec = 0;

export function triggerShake(initialAmp: number, durationSec: number): void {
  amp = Math.max(amp, initialAmp);
  decayPerSec = initialAmp / Math.max(0.0001, durationSec);
}

export function updateShake(dt: number): void {
  amp = Math.max(0, amp - decayPerSec * dt);
}

export function shakeOffset(): { x: number; y: number } {
  if (amp <= 0) return { x: 0, y: 0 };
  return {
    x: (Math.random() * 2 - 1) * amp,
    y: (Math.random() * 2 - 1) * amp,
  };
}
