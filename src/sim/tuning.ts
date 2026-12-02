// Every tunable number of the ball simulation. Units: yards, seconds, radians.
import { Surface } from '../core/types';

// ---- Time step ----
export const STEP_HZ = 120; // fixed simulation rate
export const DT = 1 / STEP_HZ; // seconds per step
export const CARRY_MEMO_LEVELS = 10; // launch-speed search: top bisection levels whose flights are memoised (speed only, results unchanged)
export const MAX_SHOT_SECONDS = 60; // simulateShot gives up and stops the ball after this long
export const PATH_SAMPLE_DT = 1 / 30; // seconds between path samples returned by simulateShot

// ---- Flight ----
export const GRAVITY = 10.73; // yd/s^2 (9.81 m/s^2)
export const DRAG_K = 0.0042; // quadratic drag, 1/yd: a = -k * |v_air| * v_air
export const MPH_TO_YDS = 0.4889; // miles per hour to yards per second
export const WIND_GAIN = 1; // multiplier on hole wind speed (game feel knob)
export const WIND_FULL_HEIGHT = 14; // yd; at and above this height the ball feels the full wind
export const WIND_HEIGHT_EXP = 0.5; // wind factor = (z / full height) ^ this, so low shots feel less
export const SHAPE_ACCEL = 1.6; // yd/s^2 sideways push at shape = +-1, start of flight
export const SHAPE_FADE_SEC = 7; // seconds of flight over which the shape push fades to zero
export const BACKSPIN_PER_LOFT = 90; // rev/s of backspin per radian of loft (cosmetic, for renderer)

// ---- Lies (DESIGN 5.3) ----
export interface LieTuning {
  distanceMul: number; // fraction of full distance kept
  wedgeDistanceMul: number; // same, for wedge clubs
  powerSpread: number; // max random +- fraction of power per shot
  angleSpread: number; // max random +- radians of direction per shot
}
export const LIES: Record<Surface, LieTuning> = {
  [Surface.Tee]: { distanceMul: 1, wedgeDistanceMul: 1, powerSpread: 0.01, angleSpread: 0.0087 },
  [Surface.Fairway]: { distanceMul: 1, wedgeDistanceMul: 1, powerSpread: 0.01, angleSpread: 0.0087 },
  [Surface.Green]: { distanceMul: 1, wedgeDistanceMul: 1, powerSpread: 0.01, angleSpread: 0.0087 },
  [Surface.FirstCut]: { distanceMul: 0.94, wedgeDistanceMul: 0.94, powerSpread: 0.018, angleSpread: 0.016 }, // a mild miss
  [Surface.Rough]: { distanceMul: 0.85, wedgeDistanceMul: 0.85, powerSpread: 0.03, angleSpread: 0.026 },
  [Surface.DeepRough]: { distanceMul: 0.72, wedgeDistanceMul: 0.72, powerSpread: 0.04, angleSpread: 0.036 }, // long grass grabs the club
  [Surface.Sand]: { distanceMul: 0.7, wedgeDistanceMul: 0.9, powerSpread: 0.04, angleSpread: 0.035 },
  [Surface.Water]: { distanceMul: 0.7, wedgeDistanceMul: 0.9, powerSpread: 0.04, angleSpread: 0.035 }, // not a real lie
  [Surface.OutOfBounds]: { distanceMul: 0.85, wedgeDistanceMul: 0.85, powerSpread: 0.03, angleSpread: 0.026 }, // not a real lie
};
export const WEDGE_IDS: readonly string[] = ['pw', 'gw', 'sw', 'lw']; // clubs that get wedgeDistanceMul
export const PUTTER_SPREAD_MUL = 0.3; // putter spread is this fraction of the lie spread
export const TEMPO_MIN = 0.8; // lowest tempo the input can give
export const TEMPO_DISTANCE_LOSS = 0.2; // distance lost at the lowest tempo, linear up to tempo 1 (DESIGN 4.3: up to 20%)
export const TEMPO_SPREAD_MUL = 2; // spread multiplier at the lowest tempo (linear down to 1)

