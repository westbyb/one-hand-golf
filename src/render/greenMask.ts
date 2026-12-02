// Where a bake takes the green's relief shading (greenShade.ts): full on the putting surface, fading
// out across the fringe, none on sand or water. Drawn from the outlines, so its edge is as smooth
// as the green's own; the surface grid (one cell per yard) would leave stepped gaps along the edge.
import type { Hole, Vec2 } from '../core/types';
import * as P from './palette';

/** Shade weights over a pixel box of the bake: weight 0..255 in the red channel of RGBA data. */
export interface GreenMask {
  data: Uint8ClampedArray;
  x: number; // left pixel of the box in the bake
  y: number; // top pixel
  w: number; // pixels across
  h: number; // pixels down
}

let scratch: HTMLCanvasElement | undefined; // reused between bakes

function trace(ctx: CanvasRenderingContext2D, pts: readonly Vec2[]): void {
  ctx.beginPath();
  if (pts.length < 3) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/**
 * The mask for a bake W x H pixels whose top-left is world (x0, y0), with sx, sy yards per pixel.
 * Null when the green lies outside the bake.
 */
export function greenShadeMask(
  hole: Hole, W: number, H: number, x0: number, y0: number, sx: number, sy: number,
): GreenMask | null {
  const green = hole.shapes.green;
  if (green.length < 3) return null;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const p of green) {
    bx0 = Math.min(bx0, p.x);
    by0 = Math.min(by0, p.y);
    bx1 = Math.max(bx1, p.x);
    by1 = Math.max(by1, p.y);
  }
  const reach = P.FRINGE_YD / 2;
  const px0 = Math.max(0, Math.floor((bx0 - reach - x0) / sx) - 1);
  const py0 = Math.max(0, Math.floor((by0 - reach - y0) / sy) - 1);
  const px1 = Math.min(W, Math.ceil((bx1 + reach - x0) / sx) + 1);
  const py1 = Math.min(H, Math.ceil((by1 + reach - y0) / sy) + 1);
  if (px1 <= px0 || py1 <= py0) return null;

  const c = (scratch ??= document.createElement('canvas'));
  c.width = px1 - px0;
  c.height = py1 - py0;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.setTransform(1 / sx, 0, 0, 1 / sy, -x0 / sx - px0, -y0 / sy - py0);
  ctx.lineJoin = 'round';

  // Fringe: ever narrower, ever brighter strokes step the weight up from its outer edge to the green.
  trace(ctx, green);
  const n = P.GREEN_SHADE_FADE_STEPS;
  for (let i = n; i >= 1; i--) {
    const v = Math.round((255 * (n - i + 1)) / (n + 1));
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = (P.FRINGE_YD * i) / n;
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.fill();

  // Sand and water (with their banks) are drawn over the green: no green shading there.
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  for (const [polys, bank] of [[hole.shapes.bunkers, P.SAND_BANK_YD], [hole.shapes.water, P.WATER_BANK_YD]] as const) {
    ctx.lineWidth = bank;
    for (const poly of polys) {
      trace(ctx, poly);
      ctx.stroke();
      ctx.fill();
    }
  }
  return { data: ctx.getImageData(0, 0, c.width, c.height).data, x: px0, y: py0, w: c.width, h: c.height };
}
