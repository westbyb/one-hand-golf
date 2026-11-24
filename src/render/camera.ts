// Camera (DESIGN 8.2): world yards to screen CSS px and back, rotated so the aim points up.
// Pure maths, no DOM, so it can be tested. screen = anchor + zoom * R(rot) * (world - centre).
import type { BallState, Vec2 } from '../core/types';
import * as T from './tuning';

export type CameraMode = 'aiming' | 'flight' | 'putting' | 'overview';

export interface CameraPose {
  cx: number; // yards, world point shown at the anchor
  cy: number;
  rot: number; // radians, screen rotation applied to world vectors
  zoom: number; // CSS px per yard
  ax: number; // CSS px, screen anchor
  ay: number;
}

/** Screen rotation that turns world direction aimRad (0 = +x, clockwise) into screen up. */
export function rotationForAim(aimRad: number): number {
  return -Math.PI / 2 - aimRad;
}

/** Zoom (px per yard) that puts a point fitYd ahead of the ball near the top of the view. */
export function fitZoom(viewH: number, fitYd: number, anchorFrac = T.BALL_ANCHOR_Y): number {
  return ((anchorFrac - T.AIM_TOP_MARGIN) * viewH) / fitYd;
}

function wrapAngle(a: number): number {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

export class Camera {
  readonly pose: CameraPose = { cx: 0, cy: 0, rot: 0, zoom: 1, ax: 0, ay: 0 };
  readonly target: CameraPose = { cx: 0, cy: 0, rot: 0, zoom: 1, ax: 0, ay: 0 };
  mode: CameraMode = 'aiming';
  w = 1; // CSS px viewport
  h = 1;
  private ovRot = 0;
  private ovCx = 0;
  private ovCy = 0;
  private ovW = 1; // yards, overview extent across (rotated frame)
  private ovH = 1; // yards, overview extent up the screen

  setViewport(w: number, h: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
  }

  /** Overview frame: rotate so dirRad points up and fit all points. Call once per hole. */
  setOverview(points: readonly Vec2[], dirRad: number): void {
    const rot = rotationForAim(dirRad);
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
    this.ovCx = mx * c + my * s;
    this.ovCy = -mx * s + my * c;
    this.ovW = Math.max(1, x1 - x0);
    this.ovH = Math.max(1, y1 - y0);
    this.ovRot = rot;
  }

  /** Set the target pose for a mode. clubYd is the club's full distance. */
  follow(mode: CameraMode, ball: BallState, aimRad: number, clubYd: number, cup: Vec2): void {
    this.mode = mode;
    const t = this.target;
    const { w, h } = this;
    if (mode === 'overview') {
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
    t.rot = rotationForAim(aimRad);
    t.ax = w / 2;
    const aimZoom = fitZoom(h, Math.max(clubYd, T.AIM_MIN_FIT_YD));
    if (mode === 'aiming') {
      t.cx = ball.pos.x;
      t.cy = ball.pos.y;
      t.ay = T.BALL_ANCHOR_Y * h;
      t.zoom = aimZoom;
    } else if (mode === 'putting') {
      const d = Math.hypot(cup.x - ball.pos.x, cup.y - ball.pos.y);
      const fit = Math.min(T.PUTT_MAX_FIT_YD, Math.max(T.PUTT_MIN_FIT_YD, d * T.PUTT_FIT_SCALE));
      t.cx = ball.pos.x;
      t.cy = ball.pos.y;
      t.ay = T.BALL_ANCHOR_Y * h;
      t.zoom = fitZoom(h, fit);
    } else {
      t.cx = ball.pos.x + ball.vel.x * T.FLIGHT_LOOKAHEAD_S;
      t.cy = ball.pos.y + ball.vel.y * T.FLIGHT_LOOKAHEAD_S;
      t.ay = T.FLIGHT_ANCHOR_Y * h;
      const out = Math.max(T.FLIGHT_MIN_ZOOM_FRAC, 1 - Math.max(0, ball.z) * T.FLIGHT_ZOOM_OUT_PER_YD);
      t.zoom = aimZoom * out;
    }
  }

  /** Ease the pose toward the target. */
  update(dt: number): void {
    const rate = this.mode === 'flight' ? T.SMOOTH_RATE_FLIGHT : T.SMOOTH_RATE;
    const k = 1 - Math.exp(-Math.max(0, dt) * rate);
    const p = this.pose;
    const t = this.target;
    p.cx += (t.cx - p.cx) * k;
    p.cy += (t.cy - p.cy) * k;
    p.ax += (t.ax - p.ax) * k;
    p.ay += (t.ay - p.ay) * k;
    p.rot = wrapAngle(p.rot + wrapAngle(t.rot - p.rot) * k);
    p.zoom = p.zoom * Math.pow(t.zoom / p.zoom, k);
  }

  /** Jump straight to the target (new hole, first frame). */
  snap(): void {
    Object.assign(this.pose, this.target);
  }

  worldToScreen(p: Vec2, out: Vec2 = { x: 0, y: 0 }): Vec2 {
    const { cx, cy, rot, zoom, ax, ay } = this.pose;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const dx = p.x - cx;
    const dy = p.y - cy;
    out.x = ax + zoom * (dx * c - dy * s);
    out.y = ay + zoom * (dx * s + dy * c);
    return out;
  }

  screenToWorld(p: Vec2, out: Vec2 = { x: 0, y: 0 }): Vec2 {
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
