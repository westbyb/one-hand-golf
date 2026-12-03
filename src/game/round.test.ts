import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import type { BallEvent, GenerateHole } from '../core/types';
import { makeHole } from '../sim/testing';
import { loadRound, saveRound } from './save';
import { fakeStorage } from './testing';
import { Round } from './round';

// Fake generator: a fresh fixture per (seed, index), par cycles 3,4,5.
const generate: GenerateHole = (seed, index) => {
  const h = makeHole();
  h.courseSeed = seed;
  h.index = index;
  h.par = (3 + (index % 3)) as 3 | 4 | 5;
  return h;
};

const stop = (x: number, y: number): BallEvent[] => [{ type: 'stopped', pos: { x, y }, surface: Surface.Fairway }];
const holed = (r: Round): BallEvent[] => [{ type: 'holed', pos: r.hole.cup }];

function shoot(r: Round, events: BallEvent[], pos = { x: 60, y: 300 }) {
  r.beginSwing();
  r.launch();
  return r.finishShot(events, pos);
}

function toAiming(r: Round): void {
  r.skipIntro();
}

describe('Round state machine', () => {
  it('starts in the intro on the tee, hole generated from the seed', () => {
    const r = Round.start({ mode: 'seeded', seed: 42, generate });
    expect(r.phase).toBe('intro');
    expect(r.hole.courseSeed).toBe(42);
    expect(r.ball).toEqual(r.hole.tee);
    expect(r.lie).toBe(Surface.Tee);
    expect(r.strokes).toBe(0);
  });

  it('only allows moves from the right phase', () => {
    const r = Round.start({ mode: 'endless', seed: 1, generate });
    expect(() => r.beginSwing()).toThrow();
    toAiming(r);
    expect(() => r.launch()).toThrow();
    r.beginSwing();
    r.cancelSwing();
    expect(r.phase).toBe('aiming');
  });

  it('a stopped ball goes back to aiming with the new lie', () => {
    const r = Round.start({ mode: 'endless', seed: 1, generate });
    toAiming(r);
    shoot(r, stop(60, 300));
    expect(r.phase).toBe('aiming');
    expect(r.strokes).toBe(1);
    expect(r.ball).toEqual({ x: 60, y: 300 });
    expect(r.lie).toBe(Surface.Fairway);
  });

  it('out of bounds enters penalty, then replays from the previous spot', () => {
    const r = Round.start({ mode: 'endless', seed: 1, generate });
    toAiming(r);
    shoot(r, [{ type: 'outOfBounds', pos: { x: -5, y: 300 }, crossing: { x: 0, y: 300 } }], { x: -5, y: 300 });
    expect(r.phase).toBe('penalty');
    expect(r.strokes).toBe(2);
    expect(r.ball).toEqual(r.hole.tee);
    r.continueAfterPenalty();
    expect(r.phase).toBe('aiming');
  });

  it('holing out records the hole, shows the card, and moves on forever', () => {
    const r = Round.start({ mode: 'endless', seed: 1, generate });
    for (let h = 0; h < 20; h++) {
      expect(r.holeIndex).toBe(h);
      toAiming(r);
      shoot(r, stop(60, 300));
      shoot(r, holed(r));
      expect(r.phase).toBe('holed');
      expect(r.result).toMatchObject({ strokes: 2, score: 2, pickedUp: false });
      r.showCard();
      expect(r.phase).toBe('scoreCard');
      r.nextHole();
      expect(r.phase).toBe('intro');
    }
    expect(r.card.played).toBe(20);
    expect(r.toPar).toBe(20 * 2 - r.card.totalPar);
  });

  it('summary appears after the ninth hole only', () => {
    const r = Round.start({ mode: 'endless', seed: 1, generate });
    for (let h = 0; h < 9; h++) {
      toAiming(r);
      shoot(r, holed(r));
      expect(r.summary === null).toBe(h < 8);
      r.showCard();
      r.nextHole();
    }
  });

  it('the stroke cap picks the ball up', () => {
    const r = Round.start({ mode: 'endless', seed: 1, generate }); // hole 0 is par 3, cap 8
    toAiming(r);
    for (let i = 0; i < 7; i++) {
      shoot(r, stop(60, 300));
      expect(r.phase).toBe('aiming');
    }
    shoot(r, stop(60, 300));
    expect(r.phase).toBe('holed');
    expect(r.result).toMatchObject({ strokes: 8, score: 8, pickedUp: true });
    expect(r.card.holes[0]).toMatchObject({ strokes: 8, pickedUp: true });
  });

  it('shot streams are repeatable per hole and stroke', () => {
    const a = Round.start({ mode: 'endless', seed: 9, generate });
    const b = Round.start({ mode: 'endless', seed: 9, generate });
    expect(a.shotRng().float()).toBe(b.shotRng().float());
  });
});

