// The ball itself: a lit white sphere with a printed line and two small dots that turn as it
// rolls (render/roll.ts keeps which way up it is). Drawn in CSS px; the same code serves the view
// from above and the player view, which differ only in the pitch they look down at.
import { makeCanvas, SUN_X, SUN_Y } from './bake';
import * as P from './palette';

type Ctx = CanvasRenderingContext2D;

const LINE_N = 7; // points along the long line
const CROSS_N = 5; // points along the short line on the far side
const DOT_N = 2;
export const MARK_COUNT = LINE_N + CROSS_N + DOT_N;

/** A new ball's markings as unit vectors (x, y, z each): the long line over the top, the short line under it, a dot on each side. */
export function makeMarks(): Float64Array {
  const v = new Float64Array(MARK_COUNT * 3);
  let o = 0;
  for (let i = 0; i < LINE_N; i++) {
    const a = (i / (LINE_N - 1) - 0.5) * 2 * P.BALL_LINE_HALF_RAD;
    v[o++] = Math.sin(a);
    v[o++] = 0;
    v[o++] = Math.cos(a);
  }
  for (let i = 0; i < CROSS_N; i++) {
    const a = (i / (CROSS_N - 1) - 0.5) * 2 * P.BALL_CROSS_HALF_RAD;
    v[o++] = 0;
    v[o++] = Math.sin(a);
    v[o++] = -Math.cos(a);
  }
  v[o + 1] = 1;
  v[o + 4] = -1;
  return v;
}

const SPRITE_PX = 96; // shaded sphere sprite, drawn scaled to the ball
const SPRITE_R = SPRITE_PX / 2 - 2;
let sprite: HTMLCanvasElement | null = null;

/** The shaded sphere, lit from the top of the sprite; built once. */
function ballSprite(): HTMLCanvasElement {
  if (sprite) return sprite;
  sprite = makeCanvas(SPRITE_PX, SPRITE_PX);
  const t = sprite.getContext('2d')!;
  const c = SPRITE_PX / 2;
  const R = SPRITE_R;
  const g = t.createRadialGradient(c, c - R * P.BALL_HILITE_OFFSET, R * 0.05, c, c - R * 0.12, R * 1.18);
  g.addColorStop(0, P.BALL_HILITE);
  g.addColorStop(0.45, P.BALL);
  g.addColorStop(1, P.BALL_SHADE);
  t.fillStyle = g;
  t.beginPath();
  t.arc(c, c, R, 0, Math.PI * 2);
  t.fill();
  return sprite;
}

const px = new Float64Array(MARK_COUNT); // screen offset of each mark, in ball radii
const py = new Float64Array(MARK_COUNT);
const pf = new Float64Array(MARK_COUNT); // how squarely it faces the eye (under 0: on the far side)

/** Trace the visible stretches of marks i0..i0+n-1 as a line. */
function traceLine(ctx: Ctx, x: number, y: number, r: number, i0: number, n: number): void {
  let pen = false;
  for (let i = i0; i < i0 + n; i++) {
    if (pf[i] < P.BALL_MARK_EDGE) {
      pen = false;
      continue;
    }
    if (pen) ctx.lineTo(x + px[i] * r, y + py[i] * r);
    else ctx.moveTo(x + px[i] * r, y + py[i] * r);
    pen = true;
  }
}

/**
 * Paint the ball at (x, y) with radius r CSS px. rot is the camera's screen rotation; pitchSin and
 * pitchCos are of the angle the eye looks down at the ball (straight down from above: 1 and 0).
 * marks are its markings (unit vectors, world axes, z up), drawn at markAlpha (0 leaves it plain).
 */
export function paintBall(
  ctx: Ctx, x: number, y: number, r: number, rot: number, pitchSin: number, pitchCos: number, marks: Float64Array, markAlpha: number,
): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // Where the light falls on the disc: the sun is opposite the shadow direction, well up in the sky.
  const le = Math.cos(P.BALL_LIGHT_ELEV_RAD);
  const lxw = -SUN_X * le;
  const lyw = -SUN_Y * le;
  const lx = lxw * c - lyw * s;
  const ly = (lxw * s + lyw * c) * pitchSin - Math.sin(P.BALL_LIGHT_ELEV_RAD) * pitchCos;
  const k = (r * (SPRITE_PX / 2)) / SPRITE_R;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ly, lx) + Math.PI / 2);
  ctx.drawImage(ballSprite(), -k, -k, k * 2, k * 2);
  ctx.restore();

  const a = markAlpha * Math.min(1, Math.max(0, (r - P.BALL_MARK_MIN_PX) / (P.BALL_MARK_FULL_PX - P.BALL_MARK_MIN_PX)));
  if (a > 0.02) {
    for (let i = 0; i < MARK_COUNT; i++) {
      const vx = marks[i * 3];
      const vy = marks[i * 3 + 1];
      const vz = marks[i * 3 + 2];
      const near = vx * s + vy * c; // toward the eye along the ground
      px[i] = vx * c - vy * s;
      py[i] = near * pitchSin - vz * pitchCos;
      pf[i] = near * pitchCos + vz * pitchSin;
    }
    ctx.globalAlpha = a * P.BALL_MARK_ALPHA;
    ctx.strokeStyle = P.BALL_MARK;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(P.BALL_LINE_MIN_PX, r * P.BALL_LINE_FRAC);
    ctx.beginPath();
    traceLine(ctx, x, y, r, 0, LINE_N);
    traceLine(ctx, x, y, r, LINE_N, CROSS_N);
    ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = P.BALL_DOT;
    for (let i = LINE_N + CROSS_N; i < MARK_COUNT; i++) {
      if (pf[i] < P.BALL_MARK_EDGE) continue;
      // A round dot seen at an angle: squashed toward the edge of the disc.
      const dr = Math.max(P.BALL_LINE_MIN_PX * 0.5, r * P.BALL_DOT_FRAC);
      ctx.beginPath();
      ctx.ellipse(x + px[i] * r, y + py[i] * r, dr * Math.max(0.3, pf[i]), dr, Math.atan2(py[i], px[i]), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = P.BALL_RIM_PX;
  ctx.strokeStyle = P.BALL_RIM;
  ctx.stroke();
}
