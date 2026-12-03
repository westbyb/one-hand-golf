// Modes and seeds: parse ?seed=, build a share link, daily seed from the date.
import { hash } from '../core/rng';
import { COURSE_THEMES } from '../core/types';
import type { CourseTheme, Tier } from '../core/types';

export type Mode = 'endless' | 'seeded' | 'daily';

export const SEED_PARAM = 'seed'; // URL query parameter name
const TIER_PARAM = 'tier'; // shared links carry the difficulty tier 
const HOLE_PARAM = 'hole'; // and the 1-based hole to open on (omitted for hole 1)
const WOODS_PARAM = 'woods'; // and woods=1 when the course was played with tree-heavy holes
const THEME_PARAM = 'theme'; // and the course theme of its first holes, when it had one
const HOLE_MAX = 100000; // largest hole number accepted from a link
const SEED_MAX_DIGITS = 10; // digits accepted as a plain number seed
const DAILY_SALT = 0x0da11e; // keeps daily seeds apart from plain hashes
const DAY_MS = 86_400_000;
// Order the daily course themes come round in: each day differs from the day before.
const THEME_ROTATION: readonly CourseTheme[] = ['links', 'woodland', 'target', 'lakes', 'highlands', 'sandbelt'];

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
export function buildSeedLink(pageUrl: string, seed: number, opts: { tier?: Tier; hole?: number; woods?: boolean; theme?: CourseTheme | null } = {}): string {
  const url = new URL(pageUrl);
  url.searchParams.set(SEED_PARAM, String(seed >>> 0));
  url.searchParams.delete(TIER_PARAM);
  url.searchParams.delete(HOLE_PARAM);
  url.searchParams.delete(WOODS_PARAM);
  url.searchParams.delete(THEME_PARAM);
  if (opts.tier) url.searchParams.set(TIER_PARAM, opts.tier);
  if (opts.hole !== undefined && opts.hole > 0) url.searchParams.set(HOLE_PARAM, String(opts.hole));
  if (opts.woods) url.searchParams.set(WOODS_PARAM, '1');
  if (opts.theme) url.searchParams.set(THEME_PARAM, opts.theme);
  return url.toString();
}

function queryParams(search: string): URLSearchParams {
  const q = search.includes('?') ? search.slice(search.indexOf('?') + 1) : search;
  const hashAt = q.indexOf('#');
  return new URLSearchParams(hashAt >= 0 ? q.slice(0, hashAt) : q);
}

/** Tier from ?tier= (null when absent or unknown). */
export function parseTierParam(search: string): Tier | null {
  const v = queryParams(search).get(TIER_PARAM);
  return v === 'easy' || v === 'medium' || v === 'hard' || v === 'pro' ? v : v === 'proplus' ? 'pro' : null; // proplus: old links, merged into pro
}

/** True when the link asks for tree-heavy holes (?woods=1). */
export function parseWoodsParam(search: string): boolean {
  return queryParams(search).get(WOODS_PARAM) === '1';
}

/** Course theme from ?theme= (null when absent or unknown). */
export function parseThemeParam(search: string): CourseTheme | null {
  const v = queryParams(search).get(THEME_PARAM);
  return COURSE_THEMES.find((t) => t === v) ?? null;
}

/** Zero-based hole index from the 1-based ?hole= (0 when absent or invalid). */
export function parseHoleParam(search: string): number {
  const n = Number(queryParams(search).get(HOLE_PARAM));
  return Number.isInteger(n) && n >= 1 && n <= HOLE_MAX ? n - 1 : 0;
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

/**
 * Theme of today's course, the same for everyone on that date. The themes take turns in a fixed
 * rotation, so each one comes back every six days.
 */
export function dailyTheme(key: string): CourseTheme {
  const [y, m, d] = key.split('-').map(Number);
  const day = Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
  if (!Number.isFinite(day)) return THEME_ROTATION[0];
  const n = THEME_ROTATION.length;
  return THEME_ROTATION[((day % n) + n) % n];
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
