// Modes and seeds: parse ?seed=, build a share link, daily seed from the date.
import { hash } from '../core/rng';

export type Mode = 'endless' | 'seeded' | 'daily';

export const SEED_PARAM = 'seed'; // URL query parameter name
const SEED_MAX_DIGITS = 10; // digits accepted as a plain number seed
const DAILY_SALT = 0x0da11e; // keeps daily seeds apart from plain hashes

/** FNV-1a string hash to uint32. */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Seed from a ?seed= value: digits are used as the number (uint32); any other text is hashed. Null if empty. */
export function seedFromText(text: string): number | null {
  const t = text.trim();
  if (t === '') return null;
  if (/^\d+$/.test(t) && t.length <= SEED_MAX_DIGITS) return Number(t) >>> 0;
  return hashString(t);
}

/** Reads the seed from a query string such as "?seed=123&x=1" (or a full URL). Null if absent. */
export function parseSeedParam(search: string): number | null {
  const q = search.includes('?') ? search.slice(search.indexOf('?') + 1) : search;
  const hashAt = q.indexOf('#');
  const params = new URLSearchParams(hashAt >= 0 ? q.slice(0, hashAt) : q);
  const v = params.get(SEED_PARAM);
  return v === null ? null : seedFromText(v);
}

/** Link to the same page with ?seed=<seed>. Other parameters and the fragment are kept. */
export function buildSeedLink(pageUrl: string, seed: number): string {
  const url = new URL(pageUrl);
  url.searchParams.set(SEED_PARAM, String(seed >>> 0));
  return url.toString();
}

/** Calendar key YYYY-MM-DD from the date's local fields (the caller supplies the date). */
export function dateKey(d: Date): string {
  const p = (n: number, w: number): string => String(n).padStart(w, '0');
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1, 2)}-${p(d.getDate(), 2)}`;
}

/** Same course for everyone on a given date key. */
export function dailySeed(key: string): number {
  return hash(DAILY_SALT, hashString(key));
}

export interface SeedChoice {
  mode: Mode;
  urlSeed?: number | null; // from parseSeedParam
  dateKey?: string; // today's key, for daily
  freshSeed?: number; // caller's random number for endless
}

/** Picks the course seed for a mode. Seeded needs urlSeed (or a typed seed); daily needs dateKey. */
export function resolveSeed(c: SeedChoice): number {
  if (c.mode === 'daily') return dailySeed(c.dateKey ?? '');
  if (c.mode === 'seeded') return (c.urlSeed ?? 0) >>> 0;
  return (c.freshSeed ?? 0) >>> 0;
}