// ---- Bounce and roll, per surface the ball lands on or rolls over ----
export interface GroundTuning {
  restitution: number; // fraction of vertical speed kept after impact
  keepHorizontal: number; // fraction of horizontal speed kept after impact (before club rollFactor)
  rollDecel: number; // yd/s^2, constant rolling deceleration
}
export const GROUND: Record<Surface, GroundTuning> = {
  [Surface.Tee]: { restitution: 0.3, keepHorizontal: 0.45, rollDecel: 3 },
  [Surface.Fairway]: { restitution: 0.3, keepHorizontal: 0.45, rollDecel: 3 },
  [Surface.Green]: { restitution: 0.25, keepHorizontal: 0.5, rollDecel: 0.6 },
  [Surface.FirstCut]: { restitution: 0.22, keepHorizontal: 0.38, rollDecel: 5.5 },
  [Surface.Rough]: { restitution: 0.12, keepHorizontal: 0.3, rollDecel: 9 },
  [Surface.DeepRough]: { restitution: 0.06, keepHorizontal: 0.2, rollDecel: 16 }, // the ball drops and sits down
  [Surface.Sand]: { restitution: 0.04, keepHorizontal: 0.12, rollDecel: 25 },
  [Surface.Water]: { restitution: 0, keepHorizontal: 0, rollDecel: 100 }, // unused, ball sinks
  [Surface.OutOfBounds]: { restitution: 0.12, keepHorizontal: 0.3, rollDecel: 9 },
};
export const STEEPNESS_LOSS = 0.3; // steeper landings keep less horizontal speed: keep / (1 + this * tan(angle))
export const MAX_KEEP_HORIZONTAL = 0.95; // cap on keepHorizontal * rollFactor
export const MIN_BOUNCE_VZ = 1.2; // yd/s; a rebound slower than this becomes a roll
export const REST_SPEED = 0.02; // yd/s; below this, and not pushed by a slope, the ball stops

// ---- Green (DESIGN 5.2) ----
export const SLOPE_GAIN = 1.5; // multiplier on gravity pull along the green slope (game feel knob)
// The green's shape (tilt and bumps) comes from src/gen; its slope formula lives in gen/green.ts.

// ---- Course terrain (DESIGN 6.2.9) ----
export const MIN_DESCENT_TAN = 0.2; // plays-like distances treat no landing as flatter than this (tan of the descent angle), so a low shot's estimate stays sane
export const TERRAIN_SLOPE_GAIN = 1; // multiplier on gravity pull along the course's hills off the green (game feel knob)

// ---- Cup (DESIGN 5.2) ----
export const REAL_CUP_RADIUS_YD = 0.059; // a real cup is 4.25 in across
export const CUP_RADIUS_MUL = 1.5; // capture radius is at least this times a real cup (a thumb is not a putter)
export const CUP_CAPTURE_SPEED = 1.5; // yd/s; a ball through the centre slower than this drops (about 5.5 ft past pace)
export const CUP_EDGE_SPEED_FRAC = 0.55; // at the very lip only this fraction of the capture speed drops (dying putts still do)
// A ball that crosses the cup too fast to drop still meets it: it catches the far lip, loses speed,
// turns toward the hole and hops. All three fade with (capture speed on its line / its speed) squared,
// so a putt only just too firm is nearly stopped and a hammered one barely notices.
export const CUP_LIP_SPEED_LOSS = 0.6; // fraction of its speed a ball only just too fast to drop loses on the far lip
export const CUP_LIP_TURN_RAD = 0.6; // radians such a ball turns toward the hole when its line misses the middle by half the cup (none dead centre or on a bare graze); keep under 1
export const CUP_LIP_TURN_CAP = 0.9; // the turn never passes this fraction of the angle that would send the ball back over the hole
export const CUP_LIP_HOP_VZ = 1.2; // yd/s; upward speed of the hop off the far lip for such a ball (looks only: the roll carries on underneath; 1.2 is about 2.5 in high)

// ---- Trees (DESIGN 5.4) ----
export const TREE_BRANCH_KEEP_PER_YD = 0.88; // fraction of its speed (and spin and shape) a ball keeps for each yard it flies through a canopy: 0.88 = branches take 12% a yard, so a clipped edge costs little and the middle of a big tree most of the shot
export const TREE_TRUNK_FRAC = 0.1; // trunk radius as a fraction of canopy radius (drawn as wide: render PLAYER_TRUNK_FRAC is twice this)
export const TREE_TRUNK_KEEP = 0.1; // fraction of speed kept when a rolling ball hits a trunk
export const TREE_TRUNK_BOUNCE = 0.3; // a flying ball comes back off a trunk with this fraction of its speed into it
export const TREE_TRUNK_GLANCE_KEEP = 0.7; // ...and keeps this fraction of its speed along the trunk's face (and up or down)

