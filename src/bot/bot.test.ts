import { beforeAll, describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import { Round } from '../game/round';
import { pondHole } from '../sim/testing';
import { playCourse, playHole } from './bot';
import type { HoleReport } from './bot';
import { COURSE_SEEDS, HOLES_PER_COURSE, MAX_OVER_PAR, WORST_HOLES_SHOWN } from './tuning';

const reports: HoleReport[] = [];
let elapsedMs = 0;

beforeAll(() => {
  const t0 = performance.now();
  for (const seed of COURSE_SEEDS) reports.push(...playCourse(seed, HOLES_PER_COURSE));
  elapsedMs = performance.now() - t0;
});

const label = (r: HoleReport): string => `course ${r.courseSeed} hole ${r.index} (par ${r.par})`;
const toPar = (r: HoleReport): number => r.score - r.par;

function printSummary(): void {
  const lines = ['par  holes  avg to par  penalties  detours  best  worst'];
  for (const par of [3, 4, 5]) {
    const rs = reports.filter((r) => r.par === par);
    if (rs.length === 0) continue;
    const avg = rs.reduce((s, r) => s + toPar(r), 0) / rs.length;
    const pen = rs.reduce((s, r) => s + r.penalties, 0);
    const det = rs.reduce((s, r) => s + r.detours, 0);
    const d = rs.map(toPar);
    lines.push(
      `${par}    ${String(rs.length).padStart(5)}  ${avg.toFixed(2).padStart(10)}  ${String(pen).padStart(9)}  ${String(det).padStart(7)}  ${String(Math.min(...d)).padStart(4)}  ${String(Math.max(...d)).padStart(5)}`,
    );
  }
  const worst = [...reports].sort((a, b) => toPar(b) - toPar(a) || b.penalties - a.penalties).slice(0, WORST_HOLES_SHOWN);
  lines.push('worst holes:');
  for (const r of worst) {
    lines.push(`  ${label(r)}: ${toPar(r) >= 0 ? '+' : ''}${toPar(r)} in ${r.shots} swings, ${r.penalties} penalty`);
  }
  const all = reports.reduce((s, r) => s + toPar(r), 0) / reports.length;
  lines.push(`${reports.length} holes, avg ${all.toFixed(2)} to par, ${(elapsedMs / 1000).toFixed(1)} s`);
  console.log(lines.join('\n'));
}

describe('bot golfer playtest (DESIGN 6.3)', () => {
  it('plays the whole sample', () => {
    expect(reports.length).toBe(COURSE_SEEDS.length * HOLES_PER_COURSE);
    expect(reports.length).toBeGreaterThanOrEqual(300);
    printSummary();
  });

  it('plays around a pond that sits on the suggested line', () => {
    // The generated sample may never put water on the line, so prove the search on a fixture.
    const hole = pondHole({ x: 60, y: 200 }, 20, { cup: { x: 60, y: 60 }, paints: [{ circle: { x: 60, y: 60 }, r: 25, surface: Surface.Green }] });
    const round = Round.start({ mode: 'seeded', seed: 5, generate: () => hole });
    const r = playHole(round);
    expect(r.detours).toBeGreaterThan(0);
    expect(r.penalties).toBe(0);
    expect(r.forcedPenalties).toBe(0);
    expect(r.problems).toEqual([]);
    expect(r.score).toBeLessThanOrEqual(r.par + MAX_OVER_PAR);
  });

  it(`finishes every hole in par + ${MAX_OVER_PAR} or better`, () => {
    const bad = reports.filter((r) => r.score > r.par + MAX_OVER_PAR || r.pickedUp);
    expect(bad.map((r) => `${label(r)}: ${toPar(r)} over`)).toEqual([]);
  });

  it('is never forced into a penalty by the layout', () => {
    const forced = reports.filter((r) => r.forcedPenalties > 0);
    expect(forced.map((r) => `${label(r)}: ${r.forcedPenalties} shots with no safe option`)).toEqual([]);
  });

  it('never leaves the ball in an impossible place', () => {
    const bad = reports.flatMap((r) => r.problems.map((p) => `${label(r)}: ${p}`));
    expect(bad).toEqual([]);
  });

  it('stays inside the time budget', () => {
    // Shared CI runners are slower and noisier, so allow a wider margin there; it still catches runaway loops.
    const onCi = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI;
    const budgetMs = onCi ? 150_000 : 30_000;
    expect(elapsedMs).toBeLessThan(budgetMs);
  });
});
