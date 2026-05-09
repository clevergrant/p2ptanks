const DURATION = 1.5;
const SPEED = 220;

export interface Roller {
  x: number;
  y: number;
  dir: number;
  t: number;
  vy: number;
}

export function createRoller(x: number, y: number, dir: number): Roller {
  return { x, y, dir: dir >= 0 ? 1 : -1, t: 0, vy: 0 };
}

export function updateRoller(
  r: Roller,
  dt: number,
  gravity: number,
  heightmap: Int32Array,
  innerW: number,
): boolean {
  r.t += dt;
  r.x += r.dir * SPEED * dt;
  if (r.x < 0 || r.x >= innerW) return true;
  const idx = Math.max(0, Math.min(innerW - 1, Math.round(r.x)));
  const top = heightmap[idx] ?? r.y;
  const target = top - 2;
  if (r.y < target) {
    r.vy += gravity * dt;
    r.y += r.vy * dt;
    if (r.y > target) {
      r.y = target;
      r.vy = 0;
    }
  } else {
    r.y = target;
    r.vy = 0;
  }
  return r.t >= DURATION;
}

export function drawRoller(ctx: CanvasRenderingContext2D, r: Roller): void {
  const cx = Math.round(r.x);
  const cy = Math.round(r.y) - 3;
  ctx.fillStyle = '#3a2818';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a28';
  ctx.beginPath();
  ctx.arc(cx - 1, cy - 1, 1.5, 0, Math.PI * 2);
  ctx.fill();
}
