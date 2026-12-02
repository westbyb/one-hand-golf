// One fixed step of the ball: flight, bounce, roll, cup, trees, water and bounds.
import { Surface } from '../core/types';
import type { BallEvent, BallState, Hole, Vec2 } from '../core/types';
import { stepFlight, windVector } from './flight';
import { spinAtContact, spinInFlight } from './spin';
import { greenSlopeAt, groundSlopeAt, surfaceAt } from './terrain';
import {
  CROSSING_MAX,
  CROSSING_STEP,
  CUP_CAPTURE_SPEED,
  CUP_EDGE_SPEED_FRAC,
  CUP_LIP_HOP_VZ,
  CUP_LIP_SPEED_LOSS,
  CUP_LIP_TURN_CAP,
  CUP_LIP_TURN_RAD,
  CUP_RADIUS_MUL,
  REAL_CUP_RADIUS_YD,
  GRAVITY,
  GROUND,
  MAX_KEEP_HORIZONTAL,
  MIN_BOUNCE_VZ,
  PUTT_FRINGE_DECEL,
  REST_SPEED,
  SLOPE_GAIN,
  TERRAIN_SLOPE_GAIN,
  STEEPNESS_LOSS,
  TREE_BRANCH_KEEP_PER_YD,
  TREE_TRUNK_BOUNCE,
  TREE_TRUNK_FRAC,
  TREE_TRUNK_GLANCE_KEEP,
  TREE_TRUNK_KEEP,
} from './tuning';

/** Walk back from p against dir until the surface is no longer `bad`; returns that last good point. */
function walkBack(hole: Hole, p: Vec2, dir: Vec2, bad: Surface): Vec2 {
  const len = Math.hypot(dir.x, dir.y);
  if (len < 1e-9) return { x: p.x, y: p.y };
  const ux = dir.x / len;
  const uy = dir.y / len;
  const q = { x: p.x, y: p.y };
  for (let d = 0; d < CROSSING_MAX; d += CROSSING_STEP) {
    q.x = p.x - ux * d;
    q.y = p.y - uy * d;
    if (surfaceAt(hole, q) !== bad) return q;
  }
  return { x: p.x, y: p.y };
}

const slopeTmp: Vec2 = { x: 0, y: 0 };

function copy(p: Vec2): Vec2 {
  return { x: p.x, y: p.y };
}

/** Ball stops for good (water, bounds): freeze it. */
function freeze(b: BallState): void {
  b.vel.x = 0;
  b.vel.y = 0;
  b.vz = 0;
  b.z = 0;
  b.phase = 'rest';
}

/** Returns true if the ball ended up in water or out of bounds (and was frozen). heading: direction of travel. */
function checkHazard(b: BallState, hole: Hole, surf: Surface, heading: Vec2, events: BallEvent[]): boolean {
  if (surf === Surface.Water) {
    const crossing = walkBack(hole, b.pos, heading, Surface.Water);
    events.push({ type: 'enteredWater', pos: copy(b.pos), crossing });
    freeze(b);
    return true;
  }
  if (surf === Surface.OutOfBounds) {
    const crossing = walkBack(hole, b.pos, heading, Surface.OutOfBounds);
    events.push({ type: 'outOfBounds', pos: copy(b.pos), crossing });
    freeze(b);
    return true;
  }
  return false;
}

