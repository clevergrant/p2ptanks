import { bresenham } from './draw.ts';
import { need } from './util.ts';

const HULL_W = 38;
const HULL_H = 8;
const HULL_TOP_INSET = 4;
const TURRET_W = 16;
const TURRET_H = 7;
const TRACK_H = 4;
const BARREL_LEN = 26;

const SPRITE_W = HULL_W;
const SPRITE_H = TURRET_H + HULL_H + TRACK_H;
const SPRITE_PIVOT_DY = TURRET_H + HULL_H / 2;
const BOTTOM_OFFSET = TRACK_H + HULL_H / 2;

export const FUEL_MAX = 100;
const MAX_SLOPE_DEG = 60;
export const MAX_CLIMB_PX = Math.tan((MAX_SLOPE_DEG * Math.PI) / 180);

export interface Tank {
  cx: number;
  cy: number;
  vx: number;
  vy: number;
  grounded: boolean;
  tilt: number;
  aimDeg: number;
  power: number;
  fuel: number;
}

const tankSprite = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  const c = need(canvas.getContext('2d'), 'tank sprite 2d ctx');
  c.imageSmoothingEnabled = false;

  const hullTop = TURRET_H;
  const hullGrad = c.createLinearGradient(0, hullTop, 0, hullTop + HULL_H);
  hullGrad.addColorStop(0, '#7fd97f');
  hullGrad.addColorStop(0.5, '#3aa83a');
  hullGrad.addColorStop(1, '#1f6a1f');
  c.fillStyle = hullGrad;
  for (let dy = 0; dy < HULL_H; dy++) {
    const t = dy / (HULL_H - 1);
    const inset = Math.round((1 - t) * HULL_TOP_INSET);
    c.fillRect(inset, hullTop + dy, HULL_W - 2 * inset, 1);
  }

  const turretX = (HULL_W - TURRET_W) >> 1;
  const turretGrad = c.createLinearGradient(0, 0, 0, TURRET_H);
  turretGrad.addColorStop(0, '#a8e6a8');
  turretGrad.addColorStop(1, '#2d8a2d');
  c.fillStyle = turretGrad;
  c.fillRect(turretX + 1, 0, TURRET_W - 2, 1);
  c.fillRect(turretX, 1, TURRET_W, TURRET_H - 1);

  const trackTop = TURRET_H + HULL_H;
  c.fillStyle = '#141414';
  c.fillRect(0, trackTop, HULL_W, TRACK_H);
  c.fillStyle = '#2a2a2a';
  c.fillRect(0, trackTop, HULL_W, 1);
  c.fillStyle = '#4a4a4a';
  for (let i = 0; i < 5; i++) {
    const wx = 3 + i * 8;
    c.fillRect(wx, trackTop + 1, 3, 2);
  }

  return canvas;
})();

function contactHeights(
  cx: number,
  heightmap: Int32Array,
  fallback: number,
): { yLeft: number; yRight: number } {
  const tankCx = Math.round(cx);
  const halfHull = HULL_W >> 1;
  const len = heightmap.length;
  const leftIdx = Math.max(0, Math.min(len - 1, tankCx - halfHull));
  const rightIdx = Math.max(0, Math.min(len - 1, tankCx + halfHull - 1));
  return {
    yLeft: heightmap[leftIdx] ?? fallback,
    yRight: heightmap[rightIdx] ?? fallback,
  };
}

export function groundedCenterY(cx: number, heightmap: Int32Array, fallback: number): number {
  const idx = Math.max(0, Math.min(heightmap.length - 1, Math.round(cx)));
  const top = heightmap[idx] ?? fallback;
  return top - BOTTOM_OFFSET;
}

export function updateTankTilt(
  tank: Tank,
  heightmap: Int32Array,
  fallbackH: number,
): void {
  if (!tank.grounded) return;
  const groundCy = groundedCenterY(tank.cx, heightmap, fallbackH);
  if (tank.cy > groundCy + 0.5) return;
  const { yLeft, yRight } = contactHeights(tank.cx, heightmap, fallbackH);
  tank.tilt = Math.atan2(yRight - yLeft, HULL_W - 1);
}

export function canRollTo(
  fromCy: number,
  toCx: number,
  heightmap: Int32Array,
  fallbackH: number,
): boolean {
  const probeCy = groundedCenterY(toCx, heightmap, fallbackH);
  return fromCy - probeCy < MAX_CLIMB_PX;
}

export function isBuried(
  tank: Tank,
  heightmap: Int32Array,
  fallbackH: number,
): boolean {
  return tank.cy > groundedCenterY(tank.cx, heightmap, fallbackH) + 0.5;
}

interface TankFrame {
  pivotX: number;
  pivotY: number;
  barrelAngle: number;
  tipX: number;
  tipY: number;
}

function computeFrame(tank: Tank): TankFrame {
  const tilt = tank.tilt;
  const barrelAngle = (-tank.aimDeg * Math.PI) / 180;
  const pivotX = tank.cx + SPRITE_PIVOT_DY * Math.sin(tilt);
  const pivotY = tank.cy - SPRITE_PIVOT_DY * Math.cos(tilt);
  return {
    pivotX,
    pivotY,
    barrelAngle,
    tipX: pivotX + Math.cos(barrelAngle) * BARREL_LEN,
    tipY: pivotY + Math.sin(barrelAngle) * BARREL_LEN,
  };
}

export interface BarrelTip {
  x: number;
  y: number;
  angle: number;
}

export function getBarrelTip(tank: Tank): BarrelTip {
  const f = computeFrame(tank);
  return { x: f.tipX, y: f.tipY, angle: f.barrelAngle };
}

export function drawTank(ctx: CanvasRenderingContext2D, tank: Tank): void {
  const f = computeFrame(tank);
  bresenham(
    ctx,
    Math.round(f.pivotX),
    Math.round(f.pivotY),
    Math.round(f.tipX),
    Math.round(f.tipY),
    '#1f4a1f',
    3,
  );

  ctx.save();
  ctx.translate(Math.round(tank.cx), Math.round(tank.cy));
  ctx.rotate(tank.tilt);
  ctx.drawImage(tankSprite, -SPRITE_W / 2, -SPRITE_PIVOT_DY);
  ctx.restore();
}

let ghostBuf: HTMLCanvasElement | null = null;
let ghostCtx: CanvasRenderingContext2D | null = null;

export function drawTankGhost(
  ctx: CanvasRenderingContext2D,
  tank: Tank,
  terrainCanvas: HTMLCanvasElement,
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (!ghostBuf || ghostBuf.width !== w || ghostBuf.height !== h) {
    ghostBuf = document.createElement('canvas');
    ghostBuf.width = w;
    ghostBuf.height = h;
    ghostCtx = need(ghostBuf.getContext('2d'), 'ghost ctx');
    ghostCtx.imageSmoothingEnabled = false;
  }
  const g = ghostCtx!;
  g.clearRect(0, 0, w, h);
  drawTank(g, tank);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(terrainCanvas, 0, 0);
  g.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.drawImage(ghostBuf, 0, 0);
  ctx.restore();
}
