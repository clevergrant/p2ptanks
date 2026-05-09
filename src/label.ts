const DURATION = 2.5;
const FADE_AT = 0.6;

export interface Label {
  x: number;
  y: number;
  text: string;
  t: number;
}

export function createLabel(x: number, y: number, text: string): Label {
  return { x, y, text, t: 0 };
}

export function updateLabel(l: Label, dt: number): boolean {
  l.t += dt;
  return l.t >= DURATION;
}

export function drawLabel(ctx: CanvasRenderingContext2D, l: Label): void {
  const u = l.t / DURATION;
  const alpha = u < FADE_AT ? 1 : Math.max(0, 1 - (u - FADE_AT) / (1 - FADE_AT));

  ctx.font = '24px Ubuntu, monospace';
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'center';

  const x = Math.round(l.x);
  const y = Math.round(l.y) - 6;

  ctx.fillStyle = `rgba(0, 0, 0, ${0.85 * alpha})`;
  ctx.fillText(l.text, x + 1, y + 1);

  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.fillText(l.text, x, y);
}
