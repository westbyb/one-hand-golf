import { describe, expect, it } from 'vitest';
import { createRng, hash, hashFloat } from './rng';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.float()).toBe(b.float());
  });

  it('differs between seeds', () => {
    expect(createRng(1).float()).not.toBe(createRng(2).float());
  });

  it('float is in [0,1)', () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const f = r.float();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
  });

  it('int is inclusive and in bounds', () => {
    const r = createRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const v = r.int(2, 5);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(5);
      seen.add(v);
    }
    expect(seen.size).toBe(4);
  });

  it('range is in bounds', () => {
    const r = createRng(9);
    for (let i = 0; i < 500; i++) {
      const v = r.range(-3, 4);
      expect(v).toBeGreaterThanOrEqual(-3);
      expect(v).toBeLessThan(4);
    }
  });

  it('pick returns members', () => {
    const r = createRng(11);
    const items = ['a', 'b', 'c'];
    for (let i = 0; i < 50; i++) expect(items).toContain(r.pick(items));
  });

  it('hash is stable and varies with inputs', () => {
    expect(hash(1, 2)).toBe(hash(1, 2));
    expect(hash(1, 2)).not.toBe(hash(1, 3));
    expect(hash(1, 2)).not.toBe(hash(2, 2));
    const f = hashFloat(5, 5);
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThan(1);
  });

  it('fork is deterministic, independent, and does not advance the parent', () => {
    const a = createRng(100);
    const b = createRng(100);
    const fa = a.fork('trees');
    fa.float();
    fa.float();
    expect(a.float()).toBe(b.float());
    const f1 = createRng(100).fork('trees');
    const f2 = createRng(100).fork('trees');
    expect(f1.float()).toBe(f2.float());
    const g = createRng(100).fork('water');
    const h = createRng(100).fork('trees');
    const gs = Array.from({ length: 5 }, () => g.float());
    const hs = Array.from({ length: 5 }, () => h.float());
    expect(gs).not.toEqual(hs);
  });
});
