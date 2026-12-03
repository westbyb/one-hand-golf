// Shared contracts. Add fields or types; never rename or remove.
// Units: yards for all distances and heights, radians for angles, seconds for time,
// unless a comment says otherwise. World origin is top-left of the hole bounds, +y down.

/** 2D point or vector, yards unless noted. */
export interface Vec2 {
  x: number; // yards (or unit-less for directions)
  y: number; // yards
}

/** Ground type. Stored one byte per grid cell, so keep values below 256. */
export enum Surface {
  Rough = 0,
  Fairway = 1,
  Green = 2,
  Tee = 3,
  Sand = 4,
  Water = 5,
  OutOfBounds = 6,
  // Cuts of rough (gen/rough.ts). The grid stores every cut as Rough; Hole.rough tells them apart
  // and the sim's surfaceAt returns these two, so a lie or a landing can be any of the three.
  FirstCut = 7, // the short band beside mown grass
  DeepRough = 8, // long, unmown grass far from the fairway
}

export interface TreeObstacle {
  pos: Vec2; // yards, trunk position
  radius: number; // yards, canopy radius
  height: number; // yards, top of canopy above ground
  base?: number; // yards, bottom of the canopy above ground: below it only the trunk stands in the way. Absent = 0 (leaves to the ground)
}

export interface GreenBump {
  pos: Vec2; // yards, centre
  radius: number; // yards, influence radius
  height: number; // yards, peak height (negative for a dip)
  stretch?: number; // long axis as a multiple of radius (absent = round); radius is then the short axis
  axis?: Vec2; // unit direction of the long axis (with stretch)
}

/** One wave of a green's warp: features slide by `shift` at its crests, back at its troughs. */
export interface GreenWarpWave {
  dir: Vec2; // unit, the direction the wave runs
  shift: Vec2; // yards, how far it moves the bumps and tiers at a crest
  k: number; // radians per yard along dir
  phase: number; // radians, at the warp origin
}

/**
 * Bends a green's bumps and tiers so none stays a plain circle or straight line: the relief at p
 * is the unwarped relief at p plus the sum of the waves (gen/green.ts reliefField). Tilt is not warped.
 */
export interface GreenWarp {
  origin: Vec2; // yards, where the wave phases are measured from (the green centre)
  waves: GreenWarpWave[];
}

/**
 * A shelf on the green: ground inside the circle (pos, radius) sits `height` yards above the ground
 * outside it, joined by a smooth bank `width` yards wide centred on the circle. A large radius gives
 * a gently bowed tier line across the green, a small one a plateau or a crown; negative height a
 * hollow. Off the bank a tier is flat, so it only adds slope on its bank (gen/green.ts). The green's
 * warp bends the circle, so on the ground it is never exactly round.
 */
export interface GreenTier {
  pos: Vec2; // yards, circle centre
  radius: number; // yards, to the middle of the bank
  width: number; // yards, bank width
  height: number; // yards, rise from outside to inside
  stretch?: number; // the circle becomes an oval this many times longer along axis (absent = round); the bank widens with it at the long ends
  axis?: Vec2; // unit direction of the long axis (with stretch)
}

/**
 * Ground height over the whole hole: samples on a square lattice from the bounds' top-left corner,
 * bilinear between them (gen/terrain.ts terrainHeight). The green and tee sit on flat pads, so the
 * green's own tilt and bumps (Hole.green) still give all the putting slope.
 */
export interface HoleTerrain {
  cell: number; // yards between samples
  cols: number; // samples across (x)
  rows: number; // samples down (y)
  data: Float32Array; // yards of height per sample, row-major, length cols*rows
}

/**
 * How long the rough is (gen/rough.ts). `data` is each grid cell's depth into the rough: its
 * distance from the nearest mown grass (fairway, fringe, green, tee), bent by noise further out so
 * the long grass has a natural edge. Under firstCutYd it is the first cut, from deepYd on deep
 * rough, between them ordinary rough. Only cells the grid marks Rough use it.
 */
export interface HoleRough {
  data: Uint8Array; // depth per grid cell in steps of `unit`, row-major, same layout as grid.data
  unit: number; // yards per step of data
  firstCutYd: number; // yards, the first cut is this wide
  deepYd: number; // yards of depth where deep rough starts
}

export interface Hole {
  courseSeed: number; // integer seed of the course
  index: number; // hole number within the course, 0-based
  par: 3 | 4 | 5;
  lengthYd: number; // yards, tee to cup along the centreline
  width: number; // yards, bounds width
  height: number; // yards, bounds height (origin top-left)
  tee: Vec2; // yards
  cup: Vec2; // yards
  cupRadius: number; // yards, ball drops if it reaches the cup slowly enough
  centerline: Vec2[]; // yards, waypoints: tee, landing zones, green centre
  shapes: {
    tee: Vec2[]; // yards, polygon
    fairway: Vec2[][]; // yards, polygons
    green: Vec2[]; // yards, polygon
    bunkers: Vec2[][]; // yards, polygons
    water: Vec2[][]; // yards, polygons
  };
  trees: TreeObstacle[];
  grid: {
    cell: number; // yards per cell
    cols: number; // cells across
    rows: number; // cells down
    data: Uint8Array; // Surface per cell, row-major, length cols*rows
  };
  green: {
    tilt: Vec2; // yards of fall per 100 yards, direction ball is pushed
    bumps: GreenBump[];
    tiers?: GreenTier[]; // shelves, false fronts, crowns (medium and hard holes); absent = none
    warp?: GreenWarp; // bends the bumps and tiers into natural shapes; absent = none
  };
  wind: {
    dir: number; // radians, direction the wind blows toward
    speedMph: number; // miles per hour
  };
  terrain?: HoleTerrain; // ground height off the green; absent = flat (hand-built holes)
  rough?: HoleRough; // cuts of rough; absent = one ordinary cut everywhere (hand-built holes)
}

