import { describe, expect, it } from 'vitest';
import { COURSE_THEMES } from '../core/types';
import { playCourse } from './bot';
import type { HoleReport } from './bot';
import { MAX_OVER_PAR } from './tuning';

// The bot playtest (DESIGN 6.3) on each course theme: the day's opening holes must stay fair on
// every tier. A short sample per theme, on easy, hard and pro holes.
const COURSES: [number, 'easy' | 'hard' | 'pro'][] = [[2024, 'easy'], [5150, 'hard'], [8, 'pro']];
const HOLES = 9;
const TIME_LIMIT_MS = 30_000; // wall clock per theme; slow CI runners included

describe.each(COURSE_THEMES)('bot golfer on %s holes', (theme) => {
  it(`finishes every hole in par + ${MAX_OVER_PAR}, never forced into a penalty`, () => {
    const reports: HoleReport[] = [];
    for (const [seed, tier] of COURSES) reports.push(...playCourse(seed, HOLES, tier, false, theme));
    const label = (r: HoleReport): string => `course ${r.courseSeed} hole ${r.index} (par ${r.par})`;
    expect(reports.filter((r) => r.score > r.par + MAX_OVER_PAR || r.pickedUp).map(label)).toEqual([]);
    expect(reports.filter((r) => r.forcedPenalties > 0).map(label)).toEqual([]);
    expect(reports.flatMap((r) => r.problems.map((p) => `${label(r)}: ${p}`))).toEqual([]);
  }, TIME_LIMIT_MS);
});
