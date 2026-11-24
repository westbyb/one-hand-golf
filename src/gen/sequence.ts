// Per-course sequences: par of each hole (6.2.1) and the difficulty curve (6.4).
import { hash, hashFloat } from '../core/rng';
import * as T from './tuning';

type Par = 3 | 4 | 5;
const PARS: readonly Par[] = [3, 4, 5];

// Hash salts: labels that separate independent streams of one hole seed.
const PAR_SALT = 0x9a12;
const WOBBLE_SALT_A = 0x51e1;
const WOBBLE_SALT_B = 0x51e2;

/** Picks a par from a uniform u, never `banned`. */
function drawPar(u: number, banned: Par | null): Par {
  const options = PARS.filter((p) => p !== banned);
  const total = options.reduce((sum, p) => sum + T.PAR_WEIGHTS[p], 0);
  let acc = 0;
  for (const p of options) {
    acc += T.PAR_WEIGHTS[p] / total;
    if (u < acc) return p;
  }
  return options[options.length - 1];
}

// The par of hole n depends on the holes before it (no three in a row), so pars are
// walked from hole 0. The walk is cheap; the cache keeps endless rounds O(1) per hole.
let cacheSeed = NaN;
let cachePars: Par[] = [];

/** Par of hole `index` in the course: 25/50/25 mix, never three equal in a row. */
export function parFor(courseSeed: number, index: number): Par {
  if (cacheSeed !== courseSeed) {
    cacheSeed = courseSeed;
    cachePars = [];
  }
  for (let n = cachePars.length; n <= index; n++) {
    const run = T.MAX_SAME_PAR_RUN;
    let banned: Par | null = null;
    if (n >= run) {
      const prev = cachePars.slice(n - run, n);
      if (prev.every((p) => p === prev[0])) banned = prev[0];
    }
    cachePars.push(drawPar(hashFloat(hash(courseSeed, n), PAR_SALT), banned));
  }
  return cachePars[index];
}

/** Difficulty 0..1: rises over the first holes (hole 1 is 0), then wobbles in a band. */
export function difficultyAt(courseSeed: number, index: number): number {
  const ramp = T.DIFFICULTY_RAMP_HOLES;
  if (index < ramp) return index / (ramp - 1);
  const [lo, hi] = T.DIFFICULTY_WOBBLE;
  const [pa, pb] = T.DIFFICULTY_WOBBLE_PERIODS;
  const phaseA = hashFloat(courseSeed, WOBBLE_SALT_A) * Math.PI * 2;
  const phaseB = hashFloat(courseSeed, WOBBLE_SALT_B) * Math.PI * 2;
  const mix = T.DIFFICULTY_WOBBLE_MIX;
  const w =
    mix * Math.sin((Math.PI * 2 * index) / pa + phaseA) +
    (1 - mix) * Math.sin((Math.PI * 2 * index) / pb + phaseB);
  return (lo + hi) / 2 + ((hi - lo) / 2) * w;
}
