import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { Hole, SwingResult } from '../core/types';
import { dist } from '../core/vec';
import { CLUBS, getClub } from './clubs';
import { launchBall } from './launch';
import { takeShot } from './shot';
import { AIM_UP, fairwayHole, makeHole, roughStripHole } from './testing';

const FULL: SwingResult = { power: 1, tempo: 1, shape: 0 };
const flat = (o = {}): Hole => fairwayHole({ height: 600, tee: { x: 60, y: 580 }, ...o });

function shot(hole: Hole, clubId: string, swing: Partial<SwingResult> = {}, lie = Surface.Fairway, seed = 7) {
  return takeShot(hole, hole.tee, AIM_UP, getClub(clubId), { ...FULL, ...swing }, lie, createRng(seed));
}
const carryOf = (hole: Hole, r: ReturnType<typeof shot>): number => dist(r.carryPos!, hole.tee);
const totalOf = (hole: Hole, r: ReturnType<typeof shot>): number => dist(r.ball.pos, hole.tee);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('club table', () => {
  it('has the clubs from DESIGN 5.1', () => {
    expect(CLUBS.map((c) => c.carryYd).slice(0, 13)).toEqual([250, 225, 205, 190, 180, 170, 160, 148, 136, 122, 105, 88, 70]);
    expect(CLUBS.filter((c) => c.isPutter)).toHaveLength(1);
  });

  it.each(CLUBS.filter((c) => !c.isPutter).map((c) => [c.id, c.carryYd] as const))(
    '%s carries within 3%% of %i yd at full power',
    (id, carry) => {
      const hole = flat();
      for (const seed of [1, 2, 3, 4, 5]) {
        const c = carryOf(hole, shot(hole, id, {}, Surface.Fairway, seed));
        expect(Math.abs(c - carry) / carry).toBeLessThan(0.03);
      }
    },
  );

  it('lower lofts roll further than wedges', () => {
    const hole = flat();
    const roll = (id: string): number => totalOf(hole, shot(hole, id)) - carryOf(hole, shot(hole, id));
    expect(roll('driver')).toBeGreaterThan(roll('7i'));
    expect(roll('7i')).toBeGreaterThan(roll('sw'));
  });
});

describe('power', () => {
  it('more power goes further, carry and total', () => {
    const hole = flat();
    let prevCarry = 0;
    let prevTotal = 0;
    for (let p = 0.1; p <= 1.0001; p += 0.1) {
      const r = shot(hole, '7i', { power: p });
      expect(carryOf(hole, r)).toBeGreaterThan(prevCarry);
      expect(totalOf(hole, r)).toBeGreaterThan(prevTotal);
      prevCarry = carryOf(hole, r);
      prevTotal = totalOf(hole, r);
    }
  });

  it('carry is roughly the power fraction of the table carry', () => {
    const hole = flat();
    const c = carryOf(hole, shot(hole, '6i', { power: 0.5 }));
    expect(Math.abs(c - 85) / 85).toBeLessThan(0.03);
  });

  it('a poor tempo costs distance', () => {
    const hole = flat();
    expect(carryOf(hole, shot(hole, '7i', { tempo: 0.8 }))).toBeLessThan(carryOf(hole, shot(hole, '7i', { tempo: 1 })) * 0.95);
  });
});

describe('wind', () => {
  const carryWith = (windMph: number, windDir: number, clubId = '7i'): number => {
    const hole = flat({ windMph, windDir });
    return carryOf(hole, shot(hole, clubId));
  };

  it('headwind shortens and tailwind lengthens', () => {
    const calm = carryWith(0, 0);
    const head = carryWith(15, Math.PI / 2); // blows toward +y, shot goes toward -y
    const tail = carryWith(15, -Math.PI / 2);
    expect(head).toBeLessThan(calm - 3);
    expect(tail).toBeGreaterThan(calm + 3);
  });

  it('stronger wind has a stronger effect', () => {
    expect(carryWith(20, Math.PI / 2)).toBeLessThan(carryWith(10, Math.PI / 2));
  });

  it('a crosswind drifts the ball downwind', () => {
    const toRight = flat({ windMph: 15, windDir: 0 }); // +x is right when aiming up
    const toLeft = flat({ windMph: 15, windDir: Math.PI });
    const calm = flat();
    const x0 = shot(calm, '7i').ball.pos.x;
    expect(shot(toRight, '7i').ball.pos.x).toBeGreaterThan(x0 + 3);
    expect(shot(toLeft, '7i').ball.pos.x).toBeLessThan(x0 - 3);
  });

  it('every club drifts downwind', () => {
    const drift = (id: string): number => {
      const hole = flat({ windMph: 15, windDir: 0 });
      return shot(hole, id).ball.pos.x - shot(flat(), id).ball.pos.x;
    };
    expect(drift('lw')).toBeGreaterThan(0);
    expect(drift('driver')).toBeGreaterThan(0);
  });
});

