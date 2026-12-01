// Per-frame scene pieces: water highlights, slope marks, ball, pin, aim aid. No allocation per
// frame: per-hole data is built in buildSceneData, everything else reuses module scratch.
import { Surface, type BallState, type Hole, type Vec2 } from '../core/types';
import { fieldSlope } from '../gen/green';
import { hash2, holeSeed } from './noise';
import { makeCanvas, tracePoly, SUN_X, SUN_Y } from './bake';
import type { Camera } from './camera';
import * as P from './palette';
import { PLAYER_NEAR_YD, PUTT_PATH_FULL_FRAC } from './tuning';
import * as T from './tuning';
import { makeMarks, MARK_COUNT, paintBall } from './ball';
import { makeCupDrop, restInCup, rollMarks, spinMarks, startCupDrop, stepCupDrop, turnMarks } from './roll';
import { CUP_RADIUS_MUL, REAL_CUP_RADIUS_YD } from '../sim/tuning';
import { cupDipYd, cupLens, mix, puttBallRadiusPx, puttCupRadiusPx, puttViewWeight } from './cupView';

type Ctx = CanvasRenderingContext2D;

export interface SceneData {
  water: Path2D | null;
  waterBox: { x0: number; y0: number; x1: number; y1: number };
  /** Slope marks: x, y, ux, uy (unit downhill), rate (lives per second), phase, strength (0..1), rank (0..1, thinning order), 8 floats each. */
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
  const sp = P.SLOPE_MARK_GRID_YD;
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
        const speed = Math.min(P.SLOPE_MARK_MAX_SPEED_PX, Math.max(P.SLOPE_MARK_MIN_SPEED_PX, m * P.SLOPE_MARK_SPEED_PX));
        const strength = Math.min(1, (m - P.SLOPE_MARK_MIN_SLOPE) / (P.SLOPE_MARK_FULL_SLOPE - P.SLOPE_MARK_MIN_SLOPE));
        const rank = (bayer8(i, j) + 0.5) / 64;
        out.push(px, py, s.x / m, s.y / m, speed / P.SLOPE_MARK_TRAVEL_PX, hash2(seed ^ 0x1234, i, j), strength, rank);
      }
    }
  }
  return { marks: Float32Array.from(out), count: out.length / MARK_STRIDE };
}

const MARK_STRIDE = 8; // floats per slope mark

/** Ordered-dither rank 0..63 of grid cell (i, j): any leading share of the ranks is spread evenly. */
export function bayer8(i: number, j: number): number {
  let v = 0;
  for (let b = 0; b < 3; b++) v = (v << 2) | ((((i >> b) ^ (j >> b)) & 1) << 1) | ((j >> b) & 1);
  return v;
}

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

/** What the slope marks keep clear of and how far they are thinned: set while the ball rests. */
export interface SlopeMarkRef {
  from: Vec2; // resting ball, yards
  to: Vec2; // cup, yards
  zoom: number; // CSS px per yard the marks are thinned for
}

let markVis = new Int32Array(0); // indices of the marks drawn this frame

/** Share (0..1) of the fine mark grid drawn at this zoom so marks land about SLOPE_MARK_SPACING_PX apart. */
export function slopeMarkKeep(zoom: number): number {
  const k = (P.SLOPE_MARK_GRID_YD * zoom) / P.SLOPE_MARK_SPACING_PX;
  return Math.min(1, k * k);
}

/** Squared distance from (px, py) to the segment a-b. */
function segDist2(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
  const ex = px - a.x - dx * t;
  const ey = py - a.y - dy * t;
  return ex * ex + ey * ey;
}

/**
 * Teardrop streaks, round head downhill and tail pointing uphill, that drift downhill speeding up
 * as they go and fade in and out; steeper ground gives longer, brighter,
 * faster dashes. Context is in world yards; sizes and drift are screen px at this zoom (CSS px
 * per yard). The grid is thinned for ref.zoom and kept clear of the ball-to-cup line.
 * With proj (the player view) the context is in screen CSS px instead and each dash is projected.
 */