export interface Club {
  id: string; // stable identifier, e.g. 'driver', '7i', 'putter'
  name: string; // display name
  carryYd: number; // yards, full swing carry, no wind, fairway lie
  loftRad: number; // radians, launch angle above horizontal
  rollFactor: number; // unit-less, multiplier on landing roll (1 = normal)
  isPutter: boolean; // putter rolls on the ground and ignores loft
  maxPowerYd: number; // yards, distance at power 1 (putter: feet are shown in UI)
}

export interface SwingResult {
  power: number; // 0..1, fraction of full swing distance
  tempo: number; // 0.8..1, 1 is ideal tempo; lower costs distance and accuracy (full swings only: putts ignore it)
  shape: number; // -1..1, negative hooks left, positive fades right
  push?: number; // radians, start-line offset added to aim, positive right (clockwise); putts have shape 0, full shots get it from the drawn up-stroke
  puttRangeYd?: number; // yards, putts only: flat-green roll at a full pull, fixed when the putt was set up (sim/putt puttRangeYd); absent = the longest range
}

export type BallPhase = 'flight' | 'roll' | 'rest' | 'holed';

export interface BallState {
  pos: Vec2; // yards, ground position under the ball
  z: number; // yards, height above ground
  vel: Vec2; // yards per second, horizontal
  vz: number; // yards per second, vertical (up positive)
  spin: number; // revolutions per second, backspin positive
  phase: BallPhase;
  // Bookkeeping owned by src/sim; all optional so hand-built states stay valid.
  age?: number; // seconds since launch (drives the fade of shape)
  shape?: number; // -1..1, sideways push still active in flight
  bounces?: number; // ground impacts so far (0 = still on first flight)
  rollFactor?: number; // multiplier on horizontal speed kept at landing
  inTree?: number; // index into Hole.trees of the tree the ball is in or under (its hit is reported once), -1 none
  fringePutt?: boolean; // a putt that has not reached the green yet: fairway (the fringe) rolls like green
  addedSpin?: Vec2; // spin swiped on after the strike (sim/spin.ts), each -1..1: x side (+ right of travel), y top (+) or back (-)
}

export type BallEvent =
  | { type: 'landed'; pos: Vec2; surface: Surface; speed: number } // speed: yards per second at impact
  | { type: 'bounced'; pos: Vec2; surface: Surface; speed: number } // speed: yards per second after bounce
  | { type: 'hitTree'; pos: Vec2; tree: number } // tree: index into Hole.trees
  | { type: 'enteredWater'; pos: Vec2; crossing: Vec2 } // crossing: yards, last dry point where the ball crossed the water edge
  | { type: 'outOfBounds'; pos: Vec2; crossing: Vec2 } // crossing: yards, last in-bounds point
  | { type: 'holed'; pos: Vec2 }
  | { type: 'lipOut'; pos: Vec2; strength: number } // crossed the cup too fast to drop; strength 0..1, 1 = only just too fast (the hardest knock off the lip)
  | { type: 'stopped'; pos: Vec2; surface: Surface };

/** Seeded random stream. All logic randomness comes from here. */
export interface Rng {
  /** Next float in [0, 1). */
  float(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Float in [min, max). */
  range(min: number, max: number): number;
  /** Uniformly chosen element; array must be non-empty. */
  pick<T>(items: readonly T[]): T;
  /** Independent child stream derived from this stream's seed and a label; does not advance this stream. */
  fork(label: string): Rng;
}

// Function signatures (implemented in gen/ and sim/).
/**
 * Difficulty tier chosen by the player: easy is the original course, medium and hard play from
 * longer tees, and pro keeps the hard lengths on calm holes whose test is course management,
 * with less forgiving full swings and no putt line.
 */
export type Tier = 'easy' | 'medium' | 'hard' | 'pro';
/**
 * Style shared by the first 18 holes of a day's course (gen/themes.ts): open windy links, water,
 * sand, forest, big hills, or short holes to small greens. Picked by the date (game/seed.ts).
 */
export type CourseTheme = 'links' | 'lakes' | 'sandbelt' | 'woodland' | 'highlands' | 'target';
export const COURSE_THEMES: readonly CourseTheme[] = ['links', 'lakes', 'sandbelt', 'woodland', 'highlands', 'target'];
/** `woods`: the tree-heavy version of the same hole (the Trees setting), off when absent. `theme`: the course style, none when absent. */
export type GenerateHole = (courseSeed: number, index: number, tier?: Tier, woods?: boolean, theme?: CourseTheme) => Hole;
export type SurfaceAt = (hole: Hole, p: Vec2) => Surface;
/** Ground slope on the green at p; yards of fall per yard, pointing downhill. */
export type GreenSlopeAt = (hole: Hole, p: Vec2) => Vec2;
/** aimRad: radians, 0 = +x axis, clockwise positive on screen (+y down). */
export type LaunchBall = (
  from: Vec2,
  aimRad: number,
  club: Club,
  swing: SwingResult,
  lie: Surface,
  rng: Rng,
) => BallState;
/** Advances the ball by dt seconds; mutates ball; returns events in order. */
export type StepBall = (ball: BallState, hole: Hole, dt: number) => BallEvent[];
