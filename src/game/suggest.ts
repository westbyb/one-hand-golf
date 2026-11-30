// Smart default aim and club (DESIGN 4.4 auto-pick, 3 core loop).
import { Surface } from '../core/types';
import type { Club, Hole, Vec2 } from '../core/types';
import { CLUBS } from '../sim/clubs';
import { descentTanForCarry } from '../sim/flight';
import { groundHeightAt } from '../sim/terrain';
import { puttRangeYd } from '../sim/putt';
import { putterFromFringe } from './putting';
import {
  CARRY_OVER_GROUND_ITERS,
  DEFAULT_LIE_FACTOR,
  LIE_FACTOR,
  MIN_WAYPOINT_YD,
  PIN_RANGE_YD,
  SAND_WEDGE_FACTOR,
  WEDGE_IDS,
} from './tuning';

export interface ShotSuggestion {
  aimRad: number; // radians, 0 = +x, clockwise positive (+y down)
  club: Club;
  target: Vec2; // yards, what the aim points at
  distanceYd: number; // yards to the target
  puttRangeYd?: number; // putter only: flat-green roll at a full pull for this putt (sim/putt puttRangeYd)
}

const dist = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Next centreline waypoint ahead of the ball (at least MIN_WAYPOINT_YD away), or the cup. */
function nextWaypoint(hole: Hole, ball: Vec2): Vec2 {
  const line = hole.centerline;
  let nearest = 0;
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const d = segmentDistance(ball, line[i], line[i + 1]);
    if (d < best) {
      best = d;
      nearest = i;
    }
  }
  for (let j = nearest + 1; j < line.length; j++) {
    if (dist(ball, line[j]) >= MIN_WAYPOINT_YD) return line[j];
  }
  return hole.cup;
}

/** Carry the club really gives from this lie. */
export function effectiveCarry(club: Club, lie: Surface): number {
  if (lie === Surface.Sand && WEDGE_IDS.includes(club.id)) return club.carryYd * SAND_WEDGE_FACTOR;
  return club.carryYd * (LIE_FACTOR[lie] ?? DEFAULT_LIE_FACTOR);
}

/**
 * Carry once the landing spot sits `rise` yards above the ball (negative: below): an uphill shot
 * comes down sooner, a downhill one later (DESIGN 6.2.9).
 */
export function carryToRise(club: Club, lie: Surface, rise: number): number {
  const flat = effectiveCarry(club, lie);
  if (rise === 0 || club.isPutter || flat <= 0) return flat;
  return Math.max(0, flat - rise / descentTanForCarry(flat, club.loftRad));
}

/**
 * Where a full, straight, windless shot along aimRad comes down, yards from the ball, with the
 * ground's rise or fall at the landing spot counted (the aim ring sits there).
 */
export function carryOverGround(hole: Hole, from: Vec2, aimRad: number, club: Club, lie: Surface): number {
  const flat = effectiveCarry(club, lie);
  if (!hole.terrain || club.isPutter) return flat;
  const h0 = groundHeightAt(hole, from);
  const ux = Math.cos(aimRad);
  const uy = Math.sin(aimRad);
  let d = flat;
  for (let i = 0; i < CARRY_OVER_GROUND_ITERS; i++) {
    const rise = groundHeightAt(hole, { x: from.x + ux * d, y: from.y + uy * d }) - h0;
    d = (d + carryToRise(club, lie, rise)) / 2; // halfway steps settle even on a steep face
  }
  return d;
}

/**
 * The full-swing club whose carry from this lie is closest to the distance (longer wins a tie).
 * rise: yards the target sits above the ball, so uphill picks more club and downhill less.
 */
export function pickClub(distanceYd: number, lie: Surface, rise = 0): Club {
  if (lie === Surface.Green) return CLUBS.find((c) => c.isPutter) as Club;
  let bestClub: Club | null = null;
  let bestGap = Infinity;
  for (const c of CLUBS) {
    if (c.isPutter) continue;
    const gap = Math.abs(carryToRise(c, lie, rise) - distanceYd);
    if (gap < bestGap - 1e-9 || (Math.abs(gap - bestGap) <= 1e-9 && bestClub && c.carryYd > bestClub.carryYd)) {
      bestGap = gap;
      bestClub = c;
    }
  }
  return bestClub as Club;
}

/** Default aim and club: pin when in range (putter on the green), else the next waypoint. */
export function suggestShot(hole: Hole, ballPos: Vec2, lie: Surface): ShotSuggestion {
  const toCup = dist(ballPos, hole.cup);
  const target = lie === Surface.Green || toCup <= PIN_RANGE_YD ? hole.cup : nextWaypoint(hole, ballPos);
  const distanceYd = dist(ballPos, target);
  const rise = groundHeightAt(hole, target) - groundHeightAt(hole, ballPos);
  const club = putterFromFringe(hole, ballPos, lie) ? pickClub(distanceYd, Surface.Green) : pickClub(distanceYd, lie, rise);
  const s: ShotSuggestion = {
    aimRad: Math.atan2(target.y - ballPos.y, target.x - ballPos.x),
    club,
    target: { ...target },
    distanceYd,
  };
  if (club.isPutter) s.puttRangeYd = puttRangeYd(hole, ballPos);
  return s;
}