// ---- Putter ----
export const PUTTER_ROLL_DECEL = GROUND[Surface.Green].rollDecel; // yd/s^2 assumed when turning power into putt speed
// The fringe is fairway on the grid. A putt from off the green rolls over it at this rate until it
// first reaches the green, so the aim line and the feet on the ring stay true. Raise for a slower fringe.
export const PUTT_FRINGE_DECEL = PUTTER_ROLL_DECEL; // yd/s^2
// Putt range (sim/putt.ts): a full pull rolls one step of this ladder on a flat green. The step is
// picked once per putt from the ball and cup (never during a backswing): the smallest step where
// the cup mark (flat distance to the cup + PUTT_MARK_PAST_YD) needs at most PUTT_MARK_MAX_PULL of
// the pull AND the uphill-equivalent roll along the line (+ PUTT_MARK_PAST_YD) needs at most
// PUTT_REACH_MAX_PULL; when no step fits, the top step. Inside a range a pull p rolls
// range * p ^ PUTT_RANGE_EXP. Fringe putts use the same rule (they roll at green speed to the green).
// With doubling steps a flat putt's cup mark sits between about 41% and 75% of the pull (lower
// for putts under about 2 ft in the 10 ft range).
export const PUTT_RANGE_LADDER_FT: readonly number[] = [10, 20, 40, 80, 165]; // feet a full pull rolls on a flat green, one per range, shortest first
export const PUTT_MAX_YD = PUTT_RANGE_LADDER_FT[PUTT_RANGE_LADDER_FT.length - 1] / 3; // yd: the longest range (top step, 165 ft); also the putter's club distance
export const PUTT_RANGE_EXP = 1.2; // distance = range * pull ^ this: near linear, a little finer at the short end (1 = linear)
export const PUTT_MARK_PAST_YD = 0.5; // the cup mark on the ring rolls this far past the cup on a flat green (1.5 ft), so a putt to it does not die short
export const PUTT_MARK_MAX_PULL = 0.75; // the cup mark sits at most this fraction of the pull round the ring (leaves room to hit firmer)
export const PUTT_REACH_MAX_PULL = 0.9; // the uphill-equivalent roll to the cup needs at most this fraction of the pull (steep uphill putts get a longer range)
export const PUTT_SLOPE_SAMPLES = 16; // green slope samples along the ball-to-cup line when estimating the uphill-equivalent roll

// Putt read (sim/predict.ts, sim/putt.ts puttSetup): the putting view's predicted roll and the
// plays-like distance both run the real launch and step at perfect execution (no spread, no push).
export const PREDICT_MAX_STEPS = 20 * STEP_HZ; // sim steps one predicted roll may take (20 s; a putt on a generated green stops well inside it); a roll still moving then ends there
export const PREDICT_SAMPLE_STEPS = 6; // the predicted path keeps one point every this many steps (20 per second of roll) plus the stop
export const PLAYS_LIKE_ITERS = 6; // most sim rolls when finding the roll that reaches the cup (secant steps)
export const PLAYS_LIKE_TOL_YD = 0.03; // that search stops once the roll comes to rest within this of its target along the line
export const PLAYS_LIKE_MAX_YD = 2 * PUTT_MAX_YD; // the search never tries a flat-green roll longer than this
export const PLAYS_LIKE_MIN_FRAC = 0.05; // a putt "plays like" another length (readout, moved cup mark) only when it differs from the flat distance by more than this fraction...
export const PLAYS_LIKE_MIN_YD = 1 / 3; // ...and by more than this many yards (1 ft), so tap-ins on a flat green never show one

// ---- Hazard backtracking ----
export const CROSSING_STEP = 0.25; // yd; step used to walk back to the water or bounds edge
export const CROSSING_MAX = 400; // yd; give up after walking back this far

// ---- Spin added after the strike (sim/spin.ts), swiped on while the ball is in the air ----
export const SPIN_SIDE_ACCEL = 1.5; // yd/s^2 sideways push in flight at full side spin (no fade: it starts late)
export const SPIN_SIDE_KICK = 1.5; // yd/s sideways kick at first contact at full side spin, times grip
export const SPIN_TOP_KEEP_GAIN = 0.3; // full topspin keeps this much more horizontal speed at each contact, times grip
export const SPIN_BACK_KEEP_LOSS = 0.75; // full backspin keeps this much less horizontal speed at each contact, times grip (keep under 1)
export const SPIN_TOP_ROLL_SPEED = 2; // yd/s added along the line when the ball settles into its roll, full topspin, times grip
export const SPIN_BACK_ROLL_SPEED = 3; // yd/s taken off along the line then, full backspin, times grip (more than the speed left spins it back)
export const SPIN_GRIP: Record<Surface, number> = {
  // how much of the added spin bites on each surface, 0..1
  [Surface.Tee]: 0.8,
  [Surface.Fairway]: 0.8,
  [Surface.Green]: 1,
  [Surface.FirstCut]: 0.6,
  [Surface.Rough]: 0.35,
  [Surface.DeepRough]: 0.2,
  [Surface.Sand]: 0.2,
  [Surface.Water]: 0, // unused, ball sinks
  [Surface.OutOfBounds]: 0.35,
};
