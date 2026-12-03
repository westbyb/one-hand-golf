// Round state machine (DESIGN 10.4): intro, aiming, swinging, ball moving, penalty, holed, score card.
import { Surface } from '../core/types';
import type { BallEvent, CourseTheme, GenerateHole, Hole, Rng, Tier, Vec2 } from '../core/types';
import { createRng, hash } from '../core/rng';
import { generateHole } from '../gen';
import type { Mode } from './seed';
import { applyShot, strokeCap } from './rules';
import type { ShotOutcome } from './rules';
import { newCard, nineSummary, recordHole, runningToPar } from './scoring';
import type { NineSummary, ScoreCard } from './scoring';
import { suggestShot } from './suggest';
import type { ShotSuggestion } from './suggest';
import { THEMED_HOLES } from './tuning';

export type RoundPhase = 'intro' | 'aiming' | 'swinging' | 'ballMoving' | 'penalty' | 'holed' | 'scoreCard';
export type PenaltyKind = 'water' | 'outOfBounds';

export interface HoleResult {
  strokes: number; // strokes actually taken
  score: number; // strokes the hole counts for
  pickedUp: boolean;
}

/** Everything needed to resume a round; plain data. The hole is regenerated from seed + holeIndex. */
export interface RoundSnapshot {
  mode: Mode;
  seed: number;
  holeIndex: number;
  phase: RoundPhase;
  ball: Vec2;
  lie: Surface;
  strokes: number;
  shotFrom: Vec2; // where the shot in progress was played from
  shotLie: Surface;
  penalty: PenaltyKind | null; // set while in the penalty phase
  result: HoleResult | null; // set from holed on
  tier?: Tier; // hole difficulty tier; missing in saves from before tiers (easy)
  woods?: boolean; // tree-heavy holes; missing in saves from before the Trees setting (off)
  theme?: CourseTheme; // style of the opening holes; missing when the round has none
}

export interface StartOptions {
  mode: Mode;
  seed: number;
  card?: ScoreCard; // defaults to a fresh card
  generate?: GenerateHole; // defaults to the real generator
  tier?: Tier; // hole difficulty tier, defaults to easy
  woods?: boolean; // tree-heavy holes (the Trees setting), defaults to off
  theme?: CourseTheme | null; // style of the first THEMED_HOLES holes, defaults to none
  holeIndex?: number; // hole to open on, defaults to the first
}

const shotSalt = (holeIndex: number, strokes: number): number => holeIndex * 1000 + strokes;

export class Round {
  readonly mode: Mode;
  readonly seed: number;
  readonly tier: Tier; // fixed for the round so a reload regenerates the same holes
  readonly woods: boolean; // tree-heavy holes, fixed for the round like the tier
  readonly theme: CourseTheme | null; // style of the opening holes (the day's course), fixed like the tier
  card: ScoreCard;
  holeIndex = 0;
  phase: RoundPhase = 'intro';
  ball: Vec2 = { x: 0, y: 0 };
  lie: Surface = Surface.Tee;
  strokes = 0;
  shotFrom: Vec2 = { x: 0, y: 0 };
  shotLie: Surface = Surface.Tee;
  penalty: PenaltyKind | null = null;
  result: HoleResult | null = null;
  private readonly generate: GenerateHole;
  private cached: Hole | null = null;

  private constructor(mode: Mode, seed: number, card: ScoreCard, generate: GenerateHole, tier: Tier = 'easy', woods = false, theme: CourseTheme | null = null) {
    this.mode = mode;
    this.seed = seed >>> 0;
    this.tier = tier;
    this.woods = woods;
    this.theme = theme;
    this.card = card;
    this.generate = generate;
  }

  /** Pro rounds: tighter full swings and no predicted putt line. */
  get proSwing(): boolean {
    return this.tier === 'pro';
  }

  /** The theme shaping hole `index`: the round's for its first THEMED_HOLES holes, then none. */
  themeAt(index: number): CourseTheme | null {
    return index < THEMED_HOLES ? this.theme : null;
  }

  /** Starts hole 1 in the intro. */
  static start(opts: StartOptions): Round {
    const r = new Round(opts.mode, opts.seed, opts.card ?? newCard(), opts.generate ?? generateHole, opts.tier, opts.woods, opts.theme ?? null);
    r.setupHole(opts.holeIndex ?? 0);
    return r;
  }

  /** Rebuilds a round from a snapshot. */
  static restore(snap: RoundSnapshot, card: ScoreCard, generate: GenerateHole = generateHole): Round {
    const r = new Round(snap.mode, snap.seed, card, generate, snap.tier, snap.woods === true, snap.theme ?? null);
    r.holeIndex = snap.holeIndex;
    r.phase = snap.phase;
    r.ball = { ...snap.ball };
    r.lie = snap.lie;
    r.strokes = snap.strokes;
    r.shotFrom = { ...snap.shotFrom };
    r.shotLie = snap.shotLie;
    r.penalty = snap.penalty;
    r.result = snap.result ? { ...snap.result } : null;
    return r;
  }

