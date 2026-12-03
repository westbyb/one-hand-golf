import { describe, expect, it } from 'vitest';
import { newCard, recordHole } from '../game';
import { courseLabel, roundInProgress, scoreRows, settingsText, shareLink, summaryLines, themeIntro, tierBlurb, tierNote, totalLine } from './menulogic';

describe('score card rows', () => {
  it('lists holes with strokes, par and to-par, and a running total', () => {
    let card = newCard();
    card = recordHole(card, { index: 0, par: 4, strokes: 3, pickedUp: false });
    card = recordHole(card, { index: 1, par: 3, strokes: 5, pickedUp: false });
    const rows = scoreRows(card);
    expect(rows.map((r) => [r.hole, r.par, r.strokes, r.toPar])).toEqual([[1, 4, 3, '-1'], [2, 3, 5, '+2']]);
    expect(totalLine(card)).toBe('Total +1 after 2 holes');
  });
  it('handles an empty card', () => {
    expect(scoreRows(newCard())).toEqual([]);
    expect(totalLine(newCard())).toContain('after 0 holes');
  });
});

describe('roundInProgress', () => {
  it('is false only for a fresh round', () => {
    expect(roundInProgress({ strokes: 0, holeIndex: 0, played: 0 })).toBe(false);
    expect(roundInProgress({ strokes: 1, holeIndex: 0, played: 0 })).toBe(true);
    expect(roundInProgress({ strokes: 0, holeIndex: 2, played: 2 })).toBe(true);
  });
});

describe('summaryLines', () => {
  it('mentions the best nine only when it is one', () => {
    const n = { fromHole: 0, toHole: 8, strokes: 38, par: 36, toPar: 2, isBestNine: false };
    expect(summaryLines(n)).toHaveLength(2);
    expect(summaryLines({ ...n, isBestNine: true })).toHaveLength(3);
  });
});

describe('shareLink', () => {
  it('uses Web Share when present', async () => {
    let got = '';
    expect(await shareLink({ share: async (d) => void (got = d.url ?? '') }, 't', 'u')).toBe('shared');
    expect(got).toBe('u');
  });
  it('copies when Web Share is missing or fails', async () => {
    let copied = '';
    const writeText = async (s: string): Promise<void> => void (copied = s);
    expect(await shareLink({ writeText }, 't', 'link')).toBe('copied');
    expect(copied).toBe('link');
    expect(await shareLink({ share: async () => Promise.reject(new Error('no')), writeText }, 't', 'l2')).toBe('copied');
  });
  it('treats a dismissed share sheet as done and reports failure when nothing works', async () => {
    const abort = Object.assign(new Error('x'), { name: 'AbortError' });
    expect(await shareLink({ share: async () => Promise.reject(abort) }, 't', 'u')).toBe('shared');
    expect(await shareLink({}, 't', 'u')).toBe('failed');
  });
});


describe('course theme labels', () => {
  it('names the theme in the menu title and opens and closes its course in the hole intro', () => {
    expect(courseLabel('endless', 'pro', false, 'links')).toBe('Endless, Pro · Links');
    expect(courseLabel('daily', 'easy', false, 'target')).toBe('Daily · Target golf');
    expect(themeIntro('lakes', 0, 18)[0]).toBe("Today's course: Lakeside");
    expect(themeIntro('lakes', 5, 18)).toEqual([]);
    expect(themeIntro('lakes', 18, 18)[0]).toContain('Mixed holes from here');
    expect(themeIntro(null, 0, 18)).toEqual([]);
  });
});

describe('difficulty tier labels', () => {
  it('names the tier in the menu title only when it is not easy', () => {
    expect(courseLabel('endless', 'easy')).toBe('Endless');
    expect(courseLabel('daily', 'hard')).toBe('Daily, Hard');
  });

  it('explains each difficulty on the settings page', () => {
    for (const t of ['easy', 'medium', 'hard', 'pro'] as const) expect(settingsText(t, t)).toBe(tierBlurb(t));
    expect(settingsText('pro', 'easy')).toContain('start with your next round');
  });

  it('notes a tier change that waits for the next round', () => {
    expect(tierNote('medium', 'medium')).toBe('');
    expect(tierNote('hard', 'easy')).toContain('Hard holes start with your next round');
    expect(tierNote('pro', 'hard')).toContain('Pro holes start with your next round');
    expect(courseLabel('endless', 'pro')).toBe('Endless, Pro');
    expect(courseLabel('daily', 'hard')).toBe('Daily, Hard');
  });

  it('names tree-heavy holes as woods, on any tier', () => {
    expect(courseLabel('endless', 'easy', true)).toBe('Endless, Easy woods');
    expect(courseLabel('seeded', 'pro', true)).toBe('Seeded, Pro woods');
    expect(tierNote('easy', 'easy', true, true)).toBe('');
    expect(tierNote('easy', 'easy', true, false)).toContain('Easy woods holes start with your next round');
    expect(tierNote('hard', 'hard', false, true)).toContain('Hard holes start with your next round');
  });
});