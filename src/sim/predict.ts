// Putt read (DESIGN 8.2): the roll the simulation predicts for an aim and a pull, run through the
// real launch and step at perfect execution (no spread, no push), so the line never lies. Cheap
// enough for every frame: capped steps, one reused buffer, and it only re-simulates when an input
// changed.
import type { Club, Hole, Rng, Surface, Vec2 } from '../core/types';
import { launchBall } from './launch';
import { stepBall } from './step';
import { DT, PREDICT_MAX_STEPS, PREDICT_SAMPLE_STEPS } from './tuning';

/** An Rng that always lands in the middle: launchBall with it has no power or direction spread. */
export const NO_SPREAD: Rng = {
  float: () => 0.5,
  int: (min) => min,
  range: (min, max) => (min + max) / 2,
  pick: (items) => items[0],
  fork: () => NO_SPREAD,
};

/** The predicted roll of a putt: path points in yards, start first, stop last. */
export class PuttPredictor {
  /** x, y pairs in yards; the first count pairs are the path. */
  readonly pts: Float32Array;
  count = 0;
  /** Where the ball comes to rest (the cup when it drops). */
  readonly end: Vec2 = { x: 0, y: 0 };
  holed = false;
  /** Times the roll has been simulated (tests check it stays put when nothing changed). */
  computes = 0;
  private hole: Hole | null = null;
  private club: Club | null = null;
  private fx = NaN;
  private fy = NaN;
  private aim = NaN;
  private pull = NaN;
  private range = NaN;
  private lie = -1;

  constructor() {
    this.pts = new Float32Array((Math.ceil(PREDICT_MAX_STEPS / PREDICT_SAMPLE_STEPS) + 2) * 2);
  }

  /**
   * Predict the putt from `from` at aimRad with this pull (0..1) of rangeYd. Returns true when it
   * re-simulated, false when every input matched the last call.
   */
  update(hole: Hole, from: Vec2, aimRad: number, pull: number, rangeYd: number, lie: Surface, club: Club): boolean {
    if (
      hole === this.hole && club === this.club && from.x === this.fx && from.y === this.fy &&
      aimRad === this.aim && pull === this.pull && rangeYd === this.range && lie === this.lie
    ) return false;
    this.hole = hole;
    this.club = club;
    this.fx = from.x;
    this.fy = from.y;
    this.aim = aimRad;
    this.pull = pull;
    this.range = rangeYd;
    this.lie = lie;
    this.simulate(hole, from, aimRad, pull, rangeYd, lie, club);
    return true;
  }

  private simulate(hole: Hole, from: Vec2, aimRad: number, pull: number, rangeYd: number, lie: Surface, club: Club): void {
    this.computes++;
    const ball = launchBall(from, aimRad, club, { power: pull, tempo: 1, shape: 0, puttRangeYd: rangeYd }, lie, NO_SPREAD);
    const pts = this.pts;
    pts[0] = ball.pos.x;
    pts[1] = ball.pos.y;
    let n = 1;
    let since = 0;
    for (let i = 0; i < PREDICT_MAX_STEPS && (ball.phase === 'roll' || ball.phase === 'flight'); i++) {
      stepBall(ball, hole, DT);
      if (++since >= PREDICT_SAMPLE_STEPS) {
        since = 0;
        pts[n * 2] = ball.pos.x;
        pts[n * 2 + 1] = ball.pos.y;
        n++;
      }
    }
    if (since > 0 || n === 1) {
      pts[n * 2] = ball.pos.x;
      pts[n * 2 + 1] = ball.pos.y;
      n++;
    }
    this.count = n;
    this.end.x = ball.pos.x;
    this.end.y = ball.pos.y;
    this.holed = ball.phase === 'holed';
  }
}