  /** The current hole, generated on demand. */
  get hole(): Hole {
    if (!this.cached || this.cached.index !== this.holeIndex) {
      this.cached = this.generate(this.seed, this.holeIndex, this.tier, this.woods, this.themeAt(this.holeIndex) ?? undefined);
    }
    return this.cached;
  }

  private setupHole(index: number): void {
    this.holeIndex = index;
    const h = this.hole;
    this.phase = 'intro';
    this.ball = { ...h.tee };
    this.lie = Surface.Tee;
    this.strokes = 0;
    this.shotFrom = { ...h.tee };
    this.shotLie = Surface.Tee;
    this.penalty = null;
    this.result = null;
  }

  private need(...phases: RoundPhase[]): void {
    if (!phases.includes(this.phase)) throw new Error(`illegal in phase ${this.phase}`);
  }

  /** Intro done or skipped. */
  skipIntro(): void {
    this.need('intro');
    this.phase = 'aiming';
  }

  /** The thumb went down on the swing control. */
  beginSwing(): void {
    this.need('aiming');
    this.phase = 'swinging';
  }

  /** The swing was cancelled before release. */
  cancelSwing(): void {
    this.need('swinging');
    this.phase = 'aiming';
  }

  /** The ball was launched: the stroke is taken. */
  launch(): void {
    this.need('swinging');
    this.shotFrom = { ...this.ball };
    this.shotLie = this.lie;
    this.strokes += 1;
    this.phase = 'ballMoving';
  }

  /** The ball stopped. Applies the rules and moves to aiming, penalty or holed. */
  finishShot(events: readonly BallEvent[], finalPos: Vec2): ShotOutcome {
    this.need('ballMoving');
    const o = applyShot(this.hole, this.shotFrom, this.strokes - 1, events, finalPos);
    this.strokes = o.strokes;
    this.ball = { ...o.pos };
    this.lie = o.lie;
    this.penalty = o.kind === 'water' || o.kind === 'outOfBounds' ? o.kind : null;
    if (o.kind === 'holed' || o.kind === 'pickedUp') {
      this.finishHole(o.scoreStrokes, o.kind === 'pickedUp');
    } else {
      this.phase = this.penalty ? 'penalty' : 'aiming';
    }
    return o;
  }

  private finishHole(score: number, pickedUp: boolean): void {
    this.result = { strokes: this.strokes, score, pickedUp };
    this.card = recordHole(this.card, { index: this.holeIndex, par: this.hole.par, strokes: score, pickedUp });
    this.phase = 'holed';
  }

  /** Penalty message dismissed. */
  continueAfterPenalty(): void {
    this.need('penalty');
    this.penalty = null;
    this.phase = 'aiming';
  }

  /** Holed banner done: show the score card. */
  showCard(): void {
    this.need('holed');
    this.phase = 'scoreCard';
  }

  /** Card dismissed: generate the next hole. Forever. */
  nextHole(): void {
    this.need('scoreCard');
    this.setupHole(this.holeIndex + 1);
  }

  /** Summary of the nine just finished, when the card is at a multiple of nine. */
  get summary(): NineSummary | null {
    return nineSummary(this.card);
  }

  get toPar(): number {
    return runningToPar(this.card);
  }

  get strokeCap(): number {
    return strokeCap(this.hole);
  }

  suggest(): ShotSuggestion {
    return suggestShot(this.hole, this.ball, this.lie);
  }

  /** Seeded stream for the shot spread; the same hole and stroke always give the same stream. */
  shotRng(): Rng {
    return createRng(hash(this.seed, shotSalt(this.holeIndex, this.strokes + 1)));
  }

  /**
   * Plain data for saving. A shot in flight is not saved: the saved state is just before that
   * swing (aiming, the stroke not taken), so resuming replays it from the same spot.
   */
  snapshot(): RoundSnapshot {
    const base = {
      mode: this.mode,
      seed: this.seed,
      holeIndex: this.holeIndex,
      penalty: this.penalty,
      result: this.result ? { ...this.result } : null,
      tier: this.tier,
      woods: this.woods,
      ...(this.theme && { theme: this.theme }),
    };
    if (this.phase === 'swinging') {
      return { ...base, phase: 'aiming', ball: { ...this.ball }, lie: this.lie, strokes: this.strokes, shotFrom: { ...this.shotFrom }, shotLie: this.shotLie };
    }
    if (this.phase === 'ballMoving') {
      return { ...base, phase: 'aiming', ball: { ...this.shotFrom }, lie: this.shotLie, strokes: this.strokes - 1, shotFrom: { ...this.shotFrom }, shotLie: this.shotLie };
    }
    return { ...base, phase: this.phase, ball: { ...this.ball }, lie: this.lie, strokes: this.strokes, shotFrom: { ...this.shotFrom }, shotLie: this.shotLie };
  }
}
