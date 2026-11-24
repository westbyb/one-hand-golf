// Small helpers for reading tuning ranges.
import type { Rng } from '../core/types';
import { lerpNum } from '../core/vec';
import type { Range } from './tuning';

/** Random float in a [min, max] range. */
export const range = (rng: Rng, r: Range): number => rng.range(r[0], r[1]);

/** Random integer in a [min, max] range, ends rounded. */
export const intRange = (rng: Rng, r: Range): number => rng.int(Math.round(r[0]), Math.round(r[1]));

/** Value of an [easy, hard] pair at difficulty d. */
export const atDiff = (r: Range, d: number): number => lerpNum(r[0], r[1], d);

/** A [min, max] range blended between an easy and a hard range. */
export const blend = (easy: Range, hard: Range, d: number): Range => [
  lerpNum(easy[0], hard[0], d),
  lerpNum(easy[1], hard[1], d),
];

/** Fair coin: +1 or -1. */
export const side = (rng: Rng): number => (rng.float() < 0.5 ? -1 : 1);
