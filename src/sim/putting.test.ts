import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { BallState, Hole } from '../core/types';
import { dist } from '../core/vec';
import { getClub } from './clubs';
import { greenSlopeAt } from './terrain';
import { launchBall } from './launch';
import { pushFromAngle } from '../input/swing';
import { pickPuttRangeYd, puttDistanceYd, puttPowerFor, puttRangeYd, puttSetup } from './putt';
import { CUP_CAPTURE_SPEED, CUP_RADIUS_MUL, PUTT_MAX_YD, PUTT_RANGE_LADDER_FT, REAL_CUP_RADIUS_YD } from './tuning';
import { simulateShot, takeShot } from './shot';
import { flatGreenHole, makeHole, tiltedGreenHole } from './testing';

const putter = getClub('putter');
const START = { x: 20, y: 240 }; // far from the cup of the fixtures, on all-green holes
const bigGreen = (o = {}): Hole => makeHole({ base: Surface.Green, cup: { x: 100, y: 20 }, ...o });

function putt(hole: Hole, power: number, aim: number, from = START, seed = 5, puttRangeYd?: number) {
  return takeShot(hole, from, aim, putter, { power, tempo: 1, shape: 0, puttRangeYd }, Surface.Green, createRng(seed));
}

describe('putting on a flat green', () => {
  it('the putt rolls the distance the power curve promises, in every range', () => {
    const hole = bigGreen();
    expect(puttRangeYd(hole, START)).toBe(PUTT_MAX_YD); // far from the cup: the longest range
    for (const range of [...PUTT_RANGE_LADDER_FT.map((f) => f / 3), undefined]) {
      const r = range ?? PUTT_MAX_YD;
      const d: number[] = [];
      for (let p = 0.1; p <= 1.0001; p += 0.05) {
        const rolled = dist(putt(hole, p, 0, START, 5, range).ball.pos, START);
        const want = puttDistanceYd(p, r);
        expect(Math.abs(rolled - want)).toBeLessThan(Math.max(0.05, want * 0.02));
        d.push(rolled);
      }
      for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThan(d[i - 1]);
      expect(Math.abs(d[d.length - 1] - r) / r).toBeLessThan(0.02);
    }
  });

  it('a putt pulled to the cup mark drops, from tap-ins to long putts', () => {
    const hole = flatGreenHole({ cupRadius: 0.09 }); // the generator's cup, at (60, 100)
    for (const ft of [2, 4, 6, 9, 12, 15, 20, 25, 30, 40, 55, 70]) {
      for (const seed of [1, 2, 3]) {
        const from = { x: 60, y: 100 + ft / 3 };
        const s = puttSetup(hole, from);
        const r = takeShot(hole, from, -Math.PI / 2, putter, { power: s.markPull, tempo: 1, shape: 0, puttRangeYd: s.rangeYd }, Surface.Green, createRng(seed));
        expect(r.ball.phase, `${ft} ft seed ${seed}`).toBe('holed');
      }
    }
  });

  it('a normal crooked putt flick still drops from 15 ft; the worst one stays close', () => {
    const hole = flatGreenHole({ cupRadius: 0.09 });
    const from = { x: 60, y: 105 }; // 15 ft
    const s = puttSetup(hole, from);
    const roll = (flickDeg: number) => {
      const push = pushFromAngle(flickDeg * (Math.PI / 180), 0);
      return takeShot(hole, from, -Math.PI / 2 + push, putter, { power: s.markPull, tempo: 1, shape: 0, puttRangeYd: s.rangeYd }, Surface.Green, createRng(1));
    };
    for (const deg of [-15, -10, -5, 0, 5, 10, 15, 20]) expect(roll(deg).ball.phase, `${deg} deg`).toBe('holed');
    const worst = roll(90);
    expect(Math.abs(worst.ball.pos.x - 60)).toBeLessThan(0.15);
  });

  it('a putt launched at the ground starts rolling and ends at rest with a stopped event', () => {
    const r = putt(bigGreen(), 0.4, 0);
    expect(r.ball.phase).toBe('rest');
    expect(r.ball.z).toBe(0);
    expect(r.events.map((e) => e.type)).toEqual(['stopped']);
  });

  it('the same putt rolls shorter off the green', () => {
    const fairway = makeHole({ base: Surface.Fairway });
    const green = bigGreen();
    expect(dist(putt(fairway, 0.5, 0).ball.pos, START)).toBeLessThan(dist(putt(green, 0.5, 0).ball.pos, START) / 2);
  });
});

