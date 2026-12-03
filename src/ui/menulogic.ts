// Pure logic behind the menu sheet (no DOM): score card rows, share, "round in progress".
import type { CourseTheme, Tier } from '../core/types';
import type { Mode, NineSummary, ScoreCard } from '../game';
import { formatToPar, scoreName } from './format';

export interface CardRow {
  hole: number; // 1-based hole number
  par: number;
  strokes: number;
  toPar: string; // "+1", "E", "-2"
  name: string; // "Birdie", "Par", ...
}

/** One row per finished hole on the card, oldest first. */
export function scoreRows(card: ScoreCard): CardRow[] {
  return card.holes.map((h) => ({
    hole: h.index + 1,
    par: h.par,
    strokes: h.strokes,
    toPar: formatToPar(h.strokes - h.par),
    name: scoreName(h.strokes, h.par, h.pickedUp),
  }));
}

/** Running total line under the score card. */
export function totalLine(card: ScoreCard): string {
  const n = card.played;
  return `Total ${formatToPar(card.totalStrokes - card.totalPar)} after ${n} ${n === 1 ? 'hole' : 'holes'}`;
}

/** True when starting something new would throw away play (a stroke taken or a hole finished). */
export function roundInProgress(r: { strokes: number; holeIndex: number; played: number }): boolean {
  return r.strokes > 0 || r.holeIndex > 0 || r.played > 0;
}

export function modeLabel(mode: Mode): string {
  return mode === 'daily' ? 'Daily' : mode === 'seeded' ? 'Seeded' : 'Endless';
}

export function tierLabel(tier: Tier): string {
  return tier === 'pro' ? 'Pro' : tier === 'hard' ? 'Hard' : tier === 'medium' ? 'Medium' : 'Easy';
}

/** One-line explanation of each difficulty, shown on the settings page under the chosen tier. */
export function tierBlurb(tier: Tier): string {
  switch (tier) {
    case 'easy': return 'Easy: short, wide, forgiving holes with light wind and few hazards.';
    case 'medium': return 'Medium: longer holes, narrower fairways, more wind, sand and water.';
    case 'hard': return 'Hard: long, tight holes with strong wind, lots of hazards and tricky greens.';
    case 'pro': return 'Pro: hard lengths, sand-guarded targets and trees. Tighter swings, no putt line.';
  }
}

/** Name of a set of holes: the tier, plus "woods" when they are the tree-heavy ones (the Trees setting). */
export function holesLabel(tier: Tier, woods = false): string {
  return woods ? `${tierLabel(tier)} woods` : tierLabel(tier);
}

/** Short name of a course theme. */
export function themeLabel(theme: CourseTheme): string {
  switch (theme) {
    case 'links': return 'Links';
    case 'lakes': return 'Lakeside';
    case 'sandbelt': return 'Sandbelt';
    case 'woodland': return 'Woodland';
    case 'highlands': return 'Highlands';
    case 'target': return 'Target golf';
  }
}

/** What a theme's holes are like, shown when its course opens. */
export function themeBlurb(theme: CourseTheme): string {
  switch (theme) {
    case 'links': return 'Open, windy and rolling, with pot bunkers and hardly a tree.';
    case 'lakes': return 'Water in play on most holes.';
    case 'sandbelt': return 'Sand at every landing and round every green.';
    case 'woodland': return 'Tight fairways through tall trees.';
    case 'highlands': return 'Big climbs and drops on rumpled ground.';
    case 'target': return 'Short holes to small, sloping greens.';
  }
}

/** Hole intro lines for a themed round: today's course opening on hole 1, and where it ends. */
export function themeIntro(theme: CourseTheme | null, holeIndex: number, themedHoles: number): string[] {
  if (!theme) return [];
  if (holeIndex === 0) return [`Today's course: ${themeLabel(theme)}`, themeBlurb(theme)];
  if (holeIndex === themedHoles) return [`${themeLabel(theme)} course done. Mixed holes from here.`];
  return [];
}

/** Menu title for a course: the mode, plus its holes when they are not plain easy, plus the theme of the holes being played. */
export function courseLabel(mode: Mode, tier: Tier, woods = false, theme: CourseTheme | null = null): string {
  const base = tier === 'easy' && !woods ? modeLabel(mode) : `${modeLabel(mode)}, ${holesLabel(tier, woods)}`;
  return theme ? `${base} · ${themeLabel(theme)}` : base;
}

/** Settings page note when the chosen holes (tier, trees) differ from the round being played. */
export function tierNote(chosen: Tier, playing: Tier, chosenWoods = false, playingWoods = false): string {
  if (chosen === playing && chosenWoods === playingWoods) return '';
  return `${holesLabel(chosen, chosenWoods)} holes start with your next round.\nTap New round to play them now.`;
}

/** Text lines of the nine-hole summary card (DESIGN 7). */
export function summaryLines(n: NineSummary): string[] {
  const lines = [`Holes ${n.fromHole + 1} to ${n.toHole + 1}`, `${n.strokes} strokes on par ${n.par} (${formatToPar(n.toPar)})`];
  if (n.isBestNine) lines.push('Your best nine');
  return lines;
}

export interface ShareEnv {
  share?: (data: { title?: string; url?: string }) => Promise<void>;
  writeText?: (text: string) => Promise<void>;
}

export type ShareResult = 'shared' | 'copied' | 'failed';

/** Web Share when present, otherwise copy the link. A dismissed share sheet counts as shared. */
export async function shareLink(env: ShareEnv, title: string, url: string): Promise<ShareResult> {
  if (env.share) {
    try {
      await env.share({ title, url });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'shared'; // the player closed the share sheet
      // Fall through to copying.
    }
  }
  if (env.writeText) {
    try {
      await env.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}

/** Settings page text: what the chosen difficulty means, then the next-round note when it differs. */
export function settingsText(chosen: Tier, playing: Tier, chosenWoods = false, playingWoods = false): string {
  const note = tierNote(chosen, playing, chosenWoods, playingWoods);
  return note ? `${tierBlurb(chosen)}
${note}` : tierBlurb(chosen);
}
