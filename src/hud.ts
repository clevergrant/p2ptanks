import type { Tank } from './tank.ts';

export function drawHud(ctx: CanvasRenderingContext2D, tank: Tank): void {
  ctx.font = '16px Ubuntu, monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(8, 8, 220, 72);

  ctx.fillStyle = '#fff';
  ctx.fillText(`ANGLE: ${Math.round(tank.aimDeg)}°`, 16, 14);
  ctx.fillText(`POWER: ${Math.round(tank.power)}`, 16, 34);
  ctx.fillText(`FUEL:  ${Math.round(tank.fuel)}`, 16, 54);
}
