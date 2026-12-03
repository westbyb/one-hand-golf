import { describe, expect, it } from 'vitest';
import { COURSE_THEMES } from '../core/types';
import { buildSeedLink, dailySeed, dailyTheme, dateKey, parseHoleParam, parseSeedParam, parseThemeParam, parseTierParam, parseWoodsParam, resolveSeed, seedFromText } from './seed';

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

  it('picks a course theme per day: every theme once in any six days running', () => {
    const keys = Array.from({ length: 400 }, (_, i) => dateKey(new Date(2026, 0, 1 + i)));
    const themes = keys.map(dailyTheme);
    expect(dailyTheme('2026-12-02')).toBe(dailyTheme('2026-12-02'));
    for (let i = 0; i + COURSE_THEMES.length <= themes.length; i++) {
      expect(new Set(themes.slice(i, i + COURSE_THEMES.length)).size).toBe(COURSE_THEMES.length);
    }
    expect(COURSE_THEMES).toContain(dailyTheme('not a date'));
  });

  it('carries the course theme in shared links', () => {
    const url = buildSeedLink('https://x.test/golf/?theme=lakes', 42, { theme: 'links' });
    expect(parseThemeParam(new URL(url).search)).toBe('links');
    expect(parseThemeParam(new URL(buildSeedLink(url, 42)).search)).toBeNull();
    expect(parseThemeParam('?theme=volcano')).toBeNull();
  });

  it('resolves a seed per mode', () => {
    expect(resolveSeed({ mode: 'seeded', urlSeed: 77 })).toBe(77);
    expect(resolveSeed({ mode: 'daily', dateKey: '2026-11-24' })).toBe(dailySeed('2026-11-24'));
    expect(resolveSeed({ mode: 'endless', freshSeed: 5 })).toBe(5);
  });
});

describe('shared course links', () => {
  it('round-trips seed, tier and hole', () => {
    const url = buildSeedLink('https://x.test/golf/?a=1', 42, { tier: 'hard', hole: 5 });
    expect(parseSeedParam(url)).toBe(42);
    expect(parseTierParam(url)).toBe('hard');
    expect(parseHoleParam(url)).toBe(4);
    expect(url).toContain('a=1');
  });
  it('defaults when tier and hole are absent or bad', () => {
    expect(parseTierParam('?seed=1')).toBeNull();
    expect(parseTierParam('?tier=nope')).toBeNull();
    expect(parseTierParam('?seed=1&tier=pro')).toBe('pro');
    expect(parseHoleParam('?seed=1')).toBe(0);
    expect(parseHoleParam('?hole=0')).toBe(0);
    expect(parseHoleParam('?hole=x')).toBe(0);
  });
  it('carries tree-heavy holes as woods=1 and drops it when they are off', () => {
    const url = buildSeedLink('https://x.test/golf/', 42, { tier: 'easy', woods: true });
    expect(parseWoodsParam(url)).toBe(true);
    expect(parseTierParam(url)).toBe('easy');
    const plain = buildSeedLink(url, 42, { tier: 'easy' });
    expect(plain).not.toContain('woods');
    expect(parseWoodsParam(plain)).toBe(false);
    expect(parseWoodsParam('?seed=1&woods=yes')).toBe(false);
  });
});
