// Guards pillar 1 (DESIGN 2, 4.1): every interactive control sits in the thumb zone and is big enough.
import { describe, expect, it } from 'vitest';
import type { Hand } from '../input/tuning';
import { BALL_ANCHOR_Y } from '../render/tuning';
import { LAYOUT, MIN_TARGET_PX, THUMB_ZONE_TOP, cssFor, resolveRect, type ControlId } from './layout';

// Portrait phone viewports in CSS px (after safe-area insets), smallest first.
const SCREENS: [number, number][] = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [414, 896],
  [430, 932],
];
const HANDS: Hand[] = ['right', 'left'];
const EPS = 1e-6;
const ids = Object.keys(LAYOUT) as ControlId[];
const interactive = ids.filter((id) => LAYOUT[id].interactive);

describe('layout thumb zone', () => {
  it('has interactive controls to check', () => {
    expect(interactive.length).toBeGreaterThan(5);
  });

  for (const [w, h] of SCREENS) {
    for (const hand of HANDS) {
      it(`${w}x${h} ${hand}: interactive controls are in the thumb zone, on screen and at least ${MIN_TARGET_PX} px`, () => {
        for (const id of interactive) {
          const r = resolveRect(id, w, h, hand);
          const where = `${id} at ${w}x${h} ${hand}: ${JSON.stringify(r)}`;
          expect(r.y, where).toBeGreaterThanOrEqual(THUMB_ZONE_TOP * h - EPS);
          expect(r.w, where).toBeGreaterThanOrEqual(MIN_TARGET_PX);
          expect(r.h, where).toBeGreaterThanOrEqual(MIN_TARGET_PX);
          expect(r.x, where).toBeGreaterThanOrEqual(-EPS);
          expect(r.x + r.w, where).toBeLessThanOrEqual(w + EPS);
          expect(r.y + r.h, where).toBeLessThanOrEqual(h + EPS);
        }
      });
    }
  }

  it('every entry has a positive size', () => {
    for (const id of ids) {
      const r = resolveRect(id, 375, 667, 'right');
      expect(r.w, id).toBeGreaterThan(0);
      expect(r.h, id).toBeGreaterThan(0);
    }
  });

  it('the club icon and map row do not overlap, for either hand', () => {
    for (const hand of HANDS) {
      const row = (['clubIcon', 'mapButton'] as ControlId[])
        .map((id) => resolveRect(id, 320, 568, hand))
        .sort((a, b) => a.x - b.x);
      for (let i = 1; i < row.length; i++) expect(row[i].x).toBeGreaterThanOrEqual(row[i - 1].x + row[i - 1].w - EPS);
    }
  });

  it('the ball sits above the thumb zone while aiming, so no control covers it', () => {
    expect(BALL_ANCHOR_Y).toBeLessThan(THUMB_ZONE_TOP - 0.03);
  });

  // Source scan: the table only guards controls that are placed through it.
  const sources = import.meta.glob(['./*.ts', '../pwa/*.ts', '!./*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const lines = Object.entries(sources).flatMap(([file, text]) => text.split('\n').map((line, i) => ({ where: `${file}:${i + 1}`, line })));

  it('every button and text field in the UI is placed through the layout table', () => {
    const makesControl = /(?<!function )\bbutton\(|el\('(input|select|textarea|button|a)'|createElement\('(input|select|textarea|button|a)'/;
    const found = lines.filter((l) => !l.where.startsWith('./dom.ts:') && makesControl.test(l.line)); // dom.ts: the helpers themselves
    expect(found.length).toBeGreaterThan(5); // the scan is really reading the UI sources
    for (const l of found) expect(l.line, l.where).toMatch(/\.place\(/);
  });

  it('every interactive table entry is placed by some control (no stale entries)', () => {
    const all = lines.map((l) => l.line).join('\n');
    for (const id of interactive) expect(all, id).toMatch(new RegExp(`'${id}'`));
  });

  it('left-handed mirrors the secondary buttons to the other side', () => {
    const r = resolveRect('menuButton', 375, 667, 'right');
    const l = resolveRect('menuButton', 375, 667, 'left');
    expect(r.x + r.w / 2).toBeGreaterThan(375 / 2);
    expect(l.x + l.w / 2).toBeLessThan(375 / 2);
    const clubR = resolveRect('clubIcon', 375, 667, 'right');
    const clubL = resolveRect('clubIcon', 375, 667, 'left');
    expect(clubR.x + clubR.w / 2).toBeGreaterThan(375 / 2); // the club icon sits on the thumb's side
    expect(clubL.x + clubL.w / 2).toBeLessThan(375 / 2);
    expect(cssFor('menuButton', 'left').left).toBe('auto');
  });
});
