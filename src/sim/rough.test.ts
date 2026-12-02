import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { Hole, HoleRough, SwingResult } from '../core/types';
import { dist } from '../core/vec';
import { effectiveCarry } from '../game/suggest';
import { getClub } from './clubs';
import { takeShot } from './shot';
import { surfaceAt } from './terrain';
import { AIM_UP, makeHole } from './testing';
import { GROUND, LIES, SPIN_GRIP } from './tuning';

const FULL: SwingResult = { power: 1, tempo: 1, shape: 0 };
const CUTS = [Surface.FirstCut, Surface.Rough, Surface.DeepRough] as const;
const DEPTH_YD: Record<number, number> = { [Surface.FirstCut]: 2, [Surface.Rough]: 10, [Surface.DeepRough]: 30 };

/** Cuts for a fixture: every cell at the same depth in yards. */
function evenRough(hole: Hole, depthYd: number): HoleRough {
  const unit = 0.25;
  return { data: new Uint8Array(hole.grid.data.length).fill(depthYd / unit), unit, firstCutYd: 4, deepYd: 18 };
}

/** A hole of nothing but rough, all of one cut. */
function roughHole(cut: Surface): Hole {
  const hole = makeHole({ height: 600, tee: { x: 60, y: 580 }, base: Surface.Rough });
  hole.rough = evenRough(hole, DEPTH_YD[cut]);
  return hole;
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('cuts of rough', () => {
  it('surfaceAt gives the cut on rough cells and leaves other surfaces alone', () => {
    const hole = makeHole({ base: Surface.Rough, paints: [{ rect: [40, 0, 80, 480], surface: Surface.Fairway }] });
    expect(surfaceAt(hole, { x: 20, y: 100 })).toBe(Surface.Rough); // no cuts on this hole yet
    const unit = 0.25;
    const data = new Uint8Array(hole.grid.data.length);
    for (let r = 0; r < hole.grid.rows; r++)
      for (let c = 0; c < hole.grid.cols; c++) data[r * hole.grid.cols + c] = Math.max(0, 39.5 - c, c - 79.5) / unit;
    hole.rough = { data, unit, firstCutYd: 4, deepYd: 18 };
    expect(surfaceAt(hole, { x: 60, y: 100 })).toBe(Surface.Fairway);
    expect(surfaceAt(hole, { x: 38.5, y: 100 })).toBe(Surface.FirstCut);
    expect(surfaceAt(hole, { x: 81.5, y: 100 })).toBe(Surface.FirstCut);
    expect(surfaceAt(hole, { x: 30.5, y: 100 })).toBe(Surface.Rough);
    expect(surfaceAt(hole, { x: 10.5, y: 100 })).toBe(Surface.DeepRough);
    expect(surfaceAt(hole, { x: -5, y: 100 })).toBe(Surface.OutOfBounds);
  });

  it('each longer cut costs more distance and accuracy', () => {
    const avgCarry = (lie: Surface): number => {
      const hole = makeHole({ height: 600, tee: { x: 60, y: 580 } });
      return mean([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((s) => dist(takeShot(hole, hole.tee, AIM_UP, getClub('7i'), FULL, lie, createRng(s)).carryPos!, hole.tee)));
    };
    const fairway = avgCarry(Surface.Fairway);
    const kept = CUTS.map((c) => avgCarry(c) / fairway);
    CUTS.forEach((c, i) => expect(Math.abs(kept[i] - LIES[c].distanceMul)).toBeLessThan(0.03));
    expect(kept[0]).toBeLessThan(1);
    expect(kept[1]).toBeLessThan(kept[0]);
    expect(kept[2]).toBeLessThan(kept[1]);
    for (let i = 1; i < CUTS.length; i++) {
      expect(LIES[CUTS[i]].powerSpread).toBeGreaterThan(LIES[CUTS[i - 1]].powerSpread);
      expect(LIES[CUTS[i]].angleSpread).toBeGreaterThan(LIES[CUTS[i - 1]].angleSpread);
    }
    expect(LIES[Surface.FirstCut].angleSpread).toBeGreaterThan(LIES[Surface.Fairway].angleSpread);
  });

  it('the ball runs out less the longer the grass it lands in', () => {
    const roll = (hole: Hole): number => {
      const r = takeShot(hole, hole.tee, AIM_UP, getClub('7i'), FULL, Surface.Fairway, createRng(3));
      return dist(r.ball.pos, hole.tee) - dist(r.carryPos!, hole.tee);
    };
    const fairway = roll(makeHole({ height: 600, tee: { x: 60, y: 580 } }));
    const [first, mid, deep] = CUTS.map((c) => roll(roughHole(c)));
    expect(fairway).toBeGreaterThan(first + 1);
    expect(first).toBeGreaterThan(mid + 1);
    expect(mid).toBeGreaterThan(deep + 0.5);
    expect(deep).toBeGreaterThanOrEqual(0);
  });

  it('a shot that lands in a cut reports that cut', () => {
    for (const c of CUTS) {
      const hole = roughHole(c);
      const r = takeShot(hole, hole.tee, AIM_UP, getClub('7i'), FULL, Surface.Fairway, createRng(5));
      const landed = r.events.find((e) => e.type === 'landed');
      expect(landed && 'surface' in landed ? landed.surface : null).toBe(c);
    }
  });

  it('longer grass bounces, rolls and grips less', () => {
    for (let i = 1; i < CUTS.length; i++) {
      const a = CUTS[i - 1];
      const b = CUTS[i];
      expect(GROUND[b].rollDecel).toBeGreaterThan(GROUND[a].rollDecel);
      expect(GROUND[b].restitution).toBeLessThan(GROUND[a].restitution);
      expect(GROUND[b].keepHorizontal).toBeLessThan(GROUND[a].keepHorizontal);
      expect(SPIN_GRIP[b]).toBeLessThan(SPIN_GRIP[a]);
    }
    expect(GROUND[Surface.FirstCut].rollDecel).toBeGreaterThan(GROUND[Surface.Fairway].rollDecel);
    expect(GROUND[Surface.DeepRough].rollDecel).toBeLessThan(GROUND[Surface.Sand].rollDecel);
  });

  it('the carry shown for a club matches what each cut really gives', () => {
    const club = getClub('7i');
    for (const c of CUTS) expect(effectiveCarry(club, c)).toBeCloseTo(club.carryYd * LIES[c].distanceMul, 9);
  });
});
