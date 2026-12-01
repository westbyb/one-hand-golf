// Camera (DESIGN 8.2): world yards to screen CSS px and back, rotated so the aim points up.
// Pure maths, no DOM, so it can be tested. screen = anchor + zoom * R(rot) * (world - centre).
import type { BallState, Vec2 } from '../core/types';
import * as T from './tuning';

export type CameraMode = 'aiming' | 'flight' | 'putting' | 'overview' | 'green';

/**
 * Which camera the player picked: 'top' looks straight down (bird's eye); 'player' stands behind the
 * ball near eye height and looks along the aim in perspective. The map (overview) is always top-down.
 */
export type CameraView = 'top' | 'player';

export interface CameraPose {
  cx: number; // yards, world point shown at the anchor (player view: the ground point the eye looks past, the ball)
  cy: number;
  rot: number; // radians, screen rotation applied to world vectors
  zoom: number; // CSS px per yard (player view: across the screen at the focus point's distance)
  ax: number; // CSS px, screen anchor
  ay: number;
  back?: number; // yards, player view: eye stands this far behind the focus point
  eyeH?: number; // yards, player view: eye height above the ground
  hy?: number; // CSS px, player view: screen row of the horizon
}

/** Screen rotation that turns world direction aimRad (0 = +x, clockwise) into screen up. */
export function rotationForAim(aimRad: number): number {
  return -Math.PI / 2 - aimRad;
}

/**
 * Bounds of points in the frame rotated by rot (as the screen shows it), grown by pad yards on
 * every side: the centre back in world yards, the width across and the height up the screen.
 */
