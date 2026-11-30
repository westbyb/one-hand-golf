import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import type { Hole } from '../core/types';
import { generateHole } from './hole';
import { surfaceIn } from './raster';
import { terrainHeight, terrainSlope } from './terrain';

const holes: Hole[] = [];
for (let seed = 11; seed <= 13; seed++) for (let i = 0; i < 12; i++) holes.push(generateHole(seed, i, i % 3 === 0 ? 'hard' : 'easy'));

/** Every probe point of a surface on a coarse walk over the grid. */
function probes(hole: Hole, surf: Surface, step = 2): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0.5; y < hole.height; y += step) for (let x = 0.5; x < hole.width; x += step) {
    if (surfaceIn(hole.grid, { x, y }) === surf) out.push({ x, y });
  }
  return out;
}

describe('terrain (DESIGN 6.2.9)', () => {
  it('gives every generated hole a height field over its bounds', () => {
    for (const h of holes) {
      const t = h.terrain!;
      expect(t).toBeDefined();
      expect(t.data.length).toBe(t.cols * t.rows);
      expect((t.cols - 1) * t.cell).toBeGreaterThanOrEqual(h.width);
      expect((t.rows - 1) * t.cell).toBeGreaterThanOrEqual(h.height);
      expect(t.data.every(Number.isFinite)).toBe(true);
    }
  });

  it('keeps the green, fringe and tee box dead flat', () => {
    for (const h of holes) {
      for (const s of [Surface.Green, Surface.Tee]) {
        const pts = probes(h, s, 1.5);
        const hs = pts.map((p) => terrainHeight(h.terrain, p));
        expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(1e-3);
        for (const p of pts) expect(Math.hypot(terrainSlope(h.terrain, p).x, terrainSlope(h.terrain, p).y)).toBeLessThan(1e-3);
      }
    }
  });

  it('varies from hole to hole: climbs, drops and real relief', () => {
    const rise = holes.map((h) => terrainHeight(h.terrain, h.cup) - terrainHeight(h.terrain, h.tee));
    expect(Math.max(...rise)).toBeGreaterThan(4);
    expect(Math.min(...rise)).toBeLessThan(-4);
    for (const h of holes) {
      const d = h.terrain!.data;
      let lo = Infinity, hi = -Infinity;
      for (const v of d) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      expect(hi - lo).toBeGreaterThan(2);
    }
  });

  it('keeps fairways playable: most of them gentle, none a cliff', () => {
    const s: number[] = [];
    for (const h of holes) for (const p of probes(h, Surface.Fairway, 3)) s.push(Math.hypot(terrainSlope(h.terrain, p).x, terrainSlope(h.terrain, p).y));
    s.sort((a, b) => a - b);
    expect(s[Math.floor(s.length * 0.5)]).toBeLessThan(0.08);
    expect(s[Math.floor(s.length * 0.95)]).toBeLessThan(0.2);
    expect(s[s.length - 1]).toBeLessThan(0.6);
  });

  it('reads flat on a hole without terrain', () => {
    expect(terrainHeight(undefined, { x: 3, y: 4 })).toBe(0);
    expect(terrainSlope(undefined, { x: 3, y: 4 })).toEqual({ x: 0, y: 0 });
  });

  it('slope points downhill and matches the height change', () => {
    const h = holes[1];
    const p = { x: h.width / 2 + 0.3, y: h.height / 2 + 0.7 };
    const s = terrainSlope(h.terrain, p);
    const e = 0.05;
    const dx = (terrainHeight(h.terrain, { x: p.x + e, y: p.y }) - terrainHeight(h.terrain, { x: p.x - e, y: p.y })) / (2 * e);
    const dy = (terrainHeight(h.terrain, { x: p.x, y: p.y + e }) - terrainHeight(h.terrain, { x: p.x, y: p.y - e })) / (2 * e);
    expect(s.x).toBeCloseTo(-dx, 3);
    expect(s.y).toBeCloseTo(-dy, 3);
  });
});
