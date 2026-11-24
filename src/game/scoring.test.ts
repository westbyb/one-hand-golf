import { describe, expect, it } from 'vitest';
import { newCard, nineSummary, recordHole, runningToPar } from './scoring';
import type { ScoreCard } from './scoring';

function play(card: ScoreCard, n: number, strokes: number, par = 4, from = card.played): ScoreCard {
  for (let i = 0; i < n; i++) card = recordHole(card, { index: from + i, par, strokes, pickedUp: false });
  return card;
}

describe('scoring', () => {
  it('tracks strokes per hole and the running score to par', () => {
    let c = recordHole(newCard(), { index: 0, par: 4, strokes: 3, pickedUp: false });
    c = recordHole(c, { index: 1, par: 3, strokes: 5, pickedUp: false });
    expect(c.holes.map((h) => h.strokes)).toEqual([3, 5]);
    expect(runningToPar(c)).toBe(1);
  });

  it('gives a summary only every nine holes', () => {
    let c = play(newCard(), 8, 5);
    expect(nineSummary(c)).toBeNull();
    c = play(c, 1, 5);
    expect(nineSummary(c)).toMatchObject({ fromHole: 0, toHole: 8, strokes: 45, par: 36, toPar: 9 });
    c = play(c, 3, 4);
    expect(nineSummary(c)).toBeNull();
    c = play(c, 6, 4);
    expect(nineSummary(c)).toMatchObject({ fromHole: 9, toHole: 17, toPar: 0, isBestNine: true });
  });

  it('keeps bests: best hole, best nine, aces', () => {
    let c = play(newCard(), 9, 5);
    c = recordHole(c, { index: 9, par: 3, strokes: 1, pickedUp: false });
    expect(c.bests).toMatchObject({ bestHoleToPar: -2, bestNineToPar: 9, aces: 1 });
    c = play(c, 8, 4);
    expect(c.bests.bestNineToPar).toBe(-2);
  });

  it('a new card can keep the old bests', () => {
    const c = play(newCard(), 9, 3);
    const n = newCard(c.bests);
    expect(n.played).toBe(0);
    expect(n.bests.bestHoleToPar).toBe(-1);
  });
});

