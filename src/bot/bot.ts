// Headless bot golfer (DESIGN 6.3). Plays a hole with the real generator, simulation and round
// rules. It takes suggestShot's aim and club, sizes the power to the distance, and runs a small
// noise-free search over aim, power and club when a hazard is in the way or the ball is near the
// pin. It always swings with perfect tempo and no shape. Pure: no DOM, no clock, no Math.random.
import { Surface } from '../core/types';
import type { BallEvent, Club, CourseTheme, Hole, Rng, SwingResult, Tier, Vec2 } from '../core/types';
import { clamp } from '../core/vec';
import { Round } from '../game/round';
import type { RoundPhase } from '../game/round';
import { suggestShot } from '../game/suggest';
import type { ShotSuggestion } from '../game/suggest';
import { CLUBS } from '../sim/clubs';
import { targetDistance } from '../sim/launch';
import { puttDistanceYd, puttPowerFor, puttRangeYd as puttRangeYdAt } from '../sim/putt';
import { takeShot } from '../sim/shot';
import type { ShotResult } from '../sim/shot';
import { surfaceAt } from '../sim/terrain';
import { LIES } from '../sim/tuning';
import * as T from './tuning';

/** A rng that never deviates: every range() is the midpoint, so a planned shot is exact. */
const NO_NOISE: Rng = {
  float: () => 0.5,
  int: (min) => min,
  range: (min, max) => (min + max) / 2,
  pick: (items) => items[0],
  fork: () => NO_NOISE,
};

const deg = (d: number): number => (d * Math.PI) / 180;
const dist = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

export interface Plan {
  aimRad: number;
  club: Club;
  swing: SwingResult;
  /** True when even the best candidate, played with no spread, ends in water or out of bounds. */
  forcedPenalty: boolean;
  /** True when the suggested shot would have met water, bounds or a tree and the bot searched for another. */
  detoured: boolean;
}

interface Candidate {
  aimRad: number;
  club: Club;
  power: number;
  puttRangeYd?: number; // putts: the range the power is a pull of (suggestShot's, fixed for the putt)
}

interface Scored {
  cand: Candidate;
  cost: number; // lower is better
  penalty: boolean; // the exact (no spread) shot ends in water or out of bounds
  risky: boolean; // a shot within the lie's normal spread ends in water or out of bounds (set by pickSafe)
  tree: boolean;
}

/** The shot meets water, bounds or a tree, or only just misses them. */
const isTrouble = (s: Scored): boolean => s.penalty || s.risky || s.tree;

const swingOf = (c: Candidate): SwingResult => {
  const s: SwingResult = { power: clamp(c.power, 0, 1), tempo: 1, shape: 0 };
  if (c.puttRangeYd !== undefined) s.puttRangeYd = c.puttRangeYd;
  return s;
};

/** Plays a candidate with no random spread. */
const playExact = (hole: Hole, from: Vec2, lie: Surface, c: Candidate, dt?: number): ShotResult =>
  takeShot(hole, from, c.aimRad, c.club, swingOf(c), lie, NO_NOISE, { dt, sampleDt: T.SEARCH_SAMPLE_DT });

function hitsPenalty(hole: Hole, r: ShotResult): boolean {
  const end = surfaceAt(hole, r.ball.pos);
  return (
    r.events.some((e) => e.type === 'enteredWater' || e.type === 'outOfBounds') ||
    end === Surface.Water ||
    end === Surface.OutOfBounds
  );
}

/** Scores where an exact shot ends (distance to goal plus lie and hazard costs). */
function score(hole: Hole, from: Vec2, lie: Surface, cand: Candidate, goal: Vec2, dt?: number): Scored {
  const r = playExact(hole, from, lie, cand, dt);
  if (r.events.some((e) => e.type === 'holed')) return { cand, cost: T.HOLED_COST, penalty: false, risky: false, tree: false };
  const end = surfaceAt(hole, r.ball.pos);
  const penalty = hitsPenalty(hole, r);
  const tree = r.events.some((e) => e.type === 'hitTree');
  let cost = dist(r.ball.pos, goal);
  if (penalty) cost += T.NO_PENALTY_COST;
  if (tree) cost += T.TREE_COST_YD;
  if (end === Surface.Sand) cost += T.SAND_COST_YD;
  if (end === Surface.Rough) cost += T.ROUGH_COST_YD;
  if (end === Surface.FirstCut) cost += T.FIRST_CUT_COST_YD;
  if (end === Surface.DeepRough) cost += T.DEEP_ROUGH_COST_YD;
  return { cand, cost, penalty, risky: false, tree };
}

/**
 * A shot that only avoids a hazard when it flies exactly as planned is a gamble. Re-plays it with
 * the lie's power and direction spread stretched to their extremes and flags it when any variant
 * ends in water or out of bounds.
 */
