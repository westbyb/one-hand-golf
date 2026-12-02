// Cuts of rough in the ground bake (DESIGN 8.1). The rough is drawn as grass of three lengths
// rather than one flat colour: a first cut, ordinary rough and deep rough, each a little taller,
// tuftier and differently coloured. The lengths are treated as a height field (cut height plus
// seeded tufts) and lit from the sun: faces toward it brighten, faces away darken, and taller
// grass throws a soft shadow onto the shorter cut in its lee, so the cuts read as depth from above.
import { Surface, type Hole } from '../core/types';
import { roughDepthAt } from '../gen/rough';
import { holeSeed, NoiseLattice } from './noise';
import * as P from './palette';
import * as T from './tuning';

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
 * Cells whose rough can show: rough cells and every cell touching one (shapes are painted smooth
 * over the grid's stepped edges, so rough can peek out up to a cell away). The rest is skipped.
 */
function liveCells(g: Hole['grid']): Uint8Array {
  const live = new Uint8Array(g.cols * g.rows);
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      if (g.data[r * g.cols + c] !== Surface.Rough) continue;
      for (let j = Math.max(0, r - 1); j <= Math.min(g.rows - 1, r + 1); j++)
        for (let i = Math.max(0, c - 1); i <= Math.min(g.cols - 1, c + 1); i++) live[j * g.cols + i] = 1;
    }
  return live;
}

/**
 * The rough over the world rect (x0, y0, w, h) as W x H opaque RGBA pixels (written into `out`
 * when given), or null on a hole without cuts. Shadows fall along (sunX, sunY), a unit vector.
 * Seeded and anchored to the world, so the same hole always bakes the same. Ground well inside
 * other surfaces is left plain rough: it is painted over anyway.
 */
