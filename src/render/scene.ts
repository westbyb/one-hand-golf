// Per-frame scene pieces: water highlights, slope marks, ball, pin, aim aid. No allocation per
// frame: per-hole data is built in buildSceneData, everything else reuses module scratch.
import { Surface, type BallState, type Hole, type Vec2 } from '../core/types';
import { fieldSlope } from '../gen/green';
import { hash2, holeSeed } from './noise';
import { makeCanvas, tracePoly, SUN_X, SUN_Y } from './bake';
import type { Camera } from './camera';
import * as P from './palette';

type Ctx = CanvasRenderingContext2D;

export interface SceneData {
  water: Path2D | null;
  waterBox: { x0: number; y0: number; x1: number; y1: number };
  /** Slope marks: x, y, ux, uy (unit downhill), speed (yd/s), phase, strength (0..1), 7 floats each. */
  marks: Float32Array;
  markCount: number;
}

export function buildSceneData(hole: Hole): SceneData {
  let water: Path2D | null = null;
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const poly of hole.shapes.water) {
    if (poly.length < 3) continue;
    water ??= new Path2D();
    tracePoly(water, poly);
    for (const p of poly) {
      box.x0 = Math.min(box.x0, p.x);
      box.y0 = Math.min(box.y0, p.y);
      box.x1 = Math.max(box.x1, p.x);
      box.y1 = Math.max(box.y1, p.y);
    }
  }
  const { marks, count } = buildMarks(hole);
  return { water, waterBox: box, marks, markCount: count };
}

function buildMarks(hole: Hole): { marks: Float32Array; count: number } {
  const seed = holeSeed(hole.courseSeed, hole.index) ^ 0x68e31da4;
  const g = hole.grid;
  const pts = hole.shapes.green;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const out: number[] = [];
  const sp = P.SLOPE_MARK_SPACING_YD;
  if (x1 > x0) {
    for (let j = 0, y = y0; y <= y1; j++, y += sp) {
      for (let i = 0, x = x0; x <= x1; i++, x += sp) {
        const px = x + (hash2(seed, i, j * 2) - 0.5) * sp * 0.7;
        const py = y + (hash2(seed, i, j * 2 + 1) - 0.5) * sp * 0.7;
        const c = Math.floor(px / g.cell);
        const r = Math.floor(py / g.cell);
        if (c < 0 || r < 0 || c >= g.cols || r >= g.rows || g.data[r * g.cols + c] !== Surface.Green) continue;
        const s = fieldSlope(hole.green, { x: px, y: py });
        const m = Math.hypot(s.x, s.y);
        if (m < P.SLOPE_MARK_MIN_SLOPE) continue;
        const speed = Math.min(P.SLOPE_MARK_MAX_SPEED, Math.max(P.SLOPE_MARK_MIN_SPEED, m * P.SLOPE_MARK_SPEED));
        const strength = Math.min(1, (m - P.SLOPE_MARK_MIN_SLOPE) / (P.SLOPE_MARK_FULL_SLOPE - P.SLOPE_MARK_MIN_SLOPE));
        out.push(px, py, s.x / m, s.y / m, speed, hash2(seed ^ 0x1234, i, j), strength);
      }
    }
  }
  return { marks: Float32Array.from(out), count: out.length / MARK_STRIDE };
}

const MARK_STRIDE = 7; // floats per slope mark

// ---- Water highlights ----

const TILE_PX = 256; // highlight tile resolution

/** Build the soft highlight streak tile once per renderer. */
export function makeWaterPattern(ctx: Ctx): CanvasPattern | null {
  const tile = makeCanvas(TILE_PX, TILE_PX);
  const t = tile.getContext('2d')!;
  for (let k = 0; k < P.WATER_HIGHLIGHT_COUNT; k++) {
    const x = hash2(91, k, 0) * TILE_PX;
    const y = hash2(91, k, 1) * TILE_PX;
    const len = (0.12 + 0.18 * hash2(91, k, 2)) * TILE_PX;
    const thick = len * (0.06 + 0.06 * hash2(91, k, 3));
    const a = 0.4 + 0.6 * hash2(91, k, 4);
    for (let ox = -TILE_PX; ox <= TILE_PX; ox += TILE_PX) {
      for (let oy = -TILE_PX; oy <= TILE_PX; oy += TILE_PX) {
        t.save();
        t.translate(x + ox, y + oy);
        t.rotate(-0.35);
        t.scale(len, thick);
        const g = t.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, P.WATER_HIGHLIGHT);
        g.addColorStop(1, 'rgba(225,238,245,0)');
        t.globalAlpha = a;
        t.fillStyle = g;
        t.beginPath();
        t.arc(0, 0, 1, 0, Math.PI * 2);
        t.fill();
        t.restore();
      }
    }
  }
  return ctx.createPattern(tile, 'repeat');
}

