import { paintDirtRect } from './terrain.ts';

const DURATION = 0.5;
const HALF_W = 12;
const HEIGHT = 220;

export interface DirtWall {
  cx: number;
  baseY: number;
  t: number;
  paintedY: number;
}

export function createDirtWall(cx: number, baseY: number): DirtWall {
  return { cx, baseY, t: 0, paintedY: baseY };
}

export function updateDirtWall(w: DirtWall, dt: number): boolean {
  w.t += dt;
  const u = Math.min(1, w.t / DURATION);
  const targetTop = w.baseY - HEIGHT * u;
  if (targetTop < w.paintedY) {
    paintDirtRect(w.cx - HALF_W, targetTop, w.cx + HALF_W, w.paintedY);
    w.paintedY = targetTop;
  }
  return w.t >= DURATION;
}