function landingBounce(b: BallState, hole: Hole, events: BallEvent[]): void {
  const surf = surfaceAt(hole, b.pos);
  const impact = Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vz ** 2);
  const first = (b.bounces ?? 0) === 0;
  if (first) events.push({ type: 'landed', pos: copy(b.pos), surface: surf, speed: impact });
  b.shape = 0; // the sideways push ends at first contact
  b.bounces = (b.bounces ?? 0) + 1;
  if (checkHazard(b, hole, surf, b.vel, events)) return;

  const g = GROUND[surf];
  // Contact frame: the ground's normal n (straight up on flat ground). Speed along n is what
  // bounces; the rest runs along the ground, so a ball kicks forward off a downslope and checks
  // up on an upslope.
  const sl = groundSlopeAt(hole, b.pos, slopeTmp); // downhill fall per yard
  const k = 1 / Math.sqrt(1 + sl.x * sl.x + sl.y * sl.y);
  const nx = sl.x * k;
  const ny = sl.y * k;
  const vn = b.vel.x * nx + b.vel.y * ny + b.vz * k; // negative: into the ground
  const tx = b.vel.x - vn * nx;
  const ty = b.vel.y - vn * ny;
  const tz = b.vz - vn * k;
  const hs = Math.hypot(tx, ty, tz);
  const vzIn = -vn;
  const steep = hs > 1e-6 ? vzIn / hs : 10; // tan of the descent angle to the ground
  const keep = Math.min(MAX_KEEP_HORIZONTAL, g.keepHorizontal * (b.rollFactor ?? 1)) / (1 + STEEPNESS_LOSS * steep);
  const vzOut = vzIn * g.restitution;
  b.z = 0;
  if (vzOut < MIN_BOUNCE_VZ) {
    b.vel.x = tx * keep;
    b.vel.y = ty * keep;
    b.vz = 0;
    b.phase = 'roll';
  } else {
    b.vel.x = tx * keep + vzOut * nx;
    b.vel.y = ty * keep + vzOut * ny;
    b.vz = tz * keep + vzOut * k;
    const speed = Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vz ** 2);
    events.push({ type: 'bounced', pos: copy(b.pos), surface: surf, speed });
  }
  spinAtContact(b, surf);
}

/**
 * A flying ball that met a trunk (a circle of radius tr about c) on its way from prev this step:
 * it is put back at the bark and bounces off, weakly straight back and more freely along the
 * face. A ball that started against the trunk plays away from it untouched.
 */
function trunkBounce(b: BallState, prev: Vec2, c: Vec2, tr: number): boolean {
  const px = prev.x - c.x;
  const py = prev.y - c.y;
  const gap = px * px + py * py - tr * tr;
  if (gap <= 0) return false;
  const dx = b.pos.x - prev.x;
  const dy = b.pos.y - prev.y;
  const a = dx * dx + dy * dy;
  const toward = px * dx + py * dy;
  if (a < 1e-12 || toward >= 0) return false;
  const disc = toward * toward - a * gap;
  if (disc < 0) return false;
  const s = (-toward - Math.sqrt(disc)) / a; // fraction of the step until the bark
  if (s > 1) return false;
  const nx = (px + dx * s) / tr;
  const ny = (py + dy * s) / tr;
  const vn = b.vel.x * nx + b.vel.y * ny; // speed into the trunk, negative
  b.vel.x = (b.vel.x - vn * nx) * TREE_TRUNK_GLANCE_KEEP - vn * TREE_TRUNK_BOUNCE * nx;
  b.vel.y = (b.vel.y - vn * ny) * TREE_TRUNK_GLANCE_KEEP - vn * TREE_TRUNK_BOUNCE * ny;
  b.vz *= TREE_TRUNK_GLANCE_KEEP;
  b.pos.x = c.x + nx * tr;
  b.pos.y = c.y + ny * tr;
  return true;
}

/**
 * Trees in flight (DESIGN 5.4). A canopy is an egg of leaves from the tree's base height to its
 * top, as wide as its radius: every yard the ball flies through one takes a share of its speed,
 * spin and shape, so a clipped edge costs little and the middle most of the shot. Under the
 * canopy the air is clear but for the trunk, which the ball bounces off. Over it the ball is free.
 * Each tree reports one hitTree per visit.
 */
