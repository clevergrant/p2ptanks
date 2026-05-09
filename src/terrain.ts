import { need } from './util.ts';

const TERRAIN_TOP_RATIO = 0.55;

let surfaceCanvas: HTMLCanvasElement;
let surfaceCtx: CanvasRenderingContext2D;
let heightmap: Int32Array;
let widthInternal = 0;
let heightInternal = 0;

export interface FloatingPixel {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
}

export function initTerrain(w: number, h: number, baseYRatio: number): Int32Array {
  widthInternal = w;
  heightInternal = h;
  surfaceCanvas = document.createElement('canvas');
  surfaceCanvas.width = w;
  surfaceCanvas.height = h;
  surfaceCtx = need(surfaceCanvas.getContext('2d'), 'terrain ctx');

  heightmap = new Int32Array(w);
  const baseY = h * baseYRatio;
  for (let x = 0; x < w; x++) {
    heightmap[x] = Math.round(
      baseY + Math.sin(x * 0.0083) * 48 + Math.sin(x * 0.021 + 1.3) * 24,
    );
  }

  const grad = surfaceCtx.createLinearGradient(0, h * TERRAIN_TOP_RATIO, 0, h);
  grad.addColorStop(0.0, '#7a5028');
  grad.addColorStop(0.4, '#4d2f15');
  grad.addColorStop(1.0, '#1f1208');
  surfaceCtx.fillStyle = grad;

  for (let x = 0; x < w; x++) {
    const top = heightmap[x] ?? h;
    surfaceCtx.fillRect(x, top, 1, h - top);
  }

  return heightmap;
}

export function damageTerrain(cx: number, cy: number, radius: number): void {
  const xMin = Math.max(0, Math.floor(cx - radius));
  const xMax = Math.min(widthInternal - 1, Math.ceil(cx + radius));
  const yMin = Math.max(0, Math.floor(cy - radius));
  const yMax = Math.min(heightInternal - 1, Math.ceil(cy + radius));
  const dw = xMax - xMin + 1;
  const dh = yMax - yMin + 1;
  if (dw <= 0 || dh <= 0) return;

  const imgData = surfaceCtx.getImageData(xMin, yMin, dw, dh);
  const data = imgData.data;
  const r2 = radius * radius;
  for (let py = 0; py < dh; py++) {
    const wy = yMin + py;
    for (let px = 0; px < dw; px++) {
      const wx = xMin + px;
      const dx = wx - cx;
      const dy = wy - cy;
      if (dx * dx + dy * dy > r2) continue;
      const idx = (py * dw + px) * 4;
      data[idx + 3] = 0;
    }
  }
  surfaceCtx.putImageData(imgData, xMin, yMin);

  rebuildHeightmap(xMin, xMax);
}

function rebuildHeightmap(xMin: number, xMax: number): void {
  const w = xMax - xMin + 1;
  if (w <= 0) return;
  const imgData = surfaceCtx.getImageData(xMin, 0, w, heightInternal);
  const data = imgData.data;
  for (let cx = 0; cx < w; cx++) {
    let topY = heightInternal;
    for (let y = 0; y < heightInternal; y++) {
      const idx = (y * w + cx) * 4;
      const a = data[idx + 3];
      if (a !== undefined && a > 0) {
        topY = y;
        break;
      }
    }
    heightmap[xMin + cx] = topY;
  }
}

export function extractFloatingPixels(): FloatingPixel[] {
  const w = widthInternal;
  const h = heightInternal;
  const imgData = surfaceCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const out: FloatingPixel[] = [];

  for (let x = 0; x < w; x++) {
    let anchorTop = h;
    for (let y = h - 1; y >= 0; y--) {
      const a = data[(y * w + x) * 4 + 3];
      if (a !== undefined && a > 0) {
        anchorTop = y;
      } else {
        break;
      }
    }

    for (let y = anchorTop - 1; y >= 0; y--) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a !== undefined && a > 0) {
        out.push({
          x,
          y,
          r: data[idx] ?? 0,
          g: data[idx + 1] ?? 0,
          b: data[idx + 2] ?? 0,
        });
        data[idx + 3] = 0;
      }
    }

    heightmap[x] = anchorTop;
  }

  surfaceCtx.putImageData(imgData, 0, 0);
  return out;
}