export function rotatedBounds(points: readonly Vec2[], rot: number, pad = 0): { cx: number; cy: number; w: number; h: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of points) {
    const rx = p.x * c - p.y * s;
    const ry = p.x * s + p.y * c;
    if (rx < x0) x0 = rx;
    if (rx > x1) x1 = rx;
    if (ry < y0) y0 = ry;
    if (ry > y1) y1 = ry;
  }
  if (!(x1 >= x0)) { x0 = x1 = y0 = y1 = 0; }
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  // Back to world: inverse rotation.
  return { cx: mx * c + my * s, cy: -mx * s + my * c, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

/** Zoom (px per yard) that puts a point fitYd ahead of the ball near the top of the view. */
export function fitZoom(viewH: number, fitYd: number, anchorFrac = T.BALL_ANCHOR_Y): number {
  return ((anchorFrac - T.AIM_TOP_MARGIN) * viewH) / fitYd;
}

/**
 * Putting zoom (px per yard) for a putt of dYd yards. Aimed straight at the cup, the cup lands
 * PUTT_CUP_Y down the screen with the ball at BALL_ANCHOR_Y; aimed up to PUTT_FRAME_AIM_RAD off it,
 * the cup still keeps PUTT_SIDE_MARGIN from the sides. Depends on distance only, so turning the aim
 * never changes the zoom. Clamped between fitting PUTT_MIN_FIT_YD and PUTT_MAX_FIT_YD.
 */
export function puttZoom(viewW: number, viewH: number, dYd: number): number {
  const d = Math.min(T.PUTT_MAX_FIT_YD, Math.max(T.PUTT_MIN_FIT_YD, dYd));
  const up = ((T.BALL_ANCHOR_Y - T.PUTT_CUP_Y) * viewH) / d;
  const side = ((0.5 - T.PUTT_SIDE_MARGIN) * viewW) / (d * Math.sin(T.PUTT_FRAME_AIM_RAD));
  return Math.min(up, side);
}

/**
 * Largest zoom that keeps a point (rx yards right of the ball, ry yards up the screen from it) inside
 * the putting margins while the ball sits at the anchor: not above PUTT_CUP_Y, not below
 * PUTT_BOTTOM_MARGIN from the bottom, PUTT_SIDE_MARGIN from the sides.
 */
function puttFrameCap(viewW: number, viewH: number, rx: number, ry: number): number {
  let z = Infinity;
  if (ry > 0) z = ((T.BALL_ANCHOR_Y - T.PUTT_CUP_Y) * viewH) / ry;
  else if (ry < 0) z = ((1 - T.PUTT_BOTTOM_MARGIN - T.BALL_ANCHOR_Y) * viewH) / -ry;
  if (rx !== 0) z = Math.min(z, ((0.5 - T.PUTT_SIDE_MARGIN) * viewW) / Math.abs(rx));
  return z;
}

function wrapAngle(a: number): number {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

// Player view over terrain: the depths (yards along the view) the ground's lift is sampled at. Even
// steps near the eye, then steps that grow with the distance, as the screen rows do.
const LIFT_DEPTHS = ((): Float32Array => {
  const d = [0];
  while (d[d.length - 1] < T.PLAYER_FAR_YD) {
    const last = d[d.length - 1];
    d.push(last + Math.max(T.PLAYER_PROFILE_STEP_YD, last * T.PLAYER_PROFILE_GROW));
  }
  return Float32Array.from(d);
})();
/** crestRow when no ground is in the way: a screen row far below any screen. */
export const NO_CREST = 1e6;
const LIFT_STRIDE = T.PLAYER_TERRAIN_COLS + 1; // lift samples per depth: one per column edge

/** Fractional row of LIFT_DEPTHS for a depth (clamped to the sampled range). */
function liftRow(depth: number): number {
  const n = LIFT_DEPTHS.length;
  if (!(depth > 0)) return 0;
  if (depth >= LIFT_DEPTHS[n - 1]) return n - 1;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (LIFT_DEPTHS[mid] <= depth) lo = mid;
    else hi = mid;
  }
  return lo + (depth - LIFT_DEPTHS[lo]) / (LIFT_DEPTHS[hi] - LIFT_DEPTHS[lo]);
}

/** Player view: how far behind the ball the eye stands (yards) and its height per yard stood back. */
export function playerEye(mode: CameraMode, clubYd: number, puttYd: number): { back: number; slope: number } {
  if (mode === 'putting') {
    return {
      back: clamp(puttYd * T.PLAYER_PUTT_BACK_PER_YD, T.PLAYER_PUTT_BACK_MIN_YD, T.PLAYER_PUTT_BACK_MAX_YD),
      slope: T.PLAYER_PUTT_EYE_PER_BACK,
    };
  }
  return {
    back: clamp(Math.max(clubYd, T.AIM_MIN_FIT_YD) * T.PLAYER_AIM_BACK_PER_YD, T.PLAYER_AIM_BACK_MIN_YD, T.PLAYER_AIM_BACK_MAX_YD),
    slope: T.PLAYER_AIM_EYE_PER_BACK,
  };
}

export class Camera {
  readonly pose: Required<CameraPose> = { cx: 0, cy: 0, rot: 0, zoom: 1, ax: 0, ay: 0, back: 1, eyeH: 1, hy: 0 };
  readonly target: Required<CameraPose> = { cx: 0, cy: 0, rot: 0, zoom: 1, ax: 0, ay: 0, back: 1, eyeH: 1, hy: 0 };
  mode: CameraMode = 'aiming';
  /** The camera the player picked; takes effect on the next follow(). */
  view: CameraView = 'top';
  private persp = false; // the pose is a player-view (perspective) pose
  private jump = false; // the projection changed: the next update jumps to the target
  // Player-view frame, derived from the pose by syncFrame(): forward f, right r, eye e, focal length.
  private fx = 1;
  private fy = 0;
  private rx = 0;
  private ry = 1;
  private ex = 0;
  private ey = 0;
  private focal = 1; // CSS px
  w = 1; // CSS px viewport
  h = 1;
  private ovPts: readonly Vec2[] = []; // yards, everything the map may show (the whole hole)
  private ovDir = 0; // radians, tee to cup: the map's up when the ball has no way to the cup
  private ovFrom: Vec2 = { x: NaN, y: NaN }; // ball spot the current map frame was cut for
  private ovTo: Vec2 = { x: NaN, y: NaN }; // cup the current map frame was cut for
  private ovRot = 0;
  private ovCx = 0;
  private ovCy = 0;
  private ovW = 1; // yards, overview extent across (rotated frame)
  private ovH = 1; // yards, overview extent up the screen
  private puttRolling = false; // a putt is rolling under the putting view
  private rollZoom = 0; // px per yard, putting zoom so far this roll (only closes in unless framing needs room)
  private holdLeft = 0; // seconds the finished putt's view still holds
  private greenPts: readonly Vec2[] = []; // green outline, yards (green view)
  // Player view over terrain: ground height (yards) per point, and the lift grid of the current
  // frame: how far the ground seen at each depth (LIFT_DEPTHS) and screen column (PLAYER_TERRAIN_COLS
  // across the view) sits above the ground at the ball, already times PLAYER_TERRAIN_EXAGGERATION.
  private ground: ((p: Vec2) => number) | null = null;
  private lift = new Float32Array(LIFT_DEPTHS.length * LIFT_STRIDE);
  private liftOn = false;
  private liftBase = 0; // the grid's value at the ball, taken off every lift
  // Per lift sample: the highest screen row (smallest y, CSS px) the ground nearer than it reaches
  // in its column, so things standing behind a crest can be hidden up to the crest.
  private cover = new Float32Array(LIFT_DEPTHS.length * LIFT_STRIDE);

  /** Drop any putt hold or roll state (new hole). */
  clearHold(): void {
    this.holdLeft = 0;
    this.puttRolling = false;
  }

  setViewport(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
  }

  /**
   * The map's points (the whole hole) and its up direction from the tee. Call once per hole. Each
   * time the map opens it is cut to the ball's spot (frameOverview).
   */
  setOverview(points: readonly Vec2[], dirRad: number): void {
    this.ovPts = points;
    this.ovDir = dirRad;
    this.ovFrom = { x: NaN, y: NaN };
    this.fitOverview(points, rotationForAim(dirRad));
  }

  private fitOverview(points: readonly Vec2[], rot: number): void {
    const b = rotatedBounds(points, rot);
    this.ovCx = b.cx;
    this.ovCy = b.cy;
    this.ovW = Math.max(1, b.w, T.OVERVIEW_MIN_YD);
    this.ovH = Math.max(1, b.h, T.OVERVIEW_MIN_YD);
    this.ovRot = rot;
  }

  /**
   * Map frame from where the ball lies: the ball-to-cup line points up and only the course ahead
   * of the ball (plus OVERVIEW_BEHIND_YD of its surroundings) is fitted, so after a shot the map
   * drops the ground already played and shows the way to the green larger. From the tee this is
   * the whole hole. Recut only when the ball or cup moves.
   */
  private frameOverview(from: Vec2, cup: Vec2): void {
    if (from.x !== this.ovFrom.x || from.y !== this.ovFrom.y || cup.x !== this.ovTo.x || cup.y !== this.ovTo.y) {
      this.ovFrom = { x: from.x, y: from.y };
      this.ovTo = { x: cup.x, y: cup.y };
      const dx = cup.x - from.x;
      const dy = cup.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 1e-6) {
        this.fitOverview(this.ovPts, rotationForAim(this.ovDir));
      } else {
        const ux = dx / d;
        const uy = dy / d;
        const ahead: Vec2[] = [from, cup];
        for (const p of this.ovPts) {
          if ((p.x - from.x) * ux + (p.y - from.y) * uy >= -T.OVERVIEW_BEHIND_YD) ahead.push(p);
        }
        this.fitOverview(ahead, rotationForAim(Math.atan2(dy, dx)));
      }
    }
  }

  /**
   * Ground height of the hole (yards at a world point), or null for flat ground. Call once per hole.
   * The player view lifts the ground and everything on it by the terrain it looks over.
   */
  setGround(height: ((p: Vec2) => number) | null): void {
    this.ground = height;
    this.syncFrame();
  }

  /** True when the player view has terrain to lift the ground by. */
  get terrainOn(): boolean {
    return this.liftOn;
  }

  /**
   * Player view: how far the ground seen at this depth along the view and this screen column
   * (CSS px; the ball's column when left out) is drawn above the ground at the ball, yards. The true
   * height difference times PLAYER_TERRAIN_EXAGGERATION; 0 in the top view or on flat ground.
   */
  liftAt(depth: number, x: number = this.pose.ax): number {
    if (!this.liftOn) return 0;
    return this.gridAt(depth, (x / this.w) * T.PLAYER_TERRAIN_COLS) - this.liftBase;
  }

  /** liftAt for every terrain column edge (PLAYER_TERRAIN_COLS + 1 of them, left to right) at one depth. */
  liftAcross(depth: number, out: Float32Array, at = 0): void {
    if (!this.liftOn) {
      out.fill(0, at, at + LIFT_STRIDE);
      return;
    }
    const f = liftRow(depth);
    const i = Math.floor(f);
    const t = f - i;
    const r0 = i * LIFT_STRIDE;
    const r1 = Math.min(LIFT_DEPTHS.length - 1, i + 1) * LIFT_STRIDE;
    for (let j = 0; j < LIFT_STRIDE; j++) {
      out[at + j] = this.lift[r0 + j] + (this.lift[r1 + j] - this.lift[r0 + j]) * t - this.liftBase;
    }
  }

  /**
   * Player view: the screen row (CSS px) of the highest ground that lies between the eye and world
   * point p. Whatever stands at p shows only above this row; a row below p's own means nothing is
   * in the way. NO_CREST in the top view or on flat ground.
   */
  crestRow(p: Vec2): number {
    if (!this.liftOn) return NO_CREST;
    const dx = p.x - this.ex;
    const dy = p.y - this.ey;
    const depth = dx * this.fx + dy * this.fy;
    const x = this.pose.ax + (this.focal / Math.max(T.PLAYER_NEAR_YD, depth)) * (dx * this.rx + dy * this.ry);
    return this.gridAt(depth, (x / this.w) * T.PLAYER_TERRAIN_COLS, this.cover);
  }

  /** A grid (the lifts unless given) read between its rows (depth) and columns (col: 0 at the left edge of the view). */
  private gridAt(depth: number, col: number, grid: Float32Array = this.lift): number {
    const f = liftRow(depth);
    const i = Math.floor(f);
    const t = f - i;
    const c = clamp(col, 0, T.PLAYER_TERRAIN_COLS);
    const j = Math.min(T.PLAYER_TERRAIN_COLS - 1, Math.floor(c));
    const u = c - j;
    const r0 = i * LIFT_STRIDE + j;
    const r1 = Math.min(LIFT_DEPTHS.length - 1, i + 1) * LIFT_STRIDE + j;
    const a = grid[r0] + (grid[r0 + 1] - grid[r0]) * u;
    const b = grid[r1] + (grid[r1 + 1] - grid[r1]) * u;
    return a + (b - a) * t;
  }

  /** Rebuild the lift grid for the current player-view frame. */
  private syncLift(): void {
    const g = this.ground;
    this.liftOn = this.persp && g !== null;
    if (!this.liftOn || !g) return;
    const p = this.pose;
    const q = { x: p.cx, y: p.cy };
    const ref = g(q);
    const ex = T.PLAYER_TERRAIN_EXAGGERATION;
    const colW = this.w / T.PLAYER_TERRAIN_COLS / this.focal; // yards across one column per yard of depth
    const at = (d: number, lx: number): number => {
      q.x = this.ex + this.fx * d + this.rx * lx;
      q.y = this.ey + this.fy * d + this.ry * lx;
      return g(q);
    };
    for (let i = 0; i < LIFT_DEPTHS.length; i++) {
      const d = LIFT_DEPTHS[i];
      const half = (colW * d) / 2;
      // Far columns are wider than the hills: average across the column so far ground does not shimmer.
      const wide = half * 2 > T.PLAYER_TERRAIN_SMOOTH_YD;
      for (let j = 0; j < LIFT_STRIDE; j++) {
        const lx = ((j * this.w) / T.PLAYER_TERRAIN_COLS - p.ax) * (d / this.focal);
        const v = wide ? (at(d, lx - half) + 2 * at(d, lx) + at(d, lx + half)) / 4 : at(d, lx);
        this.lift[i * LIFT_STRIDE + j] = (v - ref) * ex;
      }
    }
    this.liftBase = 0;
    this.liftBase = this.gridAt(p.back, (p.ax / this.w) * T.PLAYER_TERRAIN_COLS); // so the lift is exactly 0 at the ball
    // Crest rows, column by column from the eye outward: the highest row any nearer sample is drawn at.
    for (let j = 0; j < LIFT_STRIDE; j++) {
      let top = NO_CREST;
      for (let i = 0; i < LIFT_DEPTHS.length; i++) {
        const k = i * LIFT_STRIDE + j;
        this.cover[k] = top;
        const d = LIFT_DEPTHS[i];
        if (d >= T.PLAYER_NEAR_YD) top = Math.min(top, p.hy + (this.focal / d) * (p.eyeH - (this.lift[k] - this.liftBase)));
      }
    }
  }

  /** Green outline for the green view. Call once per hole. */
  setGreen(points: readonly Vec2[]): void {
    this.greenPts = points;
  }

  /** Set the target pose for a mode. clubYd is the club's full distance. */
  follow(mode: CameraMode, ball: BallState, aimRad: number, clubYd: number, cup: Vec2): void {
    const rolling = ball.phase === 'roll' || ball.phase === 'flight';
    if (this.holdLeft > 0) {
      // A finished putt holds its view; the map or a new roll takes over at once.
      if (mode === 'overview' || mode === 'green' || (mode === 'putting' && rolling)) this.holdLeft = 0;
      else return;
    }
    if (mode !== 'putting') this.puttRolling = false;
    this.mode = mode;
    const persp = this.view === 'player' && mode !== 'overview' && mode !== 'green';
    if (persp !== this.persp) {
      this.persp = persp;
      this.jump = true;
    }
    if (persp) {
      this.followPlayer(mode, ball, aimRad, clubYd, cup, rolling);
      return;
    }
    const t = this.target;
    const { w, h } = this;
    if (mode === 'overview') {
      this.frameOverview(ball.pos, cup);
      const m = T.OVERVIEW_MARGIN * Math.min(w, h);
      const top = T.OVERVIEW_TOP_RESERVE * h;
      const availW = Math.max(1, w - 2 * m);
      const availH = Math.max(1, h - 2 * m - top);
      t.zoom = Math.min(availW / this.ovW, availH / this.ovH);
      t.cx = this.ovCx;
      t.cy = this.ovCy;
      t.rot = this.ovRot;
      t.ax = w / 2;
      t.ay = top + m + availH / 2;
      return;
    }
    if (mode === 'green') {
      this.frameGreen(ball.pos, cup);
      return;
    }
    t.rot = rotationForAim(aimRad);
    t.ax = w / 2;
    const aimZoom = fitZoom(h, Math.max(clubYd, T.AIM_MIN_FIT_YD));
    if (mode === 'aiming') {
      t.cx = ball.pos.x;
      t.cy = ball.pos.y;
      t.ay = T.BALL_ANCHOR_Y * h;
      t.zoom = aimZoom;
    } else if (mode === 'putting') {
      const dx = cup.x - ball.pos.x;
      const dy = cup.y - ball.pos.y;
      const want = puttZoom(w, h, Math.hypot(dx, dy));
      t.cx = ball.pos.x;
      t.cy = ball.pos.y;
      t.ay = T.BALL_ANCHOR_Y * h;
      if (!rolling && !this.puttRolling) {
        t.zoom = want;
      } else {
        // Rolling: close in as the ball nears the cup, never back out unless the cup would leave
        // the frame (the ball ran well past or wide), and never past the far limit.
        if (!this.puttRolling) {
          this.puttRolling = true;
          this.rollZoom = 0;
        }
        const c = Math.cos(t.rot);
        const s = Math.sin(t.rot);
        const cap = puttFrameCap(w, h, dx * c - dy * s, -(dx * s + dy * c));
        const far = puttZoom(w, h, T.PUTT_MAX_FIT_YD);
        this.rollZoom = Math.max(far, Math.min(Math.max(this.rollZoom, want), cap));
        t.zoom = this.rollZoom;
        if (!rolling) {
          // Dropped, lipped out or stopped: hold this view for a beat.
          this.puttRolling = false;
          this.holdLeft = T.PUTT_RESULT_HOLD_S;
        }
      }
    } else {
      t.cx = ball.pos.x + ball.vel.x * T.FLIGHT_LOOKAHEAD_S;
      t.cy = ball.pos.y + ball.vel.y * T.FLIGHT_LOOKAHEAD_S;
      t.ay = T.FLIGHT_ANCHOR_Y * h;
      const out = Math.max(T.FLIGHT_MIN_ZOOM_FRAC, 1 - Math.max(0, ball.z) * T.FLIGHT_ZOOM_OUT_PER_YD);
      t.zoom = aimZoom * out;
    }
  }

  /**
   * Green view target: top-down over the green from wherever the ball lies, the line from the ball
   * to the cup pointing up, the whole green (plus a fringe) fitted into the display area above the
   * thumb zone.
   */
  private frameGreen(from: Vec2, cup: Vec2): void {
    const t = this.target;
    const { w, h } = this;
    const dx = cup.x - from.x;
    const dy = cup.y - from.y;
    if (dx * dx + dy * dy > 1e-6) t.rot = rotationForAim(Math.atan2(dy, dx));
    const b = rotatedBounds(this.greenPts.length ? this.greenPts : [cup], t.rot, T.GREEN_VIEW_PAD_YD);
    const m = T.OVERVIEW_MARGIN * Math.min(w, h);
    const top = T.OVERVIEW_TOP_RESERVE * h;
    const availW = Math.max(1, w - 2 * m);
    const availH = Math.max(1, T.GREEN_VIEW_BOTTOM * h - top - 2 * m);
    t.zoom = Math.min(availW / Math.max(1, b.w), availH / Math.max(1, b.h));
    t.cx = b.cx;
    t.cy = b.cy;
    t.ax = w / 2;
    t.ay = top + m + availH / 2;
  }

  /**
   * Player view target: the eye stands behind the ball looking along the aim, horizon at
   * PLAYER_HORIZON_Y and the ball at BALL_ANCHOR_Y. In flight the eye rises with the ball so the ball
   * holds that row while the ground drops away beneath it.
   */
  private followPlayer(mode: CameraMode, ball: BallState, aimRad: number, clubYd: number, cup: Vec2, rolling: boolean): void {
    const t = this.target;
    const { w, h } = this;
    const { back, slope } = playerEye(mode, clubYd, Math.hypot(cup.x - ball.pos.x, cup.y - ball.pos.y));
    t.rot = rotationForAim(aimRad);
    t.cx = ball.pos.x;
    t.cy = ball.pos.y;
    t.ax = w / 2;
    t.ay = T.BALL_ANCHOR_Y * h;
    const hy0 = T.PLAYER_HORIZON_Y * h;
    t.hy = hy0 + this.lookUp(ball.pos, cup, t.rot, back, back * slope, t.ay, hy0);
    // Looking up, the eye drops in step, so the ball keeps its row and everything its size.
    const eye0 = (back * slope * (t.ay - t.hy)) / (t.ay - hy0);
    t.back = back;
    t.eyeH = eye0 + (mode === 'flight' ? Math.max(0, ball.z) : 0);
    t.zoom = (t.ay - t.hy) / eye0;
    if (mode === 'putting') {
      // Hold the finished putt's view for a beat, as the top view does.
      if (rolling) this.puttRolling = true;
      else if (this.puttRolling) {
        this.puttRolling = false;
        this.holdLeft = T.PUTT_RESULT_HOLD_S;
      }
    }
  }

  /**
   * Player view, playing up a hill: how far (CSS px) to move the horizon down the screen so the cup
   * on the hill ahead does not climb above PLAYER_CUP_TOP_Y, under the info strip. 0 on flat
   * ground, playing level or downhill, or with the cup beside or behind the ball.
   */
  private lookUp(from: Vec2, cup: Vec2, rot: number, back: number, eye0: number, ay: number, hy0: number): number {
    const g = this.ground;
    if (!g) return 0;
    // Yards from the eye to the cup along the view.
    const depth = back - (cup.x - from.x) * Math.sin(rot) - (cup.y - from.y) * Math.cos(rot);
    const near = back * T.PLAYER_LOOK_UP_FROM;
    if (depth <= near) return 0;
    const rise = (g(cup) - g(from)) * T.PLAYER_TERRAIN_EXAGGERATION;
    const focal = ((ay - hy0) / eye0) * back;
    // The horizon row that puts the cup exactly on its top limit (the ball's row and the scale held).
    const k = back / depth;
    const want = (T.PLAYER_CUP_TOP_Y * this.h - ay * k + (focal * rise) / depth) / (1 - k);
    const ease = clamp((depth - near) / near, 0, 1); // fades out as the ball closes on the cup
    return clamp(want - hy0, 0, T.PLAYER_LOOK_UP_MAX * this.h) * ease;
  }

  /** True while the pose is a player-view (perspective) pose. */
  get perspective(): boolean {
    return this.persp;
  }

  /** Recompute the player-view frame from the pose. */
  private syncFrame(): void {
    const p = this.pose;
    this.fx = -Math.sin(p.rot);
    this.fy = -Math.cos(p.rot);
    this.rx = Math.cos(p.rot);
    this.ry = -Math.sin(p.rot);
    this.ex = p.cx - this.fx * p.back;
    this.ey = p.cy - this.fy * p.back;
    this.focal = p.zoom * p.back;
    this.syncLift();
  }

  /** Player view: yards from the eye to p along the view direction. Top view: 1. */
  depthAt(p: Vec2): number {
    if (!this.persp) return 1;
    return (p.x - this.ex) * this.fx + (p.y - this.ey) * this.fy;
  }

  /** CSS px per yard at ground point p (across the screen, and up for things standing there). */
  scaleAt(p: Vec2): number {
    if (!this.persp) return this.pose.zoom;
    return this.focal / Math.max(T.PLAYER_NEAR_YD, this.depthAt(p));
  }

  /** Player view: CSS px per yard at this depth along the view. */
  scaleAtDepth(depth: number): number {
    return this.focal / Math.max(T.PLAYER_NEAR_YD, depth);
  }

  /** How flat a round thing lying on the ground at p looks: screen height over width (1 from above). */
  squashAt(p: Vec2): number {
    if (!this.persp) return 1;
    return clamp(this.pose.eyeH / Math.max(T.PLAYER_NEAR_YD, this.depthAt(p)), T.PLAYER_SQUASH_MIN, 1);
  }

  /** Player view: screen row of the horizon, CSS px. */
  get horizonY(): number {
    return this.pose.hy;
  }

  /** Player view: the world bearing (radians, 0 = +x, clockwise) the eye looks along at screen column x (CSS px). */
  bearingAt(x: number): number {
    const u = (x - this.pose.ax) / this.focal;
    return Math.atan2(this.fy + this.ry * u, this.fx + this.rx * u);
  }

  /** Player view: yards along the view to the ground seen at screen row y (Infinity at or above the horizon). */
  depthForRow(y: number): number {
    const dy = y - this.pose.hy;
    return dy > 0 ? (this.focal * this.pose.eyeH) / dy : Infinity;
  }

  /** Player view: screen row where ground depth yards along the view is seen. */
  rowForDepth(depth: number): number {
    return this.pose.hy + (this.focal * this.pose.eyeH) / Math.max(T.PLAYER_NEAR_YD, depth);
  }

  /**
   * Player view: canvas transform (a, b, c, d, e, f, scaled by dpr) that draws world-yard ground
   * correctly along screen row ym, so a thin strip around ym can be drawn with an affine map.
   * ym must be below the horizon. Writes into out.
   */
  stripMatrix(ym: number, dpr: number, out: number[]): number[] {
    const fz = this.depthForRow(ym);
    const kx = this.focal / fz;
    const ky = -(this.focal * this.pose.eyeH) / (fz * fz);
    const er = this.ex * this.rx + this.ey * this.ry;
    const ef = this.ex * this.fx + this.ey * this.fy;
    out[0] = kx * this.rx * dpr;
    out[1] = ky * this.fx * dpr;
    out[2] = kx * this.ry * dpr;
    out[3] = ky * this.fy * dpr;
    out[4] = (this.pose.ax - kx * er) * dpr;
    out[5] = (ym - ky * (ef + fz)) * dpr;
    return out;
  }

  /** Ease the pose toward the target. */
  update(dt: number): void {
    dt = Math.max(0, dt);
    this.holdLeft = Math.max(0, this.holdLeft - dt);
    if (this.jump) {
      // A new projection: easing between top-down and perspective poses means nothing.
      this.jump = false;
      Object.assign(this.pose, this.target);
      this.syncFrame();
      return;
    }
    const rate = this.mode === 'flight' ? T.SMOOTH_RATE_FLIGHT
      : this.mode === 'putting' && this.puttRolling ? T.SMOOTH_RATE_PUTT_ROLL : T.SMOOTH_RATE;
    const k = 1 - Math.exp(-dt * rate);
    const kz = this.mode === 'flight' ? k : 1 - Math.exp(-dt * T.SMOOTH_RATE);
    const p = this.pose;
    const t = this.target;
    p.cx += (t.cx - p.cx) * k;
    p.cy += (t.cy - p.cy) * k;
    p.ax += (t.ax - p.ax) * k;
    p.ay += (t.ay - p.ay) * k;
    p.rot = wrapAngle(p.rot + wrapAngle(t.rot - p.rot) * k);
    p.zoom = p.zoom * Math.pow(t.zoom / p.zoom, kz);
    p.back += (t.back - p.back) * k;
    p.eyeH += (t.eyeH - p.eyeH) * k;
    p.hy += (t.hy - p.hy) * k;
    this.syncFrame();
  }

  /** Jump straight to the target (new hole, first frame). keepZoom leaves the zoom to ease in. */
  snap(keepZoom = false): void {
    const z = this.pose.zoom;
    Object.assign(this.pose, this.target);
    if (keepZoom && !this.jump) this.pose.zoom = z;
    this.jump = false;
    this.syncFrame();
  }

  /**
   * Screen point of world point p; z (yards above the ground) only lifts it in the player view,
   * where the terrain under it (liftAt) lifts it too.
   */
  worldToScreen(p: Vec2, out: Vec2 = { x: 0, y: 0 }, z = 0): Vec2 {
    if (this.persp) {
      const dx = p.x - this.ex;
      const dy = p.y - this.ey;
      const depth = dx * this.fx + dy * this.fy;
      const k = this.focal / Math.max(T.PLAYER_NEAR_YD, depth);
      out.x = this.pose.ax + k * (dx * this.rx + dy * this.ry);
      out.y = this.pose.hy + k * (this.pose.eyeH - z - this.liftAt(depth, out.x));
      return out;
    }
    const { cx, cy, rot, zoom, ax, ay } = this.pose;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const dx = p.x - cx;
    const dy = p.y - cy;
    out.x = ax + zoom * (dx * c - dy * s);
    out.y = ay + zoom * (dx * s + dy * c);
    return out;
  }

  /** Ground point seen at screen point p (player view: rows at or above the horizon give PLAYER_FAR_YD away). */
  screenToWorld(p: Vec2, out: Vec2 = { x: 0, y: 0 }): Vec2 {
    if (this.persp) {
      const fz = Math.min(T.PLAYER_FAR_YD, this.depthForRow(p.y));
      const lx = ((p.x - this.pose.ax) * fz) / this.focal;
      out.x = this.ex + this.fx * fz + this.rx * lx;
      out.y = this.ey + this.fy * fz + this.ry * lx;
      return out;
    }
    const { cx, cy, rot, zoom, ax, ay } = this.pose;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const sx = (p.x - ax) / zoom;
    const sy = (p.y - ay) / zoom;
    out.x = cx + sx * c + sy * s;
    out.y = cy - sx * s + sy * c;
    return out;
  }

  /** Canvas transform (a, b, c, d, e, f) for world drawing, scaled by dpr. Writes into out. */
  matrix(dpr: number, out: number[]): number[] {
    const { cx, cy, rot, zoom, ax, ay } = this.pose;
    const k = zoom * dpr;
    const c = Math.cos(rot) * k;
    const s = Math.sin(rot) * k;
    out[0] = c;
    out[1] = s;
    out[2] = -s;
    out[3] = c;
    out[4] = ax * dpr - (cx * c - cy * s);
    out[5] = ay * dpr - (cx * s + cy * c);
    return out;
  }
}