describe('resume', () => {
  const sameState = (a: Round, b: Round) => {
    expect(b.snapshot()).toEqual(a.snapshot());
    expect(b.card).toEqual(a.card);
    expect(b.hole.courseSeed).toBe(a.hole.courseSeed);
    expect(b.hole.index).toBe(a.hole.index);
  };

  it('mid-hole save and load gives the identical state', () => {
    const r = Round.start({ mode: 'seeded', seed: 5, generate });
    toAiming(r);
    shoot(r, holed(r));
    r.showCard();
    r.nextHole();
    toAiming(r);
    shoot(r, stop(33.5, 211.25), { x: 33.5, y: 211.25 });
    const st = fakeStorage();
    expect(saveRound(st, r)).toBe(true);
    const back = loadRound(st, generate)!;
    sameState(r, back);
    expect(back.ball).toEqual({ x: 33.5, y: 211.25 });
    expect(back.strokes).toBe(1);
    expect(back.shotRng().float()).toBe(r.shotRng().float());
    // and it plays on identically
    shoot(r, holed(r));
    shoot(back, holed(back));
    sameState(r, back);
  });

  it('resumes every phase; a shot in flight resumes just before the swing', () => {
    const r = Round.start({ mode: 'daily', seed: 3, generate });
    const st = fakeStorage();
    const roundTrip = () => {
      saveRound(st, r);
      return loadRound(st, generate)!;
    };
    sameState(r, roundTrip()); // intro
    toAiming(r);
    r.beginSwing();
    expect(roundTrip().phase).toBe('aiming');
    r.launch();
    const flying = roundTrip();
    expect(flying.phase).toBe('aiming');
    expect(flying.strokes).toBe(0);
    expect(flying.ball).toEqual(r.hole.tee);
    r.finishShot(holed(r), r.hole.cup);
    sameState(r, roundTrip()); // holed
    r.showCard();
    sameState(r, roundTrip()); // scoreCard
  });

  it('resumes in the penalty phase', () => {
    const r = Round.start({ mode: 'endless', seed: 3, generate });
    toAiming(r);
    shoot(r, [{ type: 'outOfBounds', pos: { x: -5, y: 300 }, crossing: { x: 0, y: 300 } }], { x: -5, y: 300 });
    const st = fakeStorage();
    saveRound(st, r);
    const back = loadRound(st, generate)!;
    sameState(r, back);
    expect(back.phase).toBe('penalty');
  });
});

describe('course themes', () => {
  it('shape the first 18 holes only, and survive a save', () => {
    const asked: [number, string | undefined][] = [];
    const gen: GenerateHole = (seed, index, tier, woods, theme) => {
      asked.push([index, theme]);
      return generate(seed, index, tier, woods);
    };
    const r = Round.start({ mode: 'endless', seed: 3, theme: 'links', generate: gen, holeIndex: 17 });
    void r.hole;
    expect(r.themeAt(0)).toBe('links');
    expect(r.themeAt(18)).toBeNull();
    const st = fakeStorage();
    saveRound(st, r);
    const back = loadRound(st, gen)!;
    expect(back.theme).toBe('links');
    const late = Round.start({ mode: 'endless', seed: 3, theme: 'links', generate: gen, holeIndex: 18 });
    void late.hole;
    expect(asked).toEqual([[17, 'links'], [18, undefined]]);
    expect(Round.start({ mode: 'endless', seed: 3, generate }).snapshot().theme).toBeUndefined();
  });
});
