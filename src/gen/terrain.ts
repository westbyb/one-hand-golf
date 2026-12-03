// Ground height over the whole hole (DESIGN 6.2.9): one overall shape from tee to green (a climb,
// a drop, a valley, a crest or a terrace step), broad swells, mounds in the rough, banks beside the
// fairway and a cross tilt. The tee and green sit on flat pads (the green's own tilt and bumps in
// green.ts ride on top of its pad); sand and water sit in hollows. Sampled on a coarse lattice;
// the sim and the renderer read it bilinearly through terrainHeight and terrainSlope.
import type { HoleTerrain, Rng, Vec2 } from '../core/types';
import { distToPolygonEdge, pointInPolygon } from './geom';
import type { Layout } from './layout';
import * as T from './tuning';
import type { TerrainKind } from './tuning';
import { atDiff, blend, range, side } from './util';

const clampNum = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

function smoothstep(a: number, b: number, x: number): number {
  const t = clampNum((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Bilinear read of the lattice at p; writes the gradient (rise per yard) into grad when given. */
function sample(t: HoleTerrain, p: Vec2, grad?: Vec2): number {
  const fx = clampNum(p.x / t.cell, 0, t.cols - 1);
  const fy = clampNum(p.y / t.cell, 0, t.rows - 1);
  const ix = Math.min(t.cols - 2, Math.floor(fx));
  const iy = Math.min(t.rows - 2, Math.floor(fy));
  const u = fx - ix;
  const v = fy - iy;
  const k = iy * t.cols + ix;
  const h00 = t.data[k];
  const h10 = t.data[k + 1];
  const h01 = t.data[k + t.cols];
  const h11 = t.data[k + t.cols + 1];
  if (grad) {
    // Outside the lattice the height holds its edge value, so the slope across that edge is zero.
    const inX = p.x > 0 && p.x < (t.cols - 1) * t.cell;
    const inY = p.y > 0 && p.y < (t.rows - 1) * t.cell;
    grad.x = inX ? ((h10 - h00) * (1 - v) + (h11 - h01) * v) / t.cell : 0;
    grad.y = inY ? ((h01 - h00) * (1 - u) + (h11 - h10) * u) / t.cell : 0;
  }
  return h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v;
}

/** Ground height at p in yards (0 on a hole without terrain). */
export function terrainHeight(t: HoleTerrain | undefined, p: Vec2): number {
  if (!t || t.cols < 2 || t.rows < 2) return 0;
  return sample(t, p);
}

/** Ground slope at p: yards of fall per yard, pointing downhill (zero without terrain). */
export function terrainSlope(t: HoleTerrain | undefined, p: Vec2, out: Vec2 = { x: 0, y: 0 }): Vec2 {
  out.x = 0;
  out.y = 0;
  if (!t || t.cols < 2 || t.rows < 2) return out;
  sample(t, p, out);
  out.x = -out.x;
  out.y = -out.y;
  return out;
}

/** 2D gradient noise peaks near +-sqrt(1/2); this scales it to about -1..1. */
const NOISE_NORM = Math.SQRT2;

/**
 * Smooth gradient (Perlin style) noise in about -1..1 with features about `step` yards apart, on a
 * lattice turned to a random angle so no hill lines up with the hole's axes.
 */
function lattice(rng: Rng, w: number, h: number, step: number): (x: number, y: number) => number {
  const n = Math.ceil(Math.hypot(w, h) / step) + 3;
  const gx = new Float32Array(n * n);
  const gy = new Float32Array(n * n);
  for (let i = 0; i < gx.length; i++) {
    const a = rng.range(0, Math.PI * 2);
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  const turn = rng.range(0, Math.PI * 2);
  const c = Math.cos(turn) / step;
  const sn = Math.sin(turn) / step;
  const half = n / 2;
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const dx = x - w / 2;
    const dy = y - h / 2;
    const fx = clampNum(c * dx - sn * dy + half, 0, n - 1.001);
    const fy = clampNum(sn * dx + c * dy + half, 0, n - 1.001);
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = fx - ix;
    const v = fy - iy;
    const k = iy * n + ix;
    const d00 = gx[k] * u + gy[k] * v;
    const d10 = gx[k + 1] * (u - 1) + gy[k + 1] * v;
    const d01 = gx[k + n] * u + gy[k + n] * (v - 1);
    const d11 = gx[k + n + 1] * (u - 1) + gy[k + n + 1] * (v - 1);
    const fu = fade(u);
    const a = d00 + (d10 - d00) * fu;
    const b = d01 + (d11 - d01) * fu;
    return NOISE_NORM * (a + (b - a) * fade(v));
  };
}

/** A polyline prepared for nearestSigned: per segment start, direction, squared length, length, arc length at start. */
interface Line { ax: Float64Array; ay: Float64Array; ex: Float64Array; ey: Float64Array; l2: Float64Array; l: Float64Array; acc: Float64Array; length: number }

function prepareLine(pts: readonly Vec2[]): Line {
  const segs: number[][] = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const ex = pts[i].x - pts[i - 1].x;
    const ey = pts[i].y - pts[i - 1].y;
    const l2 = ex * ex + ey * ey;
    if (l2 <= 0) continue;
    const l = Math.sqrt(l2);
    segs.push([pts[i - 1].x, pts[i - 1].y, ex, ey, l2, l, acc]);
    acc += l;
  }
  const col = (c: number): Float64Array => Float64Array.from(segs, (g) => g[c]);
  return { ax: col(0), ay: col(1), ex: col(2), ey: col(3), l2: col(4), l: col(5), acc: col(6), length: Math.max(1, acc) };
}

/**
 * Nearest point on a polyline: arc length s along it and signed offset o (sign = side of the line).
 * Past either end the line runs on straight, so o stays a smooth sideways offset there.
 */
function nearestSigned(p: Vec2, ln: Line, out: { s: number; o: number }): void {
  let best = Infinity;
  const last = ln.ax.length - 1;
  for (let i = 0; i <= last; i++) {
    const px = p.x - ln.ax[i];
    const py = p.y - ln.ay[i];
    const ex = ln.ex[i];
    const ey = ln.ey[i];
    const raw = (px * ex + py * ey) / ln.l2[i];
    const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const dx = px - ex * t;
    const dy = py - ey * t;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) {
      best = d2;
      const open = (i === 0 && raw < 0) || (i === last && raw > 1);
      out.s = ln.acc[i] + (open ? raw : t) * ln.l[i];
      out.o = open ? (ex * py - ey * px) / ln.l[i] : (ex * dy - ey * dx >= 0 ? 1 : -1) * Math.sqrt(d2);
    }
  }
}

/** In-place box blur of a row-major grid, radius r samples, rows then columns (edges clamp). */
function boxBlur(a: Float32Array, cols: number, rows: number, r: number): void {
  const line = new Float32Array(Math.max(cols, rows));
  const run = (len: number, start: number, stride: number): void => {
    let acc = 0;
    for (let i = -r; i <= r; i++) acc += a[start + clampNum(i, 0, len - 1) * stride];
    for (let i = 0; i < len; i++) {
      line[i] = acc / (2 * r + 1);
      acc += a[start + Math.min(len - 1, i + r + 1) * stride] - a[start + Math.max(0, i - r) * stride];
    }
    for (let i = 0; i < len; i++) a[start + i * stride] = line[i];
  };
  for (let j = 0; j < rows; j++) run(cols, j * cols, 1);
  for (let i = 0; i < cols; i++) run(rows, i, cols);
}

function pickKind(rng: Rng): TerrainKind {
  const entries = Object.entries(T.TERRAIN_KIND_WEIGHTS) as [TerrainKind, number][];
  let r = rng.range(0, entries.reduce((a, [, w]) => a + w, 0));
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  return entries[entries.length - 1][0];
}

interface Box { x0: number; y0: number; x1: number; y1: number }

function boxOf(poly: readonly Vec2[], pad: number): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of poly) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