export function drawSlopeMarks(ctx: Ctx, data: SceneData, time: number, zoom: number, ref: SlopeMarkRef, proj?: Camera): void {
  const m = data.marks;
  if (markVis.length < data.markCount) markVis = new Int32Array(data.markCount);
  const keep = slopeMarkKeep(ref.zoom);
  const clear = P.SLOPE_MARK_CLEAR_PX / zoom;
  const clear2 = clear * clear;
  let nVis = 0;
  for (let i = 0; i < data.markCount; i++) {
    const o = i * MARK_STRIDE;
    if (m[o + 7] >= keep) continue;
    if (segDist2(m[o], m[o + 1], ref.from, ref.to) < clear2) continue;
    markVis[nVis++] = i;
  }
  const full = P.SLOPE_MARK_LEN_PX / zoom;
  const travel = P.SLOPE_MARK_TRAVEL_PX / zoom;
  const L = P.SLOPE_MARK_LEVELS;
  // Head radius: screen px in the player view (drawn in screen space), world yards from above.
  const r = (proj ? P.SLOPE_MARK_HEAD_PX : P.SLOPE_MARK_HEAD_PX / zoom) / 2;
  ctx.save();
  ctx.fillStyle = P.SLOPE_MARK;
  for (let level = 0; level < L; level++) {
    const k = L > 1 ? level / (L - 1) : 1;
    const peak = P.SLOPE_MARK_ALPHA_MIN + (P.SLOPE_MARK_ALPHA - P.SLOPE_MARK_ALPHA_MIN) * k;
    for (let band = 0; band < P.SLOPE_MARK_BANDS; band++) {
      ctx.beginPath();
      for (let v = 0; v < nVis; v++) {
        const o = markVis[v] * MARK_STRIDE;
        const s = m[o + 6];
        if (Math.min(L - 1, Math.round(s * (L - 1))) !== level) continue;
        const t = time * m[o + 4] + m[o + 5];
        const f = t - Math.floor(t);
        if (Math.min(P.SLOPE_MARK_BANDS - 1, Math.floor(f * P.SLOPE_MARK_BANDS)) !== band) continue;
        const len = full * (P.SLOPE_MARK_LEN_MIN_FRAC + (1 - P.SLOPE_MARK_LEN_MIN_FRAC) * s);
        // Starts slow and speeds up, like something rolling away downhill.
        const along = (Math.pow(f, P.SLOPE_MARK_ACCEL) - 0.5) * travel;
        const ux = m[o + 2];
        const uy = m[o + 3];
        const hx = m[o] + ux * (along + len / 2); // head: the downhill end
        const hy = m[o + 1] + uy * (along + len / 2);
        let tx = hx - ux * len; // tail: the uphill end, tapered to a point
        let ty = hy - uy * len;
        let ax = hx;
        let ay = hy;
        if (proj) {
          tmpA.x = hx;
          tmpA.y = hy;
          if (proj.depthAt(tmpA) < PLAYER_NEAR_YD) continue;
          const h = proj.worldToScreen(tmpA, tmpB);
          ax = h.x;
          ay = h.y;
          tmpA.x = tx;
          tmpA.y = ty;
          const tl = proj.worldToScreen(tmpA, tmpB);
          tx = tl.x;
          ty = tl.y;
        }
        traceStreak(ctx, tx, ty, ax, ay, r);
      }
      ctx.globalAlpha = peak * Math.sin((Math.PI * (band + 0.5)) / P.SLOPE_MARK_BANDS);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Add a teardrop to the path: a point at the tail (tx, ty) widening to a round head of radius r at (hx, hy). */
function traceStreak(ctx: Ctx, tx: number, ty: number, hx: number, hy: number, r: number): void {
  const dx = hx - tx;
  const dy = hy - ty;
  const d = Math.hypot(dx, dy);
  if (d <= r) {
    // Seen end-on (running straight toward or away from the eye): just the head.
    ctx.moveTo(hx + r, hy);
    ctx.arc(hx, hy, r, 0, Math.PI * 2);
    return;
  }
  const a = Math.atan2(dy, dx);
  const side = Math.asin(r / d); // tangent from the tail to the head circle
  ctx.moveTo(tx, ty);
  ctx.arc(hx, hy, r, a - Math.PI / 2 - side, a + Math.PI / 2 + side);
  ctx.closePath();
}

// ---- Screen-space pieces (context in CSS px scaled by dpr) ----

const tmpA: Vec2 = { x: 0, y: 0 };
const tmpB: Vec2 = { x: 0, y: 0 };

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Radius (yd) inside which the sim drops a slow ball; mirrors the test in sim/step.ts. */
export function captureRadiusYd(cupRadius: number): number {
  return Math.max(cupRadius, REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL);
}

/** Drawn cup radius in CSS px: the true capture size, but never below CUP_MIN_PX. */
export function cupDrawRadiusPx(zoom: number, captureYd: number): number {
  return Math.max(P.CUP_MIN_PX, captureYd * zoom);
}

/** Locator strength 0..1: full while the cup is held well above its true size, gone once true size reaches the minimum. */
export function cupLocatorWeight(zoom: number, captureYd: number): number {
  return 1 - smoothstep(P.CUP_LOCATOR_FADE_FROM, 1, (captureYd * zoom) / P.CUP_MIN_PX);
}

/** Cup enlargement target: CUP_APPROACH_MUL while playing to the green, 1 (its putting size, see cupView) when putting. */
export function cupApproachMul(putting: boolean): number {
  return putting ? 1 : P.CUP_APPROACH_MUL;
}

/** How flat the cup is drawn: the ground's squash, but never flatter than CUP_SQUASH_MIN so it reads as a hole. */
export function cupSquash(groundSquash: number): number {
  return Math.max(P.CUP_SQUASH_MIN, groundSquash);
}

/**
 * Pole length on screen, CSS px. From above it is a marker held between POLE_MIN_PX and POLE_MAX_PX;
 * in the player view it stands at its true height so it grows as you close in, up to a share of the view.
 */
export function pinLengthPx(zoom: number, perspective: boolean, viewH: number): number {
  const max = perspective ? Math.max(P.POLE_MAX_PX, viewH * P.POLE_MAX_VIEW_FRAC) : P.POLE_MAX_PX;
  return Math.min(max, Math.max(P.POLE_MIN_PX, P.POLE_YD * zoom));
}

/** Pole width, CSS px: thickens with its length so a tall close-up pole is not a hairline. */
export function pinWidthPx(lengthPx: number): number {
  return Math.max(P.POLE_PX, lengthPx * P.POLE_WIDTH_FRAC);
}

/** Pin (pole and flag) alpha target: tended (0) when the ball is near the cup in the putting view, else 1. */
export function pinTendTarget(distYd: number, putting: boolean): number {
  return putting ? smoothstep(P.PIN_TEND_NEAR_YD, P.PIN_TEND_FAR_YD, distYd) : 1;
}

/** Moves cur toward target by at most perS * dt. */
export function approach(cur: number, target: number, dt: number, perS: number): number {
  const step = perS * dt;
  return target > cur ? Math.min(target, cur + step) : Math.max(target, cur - step);
}

/** Ball radius in CSS px: exaggerated from afar, easing to true size (true proportion to the cup) close up. */
export function ballRadiusPxFor(zoom: number, z: number): number {
  const far = Math.min(P.BALL_MAX_PX, Math.max(P.BALL_MIN_PX, P.BALL_RADIUS_YD * zoom));
  const near = Math.max(P.BALL_MIN_PX, P.BALL_TRUE_RADIUS_YD * zoom);
  const base = far + (near - far) * smoothstep(P.BALL_TRUE_FROM_ZOOM, P.BALL_TRUE_FULL_ZOOM, zoom);
  return base * (1 + Math.max(0, z) * P.BALL_GROW_PER_YD);
}

/** Ball radius at ground point p; the player view shows height by position, so it does not grow. */
function ballRadiusPx(cam: Camera, p: Vec2, z: number): number {
  const zoom = cam.scaleAt(p);
  const far = ballRadiusPxFor(zoom, cam.perspective ? 0 : z);
  // Putting: sized against the cup instead, so the two keep one proportion.
  return fx.puttT > 0 ? mix(far, puttBallRadiusPx(zoom, fx.cap, cam.perspective ? 0 : z), fx.puttT) : far;
}

/**
 * Renderer-only state for the ball and the cup: which way up the ball is, the drop into the cup,
 * the eased pin and locator alphas. Updated once a frame by drawCup (call it before the ball);
 * drawBall, drawBallShadow and drawPin read it.
 */
const fx = {
  prevPhase: '' as BallState['phase'] | '',
  fromX: 0, // the free ball's spot last frame (where a drop starts), world yards
  fromY: 0,
  velX: 0, // and its velocity then, yards per second
  velY: 0,
  lastT: NaN,
  pinA: 1,
  locA: 0,
  cupX: 0, // cup centre, world yards
  cupY: 0,
  cupSX: 0, // cup centre on screen, CSS px
  cupSY: 0,
  cupR: 1, // drawn cup radius, CSS px
  cupSq: 1, // how flat the cup is drawn (1 from above)
  cupMag: 1, // drawn cup size over its true size at this zoom (above 1 from far away)
  cupMul: 1, // eased approach enlargement of the cup (see cupApproachMul)
  puttT: 0, // 0 playing to the green .. 1 putting (cup and ball at their putting sizes), follows cupMul
  cap: REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL, // the cup's capture radius, yards
  markA: 1, // marking strength 0..1: falls away while the ball turns too fast to read
};
const marks = makeMarks(); // which way up the ball is
const drop = makeCupDrop(); // the holed ball's trip over the lip and down

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Once a frame: turn the ball's markings with its roll, and run the drop once it is holed. */
function advanceBall(cam: Camera, ball: BallState, dt: number, snap: boolean, cap: number): void {
  let rate = 0; // drawn turn, radians per second
  if (ball.phase === 'holed') {
    if (fx.prevPhase !== 'holed') {
      // The drop uses the ball at the size it is drawn against the cup, so it sits on the drawn rim.
      tmpC.x = fx.fromX;
      tmpC.y = fx.fromY;
      const rel = Math.min(T.CUP_BALL_MAX_FRAC, Math.max(P.BALL_TRUE_RADIUS_YD / cap, ballRadiusPx(cam, tmpC, 0) / fx.cupR));
      if (fx.prevPhase === '' || snap) restInCup(drop, cap, rel * cap);
      else startCupDrop(drop, fx.fromX - fx.cupX, fx.fromY - fx.cupY, fx.velX, fx.velY, cap, rel * cap);
    } else {
      stepCupDrop(drop, dt);
    }
    spinMarks(marks, MARK_COUNT, drop.wx, drop.wy, drop.wz, dt * T.BALL_ROLL_GEAR);
    rate = Math.hypot(drop.wx, drop.wy, drop.wz) * T.BALL_ROLL_GEAR;
  } else {
    if (!snap && dt > 0) {
      if (ball.phase === 'roll') {
        // No slipping at the size it is drawn: far away the big ball turns slowly, close up truly.
        const dx = ball.pos.x - fx.fromX;
        const dy = ball.pos.y - fx.fromY;
        const rYd = ballRadiusPx(cam, ball.pos, 0) / cam.scaleAt(ball.pos);
        rollMarks(marks, MARK_COUNT, dx, dy, rYd, T.BALL_ROLL_GEAR);
        rate = (Math.hypot(dx, dy) / rYd / dt) * T.BALL_ROLL_GEAR;
      } else if (ball.phase === 'flight' && ball.spin > 0) {
        const v = Math.hypot(ball.vel.x, ball.vel.y);
        if (v > 0) turnMarks(marks, MARK_COUNT, ball.vel.y / v, -ball.vel.x / v, 0, T.BALL_FLIGHT_SPIN_RAD_S * dt);
        rate = T.BALL_FLIGHT_SPIN_RAD_S;
      }
    }
    fx.fromX = ball.pos.x;
    fx.fromY = ball.pos.y;
    fx.velX = ball.vel.x;
    fx.velY = ball.vel.y;
  }
  fx.prevPhase = ball.phase;
  const target = 1 - smoothstep(T.BALL_MARK_BLUR_FROM, T.BALL_MARK_BLUR_FULL, rate);
  fx.markA = snap ? target : approach(fx.markA, target, dt, T.BALL_MARK_FADE_PER_S);
}

/** Where to draw ground point p (z yards up) near the cup: pushed out wherever the cup is drawn bigger than true (cupView's lens). */
function lensPos(out: Vec2, p: Vec2, z: number): Vec2 {
  return cupLens(out, p.x, p.y, fx.cupX, fx.cupY, fx.cap, fx.cupMag, z);
}

/** World point under the dropping ball. Far away the cup is drawn bigger than true, and the drop is stretched to match. */
function dropPos(out: Vec2): Vec2 {
  return cupLens(out, fx.cupX + drop.x, fx.cupY + drop.y, fx.cupX, fx.cupY, drop.rc, fx.cupMag);
}

const tmpC: Vec2 = { x: 0, y: 0 };

/** Ball shadow: offset along the sun's shadow direction by height, fading as it rises. */
export function drawBallShadow(ctx: Ctx, cam: Camera, ball: BallState): void {
  let pos = ball.pos;
  let fade = 1;
  if (ball.phase === 'holed') {
    // Over the hole there is less and less green under the ball to shade.
    fade = clamp01(drop.h / drop.rb);
    if (fade <= 0) return;
    pos = dropPos(tmpC);
  } else pos = lensPos(tmpC, pos, ball.z);
  const z = Math.max(0, ball.z);
  tmpA.x = pos.x + SUN_X * z * P.BALL_SHADOW_LEN;
  tmpA.y = pos.y + SUN_Y * z * P.BALL_SHADOW_LEN;
  const s = cam.worldToScreen(tmpA, tmpB);
  const r = ballRadiusPx(cam, tmpA, 0);
  const sq = cam.squashAt(tmpA);
  const a = (fade * P.BALL_SHADOW_ALPHA) / (1 + z / P.BALL_SHADOW_FADE_YD);
  ctx.fillStyle = P.BALL_SHADOW;
  ctx.globalAlpha = a * 0.5;
  ctx.beginPath();
  ctx.ellipse(s.x + r * 0.15, s.y + r * 0.15 * sq, r * 1.35, r * 1.35 * sq, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = a * 0.6;
  ctx.beginPath();
  ctx.ellipse(s.x + r * 0.1, s.y + r * 0.1 * sq, r, r * sq, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * The ball: a lit sphere whose markings turn as it rolls. Once holed it is drawn where the drop
 * has it: tipping over the lip, then down the hole, hidden by the near edge in the player view
 * and lying in the cup's shade on the bottom from above.
 */
export function drawBall(ctx: Ctx, cam: Camera, ball: BallState): void {
  const persp = cam.perspective;
  let pos = ball.pos;
  let lift = Math.max(0, ball.z); // yards from the green up to the underside of the ball
  let r: number;
  let deep = 0; // 0 on the green .. 1 on the bottom of the cup
  let clip = false;
  if (ball.phase === 'holed') {
    pos = dropPos(tmpC);
    const rn = ballRadiusPx(cam, pos, 0);
    const tip = clamp01((drop.rb - drop.h) / drop.rb);
    deep = clamp01((drop.rb - drop.h) / T.CUP_DEPTH_YD);
    // A ball drawn bigger than true shrinks to fit the hole as it tips in.
    r = rn + (Math.min(rn, (fx.cupR * drop.rb) / drop.rc) - rn) * tip;
    if (!persp) r *= 1 - (1 - P.HOLE_DROP_END_SCALE) * deep;
    lift = (drop.h - drop.rb) * fx.cupMag;
    clip = persp && drop.h < drop.rb;
  } else {
    pos = lensPos(tmpC, pos, ball.z);
    r = ballRadiusPx(cam, pos, ball.z);
    // Too fast to drop, but it still sinks a little on its way across the hole.
    const dip = ball.phase === 'roll' && lift === 0
      ? cupDipYd(ball.pos.x - fx.cupX, ball.pos.y - fx.cupY, ball.vel.x, ball.vel.y, fx.cap, (r / fx.cupR) * fx.cap) : 0;
    if (dip > 0) {
      lift = -dip * fx.cupMag;
      deep = clamp01(dip / T.CUP_DEPTH_YD);
      clip = persp;
    }
  }
  if (clip) {
    // What is below the green shows only through the mouth of the hole.
    const g = cam.worldToScreen(pos, tmpA);
    ctx.save();
    ctx.beginPath();
    ctx.rect(g.x - r * 3, g.y - r * 6, r * 6, r * 6);
    ctx.moveTo(fx.cupSX + fx.cupR, fx.cupSY);
    ctx.ellipse(fx.cupSX, fx.cupSY, fx.cupR, fx.cupR * fx.cupSq, 0, 0, Math.PI * 2);
    ctx.clip();
  }
  const s = cam.worldToScreen(pos, tmpB, lift + (persp ? r / cam.scaleAt(pos) : 0));
  // The eye looks straight down from above, and down a shallow slope in the player view.
  const sq = persp ? cam.squashAt(pos) : 0;
  const len = Math.hypot(1, sq);
  paintBall(ctx, s.x, s.y, r, cam.pose.rot, persp ? sq / len : 1, persp ? 1 / len : 0, marks, fx.markA);
  if (deep > 0) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.globalAlpha = P.HOLE_DROP_DARKEN * deep;
    ctx.fillStyle = P.CUP_DEEP;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (clip) ctx.restore();
}

/** Shadow direction (where shadows fall) in screen space for the camera's rotation. */
function screenShadowDir(cam: Camera, out: Vec2): Vec2 {
  const cr = Math.cos(cam.pose.rot);
  const sr = Math.sin(cam.pose.rot);
  out.x = SUN_X * cr - SUN_Y * sr;
  out.y = SUN_X * sr + SUN_Y * cr;
  return out;
}

const shDir: Vec2 = { x: 0, y: 0 };

/**
 * The cup as a hole in the ground (turf rim, lit far wall, soft shadow on the sun side), plus the
 * breathing locator in the putting view while the cup is held at its minimum size. Call once a
 * frame before the ball: it also turns the ball, advances the holing drop and the pin and locator fades.
 */
export function drawCup(ctx: Ctx, cam: Camera, hole: Hole, ball: BallState, putting: boolean, time: number): void {
  const gap = time - fx.lastT;
  const snap = !(gap >= 0 && gap <= 0.5);
  const dt = snap ? 0 : gap;
  fx.lastT = time;

  const zoom = cam.scaleAt(hole.cup);
  const cap = captureRadiusYd(hole.cupRadius);
  const holed = ball.phase === 'holed';
  const dist = holed ? 0 : Math.hypot(ball.pos.x - hole.cup.x, ball.pos.y - hole.cup.y);
  const pinT = pinTendTarget(dist, putting);
  const locT = putting && !holed ? cupLocatorWeight(zoom, cap) : 0;
  fx.pinA = snap ? pinT : approach(fx.pinA, pinT, dt, P.PIN_FADE_PER_S);
  fx.locA = snap ? locT : approach(fx.locA, locT, dt, P.CUP_LOCATOR_FADE_PER_S);
  const mulT = cupApproachMul(putting);
  // A holed ball's cup keeps the size it was holed at (no swelling under the ball when the view moves on).
  if (snap || !holed) fx.cupMul = snap ? mulT : approach(fx.cupMul, mulT, dt, P.CUP_APPROACH_EASE_PER_S);
  fx.puttT = puttViewWeight(fx.cupMul);
  fx.cap = cap;

  const c = cam.worldToScreen(hole.cup, tmpB);
  const R = mix(cupDrawRadiusPx(zoom, cap) * P.CUP_APPROACH_MUL, puttCupRadiusPx(zoom, cap), fx.puttT);
  const sh = screenShadowDir(cam, shDir);
  const TAU = Math.PI * 2;
  const sq = cam.perspective ? cupSquash(cam.squashAt(hole.cup)) : 1;
  fx.cupX = hole.cup.x;
  fx.cupY = hole.cup.y;
  fx.cupSX = c.x;
  fx.cupSY = c.y;
  fx.cupR = R;
  fx.cupSq = sq;
  fx.cupMag = R / (cap * zoom);
  advanceBall(cam, ball, dt, snap, cap);
  if (sq < 1) {
    // Player view: the cup lies on the ground, so it is drawn flattened about its centre.
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, sq);
    ctx.translate(-c.x, -c.y);
  }

  // Cut-turf rim just outside the hole.
  ctx.fillStyle = P.CUP_RIM;
  ctx.beginPath();
  ctx.arc(c.x, c.y, R + Math.max(P.CUP_RIM_MIN_PX, R * P.CUP_RIM_FRAC), 0, TAU);
  ctx.fill();
  // Lit far wall, then the shadow pushed toward the sun (shadows fall along +sh, the sun is at -sh).
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, R, 0, TAU);
  ctx.fillStyle = P.CUP_WALL;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = P.CUP_DEEP;
  ctx.globalAlpha = P.CUP_SHADE_SOFT_A;
  ctx.beginPath();
  ctx.arc(c.x - sh.x * R * P.CUP_SHADE_SOFT_OFFSET, c.y - sh.y * R * P.CUP_SHADE_SOFT_OFFSET, R, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(c.x - sh.x * R * P.CUP_SHADE_OFFSET, c.y - sh.y * R * P.CUP_SHADE_OFFSET, R, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Far-away locator: a soft pale ring breathing slowly around the cup.
  if (fx.locA > 0.01) {
    const breath = Math.sin((time * TAU) / P.CUP_LOCATOR_PERIOD_S);
    const ringR = R * P.CUP_LOCATOR_RING_MUL * (1 + P.CUP_LOCATOR_BREATH * breath);
    const a = fx.locA * P.CUP_LOCATOR_ALPHA * (0.65 + 0.35 * breath);
    ctx.strokeStyle = P.CUP_LOCATOR;
    ctx.beginPath();
    ctx.arc(c.x, c.y, ringR, 0, TAU);
    ctx.globalAlpha = a * 0.35;
    ctx.lineWidth = P.CUP_LOCATOR_PX * 3;
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.lineWidth = P.CUP_LOCATOR_PX;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (sq < 1) ctx.restore();
}

/**
 * Pole (drawn screen-up, away from the viewer), its shadow, and a flag leaning with the wind. The
 * cup itself is drawn by drawCup; near the cup in the putting view the pin fades out (tended).
 * alpha thins the whole pin (the player view's see-through pin behind a hill).
 */
export function drawPin(ctx: Ctx, cam: Camera, hole: Hole, time: number, alpha = 1): void {
  if (fx.pinA * alpha <= 0.01) return;
  const c = cam.worldToScreen(hole.cup, tmpB);
  const zoom = cam.scaleAt(hole.cup);
  ctx.globalAlpha = fx.pinA * alpha;

  const L = pinLengthPx(zoom, cam.perspective, cam.h);
  const poleW = pinWidthPx(L);
  const rot = cam.pose.rot;
  // Pole shadow on the ground, along the sun direction (projected, so it lies flat in the player view).
  const k = (L * 0.75) / zoom;
  tmpA.x = hole.cup.x + SUN_X * k;
  tmpA.y = hole.cup.y + SUN_Y * k;
  const e = cam.worldToScreen(tmpA, tmpC);
  ctx.strokeStyle = P.POLE_SHADOW;
  ctx.lineWidth = poleW * 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  ctx.lineTo(e.x, e.y);
  ctx.stroke();

  ctx.strokeStyle = P.POLE;
  ctx.lineWidth = poleW;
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
  ctx.globalAlpha = 1;
}

const aimW: Vec2 = { x: 0, y: 0 };
const aimS: Vec2 = { x: 0, y: 0 };

/** Aim aid: thin dashed line to the club's full distance and a small landing circle. */
export function drawAim(ctx: Ctx, cam: Camera, ball: BallState, aimRad: number, distYd: number): void {
  const b = cam.worldToScreen(lensPos(tmpC, ball.pos, ball.z), tmpA);
  const bx = b.x;
  const by = b.y;
  const startGap = ballRadiusPx(cam, ball.pos, 0) * 2.5;
  tmpB.x = ball.pos.x + Math.cos(aimRad) * distYd;
  tmpB.y = ball.pos.y + Math.sin(aimRad) * distYd;
  const r = Math.min(P.AIM_CIRCLE_MAX_PX, Math.max(P.AIM_CIRCLE_MIN_PX, P.AIM_CIRCLE_YD * cam.scaleAt(tmpB)));
  const sq = cam.squashAt(tmpB); // the landing circle lies on the ground
  const l = cam.worldToScreen(tmpB, tmpA);
  const dx = l.x - bx;
  const dy = l.y - by;
  const d = Math.hypot(dx, dy);
  // Circle edge along the line (an ellipse in the player view).
  const re = d > 0 ? 1 / Math.hypot(dx / d / r, dy / d / (r * sq)) : r;
  if (d > re + startGap) {
    ctx.strokeStyle = P.AIM_LINE;
    ctx.lineWidth = P.AIM_LINE_PX;
    ctx.setLineDash(P.AIM_DASH_PX);
    ctx.beginPath();
    if (cam.terrainOn) {
      // Player view over hills: the line lies on the ground, so it rides up and down with it.
      // Pieces are shorter near the ball, where a yard covers the most screen.
      const lx = l.x;
      const ly = l.y;
      ctx.moveTo(bx + (dx / d) * startGap, by + (dy / d) * startGap);
      for (let i = 1; i <= T.PLAYER_AIM_LINE_STEPS; i++) {
        const t = (i / T.PLAYER_AIM_LINE_STEPS) ** 2;
        aimW.x = ball.pos.x + (tmpB.x - ball.pos.x) * t;
        aimW.y = ball.pos.y + (tmpB.y - ball.pos.y) * t;
        const p = cam.worldToScreen(aimW, aimS);
        if (Math.hypot(p.x - bx, p.y - by) <= startGap) continue;
        if (Math.hypot((p.x - lx) / r, (p.y - ly) / (r * sq)) < 1) break;
        ctx.lineTo(p.x, p.y);
      }
    } else {
      ctx.moveTo(bx + (dx / d) * startGap, by + (dy / d) * startGap);
      ctx.lineTo(l.x - (dx / d) * re, l.y - (dy / d) * re);
    }
    ctx.stroke();
    ctx.setLineDash(NO_DASH);
  }
  ctx.beginPath();
  ctx.ellipse(l.x, l.y, r, r * sq, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.AIM_CIRCLE_FILL;
  ctx.fill();
  ctx.strokeStyle = P.AIM_CIRCLE;
  ctx.lineWidth = P.AIM_LINE_PX;
  ctx.stroke();
}

const NO_DASH: number[] = [];

/** A predicted putt roll: count x, y pairs in yards, start first, stop last (sim PuttPredictor). */
export interface PuttPathView {
  readonly pts: Float32Array;
  readonly count: number;
}

let pathPx = new Float32Array(0); // screen x, y per path point
let pathLen = new Float32Array(0); // screen px along the path to each point

/** Trace the stretch of the path from s0 to s1 screen px along it (one subpath). */
function traceSpan(ctx: Ctx, n: number, s0: number, s1: number): void {
  let started = false;
  for (let i = 1; i < n; i++) {
    const a = pathLen[i - 1];
    const b = pathLen[i];
    if (b <= s0) continue;
    if (a >= s1) break;
    const seg = b - a || 1;
    const ax = pathPx[(i - 1) * 2], ay = pathPx[(i - 1) * 2 + 1];
    const bx = pathPx[i * 2], by = pathPx[i * 2 + 1];
    if (!started) {
      const t = Math.max(0, (s0 - a) / seg);
      ctx.moveTo(ax + (bx - ax) * t, ay + (by - ay) * t);
      started = true;
    }
    const t = Math.min(1, (s1 - a) / seg);
    ctx.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t);
  }
}

/**
 * Putting aim aid: the predicted roll as a dashed line that bends with the slope, drawn at full
 * strength for PUTT_PATH_FULL_FRAC of its length and fading out over the rest, and a small stop
 * marker where the ball would come to rest (shown only while the whole path is at full strength).
 */
export function drawPuttPath(ctx: Ctx, cam: Camera, path: PuttPathView): void {
  const n = path.count;
  if (n < 1) return;
  if (pathPx.length < n * 2) {
    pathPx = new Float32Array(n * 2);
    pathLen = new Float32Array(n);
  }
  let total = 0;
  for (let i = 0; i < n; i++) {
    tmpB.x = path.pts[i * 2];
    tmpB.y = path.pts[i * 2 + 1];
    const s = cam.worldToScreen(lensPos(tmpB, tmpB, 0), tmpA);
    pathPx[i * 2] = s.x;
    pathPx[i * 2 + 1] = s.y;
    if (i > 0) total += Math.hypot(s.x - pathPx[i * 2 - 2], s.y - pathPx[i * 2 - 1]);
    pathLen[i] = total;
  }
  const full = Math.min(1, Math.max(0, PUTT_PATH_FULL_FRAC));
  const r = P.PUTT_STOP_PX;
  tmpB.x = path.pts[0];
  tmpB.y = path.pts[1];
  const startGap = ballRadiusPx(cam, tmpB, 0) * 2.5;
  const endGap = full >= 1 ? r + P.PUTT_STOP_GAP_PX : 0;
  const s0 = startGap;
  const s1 = total - endGap;
  ctx.save();
  if (s1 > s0) {
    ctx.strokeStyle = P.PUTT_PATH;
    ctx.lineWidth = P.PUTT_PATH_PX;
    ctx.lineCap = 'round';
    ctx.setLineDash(P.PUTT_PATH_DASH_PX);
    const fadeAt = Math.max(s0, total * full);
    if (fadeAt > s0) {
      ctx.beginPath();
      traceSpan(ctx, n, s0, Math.min(fadeAt, s1));
      ctx.stroke();
    }
    const steps = P.PUTT_PATH_FADE_STEPS;
    const span = (s1 - fadeAt) / steps;
    for (let k = 0; k < steps && span > 0; k++) {
      const a = fadeAt + span * k;
      ctx.globalAlpha = 1 - (k + 0.5) / steps;
      ctx.lineDashOffset = a - s0; // keeps the dashes in step with the full-strength part
      ctx.beginPath();
      traceSpan(ctx, n, a, a + span);
      ctx.stroke();
    }
    ctx.setLineDash(NO_DASH);
    ctx.lineDashOffset = 0;
  }
  if (full >= 1) {
    ctx.globalAlpha = 1;
    const ex = pathPx[(n - 1) * 2];
    const ey = pathPx[(n - 1) * 2 + 1];
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.fillStyle = P.PUTT_STOP_FILL;
    ctx.fill();
    ctx.strokeStyle = P.PUTT_STOP;
    ctx.lineWidth = P.PUTT_PATH_PX;
    ctx.stroke();
  }
  ctx.restore();
}
