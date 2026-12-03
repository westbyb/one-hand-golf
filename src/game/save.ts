// Saving and loading through an injected storage (localStorage-shaped), versioned.
import { COURSE_THEMES } from '../core/types';
import type { GenerateHole, Tier } from '../core/types';
import { Round } from './round';
import type { RoundSnapshot } from './round';
import { newCard } from './scoring';
import type { ScoreCard } from './scoring';
import type { Mode } from './seed';
import { SAVE_KEY_CARD, SAVE_KEY_ROUND, SAVE_KEY_SETTINGS, SAVE_VERSION } from './tuning';

/** The slice of Storage we use. Tests pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Settings {
  leftHanded: boolean; // mirror the layout
  sound: boolean;
  haptics: boolean;
  tier: Tier; // hole difficulty for new rounds
  woods: boolean; // tree-heavy holes for new rounds (the Trees tile)
}

export const DEFAULT_SETTINGS: Settings = { leftHanded: false, sound: true, haptics: true, tier: 'pro', woods: false };

interface Envelope {
  v: number;
  data: unknown;
}

function write(storage: KeyValueStorage, key: string, data: unknown): boolean {
  try {
    storage.setItem(key, JSON.stringify({ v: SAVE_VERSION, data } satisfies Envelope));
    return true;
  } catch {
    return false; // quota or private mode: the game keeps going without saving
  }
}

/** Parsed data, or null when missing, broken or from an unknown version. */
function read(storage: KeyValueStorage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const env = JSON.parse(raw) as Envelope | null;
    if (!env || typeof env !== 'object' || env.v !== SAVE_VERSION) return null;
    return env.data ?? null;
  } catch {
    return null;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isVec = (x: unknown): boolean => isObj(x) && isNum(x.x) && isNum(x.y);
const PHASES = ['intro', 'aiming', 'swinging', 'ballMoving', 'penalty', 'holed', 'scoreCard'];
const MODES = ['endless', 'seeded', 'daily'];
const TIERS: readonly unknown[] = ['easy', 'medium', 'hard', 'pro'] satisfies Tier[];

export function saveSettings(storage: KeyValueStorage, s: Settings): boolean {
  return write(storage, SAVE_KEY_SETTINGS, s);
}

/** Saved settings merged over the defaults; defaults when nothing usable is saved. */
export function loadSettings(storage: KeyValueStorage): Settings {
  const d = read(storage, SAVE_KEY_SETTINGS);
  const out = { ...DEFAULT_SETTINGS };
  if (!isObj(d)) return out;
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (k !== 'tier' && typeof d[k] === 'boolean') out[k] = d[k] as boolean;
  }
  if (TIERS.includes(d.tier)) out.tier = d.tier as Tier;
  else if (d.tier === 'proplus') out.tier = 'pro'; // Pro+ was merged into Pro
  return out;
}

export function saveCard(storage: KeyValueStorage, card: ScoreCard): boolean {
  return write(storage, SAVE_KEY_CARD, card);
}

function validCard(d: unknown): d is ScoreCard {
  if (!isObj(d) || !Array.isArray(d.holes) || !isObj(d.bests)) return false;
  const b = d.bests;
  return (
    isNum(d.played) && isNum(d.totalStrokes) && isNum(d.totalPar) && isNum(b.aces) &&
    (b.bestHoleToPar === null || isNum(b.bestHoleToPar)) &&
    (b.bestNineToPar === null || isNum(b.bestNineToPar)) &&
    d.holes.every((h) => isObj(h) && isNum(h.index) && isNum(h.par) && isNum(h.strokes) && typeof h.pickedUp === 'boolean')
  );
}

/** The saved card, or null. */
export function loadCard(storage: KeyValueStorage): ScoreCard | null {
  const d = read(storage, SAVE_KEY_CARD);
  return validCard(d) ? d : null;
}

function validSnapshot(d: unknown): d is RoundSnapshot {
  return (
    isObj(d) && MODES.includes(d.mode as string) && isNum(d.seed) && isNum(d.holeIndex) && d.holeIndex >= 0 &&
    PHASES.includes(d.phase as string) && isVec(d.ball) && isNum(d.lie) && isNum(d.strokes) && d.strokes >= 0 &&
    isVec(d.shotFrom) && isNum(d.shotLie) &&
    (d.penalty === null || d.penalty === 'water' || d.penalty === 'outOfBounds') &&
    (d.tier === undefined || TIERS.includes(d.tier)) &&
    (d.woods === undefined || typeof d.woods === 'boolean') &&
    (d.theme === undefined || COURSE_THEMES.includes(d.theme as never)) &&
    (d.result === null || (isObj(d.result) && isNum(d.result.strokes) && isNum(d.result.score) && typeof d.result.pickedUp === 'boolean'))
  );
}

/** Saves the round (mid-hole ball position included) and its score card; `day` is today's date key. */
export function saveRound(storage: KeyValueStorage, round: Round, day?: string): boolean {
  const a = write(storage, SAVE_KEY_ROUND, day === undefined ? round.snapshot() : { ...round.snapshot(), day });
  const b = saveCard(storage, round.card);
  return a && b;
}

/** Resumes the saved round, or null if there is none or it cannot be read. */
export function loadRound(storage: KeyValueStorage, generate?: GenerateHole): Round | null {
  const d = read(storage, SAVE_KEY_ROUND);
  if (!validSnapshot(d)) return null;
  return Round.restore(d, loadCard(storage) ?? newCard(), generate);
}

/** Date key the saved round was last played on, or null (none saved, or an older save without one). */
export function savedRoundDay(storage: KeyValueStorage): string | null {
  const d = read(storage, SAVE_KEY_ROUND);
  return isObj(d) && typeof d.day === 'string' ? d.day : null;
}

/** Endless and daily rounds are one day's course, so a save from an earlier day starts over on hole 1. A shared seed is kept. */
export function roundExpired(mode: Mode, day: string | null, today: string): boolean {
  return mode !== 'seeded' && day !== null && day !== today;
}

/** Forgets the saved round but keeps settings and the card (bests). */
export function clearRound(storage: KeyValueStorage): void {
  try {
    storage.removeItem(SAVE_KEY_ROUND);
  } catch {
    /* ignore */
  }
}