const inBox = (b: Box, p: Vec2): boolean => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;

/** Signed distance from p to a polygon's edge: positive outside, negative inside. */
function outsideDist(p: Vec2, poly: readonly Vec2[]): number {
  return pointInPolygon(p, poly) ? -distToPolygonEdge(p, poly) : distToPolygonEdge(p, poly);
}

/**
 * How much of a pad's level holds at distance od outside the pad shape: all of it within `flat`,
 * then a smooth ramp at least `ramp` long, longer for a big step (rise) so its bank stays walkable.
 */
function padWeight(od: number, flat: number, ramp: number, rise: number): number {
  // A smoothstep ramp is steepest at its middle: 1.5 times the average grade.
  const len = clampNum(Math.max(ramp, (1.5 * Math.abs(rise)) / T.TERRAIN_PAD_MAX_GRADE), ramp, T.TERRAIN_PAD_RAMP_MAX_YD);
  return 1 - smoothstep(flat, flat + len, od);
}

/**
 * Height field for a hole whose layout, bunkers and water are final. Uses only `rng`, so it never
 * shifts any other part of the hole. width, height: the hole bounds in yards.
 */
export function buildTerrain(
  rng: Rng, lay: Layout, width: number, height: number, bunkers: readonly Vec2[][], ponds: readonly Vec2[][],
): HoleTerrain {
  const cell = T.TERRAIN_CELL_YD;
  const cols = Math.ceil(width / cell) + 1;
  const rows = Math.ceil(height / cell) + 1;
  const data = new Float32Array(cols * rows);
  const mul = lay.plain ? T.TERRAIN_PLAIN_MUL : 1;
  const d = lay.diff;

  // The hole's overall shape along the centreline.
  const kind = pickKind(rng);
  const climb = range(rng, blend(T.TERRAIN_CLIMB_EASY_YD, T.TERRAIN_CLIMB_HARD_YD, d)) * mul * (lay.par === 3 ? T.TERRAIN_PAR3_CLIMB_MUL : 1) * (lay.tier.climbScale ?? 1);
  const drift = range(rng, T.TERRAIN_DRIFT_YD) * mul;
  const stepAt = range(rng, T.TERRAIN_TERRACE_AT);
  const stepHalf = range(rng, T.TERRAIN_TERRACE_HALF_YD);
  const stepSign = side(rng);
  const step = Math.max(1, Math.round(T.TERRAIN_LINE_STEP_YD / lay.path.step));
  const line = prepareLine(lay.path.pts.filter((_, i) => i % step === 0 || i === lay.path.pts.length - 1));
  const L = line.length;
  const shape = (s: number): number => {
    const u = clampNum(s / L, 0, 1);
    let h = drift * u;
    if (kind === 'uphill') h += climb * u;
    else if (kind === 'downhill') h -= climb * u;
    else if (kind === 'valley') h -= climb * Math.sin(Math.PI * u);
    else if (kind === 'crest') h += climb * Math.sin(Math.PI * u);
    else if (kind === 'terrace') h += stepSign * climb * T.TERRAIN_TERRACE_MUL * smoothstep(stepAt * L - stepHalf, stepAt * L + stepHalf, s);
    return h;
  };

  // Texture and the corridor's cross section.
  const swell = lattice(rng, width, height, T.TERRAIN_SWELL_WAVE_YD);
  const mound = lattice(rng, width, height, T.TERRAIN_MOUND_WAVE_YD);
  const swellAmp = atDiff(T.TERRAIN_SWELL_YD, d) * mul * (lay.tier.moundScale ?? 1);
  const moundAmp = atDiff(T.TERRAIN_MOUND_YD, d) * mul * (lay.tier.moundScale ?? 1);
  const flank = range(rng, T.TERRAIN_FLANK_YD) * mul;
  const camber = side(rng) * rng.float() * atDiff(T.TERRAIN_CAMBER, d) * mul;
  // The corridor terms come from the nearest centreline point, which jumps where two legs of a
  // dogleg are equally near; a blur turns those seams into slopes before the texture goes on.
  const near = { s: 0, o: 0 };
  const corridor = new Float32Array(cols * rows);
  const moundShare = new Float32Array(cols * rows);
  const fw = T.TERRAIN_FAIRWAY_MOUND_FRAC;
  const q = { x: 0, y: 0 };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      q.x = i * cell;
      q.y = j * cell;
      nearestSigned(q, line, near);
      const [hl, hr] = lay.halfAt(clampNum(near.s, 0, L));
      const rough = smoothstep(0, T.TERRAIN_FLANK_RAMP_YD, Math.abs(near.o) - (hl + hr) / 2);
      const k = j * cols + i;
      corridor[k] = shape(near.s) + flank * rough
        + camber * clampNum(near.o, -T.TERRAIN_CAMBER_REACH_YD, T.TERRAIN_CAMBER_REACH_YD);
      moundShare[k] = fw + (1 - fw) * rough;
    }
  }
  const blurR = Math.max(1, Math.round(T.TERRAIN_SEAM_BLUR_YD / cell));
  for (let pass = 0; pass < T.TERRAIN_SEAM_BLUR_PASSES; pass++) {
    boxBlur(corridor, cols, rows, blurR);
    boxBlur(moundShare, cols, rows, blurR);
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      data[k] = corridor[k] + swellAmp * swell(i * cell, j * cell) + moundAmp * mound(i * cell, j * cell) * moundShare[k];
    }
  }
  const field: HoleTerrain = { cell, cols, rows, data };
  const raw = (at: Vec2): number => sample(field, at);

  // Pads: the green on a plateau, in a bowl or flush; the tee raised a little.
  const r = rng.float();
  const plateau = atDiff(T.TERRAIN_PLATEAU_CHANCE, d);
  const lift = r < plateau ? range(rng, T.TERRAIN_PLATEAU_YD)
    : r < plateau + T.TERRAIN_BOWL_CHANCE ? range(rng, T.TERRAIN_BOWL_YD) : 0;
  const greenLevel = raw(lay.greenCentre) + lift * mul;
  const greenRamp = range(rng, T.TERRAIN_GREEN_RAMP_YD);
  const teeLevel = raw(lay.centerline[0]) + range(rng, T.TERRAIN_TEE_LIFT_YD) * mul;
  const greenBox = boxOf(lay.greenPoly, T.TERRAIN_GREEN_FLAT_YD + T.TERRAIN_PAD_RAMP_MAX_YD);
  const teeBox = boxOf(lay.teePoly, T.TERRAIN_TEE_FLAT_YD + T.TERRAIN_PAD_RAMP_MAX_YD);
  const sandBoxes = bunkers.map((b) => boxOf(b, 0));
  const waterBoxes = ponds.map((w) => boxOf(w, T.TERRAIN_WATER_BANK_YD));

  const p = { x: 0, y: 0 };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      p.x = i * cell;
      p.y = j * cell;
      const k = j * cols + i;
      let h = data[k]; // the raw course height from the pass above
      let free = 1; // share of the hollows (sand, water) allowed here: none on the flat pads
      if (inBox(greenBox, p)) {
        const w = padWeight(outsideDist(p, lay.greenPoly), T.TERRAIN_GREEN_FLAT_YD, greenRamp, greenLevel - h);
        h += (greenLevel - h) * w;
        free *= 1 - w;
      }
      if (inBox(teeBox, p)) {
        const w = padWeight(outsideDist(p, lay.teePoly), T.TERRAIN_TEE_FLAT_YD, T.TERRAIN_TEE_RAMP_YD, teeLevel - h);
        h += (teeLevel - h) * w;
        free *= 1 - w;
      }
      if (free > 0) {
        let dip = 0;
        for (let b = 0; b < bunkers.length; b++) {
          if (!inBox(sandBoxes[b], p)) continue;
          const od = outsideDist(p, bunkers[b]);
          if (od < 0) dip = Math.max(dip, T.TERRAIN_BUNKER_DEPTH_YD * smoothstep(0, T.TERRAIN_BUNKER_RAMP_YD, -od));
        }
        for (let w = 0; w < ponds.length; w++) {
          if (!inBox(waterBoxes[w], p)) continue;
          const od = outsideDist(p, ponds[w]);
          dip = Math.max(dip, T.TERRAIN_WATER_DROP_YD * (1 - smoothstep(0, T.TERRAIN_WATER_BANK_YD, od)));
        }
        h -= dip * mul * free;
      }
      data[k] = h;
    }
  }
  return field;
}
