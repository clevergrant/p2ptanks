import { need } from './util.ts';

let cached: HTMLCanvasElement | null = null;

function build(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = need(canvas.getContext('2d', { alpha: false }), 'sky ctx');

  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#1a1f4a');
  sky.addColorStop(0.45, '#5b6db8');
  sky.addColorStop(0.85, '#e8a96a');
  sky.addColorStop(1.0, '#f4cf8e');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  const haze = c.createLinearGradient(0, h * 0.55, 0, h * 0.78);
  haze.addColorStop(0, 'rgba(232, 169, 106, 0)');
  haze.addColorStop(1, 'rgba(232, 169, 106, 0.45)');
  c.fillStyle = haze;
  c.fillRect(0, 0, w, h);

  return canvas;
}

export function drawSky(ctx: CanvasRenderingContext2D): void {
  const { width: w, height: h } = ctx.canvas;
  if (!cached || cached.width !== w || cached.height !== h) {
    cached = build(w, h);
  }
  ctx.drawImage(cached, 0, 0);
}