describe('shape', () => {
  it('positive shape curves right, negative left, zero is straight', () => {
    const hole = flat();
    const x = (shape: number): number => shot(hole, 'driver', { shape }).ball.pos.x - hole.tee.x;
    expect(x(1)).toBeGreaterThan(8);
    expect(x(-1)).toBeLessThan(-8);
    expect(Math.abs(x(0))).toBeLessThan(6);
    expect(x(0.5)).toBeGreaterThan(0);
    expect(x(0.5)).toBeLessThan(x(1));
  });

  it('the curve builds through the flight (starts straight, ends offline)', () => {
    const hole = flat();
    const r = shot(hole, 'driver', { shape: 1 });
    const early = r.path.find((p) => p.t > 0.5)!;
    const late = r.path.find((p) => p.z === 0 && p.t > 3)!;
    expect(Math.abs(early.pos.x - hole.tee.x)).toBeLessThan(1);
    expect(late.pos.x - hole.tee.x).toBeGreaterThan(5);
  });
});

describe('lies', () => {
  const avgCarry = (lie: Surface, id: string): number => {
    const hole = flat();
    return mean([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((s) => carryOf(hole, shot(hole, id, {}, lie, s))));
  };

  it('rough loses about 15 percent', () => {
    expect(avgCarry(Surface.Rough, '7i') / avgCarry(Surface.Fairway, '7i')).toBeCloseTo(0.85, 1);
    expect(Math.abs(avgCarry(Surface.Rough, '7i') / avgCarry(Surface.Fairway, '7i') - 0.85)).toBeLessThan(0.02);
  });

  it('sand loses about 30 percent, wedges only 10', () => {
    expect(Math.abs(avgCarry(Surface.Sand, '7i') / avgCarry(Surface.Fairway, '7i') - 0.7)).toBeLessThan(0.03);
    expect(Math.abs(avgCarry(Surface.Sand, 'sw') / avgCarry(Surface.Fairway, 'sw') - 0.9)).toBeLessThan(0.03);
  });

  it('tee and fairway are the same, and rough is less accurate', () => {
    expect(avgCarry(Surface.Tee, '7i')).toBeCloseTo(avgCarry(Surface.Fairway, '7i'), 0);
    const hole = flat();
    const spread = (lie: Surface): number =>
      Math.max(...[1, 2, 3, 4, 5, 6, 7, 8].map((s) => Math.abs(shot(hole, '7i', {}, lie, s).ball.pos.x - hole.tee.x)));
    expect(spread(Surface.Rough)).toBeGreaterThan(spread(Surface.Fairway));
  });

  it('the ball rolls further on fairway than on rough or sand', () => {
    const roll = (base: Surface): number => {
      const hole = makeHole({ height: 600, tee: { x: 60, y: 580 }, base });
      const r = shot(hole, '7i', {}, Surface.Fairway, 3);
      return totalOf(hole, r) - carryOf(hole, r);
    };
    expect(roll(Surface.Fairway)).toBeGreaterThan(roll(Surface.Rough) + 3);
    expect(roll(Surface.Rough)).toBeGreaterThan(roll(Surface.Sand));
  });

  it('a strip of rough in the landing area shortens the roll', () => {
    const open = flat();
    const strip = roughStripHole(0, 600, { height: 600, tee: { x: 60, y: 580 } });
    expect(totalOf(strip, shot(strip, '7i'))).toBeLessThan(totalOf(open, shot(open, '7i')) - 3);
  });
});

describe('determinism', () => {
  it('same inputs give the same outputs', () => {
    const hole = flat({ windMph: 8, windDir: 1 });
    const a = shot(hole, '5i', { shape: 0.4, power: 0.9 }, Surface.Rough, 42);
    const b = shot(hole, '5i', { shape: 0.4, power: 0.9 }, Surface.Rough, 42);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
  });

  it('different seeds give a different spread', () => {
    const hole = flat();
    expect(shot(hole, '7i', {}, Surface.Rough, 1).ball.pos.x).not.toBe(shot(hole, '7i', {}, Surface.Rough, 2).ball.pos.x);
  });

  it('launchBall draws exactly two numbers from the rng', () => {
    const rng = createRng(9);
    launchBall({ x: 0, y: 0 }, 0, getClub('7i'), FULL, Surface.Fairway, rng);
    const ref = createRng(9);
    ref.float();
    ref.float();
    expect(rng.float()).toBe(ref.float());
  });
});
