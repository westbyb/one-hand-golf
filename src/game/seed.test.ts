import { describe, expect, it } from 'vitest';
import { buildSeedLink, dailySeed, dateKey, parseSeedParam, resolveSeed, seedFromText } from './seed';

describe('seed helpers', () => {
  it('parses ?seed= numbers and text', () => {
    expect(parseSeedParam('?seed=12345')).toBe(12345);
    expect(parseSeedParam('?a=1&seed=7#x')).toBe(7);
    expect(parseSeedParam('https://x.test/play?seed=99')).toBe(99);
    expect(parseSeedParam('?seed=pebble')).toBe(seedFromText('pebble'));
    expect(parseSeedParam('?seed=pebble')).toBe(parseSeedParam('seed=pebble'));
    expect(parseSeedParam('')).toBeNull();
    expect(parseSeedParam('?seed=')).toBeNull();
    expect(parseSeedParam('?other=1')).toBeNull();
  });

  it('builds a link that parses back to the same seed', () => {
    const link = buildSeedLink('https://x.test/golf/?a=1&seed=5#top', 424242);
    expect(link).toBe('https://x.test/golf/?a=1&seed=424242#top');
    expect(parseSeedParam(link)).toBe(424242);
  });

  it('daily seed depends only on the date', () => {
    expect(dateKey(new Date(2026, 10, 24, 23, 59))).toBe('2026-11-24');
    expect(dailySeed('2026-11-24')).toBe(dailySeed('2026-11-24'));
    expect(dailySeed('2026-11-24')).not.toBe(dailySeed('2026-11-25'));
  });

  it('resolves a seed per mode', () => {
    expect(resolveSeed({ mode: 'seeded', urlSeed: 77 })).toBe(77);
    expect(resolveSeed({ mode: 'daily', dateKey: '2026-11-24' })).toBe(dailySeed('2026-11-24'));
    expect(resolveSeed({ mode: 'endless', freshSeed: 5 })).toBe(5);
  });
});
