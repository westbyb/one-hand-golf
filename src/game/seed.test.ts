import { describe, expect, it } from 'vitest';
import { buildSeedLink, dailySeed, dailyStartHole, dateKey, parseHoleParam, parseSeedParam, parseTierParam, parseWoodsParam, resolveSeed, seedFromText } from './seed';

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

it('start hole is stable within a day and varies across days', () => {    expect(dailyStartHole('2026-12-02')).toBe(dailyStartHole('2026-12-02'));    const days = Array.from({ length: 30 }, (_, i) => dailyStartHole('2026-12-' + String(i + 1).padStart(2, '0')));    expect(new Set(days).size).toBeGreaterThan(8);    expect(Math.min(...days)).toBeGreaterThanOrEqual(0);  });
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
    expect(parseTierParam('?seed=1&tier=proplus')).toBe('proplus');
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
