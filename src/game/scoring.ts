// Scoring: strokes per hole, running score to par, nine-hole summaries, bests.
import { HOLES_PER_SUMMARY, MAX_SAVED_HOLES } from './tuning';

export interface HoleScore {
  index: number; // hole number, 0-based
  par: number;
  strokes: number; // strokes scored (capped when picked up)
  pickedUp: boolean; // true if the stroke cap ended the hole
}

export interface Bests {
  bestHoleToPar: number | null; // lowest strokes minus par on one hole
  bestNineToPar: number | null; // lowest score to par over a full nine
  aces: number; // holes in one
}

export interface ScoreCard {
  holes: HoleScore[]; // most recent holes, oldest first (capped)
  played: number; // holes finished on this card
  totalStrokes: number;
  totalPar: number;
  bests: Bests;
}

export interface NineSummary {
  fromHole: number; // first hole index in the nine
  toHole: number; // last hole index in the nine
  strokes: number;
  par: number;
  toPar: number;
  isBestNine: boolean;
}

export function emptyBests(): Bests {
  return { bestHoleToPar: null, bestNineToPar: null, aces: 0 };
}

/** A new card. Pass the previous card's bests to keep them across rounds. */
export function newCard(bests?: Bests): ScoreCard {
  return { holes: [], played: 0, totalStrokes: 0, totalPar: 0, bests: bests ? { ...bests } : emptyBests() };
}

export function runningToPar(card: ScoreCard): number {
  return card.totalStrokes - card.totalPar;
}

const lower = (a: number | null, b: number): number => (a === null || b < a ? b : a);

/** Summary of the last nine holes when the card has just completed a multiple of nine, else null. */
export function nineSummary(card: ScoreCard): NineSummary | null {
  const n = HOLES_PER_SUMMARY;
  if (card.played === 0 || card.played % n !== 0 || card.holes.length < n) return null;
  const nine = card.holes.slice(-n);
  const strokes = nine.reduce((s, h) => s + h.strokes, 0);
  const par = nine.reduce((s, h) => s + h.par, 0);
  return {
    fromHole: nine[0].index,
    toHole: nine[n - 1].index,
    strokes,
    par,
    toPar: strokes - par,
    isBestNine: card.bests.bestNineToPar === strokes - par,
  };
}

/** Returns a new card with one finished hole added. */
export function recordHole(card: ScoreCard, score: HoleScore): ScoreCard {
  const holes = [...card.holes, { ...score }].slice(-MAX_SAVED_HOLES);
  const next: ScoreCard = {
    holes,
    played: card.played + 1,
    totalStrokes: card.totalStrokes + score.strokes,
    totalPar: card.totalPar + score.par,
    bests: {
      bestHoleToPar: lower(card.bests.bestHoleToPar, score.strokes - score.par),
      bestNineToPar: card.bests.bestNineToPar,
      aces: card.bests.aces + (score.strokes === 1 && !score.pickedUp ? 1 : 0),
    },
  };
  if (next.played % HOLES_PER_SUMMARY === 0 && holes.length >= HOLES_PER_SUMMARY) {
    const nine = holes.slice(-HOLES_PER_SUMMARY);
    const toPar = nine.reduce((s, h) => s + h.strokes - h.par, 0);
    next.bests.bestNineToPar = lower(card.bests.bestNineToPar, toPar);
  }
  return next;
}
