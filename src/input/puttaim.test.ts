import { describe, expect, it } from 'vitest';
import { AimControl, dragToRadians } from './aim';
import { puttAimText, puttDragScale, puttNudgeDeg } from './puttaim';
import { suggestShot } from '../game/suggest';
import { Surface } from '../core/types';
import { generateHoleInfo } from '../gen/hole';

const DEG = Math.PI / 180;
const CUP_W = 0.18; // yards, a hole.cupRadius of 0.09
const ft = (f: number): number => f / 3;

function nudgeOf(distYd: number): number {
  const a = new AimControl(0, 300);
  a.setPutt(distYd, CUP_W);
  a.pointerDown(10, 1);
  a.pointerUp(10, 1);
  return -a.aimRad / DEG;
}

function dragOf(distYd: number | null): number {
  const a = new AimControl(0, 300);
  if (distYd !== null) a.setPutt(distYd, CUP_W);
  a.pointerDown(150, 1);
  a.pointerUp(190, 1);
  return a.aimRad / (dragToRadians(40));
}

describe('putter nudge and drag scale with distance', () => {
  it('nudge is half a cup width at 15 and 30 feet', () => {
    expect(nudgeOf(ft(15))).toBeCloseTo(Math.atan(0.09 / 5) / DEG, 6);
    expect(nudgeOf(ft(30))).toBeCloseTo(Math.atan(0.09 / 10) / DEG, 6);
  });
  it('ceiling at 3 feet and floor at 90 feet', () => {
    expect(nudgeOf(ft(3))).toBeCloseTo(2, 9);
    expect(nudgeOf(ft(90))).toBeCloseTo(0.2, 9);
    expect(puttNudgeDeg(ft(90), CUP_W)).toBe(0.2);
  });
  it('drag is about 4x finer than a full shot from 15 feet, finer further out', () => {
    expect(dragOf(null)).toBeCloseTo(1, 9);
    expect(dragOf(ft(15))).toBeCloseTo(0.26, 1);
    expect(dragOf(ft(30))).toBeLessThan(dragOf(ft(15)));
    expect(dragOf(ft(3))).toBeCloseTo(0.5, 9);
    expect(dragOf(ft(90))).toBeCloseTo(0.05, 9);
    expect(puttDragScale(ft(30), CUP_W)).toBeCloseTo(puttNudgeDeg(ft(30), CUP_W) / 4, 9);
  });
  it('other clubs keep the old values', () => {
    const a = new AimControl(0, 300);
    a.setPutt(null);
    a.pointerDown(295, 1);
    a.pointerUp(295, 1);
    expect(a.aimRad).toBeCloseTo(DEG, 9);
    a.setPutt(ft(30), CUP_W);
    a.setPutt(null);
    a.pointerDown(150, 1);
    a.pointerUp(250, 1);
    expect(a.aimRad - DEG).toBeCloseTo(20 * DEG, 9);
  });
});

describe('putt aim readout', () => {
  const d = ft(15);
  it('says At the cup for no or tiny offset', () => {
    expect(puttAimText(0, d, CUP_W)).toBe('At the cup');
    expect(puttAimText(1e-6, d, CUP_W)).toBe('At the cup');
  });
  it('gives inches on each side', () => {
    const six = Math.atan2(6 / 36, d); // 6 in in yards
    expect(puttAimText(-six, d, CUP_W)).toBe('6 in left');
    expect(puttAimText(six, d, CUP_W)).toBe('6 in right');
    expect(puttAimText(Math.atan2(20 / 36, d), d, CUP_W)).toBe('20 in right');
  });
  it('uses cups past two feet', () => {
    expect(puttAimText(Math.atan2(1, d), d, CUP_W)).toBe('5.5 cups right'); // 3 ft is 5.56 cups
    expect(puttAimText(-Math.atan2(2, d), d, CUP_W)).toBe('11 cups left');
  });
});

describe('new putts start aimed exactly at the cup', () => {
  it('suggestShot aim is the exact bearing and AimControl keeps it', () => {
    const hole = generateHoleInfo(7, 0).hole;
    const ball = { x: hole.cup.x - 3.3331, y: hole.cup.y + 1.2345 };
    const s = suggestShot(hole, ball, Surface.Green);
    expect(s.aimRad).toBe(Math.atan2(hole.cup.y - ball.y, hole.cup.x - ball.x));
    const a = new AimControl();
    a.set(s.aimRad);
    expect(a.aimRad).toBeCloseTo(s.aimRad, 12);
  });
});