/** Two drifting layers of highlights clipped to the water. Context is in world yards. */
export function drawWaterHighlights(ctx: Ctx, data: SceneData, pattern: CanvasPattern | null, time: number): void {
  if (!data.water || !pattern) return;
  const b = data.waterBox;
  const k = P.WATER_HIGHLIGHT_TILE_YD / TILE_PX;
  const pulse = 0.75 + 0.25 * Math.sin(time * Math.PI * 2 * P.WATER_SHIMMER_HZ);
  ctx.save();
  ctx.clip(data.water);
  ctx.fillStyle = pattern;
  for (let layer = 0; layer < 2; layer++) {
    const dx = time * P.WATER_DRIFT_YD_S * (layer ? -0.6 : 1);
    const dy = time * P.WATER_DRIFT_YD_S * (layer ? 0.35 : 0.4);
    ctx.save();
    ctx.globalAlpha = P.WATER_HIGHLIGHT_ALPHA * (layer ? 1 - pulse * 0.5 : pulse);
    ctx.translate(dx + layer * 13, dy + layer * 7);
    ctx.scale(k, k);
    const x = (b.x0 - dx - layer * 13) / k;
    const y = (b.y0 - dy - layer * 7) / k;
    ctx.fillRect(x - 1, y - 1, (b.x1 - b.x0) / k + 2, (b.y1 - b.y0) / k + 2);
    ctx.restore();
  }
  ctx.restore();
}

// ---- Slope marks ----

/**
 * Short dashes that drift downhill and fade in and out; steeper ground gives longer, brighter,
 * faster dashes. Context is in world yards; zoom (CSS px per yard) keeps dashes legible.
 */
