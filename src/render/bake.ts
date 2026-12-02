// Bake (DESIGN 8.3): draw a hole's static ground once into offscreen canvases. Ground and tree
// canopies (two layers: body and crowns) at ~4 px per yard over the whole hole, plus a sharper
// ground bake of the green area.
// All texture noise is hashed from the hole seed and world position, so it never flickers.
import { Surface, type Hole, type Vec2 } from '../core/types';
import { terrainHeight } from '../gen/terrain';
import { greenShadeMask } from './greenMask';
import { GreenShade } from './greenShade';
import { hillshadePixels } from './hillshade';
import * as P from './palette';
import * as T from './tuning';
import { hash2, holeSeed } from './noise';
import { paintRoughCuts } from './rough';

/** One baked image and the world rectangle (yards) it covers. */
export interface BakedLayer {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BakedHole {
  ground: BakedLayer;
  canopy: BakedLayer; // the lower, wider part of every tree's canopy
  canopyTop: BakedLayer; // the sunlit crowns, drawn over it (the top view leans them further out)
  green: BakedLayer;
}

type Ctx = CanvasRenderingContext2D;

const SUN_LEN = Math.hypot(P.SUN_SHADOW_DIR.x, P.SUN_SHADOW_DIR.y);
export const SUN_X = P.SUN_SHADOW_DIR.x / SUN_LEN; // unit shadow direction
export const SUN_Y = P.SUN_SHADOW_DIR.y / SUN_LEN;

export function makeCanvas(w: number, h: number, reuse?: HTMLCanvasElement): HTMLCanvasElement {
  const c = reuse ?? document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function tracePoly(path: Ctx | Path2D, pts: readonly Vec2[]): void {
  if (pts.length < 3) return;
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
  path.closePath();
}

function polyPath(ctx: Ctx, polys: readonly (readonly Vec2[])[]): void {
  ctx.beginPath();
  for (const p of polys) tracePoly(ctx, p);
}

function bounds(pts: readonly Vec2[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}

/** Bake a hole. Pass the previous bake to reuse its canvases. */
export function bakeHole(hole: Hole, reuse?: BakedHole): BakedHole {
  const seed = holeSeed(hole.courseSeed, hole.index);
  const ppy = Math.min(T.BAKE_PX_PER_YD, T.BAKE_MAX_PX / Math.max(hole.width, hole.height));
  const ground = bakeGround(hole, seed, 0, 0, hole.width, hole.height, ppy, reuse?.ground.canvas);
  const canopy = bakeCanopy(hole, seed, ppy, false, reuse?.canopy.canvas);
  const canopyTop = bakeCanopy(hole, seed, ppy, true, reuse?.canopyTop.canvas);

  const gb = bounds(hole.shapes.green.length ? hole.shapes.green : [hole.cup]);
  const m = T.GREEN_BAKE_MARGIN_YD;
  const gx = Math.max(0, gb.x0 - m);
  const gy = Math.max(0, gb.y0 - m);
  const gw = Math.min(hole.width, gb.x1 + m) - gx;
  const gh = Math.min(hole.height, gb.y1 + m) - gy;
  const gppy = Math.min(T.GREEN_BAKE_PX_PER_YD, T.GREEN_BAKE_MAX_PX / Math.max(gw, gh, 1));
  const green = bakeGround(hole, seed, gx, gy, gw, gh, gppy, reuse?.green.canvas);
  return { ground, canopy, canopyTop, green };
}

function bakeGround(
  hole: Hole, seed: number, x0: number, y0: number, w: number, h: number, ppy: number,
  reuse?: HTMLCanvasElement,
): BakedLayer {
  const canvas = makeCanvas(w * ppy, h * ppy, reuse);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, -x0 * (canvas.width / w), -y0 * (canvas.height / h));
  ctx.lineJoin = 'round';
  drawGround(ctx, hole);
  texture(ctx, canvas, hole, seed, x0, y0, w, h, false);
  return { canvas, x: x0, y: y0, w, h };
}

function drawGround(ctx: Ctx, hole: Hole): void {
  const s = hole.shapes;
  ctx.fillStyle = P.ROUGH;
  ctx.fillRect(-1, -1, hole.width + 2, hole.height + 2);
  paintRoughCuts(ctx, hole); // first cut, rough and deep rough, lit as grass of three lengths
  drawOutOfBounds(ctx, hole);

  // Fairways: a darker first cut stroke softens the edge, then the fill and mow stripes.
  const playDir = Math.atan2(hole.cup.y - hole.tee.y, hole.cup.x - hole.tee.x);
  for (const f of s.fairway) {
    polyPath(ctx, [f]);
    ctx.strokeStyle = P.FAIRWAY_CUT;
    ctx.lineWidth = P.FAIRWAY_CUT_YD;
    ctx.stroke();
  }
  polyPath(ctx, s.fairway);
  ctx.fillStyle = P.FAIRWAY;
  ctx.fill();
  mowStripes(ctx, hole, playDir);

  // Tee box.
  polyPath(ctx, [s.tee]);
  ctx.strokeStyle = P.FAIRWAY_CUT;
  ctx.lineWidth = P.TEE_EDGE_YD;
  ctx.stroke();
  ctx.fillStyle = P.TEE;
  ctx.fill();
  ctx.save();
  ctx.clip();
  stripeBands(ctx, hole, playDir);
  ctx.restore();

  // Green with its lighter fringe.
  polyPath(ctx, [s.green]);
  ctx.strokeStyle = P.FRINGE;
  ctx.lineWidth = P.FRINGE_YD;
  ctx.stroke();
  ctx.fillStyle = P.GREEN;
  ctx.fill();

  drawHillshade(ctx, hole);
  for (const b of s.bunkers) drawBunker(ctx, b);
  for (const w of s.water) drawWater(ctx, w);
  drawTreeShadows(ctx, hole);
}

/** Hill shading of the course terrain, one pixel per height sample upscaled with smoothing. */
function drawHillshade(ctx: Ctx, hole: Hole): void {
  const t = hole.terrain;
  if (!t || t.cols < 2 || t.rows < 2) return;
  const tmp = makeCanvas(t.cols, t.rows);
  const tctx = tmp.getContext('2d')!;
  const img = tctx.createImageData(t.cols, t.rows);
  img.data.set(hillshadePixels(t, SUN_X, SUN_Y));
  tctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  // Pixel centres sit on the samples.
  ctx.drawImage(tmp, -t.cell / 2, -t.cell / 2, t.cols * t.cell, t.rows * t.cell);
}

/** Out-of-bounds cells as a soft darker overlay (grid upscaled with smoothing). */
function drawOutOfBounds(ctx: Ctx, hole: Hole): void {
  const g = hole.grid;
  if (!g.cols || !g.rows) return;
  const tmp = makeCanvas(g.cols, g.rows);
  const tctx = tmp.getContext('2d')!;
  const img = tctx.createImageData(g.cols, g.rows);
  const r = parseInt(P.OOB.slice(1, 3), 16);
  const gg = parseInt(P.OOB.slice(3, 5), 16);
  const b = parseInt(P.OOB.slice(5, 7), 16);
  for (let i = 0; i < g.data.length; i++) {
    if (g.data[i] !== Surface.OutOfBounds) continue;
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = gg;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tmp, 0, 0, g.cols * g.cell, g.rows * g.cell);
}

function mowStripes(ctx: Ctx, hole: Hole, dir: number): void {
  ctx.save();
  polyPath(ctx, hole.shapes.fairway);
  ctx.clip();
  stripeBands(ctx, hole, dir);
  ctx.restore();
}

/** Alternating light/dark bands across the line of play (caller sets the clip). */
function stripeBands(ctx: Ctx, hole: Hole, dir: number): void {
  const reach = Math.hypot(hole.width, hole.height) + P.MOW_STRIPE_YD;
  ctx.save();
  ctx.translate(hole.tee.x, hole.tee.y);
  ctx.rotate(dir);
  const n = Math.ceil(reach / P.MOW_STRIPE_YD);
  for (let i = -n; i <= n; i++) {
    ctx.fillStyle = i & 1 ? P.MOW_STRIPE_DARK : P.MOW_STRIPE_LIGHT;
    ctx.fillRect(i * P.MOW_STRIPE_YD, -reach, P.MOW_STRIPE_YD, 2 * reach);
  }
  ctx.restore();
}

function drawBunker(ctx: Ctx, poly: readonly Vec2[]): void {
  polyPath(ctx, [poly]);
  ctx.strokeStyle = P.SAND_BANK;
  ctx.lineWidth = P.SAND_BANK_YD;
  ctx.stroke();
  ctx.fillStyle = P.SAND;
  ctx.fill();
  // Soft inner shadow under the sun-side lip: stacked strokes shifted along the shadow direction.
  ctx.save();
  ctx.clip();
  ctx.translate(SUN_X * P.SAND_LIP_SHIFT_YD, SUN_Y * P.SAND_LIP_SHIFT_YD);
  polyPath(ctx, [poly]);
  ctx.strokeStyle = P.SAND_LIP_SHADOW;
  for (let i = P.SAND_LIP_PASSES; i >= 1; i--) {
    ctx.lineWidth = i * P.SAND_LIP_YD;
    ctx.stroke();
  }
  ctx.restore();
}

function drawWater(ctx: Ctx, poly: readonly Vec2[]): void {
  if (poly.length < 3) return;
  const b = bounds(poly);
  polyPath(ctx, [poly]);
  ctx.strokeStyle = P.WATER_BANK;
  ctx.lineWidth = P.WATER_BANK_YD;
  ctx.stroke();
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  const r = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2;
  const grad = ctx.createLinearGradient(cx - SUN_X * r, cy - SUN_Y * r, cx + SUN_X * r, cy + SUN_Y * r);
  grad.addColorStop(0, P.WATER_NEAR);
  grad.addColorStop(1, P.WATER_FAR);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = P.WATER_EDGE_DEPTH;
  ctx.lineWidth = P.WATER_EDGE_YD;
  ctx.stroke();
  ctx.restore();
}

/**
 * Tree shadows on the ground: each canopy's shadow thrown out along the sun's direction by the
 * tree's height (longer and stretched, so a tall tree reads as tall), a thin trunk shadow leading
 * to it, and a dark patch at the foot. On a slope the shadow lands where the ground meets it:
 * shorter up a rise, longer down a fall.
 */
function drawTreeShadows(ctx: Ctx, hole: Hole): void {
  const dir = Math.atan2(SUN_Y, SUN_X);
  const q = { x: 0, y: 0 };
  for (const t of hole.trees) {
    // Height of the canopy's middle above the foot, and how far out its shadow lands.
    const mid = t.base === undefined ? Math.max(t.radius, t.height - t.radius) : (t.base + t.height) / 2;
    const g0 = terrainHeight(hole.terrain, t.pos);
    let out = mid * P.TREE_SHADOW_LEN;
    for (let i = 0; i < 3; i++) {
      q.x = t.pos.x + SUN_X * out;
      q.y = t.pos.y + SUN_Y * out;
      out = Math.max(0, (mid + g0 - terrainHeight(hole.terrain, q)) * P.TREE_SHADOW_LEN);
    }
    const x = t.pos.x + SUN_X * out;
    const y = t.pos.y + SUN_Y * out;
    // Trunk shadow from the foot to the canopy's shadow.
    ctx.strokeStyle = P.TREE_TRUNK_SHADOW;
    ctx.lineWidth = Math.max(P.TREE_TRUNK_SHADOW_MIN_YD, t.radius * P.TREE_TRUNK_SHADOW_FRAC);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.pos.x, t.pos.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // Canopy shadow: a soft disc stretched along the sun's direction.
    const r = t.radius * 1.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dir);
    ctx.scale(P.TREE_SHADOW_STRETCH, 1);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, P.TREE_SHADOW);
    g.addColorStop(0.55, P.TREE_SHADOW);
    g.addColorStop(1, P.TREE_SHADOW_EDGE);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Dark ground at the foot, seen where the canopy leans off it.
    const fr = t.radius * P.TREE_FOOT_SHADE_FRAC;
    const f = ctx.createRadialGradient(t.pos.x, t.pos.y, 0, t.pos.x, t.pos.y, fr);
    f.addColorStop(0, P.TREE_FOOT_SHADE);
    f.addColorStop(1, P.TREE_SHADOW_EDGE);
    ctx.fillStyle = f;
    ctx.beginPath();
    ctx.arc(t.pos.x, t.pos.y, fr, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * One canopy layer on a transparent canvas. The lower layer is each tree's wide, darker body with
 * the crowns' shade on it; the top layer is its sunlit crowns. Stacked they are the whole tree;
 * the top view draws the crowns leaning further out than the body, so the tree stands up.
 */
function bakeCanopy(hole: Hole, seed: number, ppy: number, top: boolean, reuse?: HTMLCanvasElement): BakedLayer {
  const w = hole.width;
  const h = hole.height;
  const canvas = makeCanvas(w * ppy, h * ppy, reuse);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const low = Math.ceil((P.CANOPY_BLOBS - 1) / 2); // side blobs 1..low sit in the body, the rest in the crown
  hole.trees.forEach((t, i) => {
    const r = t.radius;
    if (!top) blob(ctx, t.pos.x, t.pos.y, r, P.CANOPY_DARK, P.CANOPY_UNDER);
    for (let k = 1; k < P.CANOPY_BLOBS; k++) {
      const a = hash2(seed, i, k * 3) * Math.PI * 2;
      const d = r * (0.25 + 0.3 * hash2(seed, i, k * 3 + 1));
      const br = r * (0.42 + 0.22 * hash2(seed, i, k * 3 + 2));
      // Later blobs sit higher, nudged toward the sun.
      const lift = (k / P.CANOPY_BLOBS) * 0.25 * r;
      const bx = t.pos.x + Math.cos(a) * d - SUN_X * lift;
      const by = t.pos.y + Math.sin(a) * d - SUN_Y * lift;
      if (k <= low) {
        if (!top) blob(ctx, bx, by, br, P.CANOPY_DARK, P.CANOPY_UNDER);
      } else if (top) {
        blob(ctx, bx, by, br, P.CANOPY_LIGHT, P.CANOPY_DARK);
      } else {
        // The crown's shade on the body below it, toward the shadow side.
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = P.CANOPY_CROWN_SHADE;
        ctx.beginPath();
        ctx.arc(bx + SUN_X * br * 0.3, by + SUN_Y * br * 0.3, br * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (!top) return;
    // The crown itself, over the middle of the tree, with the sun's sheen.
    const cx = t.pos.x - SUN_X * r * 0.12;
    const cy = t.pos.y - SUN_Y * r * 0.12;
    blob(ctx, cx, cy, r * P.CANOPY_CROWN_FRAC, P.CANOPY_LIGHT, P.CANOPY_DARK);
    const hx = t.pos.x - SUN_X * r * 0.35;
    const hy = t.pos.y - SUN_Y * r * 0.35;
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.55);
    g.addColorStop(0, P.CANOPY_HILITE);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hx, hy, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  });
  texture(ctx, canvas, hole, seed ^ (top ? 0x7f4a7c15 : 0x5bd1e995), 0, 0, w, h, true);
  return { canvas, x: 0, y: 0, w, h };
}

/** One canopy blob: lit on the sun side, darker toward the shadow side. */
function blob(ctx: Ctx, x: number, y: number, r: number, light: string, dark: string): void {
  const lx = x - SUN_X * r * 0.35;
  const ly = y - SUN_Y * r * 0.35;
  const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 1.35);
  g.addColorStop(0, light);
  g.addColorStop(0.75, dark);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// ---- Texture pass ----

/** Precomputed value-noise lattice over a world rect; cheap bilinear smooth sampling. */
class Lattice {
  private v: Float32Array;
  private cols: number;
  constructor(seed: number, private x0: number, private y0: number, w: number, h: number, private cell: number) {
    this.cols = Math.ceil(w / cell) + 2;
    const rows = Math.ceil(h / cell) + 2;
    this.v = new Float32Array(this.cols * rows);
    const ox = Math.floor(x0 / cell);
    const oy = Math.floor(y0 / cell);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < this.cols; c++) this.v[r * this.cols + c] = hash2(seed, ox + c, oy + r) * 2 - 1;
    this.x0 = ox * cell;
    this.y0 = oy * cell;
  }
  sample(x: number, y: number): number {
    const fx = (x - this.x0) / this.cell;
    const fy = (y - this.y0) / this.cell;
    const c = fx | 0;
    const r = fy | 0;
    let u = fx - c;
    let v = fy - r;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const i = r * this.cols + c;
    const a = this.v[i], b = this.v[i + 1], cc = this.v[i + this.cols], d = this.v[i + this.cols + 1];
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  }
}

// Noise amplitudes by Surface value: [fine, coarse].
const AMP: Record<number, [number, number]> = {
  [Surface.Rough]: [P.ROUGH_NOISE_FINE, P.ROUGH_NOISE_COARSE],
  [Surface.Fairway]: [P.FAIRWAY_NOISE_FINE, P.FAIRWAY_NOISE_COARSE],
  [Surface.Tee]: [P.FAIRWAY_NOISE_FINE, P.FAIRWAY_NOISE_COARSE],
  [Surface.Green]: [P.GREEN_NOISE_FINE, P.GREEN_NOISE_COARSE],
  [Surface.Sand]: [P.SAND_NOISE_FINE, P.GREEN_NOISE_COARSE],
  [Surface.Water]: [P.WATER_NOISE_FINE, P.WATER_NOISE_FINE],
  [Surface.OutOfBounds]: [P.OOB_NOISE_FINE, P.ROUGH_NOISE_COARSE],
};

/** Brightness noise (and green contour shading) over every pixel; seeded, world-anchored. */
function texture(
  ctx: Ctx, canvas: HTMLCanvasElement, hole: Hole, seed: number,
  x0: number, y0: number, w: number, h: number, canopy: boolean,
): void {
  const W = canvas.width;
  const H = canvas.height;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const sx = w / W;
  const sy = h / H;
  const coarse = new Lattice(seed + 1, x0, y0, w, h, canopy ? 1.5 : T.NOISE_COARSE_YD);
  const coarse2 = new Lattice(seed + 2, x0, y0, w, h, (canopy ? 1.5 : T.NOISE_COARSE_YD) / 2.7);
  const g = hole.grid;
  const fineSeed = seed + Math.round(1 / sx); // separate speckle per resolution
  const gb = bounds(hole.shapes.green.length ? hole.shapes.green : [hole.cup]);
  const gs = new GreenShade(hole.green, { x: (gb.x0 + gb.x1) / 2, y: (gb.y0 + gb.y1) / 2 }, SUN_X, SUN_Y);
  const mask = canopy ? null : greenShadeMask(hole, W, H, x0, y0, sx, sy);
  for (let py = 0; py < H; py++) {
    const wy = y0 + (py + 0.5) * sy;
    const row = Math.min(g.rows - 1, Math.max(0, Math.floor(wy / g.cell))) * g.cols;
    for (let px = 0; px < W; px++) {
      const i = (py * W + px) * 4;
      if (canopy && d[i + 3] === 0) continue;
      const wx = x0 + (px + 0.5) * sx;
      let fine: number, crs: number;
      let sr = 1, sg = 1, sb = 1;
      if (canopy) {
        fine = P.CANOPY_NOISE_FINE;
        crs = P.CANOPY_NOISE_FINE;
      } else {
        const col = Math.min(g.cols - 1, Math.max(0, Math.floor(wx / g.cell)));
        const surf = g.data[row + col];
        let amp = AMP[surf] ?? AMP[Surface.Rough];
        // Green relief shading and grain go by the mask (smooth at the edge, shading fading over
        // the fringe), not the grid, whose yard cells would step along the green's edge.
        const mx = mask ? px - mask.x : -1;
        const my = mask ? py - mask.y : -1;
        let k = 0;
        if (mask && mx >= 0 && my >= 0 && mx < mask.w && my < mask.h) k = mask.data[(my * mask.w + mx) * 4] / 255;
        if (k > 0) {
          gs.at(wx, wy);
          sr = 1 + (gs.r - 1) * k;
          sg = 1 + (gs.g - 1) * k;
          sb = 1 + (gs.b - 1) * k;
        }
        if (k === 1) amp = AMP[Surface.Green];
        else if (surf === Surface.Green) amp = AMP[Surface.Fairway];
        fine = amp[0];
        crs = amp[1];
      }
      const n = 1 + (hash2(fineSeed, px, py) * 2 - 1) * fine
        + (coarse.sample(wx, wy) * 0.65 + coarse2.sample(wx, wy) * 0.35) * crs;
      d[i] = d[i] * sr * n;
      d[i + 1] = d[i + 1] * sg * n;
      d[i + 2] = d[i + 2] * sb * n;
    }
  }
  ctx.putImageData(img, 0, 0);
}