describe('the cup', () => {
  const hole = flatGreenHole(); // cup at (60,100)
  const rolling = (y: number, speed: number): BallState => ({
    pos: { x: 60, y },
    z: 0,
    vel: { x: 0, y: -speed },
    vz: 0,
    spin: 0,
    phase: 'roll',
  });

  it('a slow ball at the cup drops', () => {
    const r = simulateShot(hole, rolling(100.3, 0.8));
    expect(r.ball.phase).toBe('holed');
    expect(r.events.map((e) => e.type)).toEqual(['holed']);
    expect(r.ball.pos).toEqual(hole.cup);
  });

  it('a fast ball runs over the cup', () => {
    const r = simulateShot(hole, rolling(104, 4));
    expect(r.ball.phase).toBe('rest');
    expect(r.events.map((e) => e.type)).toEqual(['stopped']);
    expect(r.ball.pos.y).toBeLessThan(hole.cup.y - 5);
  });

  it('the capture radius is a little generous', () => {
    const edge = hole.cupRadius * 1.4;
    const ball = rolling(100.3, 0.8);
    ball.pos.x = hole.cup.x + edge;
    expect(simulateShot(hole, ball).ball.phase).toBe('holed');
    ball.pos.x = hole.cup.x + hole.cupRadius * 2.5;
    expect(simulateShot(hole, ball).ball.phase).toBe('rest');
  });

  it('a putt that would die just past the cup drops, one hit hard does not', () => {
    const from = { x: 60, y: 110 };
    const aimUp = -Math.PI / 2;
    const range = puttRangeYd(hole, from);
    const drop = takeShot(hole, from, aimUp, putter, { power: puttPowerFor(10.4, range), tempo: 1, shape: 0 }, Surface.Green, createRng(1));
    expect(drop.ball.phase).toBe('holed');
    const hard = takeShot(hole, from, aimUp, putter, { power: puttPowerFor(20, range), tempo: 1, shape: 0 }, Surface.Green, createRng(1));
    expect(hard.ball.phase).toBe('rest');
    expect(hard.ball.pos.y).toBeLessThan(hole.cup.y - 5);
  });

  it('a putt that dies at the hole drops, centred or on the lip', () => {
    const genCup = flatGreenHole({ cupRadius: 0.09 }); // the generator's cup
    const decel = 0.6; // green roll deceleration, yd/s^2
    for (const side of [0, 0.05, 0.075]) {
      for (const past of [-0.02, 0, 0.1, 0.3]) {
        const ball = rolling(106, Math.sqrt(2 * decel * (6 + past))); // would stop `past` yards beyond the cup
        ball.pos.x += side;
        expect(simulateShot(genCup, ball).ball.phase, `side ${side} past ${past}`).toBe('holed');
      }
    }
  });

  it('a firm putt drops through the centre but lips out on the edge', () => {
    const speed = CUP_CAPTURE_SPEED * 0.9;
    const centre = rolling(100.5, Math.sqrt(speed * speed + 2 * 0.6 * 0.5));
    expect(simulateShot(hole, centre).ball.phase).toBe('holed');
    const edge = rolling(100.5, Math.sqrt(speed * speed + 2 * 0.6 * 0.5));
    edge.pos.x += REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL * 0.95;
    expect(simulateShot(hole, edge).ball.phase).toBe('rest');
  });

  it('capture is about 1.5 times a real cup, never smaller than the drawn cup', () => {
    const r = REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL;
    const slow = (x: number): BallState => ({ ...rolling(100.3, 0.7), pos: { x, y: 100.3 } });
    expect(simulateShot(hole, slow(60 + r * 0.95)).ball.phase).toBe('holed');
    expect(simulateShot(hole, slow(60 + r * 1.1)).ball.phase).toBe('rest');
    const wide = flatGreenHole({ cupRadius: 0.2 });
    expect(simulateShot(wide, slow(60 + 0.19)).ball.phase).toBe('holed');
  });
});

