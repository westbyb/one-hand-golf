// Applying a finished shot to the round (DESIGN 5.4). Pure: events in, outcome out.
import { Surface } from '../core/types';
import type { BallEvent, Hole, Vec2 } from '../core/types';
import { surfaceAt } from '../sim/terrain';
import { isGimme } from './putting';
import {
  DROP_NEARER_SLACK_YD,
  DROP_SEARCH_ANGLES,
  DROP_SEARCH_MAX_YD,
  DROP_SEARCH_STEP_YD,
  GIMME_ENABLED,
  GIMME_STROKES,
  OOB_PENALTY,
  STROKE_CAP_OVER_PAR,
  WATER_PENALTY,
} from './tuning';

export type OutcomeKind = 'rest' | 'water' | 'outOfBounds' | 'holed' | 'pickedUp';

export interface ShotOutcome {
  kind: OutcomeKind;
  pos: Vec2; // yards, where the next shot is played from (the cup when holed or picked up)
  lie: Surface; // surface at pos
  strokes: number; // strokes taken on the hole so far, penalties included
  penalty: number; // penalty strokes added by this shot
  scoreStrokes: number; // strokes the hole counts for; only meaningful for holed and pickedUp
  gimme?: boolean; // holed by the automatic tap-in (strokes include it)
}

export const strokeCap = (hole: Hole): number => hole.par + STROKE_CAP_OVER_PAR;

const dist = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);
const isDry = (s: Surface): boolean => s !== Surface.Water && s !== Surface.OutOfBounds;

/** Dry in-bounds ground at the crossing or the nearest spot around it that is no nearer the cup. */
export function findDropSpot(hole: Hole, crossing: Vec2): Vec2 | null {
  const limit = dist(crossing, hole.cup) - DROP_NEARER_SLACK_YD;
  const ok = (p: Vec2): boolean => isDry(surfaceAt(hole, p)) && dist(p, hole.cup) >= limit;
  if (ok(crossing)) return { ...crossing };
  for (let r = DROP_SEARCH_STEP_YD; r <= DROP_SEARCH_MAX_YD; r += DROP_SEARCH_STEP_YD) {
    for (let i = 0; i < DROP_SEARCH_ANGLES; i++) {
      const a = (i / DROP_SEARCH_ANGLES) * Math.PI * 2;
      const p = { x: crossing.x + Math.cos(a) * r, y: crossing.y + Math.sin(a) * r };
      if (ok(p)) return p;
    }
  }
  return null;
}

/**
 * Outcome of one shot. from: where it was played; strokesBefore: strokes before this shot;
 * finalPos: where the ball stopped. The shot itself counts one stroke.
 */
export function applyShot(
  hole: Hole,
  from: Vec2,
  strokesBefore: number,
  events: readonly BallEvent[],
  finalPos: Vec2,
  gimmes = GIMME_ENABLED,
): ShotOutcome {
  const taken = strokesBefore + 1;
  const cap = strokeCap(hole);
  const make = (kind: OutcomeKind, pos: Vec2, penalty: number): ShotOutcome => {
    const strokes = taken + penalty;
    if (kind === 'rest' || kind === 'water' || kind === 'outOfBounds') {
      if (strokes >= cap) {
        return { kind: 'pickedUp', pos: { ...hole.cup }, lie: Surface.Green, strokes, penalty, scoreStrokes: cap };
      }
      return { kind, pos, lie: surfaceAt(hole, pos), strokes, penalty, scoreStrokes: 0 };
    }
    return { kind, pos: { ...hole.cup }, lie: Surface.Green, strokes, penalty, scoreStrokes: Math.min(strokes, cap) };
  };

  if (events.some((e) => e.type === 'holed')) return make('holed', hole.cup, 0);
  for (const e of events) {
    if (e.type === 'enteredWater') {
      return make('water', findDropSpot(hole, e.crossing) ?? from, WATER_PENALTY);
    }
    if (e.type === 'outOfBounds') return make('outOfBounds', from, OOB_PENALTY);
  }
  // A ball that ended on water or out of bounds without an event is treated like the event.
  const end = surfaceAt(hole, finalPos);
  if (end === Surface.Water) return make('water', findDropSpot(hole, from) ?? from, WATER_PENALTY);
  if (end === Surface.OutOfBounds) return make('outOfBounds', from, OOB_PENALTY);
  if (taken < cap && isGimme(hole, finalPos, gimmes)) return { ...make('holed', hole.cup, 0), ...tapIn(taken, cap) };
  return make('rest', finalPos, 0);
}

/** Counts of a gimme: the tap-in stroke on top of the shot just taken. */
function tapIn(taken: number, cap: number): Pick<ShotOutcome, 'strokes' | 'scoreStrokes' | 'gimme'> {
  const strokes = taken + GIMME_STROKES;
  return { strokes, scoreStrokes: Math.min(strokes, cap), gimme: true };
}
