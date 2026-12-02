// Pure logic behind the menu sheet (no DOM): score card rows, share, "round in progress".
import type { Tier } from '../core/types';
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
  return tier === 'proplus' ? 'Pro+' : tier === 'pro' ? 'Pro' : tier === 'hard' ? 'Hard' : tier === 'medium' ? 'Medium' : 'Easy';
}

/** Menu title for a course: the mode, plus the tier when it is not easy. */
export function courseLabel(mode: Mode, tier: Tier): string {
  return tier === 'easy' ? modeLabel(mode) : `${modeLabel(mode)}, ${tierLabel(tier)}`;
}

/** Settings page note when the chosen tier differs from the round being played. */
export function tierNote(chosen: Tier, playing: Tier): string {
  return chosen === playing ? '' : `${tierLabel(chosen)} holes start with your next round.\nTap New round to play them now.`;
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