describe('green slope', () => {
  it('greenSlopeAt reports tilt as fall per yard, downhill', () => {
    const s = greenSlopeAt(tiltedGreenHole({ x: 4, y: -2 }), { x: 60, y: 100 });
    expect(s.x).toBeCloseTo(0.04);
    expect(s.y).toBeCloseTo(-0.02);
  });

  it('a bump pushes the ball away from its peak and a dip pulls it in', () => {
    const hole = bigGreen({ bumps: [{ pos: { x: 50, y: 50 }, radius: 10, height: 0.5 }] });
    expect(greenSlopeAt(hole, { x: 55, y: 50 }).x).toBeGreaterThan(0);
    expect(greenSlopeAt(hole, { x: 45, y: 50 }).x).toBeLessThan(0);
    const dip = bigGreen({ bumps: [{ pos: { x: 50, y: 50 }, radius: 10, height: -0.5 }] });
    expect(greenSlopeAt(dip, { x: 55, y: 50 }).x).toBeLessThan(0);
  });

  it('a tilted green bends the putt downhill', () => {
    const up = -Math.PI / 2;
    const from = { x: 60, y: 240 };
    const tilted = bigGreen({ tilt: { x: 6, y: 0 } }); // falls toward +x
    const r = putt(tilted, 0.6, up, from);
    expect(r.ball.pos.x).toBeGreaterThan(from.x + 0.5);
    const flatEnd = putt(bigGreen(), 0.6, up, from);
    expect(Math.abs(flatEnd.ball.pos.x - from.x)).toBeLessThan(0.2);
    const other = putt(bigGreen({ tilt: { x: -6, y: 0 } }), 0.6, up, from);
    expect(other.ball.pos.x).toBeLessThan(from.x - 0.5);
  });

  it('downhill putts run further than uphill ones', () => {
    const tilted = bigGreen({ tilt: { x: 4, y: 0 } });
    const down = dist(putt(tilted, 0.5, 0).ball.pos, START);
    const uphill = dist(putt(tilted, 0.5, Math.PI, { x: 80, y: 240 }).ball.pos, { x: 80, y: 240 });
    expect(down).toBeGreaterThan(uphill + 2);
  });

  it('a ball left on a steep slope keeps rolling, a gentle one holds', () => {
    const rest: BallState = { pos: { x: 60, y: 240 }, z: 0, vel: { x: 0.01, y: 0 }, vz: 0, spin: 0, phase: 'roll' };
    const steep = simulateShot(bigGreen({ tilt: { x: 12, y: 0 } }), rest);
    expect(steep.ball.pos.x).toBeGreaterThan(65);
    const gentle = simulateShot(bigGreen({ tilt: { x: 2, y: 0 } }), rest);
    expect(gentle.ball.pos.x).toBeLessThan(61);
  });

  it('launchBall for a putt does not leave the ground', () => {
    const b = launchBall(START, 0, putter, { power: 0.5, tempo: 1, shape: 1 }, Surface.Green, createRng(2));
    expect(b.phase).toBe('roll');
    expect(b.vz).toBe(0);
    expect(b.z).toBe(0);
  });
});

describe('putting from the fringe', () => {
  // flatGreenHole: green of radius 30 round the cup at (60, 100); fairway (the fringe) outside it.
  const DOWN = Math.PI / 2;

  it('a putt from just off the green rolls the distance the ring promises', () => {
    const from = { x: 60, y: 133 }; // 3 yd of fringe, then green
    const range = puttRangeYd(flatGreenHole(), from);
    const r = takeShot(flatGreenHole(), from, -Math.PI / 2, putter, { power: puttPowerFor(10, range), tempo: 1, shape: 0 }, Surface.Fairway, createRng(4));
    expect(Math.abs(dist(r.ball.pos, from) - 10)).toBeLessThan(0.4);
  });

  it('a fringe putt gets the same range and cup mark as a green putt of that length, and drops', () => {
    const hole = flatGreenHole({ cupRadius: 0.09 });
    for (const yd of [31, 33, 36]) {
      const from = { x: 60, y: 100 + yd }; // 1 to 6 yd of fringe, then green
      const s = puttSetup(hole, from);
      expect(s.rangeYd).toBe(pickPuttRangeYd(yd)); // the flat-green rule for that length
      const r = takeShot(hole, from, -Math.PI / 2, putter, { power: s.markPull, tempo: 1, shape: 0, puttRangeYd: s.rangeYd }, Surface.Fairway, createRng(4));
      expect(r.ball.phase, `${yd} yd`).toBe('holed');
    }
  });

  it('a putt that runs off the green slows on the fairway as usual', () => {
    const from = { x: 60, y: 120 }; // 10 yd from the green edge, rolling off it
    const r = takeShot(flatGreenHole(), from, DOWN, putter, { power: puttPowerFor(20, puttRangeYd(flatGreenHole(), from)), tempo: 1, shape: 0 }, Surface.Green, createRng(4));
    expect(dist(r.ball.pos, from)).toBeLessThan(14); // 10 yd of green, then the fairway's own friction
  });
});