function dirtColorAt(y: number): [number, number, number] {
  const startY = heightInternal * TERRAIN_TOP_RATIO;
  const range = Math.max(1, heightInternal - startY);
  const u = Math.max(0, Math.min(1, (y - startY) / range));
  if (u < 0.4) {
    const t = u / 0.4;
    return [
      Math.round(0x7a + (0x4d - 0x7a) * t),
      Math.round(0x50 + (0x2f - 0x50) * t),
      Math.round(0x28 + (0x15 - 0x28) * t),
    ];
  }
  const t = (u - 0.4) / 0.6;
  return [
    Math.round(0x4d + (0x1f - 0x4d) * t),
    Math.round(0x2f + (0x12 - 0x2f) * t),
    Math.round(0x15 + (0x08 - 0x15) * t),
  ];
}

function hash2D(x: number, y: number): number {
  const h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  const m = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((m ^ (m >>> 16)) >>> 0) / 4294967296;
}

export function paintDitheredDirt(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  maxRadius: number,
): void {
  const xMin = Math.max(0, Math.floor(cx - outerRadius));
  const xMax = Math.min(widthInternal - 1, Math.ceil(cx + outerRadius));
  const yMin = Math.max(0, Math.floor(cy - outerRadius));
  const yMax = Math.min(heightInternal - 1, Math.ceil(cy + outerRadius));
  const dw = xMax - xMin + 1;
  const dh = yMax - yMin + 1;
  if (dw <= 0 || dh <= 0) return;

  const imgData = surfaceCtx.getImageData(xMin, yMin, dw, dh);
  const data = imgData.data;
  const r2Outer = outerRadius * outerRadius;
  const r2Inner = innerRadius * innerRadius;
  const invMax = 1 / maxRadius;
  for (let py = 0; py < dh; py++) {
    const wy = yMin + py;
    for (let px = 0; px < dw; px++) {
      const wx = xMin + px;
      const dx = wx - cx;
      const dy = wy - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2Outer || d2 <= r2Inner) continue;
      const idx = (py * dw + px) * 4;
      if ((data[idx + 3] ?? 0) > 0) continue;
      const u = Math.sqrt(d2) * invMax;
      const density = Math.max(0, Math.min(1, 2 - 2 * u));
      if (hash2D(wx, wy) >= density) continue;
      const [r, g, b] = dirtColorAt(wy);
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  surfaceCtx.putImageData(imgData, xMin, yMin);
  rebuildHeightmap(xMin, xMax);
}

export function paintDirtRect(
  xLo: number,
  yLo: number,
  xHi: number,
  yHi: number,
): void {
  const xMin = Math.max(0, Math.floor(xLo));
  const xMax = Math.min(widthInternal - 1, Math.ceil(xHi));
  const yMin = Math.max(0, Math.floor(yLo));
  const yMax = Math.min(heightInternal - 1, Math.ceil(yHi));
  const dw = xMax - xMin + 1;
  const dh = yMax - yMin + 1;
  if (dw <= 0 || dh <= 0) return;

  const imgData = surfaceCtx.getImageData(xMin, yMin, dw, dh);
  const data = imgData.data;
  for (let py = 0; py < dh; py++) {
    const wy = yMin + py;
    const [r, g, b] = dirtColorAt(wy);
    for (let px = 0; px < dw; px++) {
      const idx = (py * dw + px) * 4;
      if ((data[idx + 3] ?? 0) > 0) continue;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  surfaceCtx.putImageData(imgData, xMin, yMin);
  rebuildHeightmap(xMin, xMax);
}

export function paintPixel(x: number, y: number, color: string): void {
  if (x < 0 || x >= widthInternal || y < 0 || y >= heightInternal) return;
  surfaceCtx.fillStyle = color;
  surfaceCtx.fillRect(x, y, 1, 1);
  const cur = heightmap[x];
  if (cur !== undefined && y < cur) heightmap[x] = y;
}

export function recolorRegion(
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  surfaceCtx.save();
  surfaceCtx.globalCompositeOperation = 'source-atop';
  surfaceCtx.fillStyle = color;
  surfaceCtx.beginPath();
  surfaceCtx.arc(cx, cy, radius, 0, Math.PI * 2);
  surfaceCtx.fill();
  surfaceCtx.restore();
}

export function drawTerrain(ctx: CanvasRenderingContext2D): void {
  ctx.drawImage(surfaceCanvas, 0, 0);
}

export function getTerrainCanvas(): HTMLCanvasElement {
  return surfaceCanvas;
}
