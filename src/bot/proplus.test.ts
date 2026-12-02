import { describe, expect, it } from 'vitest';
import { playCourse } from './bot';
import type { HoleReport } from './bot';
import { MAX_OVER_PAR } from './tuning';

// The bot playtest (DESIGN 6.3) on pro+ holes, apart from tiers.test.ts so each file stays short:
// tree-lined pro+ holes take longer to simulate.
const COURSES = [2024, 5150, 8];
const HOLES = 18;
const TIME_LIMIT_MS = 30_000; // wall clock for the whole sample; slow CI runners included

describe('bot golfer on pro+ holes', () => {
  it(`finishes every hole in par + ${MAX_OVER_PAR}, never forced into a penalty`, () => {
    const reports: HoleReport[] = [];
    for (const seed of COURSES) reports.push(...playCourse(seed, HOLES, 'proplus'));
    const label = (r: HoleReport): string => `course ${r.courseSeed} hole ${r.index} (par ${r.par})`;
    expect(reports.filter((r) => r.score > r.par + MAX_OVER_PAR || r.pickedUp).map(label)).toEqual([]);
    expect(reports.filter((r) => r.forcedPenalties > 0).map(label)).toEqual([]);
    expect(reports.flatMap((r) => r.problems.map((p) => `${label(r)}: ${p}`))).toEqual([]);
  }, TIME_LIMIT_MS);
});
