export interface FallingDirt {
  x: number;
  y: number;
  color: string;
}

export type FallStatus = 'falling' | 'land' | 'oob';

export function createFallingDirt(
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
): FallingDirt {
  return { x, y, color: `rgb(${r},${g},${b})` };
}

export function updateFallingDirt(
  d: FallingDirt,
  dt: number,
  fallSpeed: number,
  heightmap: Int32Array,
): FallStatus {
  d.y += fallSpeed * dt;
  const top = heightmap[Math.round(d.x)];
  if (top === undefined) return 'oob';
  if (Math.floor(d.y) >= top) return 'land';
  return 'falling';
}

export function drawFallingDirt(ctx: CanvasRenderingContext2D, d: FallingDirt): void {
  ctx.fillStyle = d.color;
  ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 1);
}
