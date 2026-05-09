const DURATION = 0.2;

export interface Explosion {
  cx: number;
  cy: number;
  radius: number;
  t: number;
}

export function createExplosion(cx: number, cy: number, radius: number): Explosion {
  return { cx, cy, radius, t: 0 };
}

export function updateExplosion(e: Explosion, dt: number): boolean {
  e.t += dt;
  return e.t >= DURATION;
}

export function currentExplosionRadius(e: Explosion): number {
  return e.radius * Math.min(1, e.t / DURATION);
}

export function drawExplosion(ctx: CanvasRenderingContext2D, e: Explosion): void {
  const u = Math.min(1, e.t / DURATION);
  const r = e.radius * u;

  ctx.fillStyle = '#ffc440';
  ctx.beginPath();
  ctx.arc(e.cx, e.cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(e.cx, e.cy, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
}
