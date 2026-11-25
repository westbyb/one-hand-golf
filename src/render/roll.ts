// The rolling ball as the renderer shows it: which way up it is, so its markings turn as it rolls,
// and the drop into the cup once the sim has holed the putt. Looks only: the sim has already
// decided the ball is in, so the drop always ends in the cup, but how it gets there follows where
// and how fast the ball met the rim. Pure maths, no DOM, so it can be tested.
// Axes: x and y are the world's (yards, +y down the map), z is up.
import * as T from './tuning';

/** Turn the count unit vectors in v (x, y, z each) by angle radians about the unit axis (ax, ay, az). */
export function turnMarks(v: Float64Array, count: number, ax: number, ay: number, az: number, angle: number): void {
  if (angle === 0) return;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const x = v[o], y = v[o + 1], z = v[o + 2];
    const k = (ax * x + ay * y + az * z) * (1 - c);
    const nx = x * c + (ay * z - az * y) * s + ax * k;
    const ny = y * c + (az * x - ax * z) * s + ay * k;
    const nz = z * c + (ax * y - ay * x) * s + az * k;
    const len = Math.hypot(nx, ny, nz) || 1; // keeps the vectors unit length over many small turns
    v[o] = nx / len;
    v[o + 1] = ny / len;
    v[o + 2] = nz / len;
  }
}

/** Turn the marks as a ball of radius r yards does when it rolls (dx, dy) yards on the ground without slipping. */
export function rollMarks(v: Float64Array, count: number, dx: number, dy: number, r: number, gear = 1): void {
  const d = Math.hypot(dx, dy);
  if (d <= 0 || r <= 0) return;
  turnMarks(v, count, -dy / d, dx / d, 0, (d / r) * gear);
}

/** Turn the marks by the angular velocity (wx, wy, wz) rad/s over dt seconds. */
export function spinMarks(v: Float64Array, count: number, wx: number, wy: number, wz: number, dt: number): void {
  const w = Math.hypot(wx, wy, wz);
  if (w <= 0 || dt <= 0) return;
  turnMarks(v, count, wx / w, wy / w, wz / w, w * dt);
}

/**
 * A ball dropping into the cup. Positions are relative to the cup centre in yards; h is the height
 * of the ball's centre above the green (rb while it rolls on the green, negative once the centre
 * is below the lip, rb - CUP_DEPTH_YD on the bottom).
 */
export interface CupDrop {
  x: number;
  y: number;
  h: number;
  vx: number; // yards per second
  vy: number;
  vh: number;
  wx: number; // spin, radians per second about each axis
  wy: number;
  wz: number;
  rc: number; // yards, cup radius (the rim the ball's centre crosses)
  rb: number; // yards, ball radius
  t: number; // seconds since the drop began
  entered: boolean; // the centre has crossed the rim (it never comes back out)
  rest: boolean; // lying still on the bottom
  acc: number; // seconds not stepped yet
}

export function makeCupDrop(): CupDrop {
  return { x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, wx: 0, wy: 0, wz: 0, rc: 1, rb: 0.1, t: 0, entered: true, rest: true, acc: 0 };
}

/** Put the ball at rest in the middle of the bottom of the cup (nothing to animate). */
export function restInCup(d: CupDrop, rc: number, rb: number): void {
  d.rc = rc;
  d.rb = Math.min(rb, rc * 0.9);
  d.x = d.y = 0;
  d.h = d.rb - T.CUP_DEPTH_YD;
  d.vx = d.vy = d.vh = 0;
  d.wx = d.wy = d.wz = 0;
  d.t = 0;
  d.acc = 0;
  d.entered = true;
  d.rest = true;
}

/**
 * Begin a drop from (x, y) relative to the cup centre, rolling at (vx, vy) yards per second. A
 * ball still short of the rim (a tap-in, or the last frame before the sim caught it) keeps rolling
 * to it first: at its own pace if that gets it there, steered just inside the rim if its line
 * would miss. From further than CUP_TAP_IN_MAX_YD (a picked-up ball) there is no roll at all.
 */
export function startCupDrop(d: CupDrop, x: number, y: number, vx: number, vy: number, rc: number, rb: number): void {
  restInCup(d, rc, rb);
  const dist = Math.hypot(x, y);
  if (!(dist <= rc + T.CUP_TAP_IN_MAX_YD)) return;
  let speed = Math.hypot(vx, vy);
  if (dist >= rc) {
    const tx = -x / dist; // toward the cup centre
    const ty = -y / dist;
    let ux = tx;
    let uy = ty;
    if (speed > 1e-4) {
      ux = vx / speed;
      uy = vy / speed;
      const along = ux * tx + uy * ty;
      const miss = along > 0 ? dist * Math.sqrt(Math.max(0, 1 - along * along)) : Infinity;
      if (miss > rc * T.CUP_STEER_FRAC) {
        // Its line would slide by: aim for the same side of the cup, just inside the rim.
        const side = tx * uy - ty * ux >= 0 ? 1 : -1;
        const qx = -ty * side * rc * T.CUP_STEER_FRAC - x;
        const qy = tx * side * rc * T.CUP_STEER_FRAC - y;
        const q = Math.hypot(qx, qy) || 1;
        ux = qx / q;
        uy = qy / q;
      }
    }
    speed = Math.max(speed, (dist - rc) / T.CUP_TAP_IN_S);
    vx = ux * speed;
    vy = uy * speed;
  }
  d.x = x;
  d.y = y;
  d.h = d.rb;
  d.vx = vx;
  d.vy = vy;
  d.wx = -vy / d.rb;
  d.wy = vx / d.rb;
  d.entered = dist < rc;
  d.rest = false;
}