function treesInFlight(b: BallState, hole: Hole, prev: Vec2, dt: number, events: BallEvent[]): void {
  const trees = hole.trees;
  const cur = b.inTree ?? -1;
  if (cur >= 0) {
    const t = trees[cur];
    if (!t || Math.hypot(b.pos.x - t.pos.x, b.pos.y - t.pos.y) >= t.radius || b.z >= t.height) b.inTree = -1;
  }
  let slowed = false;
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    if (b.z >= t.height) continue;
    const dx = b.pos.x - t.pos.x;
    const dy = b.pos.y - t.pos.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= t.radius * t.radius) continue;
    const base = t.base ?? 0;
    const half = (t.height - base) / 2;
    const mid = base + half;
    let hit = b.z < mid && trunkBounce(b, prev, t.pos, t.radius * TREE_TRUNK_FRAC);
    if (!hit && !slowed && half > 0) {
      const u = (b.z - mid) / half;
      if (d2 / (t.radius * t.radius) + u * u < 1) {
        const speed = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vz * b.vz);
        const keep = Math.pow(TREE_BRANCH_KEEP_PER_YD, speed * dt);
        b.vel.x *= keep;
        b.vel.y *= keep;
        b.vz *= keep;
        b.spin *= keep;
        if (b.shape) b.shape *= keep;
        hit = slowed = true;
      }
    }
    if (hit && b.inTree !== i) {
      b.inTree = i;
      events.push({ type: 'hitTree', pos: copy(b.pos), tree: i });
    }
  }
}

function stepAirborne(b: BallState, hole: Hole, dt: number, events: BallEvent[]): void {
  const prev = copy(b.pos);
  spinInFlight(b, dt);
  const grounded = stepFlight(b, windVector(hole), dt, hole.terrain);
  treesInFlight(b, hole, prev, dt, events);
  if (grounded) landingBounce(b, hole, events);
}

function segmentDistance(a: Vec2, b: Vec2, p: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}

/** Fastest ball (yd/s) that still drops on a line passing `off` cup radii from the middle (0 centre .. 1 lip). */
export function cupCaptureSpeed(off: number): number {
  return CUP_CAPTURE_SPEED * (1 - (1 - CUP_EDGE_SPEED_FRAC) * off * off);
}

/**
 * A rolling ball that has just crossed the cup too fast to drop, as it leaves over the far lip:
 * it loses speed, turns toward the hole (the side of its line the middle is on) and hops. The
 * nearer its speed to the capture speed on its line, the more of each. Does nothing until the
 * ball's centre is back over the green and moving away.
 */
function lipOut(b: BallState, cup: Vec2, cupR: number, speed: number, events: BallEvent[]): void {
  const rx = b.pos.x - cup.x;
  const ry = b.pos.y - cup.y;
  if (rx * rx + ry * ry <= cupR * cupR) return; // still over the hole
  const ux = b.vel.x / speed;
  const uy = b.vel.y / speed;
  if (rx * ux + ry * uy <= 0) return; // not leaving
  const side = uy * rx - ux * ry; // cup centre's signed distance from the ball's line, positive anticlockwise of travel
  const o = Math.min(1, Math.abs(side) / cupR);
  const cap = cupCaptureSpeed(o) / speed;
  const q = Math.min(1, cap * cap);
  const turn = Math.sign(side) * Math.min(CUP_LIP_TURN_RAD * q * 4 * o * (1 - o), CUP_LIP_TURN_CAP * Math.acos(o));
  const keep = speed * (1 - CUP_LIP_SPEED_LOSS * q);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  b.vel.x = (ux * c - uy * s) * keep;
  b.vel.y = (ux * s + uy * c) * keep;
  b.vz = CUP_LIP_HOP_VZ * Math.sqrt(q);
  events.push({ type: 'lipOut', pos: copy(b.pos), strength: q });
}