function withRisk(hole: Hole, from: Vec2, lie: Surface, s: Scored, dt?: number): Scored {
  const c = s.cand;
  const l = LIES[lie];
  const spread = l.powerSpread * T.RISK_SPREAD_MUL;
  const angle = l.angleSpread * T.RISK_SPREAD_MUL;
  const variants: Candidate[] = [
    { ...c, power: c.power * (1 - spread) },
    { ...c, power: c.power * (1 + spread) },
    { ...c, aimRad: c.aimRad - angle },
    { ...c, aimRad: c.aimRad + angle },
  ];
  if (!variants.some((v) => hitsPenalty(hole, playExact(hole, from, lie, v, dt)))) return s;
  return { ...s, risky: true, cost: s.cost + T.NO_PENALTY_COST };
}

/**
 * Best candidate that is safe within the lie's spread: the cheapest safe one, else the cheapest
 * risky one, else the cheapest overall. Putts skip the risk check (their spread is tiny).
 */
function pickSafe(hole: Hole, from: Vec2, lie: Surface, list: readonly Scored[], dt?: number): Scored {
  const sorted = [...list].sort((a, b) => a.cost - b.cost);
  if (lie === Surface.Green) return sorted[0];
  let fallback: Scored | null = null;
  for (const s of sorted) {
    if (s.penalty) break; // penalised candidates sort after every clean one
    const checked = withRisk(hole, from, lie, s, dt);
    if (!checked.risky) return checked;
    fallback ??= checked;
  }
  return fallback ?? sorted[0];
}

/** Power that makes a full-swing club go `distanceYd` from this lie (may exceed 1; callers clamp). */
function powerFor(club: Club, lie: Surface, distanceYd: number): number {
  const full = targetDistance(club, 1, 1, lie);
  return full > 1e-9 ? distanceYd / full : 0;
}

/** Scores every aim offset and power multiplier around a base candidate. */
function scan(
  hole: Hole,
  from: Vec2,
  lie: Surface,
  base: Candidate,
  aimsDeg: readonly number[],
  mults: readonly number[],
  goal: Vec2,
  dt: number | undefined,
): Scored[] {
  const out: Scored[] = [];
  for (const m of mults) {
    for (const a of aimsDeg) {
      // Putter multipliers scale the roll distance inside the putt's range, others scale power.
      const range = base.puttRangeYd;
      const power = range !== undefined ? puttPowerFor(puttDistanceYd(base.power, range) * m, range) : clamp(base.power * m, 0, 1);
      const cand: Candidate = { ...base, aimRad: base.aimRad + deg(a), power };
      out.push(score(hole, from, lie, cand, goal, dt));
    }
  }
  return out;
}

/** Coarse then fine search for a putt: aim offsets stand in for reading the break. */
function planPutt(hole: Hole, from: Vec2, lie: Surface, s: ShotSuggestion): Scored {
  const puttRangeYd = s.puttRangeYd ?? puttRangeYdAt(hole, from);
  const base: Candidate = { club: s.club, aimRad: s.aimRad, power: puttPowerFor(s.distanceYd, puttRangeYd), puttRangeYd };
  const coarse = pickSafe(hole, from, lie, scan(hole, from, lie, base, T.PUTT_AIM_DEG, T.PUTT_POWER_MUL, hole.cup, T.COARSE_DT));
  return pickSafe(hole, from, lie, scan(hole, from, lie, coarse.cand, T.PUTT_REFINE_AIM_DEG, T.PUTT_REFINE_POWER_MUL, hole.cup, undefined));
}

/** Search around the suggestion, then over other clubs, for a shot that avoids water, bounds and trees. */
function planAround(hole: Hole, from: Vec2, lie: Surface, s: ShotSuggestion, goal: Vec2): Scored {
  const base: Candidate = { club: s.club, aimRad: s.aimRad, power: powerFor(s.club, lie, s.distanceYd) };
  const all = scan(hole, from, lie, base, T.SEARCH_AIM_DEG, T.SEARCH_POWER_MUL, goal, T.COARSE_DT);
  let best = pickSafe(hole, from, lie, all, T.COARSE_DT);
  if (isTrouble(best)) {
    for (const club of CLUBS) {
      if (club.isPutter || club.id === s.club.id) continue;
      const other: Candidate = { club, aimRad: s.aimRad, power: powerFor(club, lie, s.distanceYd) };
      all.push(...scan(hole, from, lie, other, T.SEARCH_AIM_DEG, T.SEARCH_POWER_MUL, goal, T.COARSE_DT));
    }
    best = pickSafe(hole, from, lie, all, T.COARSE_DT);
  }
  return best;
}

