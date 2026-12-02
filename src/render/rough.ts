// Cuts of rough in the ground bake (DESIGN 8.1). The rough is drawn as grass of three lengths
// rather than one flat colour: a first cut, ordinary rough and deep rough, each a little taller,
// tuftier and differently coloured. The lengths are treated as a height field (cut height plus
// seeded tufts) and lit from the sun: faces toward it brighten, faces away darken, and taller
// grass throws a soft shadow onto the shorter cut in its lee, so the cuts read as depth from above.
import type { Hole } from '../core/types';
import { roughDepthAt } from '../gen/rough';
import { holeSeed, NoiseLattice } from './noise';
import * as P from './palette';

type Rgb = readonly [number, number, number];

const hex = (c: string): Rgb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const FIRST = hex(P.ROUGH_FIRST_CUT);
const MID = hex(P.ROUGH);
const DEEP = hex(P.ROUGH_DEEP);
const TIP = hex(P.ROUGH_DEEP_TIP);

const SUN_LEN = Math.hypot(P.SUN_SHADOW_DIR.x, P.SUN_SHADOW_DIR.y);
const SUN_X = P.SUN_SHADOW_DIR.x / SUN_LEN; // unit direction shadows fall
const SUN_Y = P.SUN_SHADOW_DIR.y / SUN_LEN;

function smoothstep(a: number, b: number, x: number): number {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/** A step of `yd` yards along the sun's line in whole pixels, never (0, 0). */
function sunStep(yd: number, sx: number, sy: number, sunX: number, sunY: number): [number, number] {
  let dx = Math.round((sunX * yd) / sx);
  let dy = Math.round((sunY * yd) / sy);
  if (dx === 0 && dy === 0) {
    if (Math.abs(sunX) >= Math.abs(sunY)) dx = Math.sign(sunX) || 1;
    else dy = Math.sign(sunY);
  }
  return [dx, dy];
}

/**
 * The rough over the world rect (x0, y0, w, h) as W x H opaque RGBA pixels, or null on a hole
 * without cuts. Shadows fall along (sunX, sunY), a unit vector. Seeded and anchored to the world,
 * so the same hole always bakes the same.
 */
export function roughPixels(
  hole: Hole, seed: number, x0: number, y0: number, w: number, h: number, W: number, H: number,
  sunX = SUN_X, sunY = SUN_Y,
): Uint8ClampedArray | null {
  const ro = hole.rough;
  if (!ro) return null;
  const sx = w / W;
  const sy = h / H;
  const n = W * H;
  const height = new Float32Array(n); // shade units: cut height plus tufts
  const toMid = new Uint8Array(n); // 0 first cut .. 255 rough
  const toDeep = new Uint8Array(n); // 0 rough .. 255 deep rough
  const tip = new Uint8Array(n); // how far a deep tuft stands above its cut, 0..255
  // Two lattices turned to different angles, so tufts and clumps never line up in rows.
  const fine = new NoiseLattice(seed + 11, x0, y0, w, h, P.ROUGH_TUFT_FINE_YD, 0.5);
  const clump = new NoiseLattice(seed + 12, x0, y0, w, h, P.ROUGH_TUFT_CLUMP_YD, 1.2);
  const clump2 = new NoiseLattice(seed + 13, x0, y0, w, h, P.ROUGH_TUFT_CLUMP_YD * 0.45, 2.1);
  const [h0, h1, h2] = P.ROUGH_HEIGHTS;
  const [a0, a1, a2] = P.ROUGH_TUFT;
  const [m1, m2] = P.ROUGH_TUFT_CLUMP_MIX;

  for (let py = 0; py < H; py++) {
    const wy = y0 + (py + 0.5) * sy;
    for (let px = 0; px < W; px++) {
      const wx = x0 + (px + 0.5) * sx;
      const depth = roughDepthAt(hole, wx, wy);
      if (depth <= 0) continue; // mown grass: drawn over later
      const i = py * W + px;
      const c = clump.sample(wx, wy) * 0.7 + clump2.sample(wx, wy) * 0.45;
      const t1 = smoothstep(ro.firstCutYd - P.ROUGH_CUT_EDGE_YD, ro.firstCutYd + P.ROUGH_CUT_EDGE_YD, depth);
      const t2 = smoothstep(ro.deepYd - P.ROUGH_DEEP_EDGE_YD, ro.deepYd + P.ROUGH_DEEP_EDGE_YD, depth + c * P.ROUGH_DEEP_RAG_YD);
      const mix = m1 + (m2 - m1) * t2;
      const tuft = fine.sample(wx, wy) * (1 - mix) + c * mix;
      height[i] = h0 + (h1 - h0) * t1 + (h2 - h1) * t2 + (a0 + (a1 - a0) * t1 + (a2 - a1) * t2) * tuft;
      toMid[i] = t1 * 255;
      toDeep[i] = t2 * 255;
      tip[i] = tuft > 0 ? Math.min(1, tuft * 1.6) * t2 * 255 : 0;
    }
  }

  const out = new Uint8ClampedArray(n * 4);
  const [lx, ly] = sunStep(P.ROUGH_RELIEF_YD, sx, sy, sunX, sunY);
  const [fx, fy] = sunStep(P.ROUGH_SHADOW_YD, sx, sy, sunX, sunY);
  const [nx, ny] = sunStep(P.ROUGH_SHADOW_YD / 2, sx, sy, sunX, sunY);
  const at = (px: number, py: number): number =>
    height[Math.min(H - 1, Math.max(0, py)) * W + Math.min(W - 1, Math.max(0, px))];
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const here = height[i];
      // A face that rises away from the sun looks into the light.
      const lit = (at(px + lx, py + ly) - at(px - lx, py - ly)) * P.ROUGH_RELIEF;
      let mul = 1 + Math.min(P.ROUGH_RELIEF_MAX, Math.max(-P.ROUGH_RELIEF_MAX, lit));
      // Taller grass toward the sun shades this spot.
      const over = Math.max(at(px - fx, py - fy), at(px - nx, py - ny)) - here;
      if (over > 0) mul *= 1 - P.ROUGH_SHADOW * Math.min(1, over / P.ROUGH_SHADOW_SOFT);
      const t1 = toMid[i] / 255;
      const t2 = toDeep[i] / 255;
      const tp = (tip[i] / 255) * P.ROUGH_DEEP_TIP_MIX;
      const o = i * 4;
      for (let k = 0; k < 3; k++) {
        let v = FIRST[k] + (MID[k] - FIRST[k]) * t1;
        v += (DEEP[k] - v) * t2;
        v += (TIP[k] - v) * tp;
        out[o + k] = v * mul;
      }
      out[o + 3] = 255;
    }
  }
  return out;
}

/**
 * Paints the cuts of rough over the whole canvas of a ground bake (the caller has filled the plain
 * rough and set the yards-to-pixels transform). Does nothing on a hole without cuts.
 */
export function paintRoughCuts(ctx: CanvasRenderingContext2D, hole: Hole): void {
  if (!hole.rough) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const m = ctx.getTransform();
  if (!(m.a > 0 && m.d > 0)) return;
  const px = roughPixels(hole, holeSeed(hole.courseSeed, hole.index), -m.e / m.a, -m.f / m.d, W / m.a, H / m.d, W, H);
  if (!px) return;
  const img = ctx.createImageData(W, H);
  img.data.set(px);
  ctx.putImageData(img, 0, 0);
}