function stepRolling(b: BallState, hole: Hole, dt: number, events: BallEvent[]): void {
  const prev = copy(b.pos);
  const surf = surfaceAt(hole, b.pos);
  if (surf === Surface.Green) b.fringePutt = false;
  const decel = b.fringePutt && surf === Surface.Fairway ? PUTT_FRINGE_DECEL : GROUND[surf].rollDecel;

  let ax = 0;
  let ay = 0;
  if (surf === Surface.Green) {
    const s = greenSlopeAt(hole, b.pos);
    ax = GRAVITY * SLOPE_GAIN * s.x;
    ay = GRAVITY * SLOPE_GAIN * s.y;
  }
  if (hole.terrain) {
    // The course's own hills (flat under the green, so putts read only the green above).
    const s = groundSlopeAt(hole, b.pos, slopeTmp);
    ax += GRAVITY * TERRAIN_SLOPE_GAIN * s.x;
    ay += GRAVITY * TERRAIN_SLOPE_GAIN * s.y;
  }
  let vx = b.vel.x + ax * dt;
  let vy = b.vel.y + ay * dt;
  const speed = Math.hypot(vx, vy);
  const dec = decel * dt;
  if (speed <= dec) {
    vx = 0;
    vy = 0;
  } else {
    vx *= (speed - dec) / speed;
    vy *= (speed - dec) / speed;
  }
  b.vel.x = vx;
  b.vel.y = vy;
  b.pos.x += vx * dt;
  b.pos.y += vy * dt;
  b.age = (b.age ?? 0) + dt;
  const nowSpeed = Math.hypot(vx, vy);

  // Cup: swept test so a fast ball cannot skip over it between steps.
  // A centred ball drops at a firmer pace than one catching the lip.
  const cupR = Math.max(hole.cupRadius, REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL);
  const off = segmentDistance(prev, b.pos, hole.cup) / cupR;
  if (off <= 1 && nowSpeed < cupCaptureSpeed(off)) {
    b.pos.x = hole.cup.x;
    b.pos.y = hole.cup.y;
    b.vel.x = 0;
    b.vel.y = 0;
    b.z = 0;
    b.vz = 0;
    b.phase = 'holed';
    events.push({ type: 'holed', pos: copy(b.pos) });
    return;
  }
  if (off <= 1) lipOut(b, hole.cup, cupR, nowSpeed, events);
  if (b.z > 0 || b.vz > 0) {
    // The hop off the lip: looks only, the roll goes on underneath.
    b.vz -= GRAVITY * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = 0;
    }
  }

  const newSurf = surfaceAt(hole, b.pos);
  if (checkHazard(b, hole, newSurf, { x: b.pos.x - prev.x, y: b.pos.y - prev.y }, events)) {
    // Crossing is the last point we were still dry: the start of this step.
    const last = events[events.length - 1];
    if (last.type === 'enteredWater' || last.type === 'outOfBounds') last.crossing = prev;
    return;
  }

  // Trunks.
  const cur = b.inTree ?? -1;
  for (let i = 0; i < hole.trees.length; i++) {
    const t = hole.trees[i];
    const d = Math.hypot(b.pos.x - t.pos.x, b.pos.y - t.pos.y);
    const trunk = t.radius * TREE_TRUNK_FRAC;
    if (cur === i) {
      if (d >= t.radius) b.inTree = -1; // clear once out of the canopy
      continue;
    }
    if (d < trunk) {
      b.vel.x *= TREE_TRUNK_KEEP;
      b.vel.y *= TREE_TRUNK_KEEP;
      b.inTree = i;
      events.push({ type: 'hitTree', pos: copy(b.pos), tree: i });
      break;
    }
  }

  const aSlope = Math.hypot(ax, ay);
  const after = Math.hypot(b.vel.x, b.vel.y);
  if (after === 0 || (after < REST_SPEED && aSlope < decel)) {
    b.vel.x = 0;
    b.vel.y = 0;
    b.z = 0;
    b.vz = 0;
    b.phase = 'rest';
    events.push({ type: 'stopped', pos: copy(b.pos), surface: newSurf });
  }
}

/** Advances the ball by dt seconds; mutates ball; returns events in order. */
export function stepBall(ball: BallState, hole: Hole, dt: number): BallEvent[] {
  const events: BallEvent[] = [];
  if (ball.phase === 'flight') stepAirborne(ball, hole, dt, events);
  else if (ball.phase === 'roll') stepRolling(ball, hole, dt, events);
  return events;
}