/** The shot the bot would play from `from` on `lie`. */
export function planShot(hole: Hole, from: Vec2, lie: Surface): Plan {
  const s = suggestShot(hole, from, lie);
  const plan = (b: Scored, detoured: boolean): Plan => ({
    aimRad: b.cand.aimRad,
    club: b.cand.club,
    swing: swingOf(b.cand),
    forcedPenalty: b.penalty,
    detoured,
  });
  if (lie === Surface.Green || s.club.isPutter) return plan(planPutt(hole, from, lie, s), false);
  const atPin = s.target.x === hole.cup.x && s.target.y === hole.cup.y;
  const base: Candidate = { club: s.club, aimRad: s.aimRad, power: powerFor(s.club, lie, s.distanceYd) };
  const first = score(hole, from, lie, base, s.target);
  let best = pickSafe(hole, from, lie, [first]);
  const detoured = isTrouble(best);
  if (atPin) best = pickSafe(hole, from, lie, [first, ...scan(hole, from, lie, base, T.PIN_AIM_DEG, T.PIN_POWER_MUL, hole.cup, T.COARSE_DT)], T.COARSE_DT);
  if (isTrouble(best)) best = planAround(hole, from, lie, s, s.target);
  return plan(best, detoured);
}

// ---- Playing holes ----

export interface HoleReport {
  courseSeed: number;
  index: number;
  par: 3 | 4 | 5;
  score: number; // strokes the hole counts for
  shots: number; // swings taken
  penalties: number; // penalty strokes taken
  forcedPenalties: number; // shots where no candidate avoided water or bounds
  detours: number; // shots where the suggested shot met a hazard and the bot searched for another
  pickedUp: boolean;
  problems: string[]; // impossible ball states met along the way
}

/** The round's phase, read fresh (defeats type narrowing across the state-machine calls). */
const phaseOf = (r: Round): RoundPhase => r.phase;
const isBadSurface = (s: Surface): boolean => s === Surface.Water || s === Surface.OutOfBounds;

/** Checks one finished shot for impossible results. */
function checkShot(hole: Hole, events: readonly BallEvent[], finalPos: Vec2, z: number): string[] {
  const out: string[] = [];
  if (!Number.isFinite(finalPos.x) || !Number.isFinite(finalPos.y) || !Number.isFinite(z)) {
    out.push('ball position is not finite');
    return out;
  }
  const end = surfaceAt(hole, finalPos);
  if (end === Surface.Water && !events.some((e) => e.type === 'enteredWater')) out.push('rests on water without an event');
  if (end === Surface.OutOfBounds && !events.some((e) => e.type === 'outOfBounds')) out.push('out of bounds without an event');
  return out;
}

/**
 * Plays the round's current hole from its intro to the end (holed or picked up at the cap).
 * Leaves the round in the holed phase.
 */
export function playHole(round: Round): HoleReport {
  const hole = round.hole;
  const report: HoleReport = {
    courseSeed: round.seed,
    index: round.holeIndex,
    par: hole.par,
    score: 0,
    shots: 0,
    penalties: 0,
    forcedPenalties: 0,
    detours: 0,
    pickedUp: false,
    problems: [],
  };
  const note = (msg: string): void => void report.problems.push(msg);
  if (round.phase === 'intro') round.skipIntro();
  let guard = round.strokeCap + 2; // the cap ends the hole; this only stops a rules bug from looping
  while (round.phase === 'aiming' && guard-- > 0) {
    const from = { ...round.ball };
    const plan = planShot(hole, from, round.lie);
    if (plan.forcedPenalty) report.forcedPenalties++;
    if (plan.detoured) report.detours++;
    round.beginSwing();
    const rng = round.shotRng();
    round.launch();
    const shot = takeShot(hole, from, plan.aimRad, plan.club, plan.swing, round.lie, rng);
    report.shots++;
    const where = `shot ${report.shots} from (${from.x.toFixed(1)}, ${from.y.toFixed(1)}) with ${plan.club.id}`;
    for (const p of checkShot(hole, shot.events, shot.ball.pos, shot.ball.z)) note(`${where}: ${p}`);
    const pathBad = shot.path.some((p) => !Number.isFinite(p.pos.x) || !Number.isFinite(p.pos.y) || !Number.isFinite(p.z));
    if (pathBad) note(`${where}: path is not finite`);
    const outcome = round.finishShot(shot.events, shot.ball.pos);
    report.penalties += outcome.penalty;
    if (outcome.kind === 'rest' || outcome.kind === 'water' || outcome.kind === 'outOfBounds') {
      const lie = surfaceAt(hole, round.ball);
      if (isBadSurface(lie)) note(`${where}: next lie is ${Surface[lie]}`);
    }
    if (phaseOf(round) === 'penalty') round.continueAfterPenalty();
  }
  if (phaseOf(round) !== 'holed' || !round.result) {
    note('hole never finished');
    report.score = round.strokeCap + 1;
    return report;
  }
  report.score = round.result.score;
  report.pickedUp = round.result.pickedUp;
  return report;
}

/** Plays holes 0..holes-1 of a course in order, the way a round does. */
export function playCourse(courseSeed: number, holes: number, tier?: Tier, woods?: boolean, theme?: CourseTheme): HoleReport[] {
  const round = Round.start({ mode: 'seeded', seed: courseSeed, tier, woods, theme });
  const reports: HoleReport[] = [];
  for (let i = 0; i < holes; i++) {
    reports.push(playHole(round));
    round.showCard();
    if (i + 1 < holes) round.nextHole();
  }
  return reports;
}
