import { describe, expect, it } from 'vitest';
import { playCourse } from './bot';
import type { HoleReport } from './bot';
import { MAX_OVER_PAR } from './tuning';

// The bot playtest (DESIGN 6.3) on the medium and hard tiers, on a smaller sample than easy.
const COURSES = [2024, 5150, 8];
const HOLES = 18;

describe.each(['medium', 'hard'] as const)('bot golfer on %s holes', (tier) => {
  it(`finishes every hole in par + ${MAX_OVER_PAR}, never forced into a penalty`, () => {
    const reports: HoleReport[] = [];
    for (const seed of COURSES) reports.push(...playCourse(seed, HOLES, tier));
    const label = (r: HoleReport): string => `course ${r.courseSeed} hole ${r.index} (par ${r.par})`;
    expect(reports.filter((r) => r.score > r.par + MAX_OVER_PAR || r.pickedUp).map(label)).toEqual([]);
    expect(reports.filter((r) => r.forcedPenalties > 0).map(label)).toEqual([]);
    expect(reports.flatMap((r) => r.problems.map((p) => `${label(r)}: ${p}`))).toEqual([]);
  });
});
