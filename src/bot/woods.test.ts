import { describe, expect, it } from 'vitest';
import { playCourse } from './bot';
import type { HoleReport } from './bot';
import { MAX_OVER_PAR } from './tuning';

// The bot playtest (DESIGN 6.3) on woods holes (the Trees setting), in its own file because
// tree-heavy holes take longer to simulate.
const COURSES: [number, 'easy' | 'hard'][] = [[2024, 'easy'], [5150, 'hard']];
const HOLES = 9;
const TIME_LIMIT_MS = 30_000; // wall clock for the whole sample; slow CI runners included

describe('bot golfer on woods holes', () => {
  it(`finishes every hole in par + ${MAX_OVER_PAR}, never forced into a penalty`, () => {
    const reports: HoleReport[] = [];
    for (const [seed, tier] of COURSES) reports.push(...playCourse(seed, HOLES, tier, true));
    const label = (r: HoleReport): string => `course ${r.courseSeed} hole ${r.index} (par ${r.par})`;
    expect(reports.filter((r) => r.score > r.par + MAX_OVER_PAR || r.pickedUp).map(label)).toEqual([]);
    expect(reports.filter((r) => r.forcedPenalties > 0).map(label)).toEqual([]);
    expect(reports.flatMap((r) => r.problems.map((p) => `${label(r)}: ${p}`))).toEqual([]);
  }, TIME_LIMIT_MS);
});
