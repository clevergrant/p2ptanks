import { paintDitheredDirt } from './terrain.ts';

const DURATION = 0.4;

export interface DirtMound {
  cx: number;
  cy: number;
  maxRadius: number;
  t: number;
  paintedRadius: number;
}

export function createDirtMound(cx: number, cy: number, maxRadius: number): DirtMound {
  return { cx, cy, maxRadius, t: 0, paintedRadius: 0 };
}

export function updateDirtMound(d: DirtMound, dt: number): boolean {
  d.t += dt;
  const u = Math.min(1, d.t / DURATION);
  const newRadius = d.maxRadius * u;
  if (newRadius > d.paintedRadius) {
    paintDitheredDirt(d.cx, d.cy, d.paintedRadius, newRadius, d.maxRadius);
    d.paintedRadius = newRadius;
  }
  return d.t >= DURATION;
}
