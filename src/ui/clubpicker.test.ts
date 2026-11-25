import { describe, expect, it } from 'vitest';
import { CLUBS } from '../sim';
import { getClub } from '../sim/clubs';
import { clubIconSvg, clubKind } from './clubpicker';
import { LAYOUT } from './layout';

describe('club picker', () => {
  it('has a picker cell in the layout for every club', () => {
    CLUBS.forEach((_, i) => expect(LAYOUT, `clubPick${i}`).toHaveProperty(`clubPick${i}`));
  });

  it('draws woods, irons, wedges and the putter with their own heads', () => {
    expect(clubKind(getClub('driver'))).toBe('wood');
    expect(clubKind(getClub('3w'))).toBe('wood');
    expect(clubKind(getClub('7i'))).toBe('iron');
    expect(clubKind(getClub('pw'))).toBe('wedge');
    expect(clubKind(getClub('lw'))).toBe('wedge');
    expect(clubKind(getClub('putter'))).toBe('putter');
    for (const c of CLUBS) expect(clubIconSvg(c)).toMatch(/^<svg[^]*<\/svg>$/);
  });
});