export function drawSlopeMarks(ctx: Ctx, data: SceneData, time: number, zoom = 1): void {
  const m = data.marks;
  const full = Math.max(P.SLOPE_MARK_LEN_YD, P.SLOPE_MARK_LEN_MIN_PX / zoom);
  const L = P.SLOPE_MARK_LEVELS;
  ctx.save();
  ctx.strokeStyle = P.SLOPE_MARK;
  ctx.lineWidth = Math.max(P.SLOPE_MARK_WIDTH_YD, P.SLOPE_MARK_WIDTH_MIN_PX / zoom);
  ctx.lineCap = 'round';
  for (let level = 0; level < L; level++) {
    const k = L > 1 ? level / (L - 1) : 1;
    const peak = P.SLOPE_MARK_ALPHA_MIN + (P.SLOPE_MARK_ALPHA - P.SLOPE_MARK_ALPHA_MIN) * k;
    for (let band = 0; band < P.SLOPE_MARK_BANDS; band++) {
      ctx.beginPath();
      for (let i = 0; i < data.markCount; i++) {
        const o = i * MARK_STRIDE;
        const s = m[o + 6];
        if (Math.min(L - 1, Math.round(s * (L - 1))) !== level) continue;
        const t = time * m[o + 4] / P.SLOPE_MARK_TRAVEL_YD + m[o + 5];
        const f = t - Math.floor(t);
        if (Math.min(P.SLOPE_MARK_BANDS - 1, Math.floor(f * P.SLOPE_MARK_BANDS)) !== band) continue;
        const half = (full * (P.SLOPE_MARK_LEN_MIN_FRAC + (1 - P.SLOPE_MARK_LEN_MIN_FRAC) * s)) / 2;
        const along = (f - 0.5) * P.SLOPE_MARK_TRAVEL_YD;
        const ux = m[o + 2];
        const uy = m[o + 3];
        const x = m[o] + ux * along;
        const y = m[o + 1] + uy * along;
        ctx.moveTo(x - ux * half, y - uy * half);
        ctx.lineTo(x + ux * half, y + uy * half);
      }
      ctx.globalAlpha = peak * Math.sin((Math.PI * (band + 0.5)) / P.SLOPE_MARK_BANDS);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---- Screen-space pieces (context in CSS px scaled by dpr) ----

const tmpA: Vec2 = { x: 0, y: 0 };
const tmpB: Vec2 = { x: 0, y: 0 };

function ballRadiusPx(cam: Camera, z: number): number {
  const base = Math.min(P.BALL_MAX_PX, Math.max(P.BALL_MIN_PX, P.BALL_RADIUS_YD * cam.pose.zoom));
  return base * (1 + Math.max(0, z) * P.BALL_GROW_PER_YD);
}

/** Ball shadow: offset along the sun's shadow direction by height, fading as it rises. */
export function drawBallShadow(ctx: Ctx, cam: Camera, ball: BallState): void {
  if (ball.phase === 'holed') return;
  const z = Math.max(0, ball.z);
  tmpA.x = ball.pos.x + SUN_X * z * P.BALL_SHADOW_LEN;
  tmpA.y = ball.pos.y + SUN_Y * z * P.BALL_SHADOW_LEN;
  const s = cam.worldToScreen(tmpA, tmpB);
  const r = ballRadiusPx(cam, 0);
  const a = P.BALL_SHADOW_ALPHA / (1 + z / P.BALL_SHADOW_FADE_YD);
  ctx.fillStyle = P.BALL_SHADOW;
  ctx.globalAlpha = a * 0.5;
  ctx.beginPath();
  ctx.arc(s.x + r * 0.15, s.y + r * 0.15, r * 1.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = a * 0.6;
  ctx.beginPath();
  ctx.arc(s.x + r * 0.1, s.y + r * 0.1, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawBall(ctx: Ctx, cam: Camera, ball: BallState): void {
  if (ball.phase === 'holed') return;
  const s = cam.worldToScreen(ball.pos, tmpB);
  const r = ballRadiusPx(cam, ball.z);
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fillStyle = P.BALL;
  ctx.fill();
  ctx.lineWidth = P.BALL_RIM_PX;
  ctx.strokeStyle = P.BALL_RIM;
  ctx.stroke();
}

/** Cup, pole (drawn screen-up, away from the viewer), its shadow, and a flag leaning with the wind. */
export function drawPin(ctx: Ctx, cam: Camera, hole: Hole, time: number): void {
  const c = cam.worldToScreen(hole.cup, tmpB);
  const zoom = cam.pose.zoom;
  const cupR = Math.max(1.5, hole.cupRadius * zoom);
  ctx.fillStyle = P.CUP;
  ctx.beginPath();
  ctx.arc(c.x, c.y, cupR, 0, Math.PI * 2);
  ctx.fill();

  const L = Math.min(P.POLE_MAX_PX, Math.max(P.POLE_MIN_PX, P.POLE_YD * zoom));
  const rot = cam.pose.rot;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  // Pole shadow on the ground, along the sun direction in screen space.
  const shx = SUN_X * cr - SUN_Y * sr;
  const shy = SUN_X * sr + SUN_Y * cr;
  ctx.strokeStyle = P.POLE_SHADOW;
  ctx.lineWidth = P.POLE_PX * 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  ctx.lineTo(c.x + shx * L * 0.75, c.y + shy * L * 0.75);
  ctx.stroke();

  ctx.strokeStyle = P.POLE;
  ctx.lineWidth = P.POLE_PX;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  ctx.lineTo(c.x, c.y - L);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Flag: wind direction in screen space; sideways part flies it out, weak wind lets it droop.
  const wx = Math.cos(hole.wind.dir + rot);
  const wy = Math.sin(hole.wind.dir + rot);
  const str = Math.min(1, hole.wind.speedMph / P.FLAG_FULL_MPH);
  const FL = L * P.FLAG_LEN_FRAC;
  const drop = L * P.FLAG_DROP_FRAC;
  const side = wx >= 0 ? 1 : -1;
  const flutter = Math.sin(time * Math.PI * 2 * P.FLAG_FLUTTER_HZ) * P.FLAG_FLUTTER * FL * (0.3 + str);
  const out = FL * (str * Math.max(0.3, Math.abs(wx)) + (1 - str) * 0.3);
  const sag = FL * ((1 - str) * 0.9 + str * wy * 0.25);
  const top = c.y - L;
  const tipX = c.x + side * out;
  const tipY = top + sag + flutter * 0.3;
  ctx.fillStyle = P.FLAG;
  ctx.beginPath();
  ctx.moveTo(c.x, top);
  ctx.quadraticCurveTo((c.x + tipX) / 2, (top + tipY) / 2 + flutter, tipX, tipY);
  ctx.lineTo(tipX, tipY + drop * (0.55 + 0.45 * str));
  ctx.quadraticCurveTo((c.x + tipX) / 2, top + drop + (tipY - top) / 2 + flutter, c.x, top + drop);
  ctx.closePath();
  ctx.fill();
}

/** Aim aid: thin dashed line to the club's full distance and a small landing circle. */
export function drawAim(ctx: Ctx, cam: Camera, ball: BallState, aimRad: number, distYd: number): void {
  const b = cam.worldToScreen(ball.pos, tmpA);
  const bx = b.x;
  const by = b.y;
  tmpB.x = ball.pos.x + Math.cos(aimRad) * distYd;
  tmpB.y = ball.pos.y + Math.sin(aimRad) * distYd;
  const l = cam.worldToScreen(tmpB, tmpA);
  const r = Math.min(P.AIM_CIRCLE_MAX_PX, Math.max(P.AIM_CIRCLE_MIN_PX, P.AIM_CIRCLE_YD * cam.pose.zoom));
  const dx = l.x - bx;
  const dy = l.y - by;
  const d = Math.hypot(dx, dy);
  const startGap = ballRadiusPx(cam, 0) * 2.5;
  if (d > r + startGap) {
    ctx.strokeStyle = P.AIM_LINE;
    ctx.lineWidth = P.AIM_LINE_PX;
    ctx.setLineDash(P.AIM_DASH_PX);
    ctx.beginPath();
    ctx.moveTo(bx + (dx / d) * startGap, by + (dy / d) * startGap);
    ctx.lineTo(l.x - (dx / d) * r, l.y - (dy / d) * r);
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
  }
  ctx.beginPath();
  ctx.arc(l.x, l.y, r, 0, Math.PI * 2);
  ctx.fillStyle = P.AIM_CIRCLE_FILL;
  ctx.fill();
  ctx.strokeStyle = P.AIM_CIRCLE;
  ctx.lineWidth = P.AIM_LINE_PX;
  ctx.stroke();
}

const NO_DASH: number[] = [];