const STEP_S = 1 / 240; // fixed step of the drop

/** Spin of a ball rolling without slipping on a surface whose normal at the contact is (nx, ny, nz). */
function rollSpin(d: CupDrop, nx: number, ny: number, nz: number): void {
  d.wx = (ny * d.vh - nz * d.vy) / d.rb;
  d.wy = (nz * d.vx - nx * d.vh) / d.rb;
  d.wz = (nx * d.vy - ny * d.vx) / d.rb;
}

function settle(d: CupDrop): void {
  const lim = d.rc - d.rb;
  const dist = Math.hypot(d.x, d.y);
  if (dist > lim) {
    d.x *= lim / dist;
    d.y *= lim / dist;
  }
  d.h = d.rb - T.CUP_DEPTH_YD;
  d.vx = d.vy = d.vh = 0;
  d.wx = d.wy = d.wz = 0;
  d.rest = true;
}

function step(d: CupDrop, dt: number): void {
  const { rc, rb } = d;
  const floor = rb - T.CUP_DEPTH_YD;
  let dist = Math.hypot(d.x, d.y);
  d.vh -= T.CUP_DROP_GRAVITY * dt;
  if (d.h > 0 && dist > 1e-9 && dist < rc + rb) {
    // A ball on the lip leans in: this is what curls a putt that only catches the edge.
    const k = (T.CUP_LIP_PULL * Math.min(1, dist / rc) * dt) / dist;
    d.vx -= d.x * k;
    d.vy -= d.y * k;
  }
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  d.h += d.vh * dt;
  dist = Math.hypot(d.x, d.y);
  if (dist < rc) d.entered = true;
  else if (d.entered) {
    // Holed is holed: once over the rim the centre never crosses back.
    const rx = d.x / dist;
    const ry = d.y / dist;
    d.x = rx * rc;
    d.y = ry * rc;
    const vr = d.vx * rx + d.vy * ry;
    if (vr > 0) {
      d.vx -= vr * rx;
      d.vy -= vr * ry;
    }
    dist = rc;
  }

  if (dist >= rc) {
    // On the green.
    if (d.h <= rb) {
      d.h = rb;
      if (d.vh < 0) d.vh = 0;
      rollSpin(d, 0, 0, 1);
    }
  } else if (d.h >= 0) {
    // Over the hole but not below the lip: the ball may be resting on the rim's edge, pivoting in.
    const inside = rc - dist;
    const gap = Math.hypot(inside, d.h);
    if (gap < rb) {
      const rx = d.x / dist;
      const ry = d.y / dist;
      const nr = -inside / gap; // contact normal: inward and up
      const nh = d.h / gap;
      const push = rb - gap;
      d.x += rx * nr * push;
      d.y += ry * nr * push;
      d.h += nh * push;
      const vn = (d.vx * rx + d.vy * ry) * nr + d.vh * nh;
      if (vn < 0) {
        d.vx -= vn * nr * rx;
        d.vy -= vn * nr * ry;
        d.vh -= vn * nh;
      }
      const f = Math.exp(-T.CUP_RIM_DAMP * dt);
      d.vx *= f;
      d.vy *= f;
      rollSpin(d, nr * rx, nr * ry, nh);
    }
  } else {
    // Below the lip: the wall and the bottom.
    const lim = rc - rb;
    if (dist > lim) {
      const rx = d.x / dist;
      const ry = d.y / dist;
      d.x = rx * lim;
      d.y = ry * lim;
      const vr = d.vx * rx + d.vy * ry;
      if (vr > 0) {
        d.vx -= (1 + T.CUP_WALL_BOUNCE) * vr * rx;
        d.vy -= (1 + T.CUP_WALL_BOUNCE) * vr * ry;
      }
    }
    if (d.h <= floor) {
      d.h = floor;
      if (d.vh < 0) {
        const up = -d.vh * T.CUP_FLOOR_BOUNCE;
        d.vh = up < T.CUP_REST_SPEED * 4 ? 0 : up;
      }
      const f = Math.exp(-T.CUP_FLOOR_DAMP * dt);
      d.vx *= f;
      d.vy *= f;
      rollSpin(d, 0, 0, 1);
      if (d.vh === 0 && Math.hypot(d.vx, d.vy) < T.CUP_REST_SPEED) settle(d);
    }
  }
}

/** Advance the drop by dt seconds (fixed small steps inside). Does nothing once the ball rests. */
export function stepCupDrop(d: CupDrop, dt: number): void {
  if (d.rest || !(dt > 0)) return;
  d.acc += Math.min(dt, 0.1);
  while (d.acc >= STEP_S && !d.rest) {
    d.acc -= STEP_S;
    d.t += STEP_S;
    step(d, STEP_S);
    if (d.t >= T.CUP_DROP_MAX_S) settle(d);
  }
}