export function roughPixels(
  hole: Hole, seed: number, x0: number, y0: number, w: number, h: number, W: number, H: number,
  sunX = SUN_X, sunY = SUN_Y, out = new Uint8ClampedArray(W * H * 4),
): Uint8ClampedArray | null {
  const ro = hole.rough;
  if (!ro) return null;
  const g = hole.grid;
  const live = liveCells(g);
  const sx = w / W;
  const sy = h / H;
  const n = W * H;
  const on = new Uint8Array(n); // 1 where this pixel's rough is worked out
  const height = new Float32Array(n); // shade units: cut height plus tufts
  const toMid = new Uint8Array(n); // 0 first cut .. 255 rough
  const toDeep = new Uint8Array(n); // 0 rough .. 255 deep rough
  const tip = new Uint8Array(n); // how far a deep tuft stands above its cut, 0..255
  // Two lattices turned to different angles, so tufts and clumps never line up in rows.
  const fine = new NoiseLattice(seed + 11, x0, y0, w, h, P.ROUGH_TUFT_FINE_YD, 0.5);
  const clump = new NoiseLattice(seed + 12, x0, y0, w, h, P.ROUGH_TUFT_CLUMP_YD, 1.2);
  const [h0, h1, h2] = P.ROUGH_HEIGHTS;
  const [a0, a1, a2] = P.ROUGH_TUFT;
  const [m1, m2] = P.ROUGH_TUFT_CLUMP_MIX;

  // Depth is read bilinearly between cell centres, as roughDepthAt does (inlined: this runs per pixel).
  const data = ro.data;
  const smooth = g.cols >= 2 && g.rows >= 2;
  const first0 = ro.firstCutYd - P.ROUGH_CUT_EDGE_YD;
  const first1 = ro.firstCutYd + P.ROUGH_CUT_EDGE_YD;
  const deep0 = ro.deepYd - P.ROUGH_DEEP_EDGE_YD;
  const deep1 = ro.deepYd + P.ROUGH_DEEP_EDGE_YD;
  for (let py = 0; py < H; py++) {
    const wy = y0 + (py + 0.5) * sy;
    const row = Math.min(g.rows - 1, Math.max(0, Math.floor(wy / g.cell))) * g.cols;
    const gy = Math.min(g.rows - 1, Math.max(0, wy / g.cell - 0.5));
    const r0 = Math.max(0, Math.min(g.rows - 2, Math.floor(gy)));
    const v = gy - r0;
    const base = r0 * g.cols;
    for (let px = 0; px < W; px++) {
      const wx = x0 + (px + 0.5) * sx;
      if (!live[row + Math.min(g.cols - 1, Math.max(0, Math.floor(wx / g.cell)))]) continue;
      const i = py * W + px;
      on[i] = 1;
      let depth: number;
      if (smooth) {
        const gx = Math.min(g.cols - 1, Math.max(0, wx / g.cell - 0.5));
        const c0 = Math.min(g.cols - 2, Math.floor(gx));
        const u = gx - c0;
        const k = base + c0;
        const a = data[k], b = data[k + 1], c = data[k + g.cols], d = data[k + g.cols + 1];
        depth = (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * ro.unit;
      } else depth = roughDepthAt(hole, wx, wy);
      if (depth <= 0) continue; // mown grass: flat, and drawn over later
      const f = fine.sample(wx, wy);
      const c = clump.sample(wx, wy) * 0.8 + f * 0.3; // clumps with a frayed outline
      const t1 = depth <= first0 ? 0 : depth >= first1 ? 1 : smoothstep(first0, first1, depth);
      const ragged = depth + c * P.ROUGH_DEEP_RAG_YD;
      const t2 = ragged <= deep0 ? 0 : ragged >= deep1 ? 1 : smoothstep(deep0, deep1, ragged);
      const mix = m1 + (m2 - m1) * t2;
      const tuft = f * (1 - mix) + c * mix;
      height[i] = h0 + (h1 - h0) * t1 + (h2 - h1) * t2 + (a0 + (a1 - a0) * t1 + (a2 - a1) * t2) * tuft;
      toMid[i] = t1 * 255;
      toDeep[i] = t2 * 255;
      tip[i] = tuft > 0 ? Math.min(1, tuft * 1.6) * t2 * 255 : 0;
    }
  }

  const [lx, ly] = sunStep(P.ROUGH_RELIEF_YD, sx, sy, sunX, sunY);
  const [fx, fy] = sunStep(P.ROUGH_SHADOW_YD, sx, sy, sunX, sunY);
  const [nx, ny] = sunStep(P.ROUGH_SHADOW_YD / 2, sx, sy, sunX, sunY);
  const reachX = Math.max(Math.abs(lx), Math.abs(fx), Math.abs(nx));
  const reachY = Math.max(Math.abs(ly), Math.abs(fy), Math.abs(ny));
  const dl = ly * W + lx; // the same steps as index offsets, for pixels clear of the border
  const df = fy * W + fx;
  const dn = ny * W + nx;
  const at = (px: number, py: number): number =>
    height[Math.min(H - 1, Math.max(0, py)) * W + Math.min(W - 1, Math.max(0, px))];
  const [fr, fg, fb] = FIRST;
  const [mr, mg, mb] = MID;
  const [dr, dg, db] = DEEP;
  const [tr, tg, tb] = TIP;
  for (let py = 0; py < H; py++) {
    const inY = py >= reachY && py < H - reachY;
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const o = i * 4;
      out[o + 3] = 255;
      if (!on[i]) {
        out[o] = mr;
        out[o + 1] = mg;
        out[o + 2] = mb;
        continue;
      }
      const here = height[i];
      let ahead: number, behind: number, far: number, near: number;
      if (inY && px >= reachX && px < W - reachX) {
        ahead = height[i + dl];
        behind = height[i - dl];
        far = height[i - df];
        near = height[i - dn];
      } else {
        ahead = at(px + lx, py + ly);
        behind = at(px - lx, py - ly);
        far = at(px - fx, py - fy);
        near = at(px - nx, py - ny);
      }
      // A face that rises away from the sun looks into the light.
      const lit = (ahead - behind) * P.ROUGH_RELIEF;
      let mul = 1 + (lit > P.ROUGH_RELIEF_MAX ? P.ROUGH_RELIEF_MAX : lit < -P.ROUGH_RELIEF_MAX ? -P.ROUGH_RELIEF_MAX : lit);
      // Taller grass toward the sun shades this spot.
      const over = (far > near ? far : near) - here;
      if (over > 0) mul *= 1 - P.ROUGH_SHADOW * Math.min(1, over / P.ROUGH_SHADOW_SOFT);
      const t1 = toMid[i] / 255;
      const t2 = toDeep[i] / 255;
      const tp = (tip[i] / 255) * P.ROUGH_DEEP_TIP_MIX;
      let r = fr + (mr - fr) * t1;
      let gg = fg + (mg - fg) * t1;
      let bb = fb + (mb - fb) * t1;
      if (t2 > 0) {
        r += (dr - r) * t2;
        gg += (dg - gg) * t2;
        bb += (db - bb) * t2;
        r += (tr - r) * tp;
        gg += (tg - gg) * tp;
        bb += (tb - bb) * tp;
      }
      out[o] = r * mul;
      out[o + 1] = gg * mul;
      out[o + 2] = bb * mul;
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
  // No finer than ROUGH_BAKE_MAX_PX_PER_YD: a sharper bake gets the cuts scaled up.
  const k = Math.min(1, T.ROUGH_BAKE_MAX_PX_PER_YD / Math.max(m.a, m.d));
  const w = Math.max(1, Math.round(W * k));
  const h = Math.max(1, Math.round(H * k));
  const img = ctx.createImageData(w, h);
  roughPixels(hole, holeSeed(hole.courseSeed, hole.index), -m.e / m.a, -m.f / m.d, W / m.a, H / m.d, w, h, SUN_X, SUN_Y, img.data);
  if (w === W && h === H) {
    ctx.putImageData(img, 0, 0);
    return;
  }
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tmp, 0, 0, W, H);
  ctx.restore();
}
