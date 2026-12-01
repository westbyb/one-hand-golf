// The skyline of the player view (DESIGN 8.2): far hills and a line of woods standing on the
// horizon behind the hole, so the land has height all the way out. They sit infinitely far away:
// they turn with the aim and never come closer. One skyline per course, seeded.
import type { Camera } from './camera';
import { hash2 } from './noise';
import * as P from './palette';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

/** Smooth noise in [0, 1) around the compass: cells lattice points to the full turn, wrapping. */
function ring(seed: number, layer: number, turn: number, cells: number): number {
  const f = turn * cells;
  const i = Math.floor(f);
  const t = f - i;
  const u = t * t * (3 - 2 * t);
  const a = hash2(seed, i % cells, layer);
  const b = hash2(seed, (i + 1) % cells, layer);
  return a + (b - a) * u;
}

/**
 * Draw the skyline layers, far to near, standing on the horizon row. Call after the sky and before
 * the ground (CSS px transform). seed picks the course's skyline.
 */
export function drawHorizon(ctx: Ctx, cam: Camera, seed: number): void {
  const hy = cam.horizonY;
  if (hy <= 0) return;
  const w = cam.w;
  const step = P.SKYLINE_STEP_PX;
  for (let l = 0; l < P.SKYLINE.length; l++) {
    const s = P.SKYLINE[l];
    const tall = s.height * cam.h;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(0, hy + 1);
    for (let x = 0; x < w + step; x += step) {
      let turn = cam.bearingAt(Math.min(x, w)) / TAU;
      turn -= Math.floor(turn);
      const n = ring(seed, l * 2, turn, s.cells) * (1 - s.detail) + ring(seed, l * 2 + 1, turn, s.cells * P.SKYLINE_DETAIL_MUL) * s.detail;
      ctx.lineTo(Math.min(x, w), hy - tall * (s.base + (1 - s.base) * n));
    }
    ctx.lineTo(w, hy + 1);
    ctx.closePath();
    ctx.fill();
  }
}
