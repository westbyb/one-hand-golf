import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { Vec2 } from '../core/types';
import { generateHole } from '../gen';
import { puttRangeYd } from '../sim/putt';
import { takeShot } from '../sim/shot';
import { surfaceAt } from '../sim/terrain';
import { planShot } from './bot';

/** Green spots 2 to 12 yd from the cup on a few generated holes. */
function spots(): { seed: number; index: number; from: Vec2 }[] {
  const out: { seed: number; index: number; from: Vec2 }[] = [];
  for (const seed of [3, 91]) {
    for (let index = 0; index < 6; index++) {
      const h = generateHole(seed, index);
      for (const [k, yd] of [[0, 2], [1, 4], [2, 7], [3, 9], [4, 12]]) {
        const a = (k * 2 * Math.PI) / 5 + index;
        const from = { x: h.cup.x + Math.cos(a) * yd, y: h.cup.y + Math.sin(a) * yd };
        if (surfaceAt(h, from) === Surface.Green) out.push({ seed, index, from });
      }
    }
  }
  return out;
}

describe('bot putting with the putt range', () => {
  it('plans every putt as a pull of the shared putt range', () => {
    for (const { seed, index, from } of spots().slice(0, 12)) {
      const h = generateHole(seed, index);
      const plan = planShot(h, from, Surface.Green);
      expect(plan.club.isPutter).toBe(true);
      expect(plan.swing.puttRangeYd).toBe(puttRangeYd(h, from));
    }
  });

  it('putts well: under 1.4 putts a green on average from 6 to 36 ft, never more than three', () => {
    const list = spots();
    expect(list.length).toBeGreaterThan(30);
    let total = 0;
    for (const { seed, index, from } of list) {
      const h = generateHole(seed, index);
      let ball = from;
      let lie = Surface.Green;
      let putts = 0;
      let holed = false;
      while (!holed && putts < 4) {
        const plan = planShot(h, ball, lie);
        const r = takeShot(h, ball, plan.aimRad, plan.club, plan.swing, lie, createRng(seed * 100 + index * 10 + putts));
        putts++;
        holed = r.events.some((e) => e.type === 'holed');
        ball = r.ball.pos;
        lie = surfaceAt(h, ball);
      }
      expect(putts, `seed ${seed} hole ${index} from (${from.x.toFixed(1)}, ${from.y.toFixed(1)})`).toBeLessThanOrEqual(3);
      total += putts;
    }
    expect(total / list.length).toBeLessThan(1.4);
  });
});
