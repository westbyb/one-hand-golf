import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { BallState, Vec2 } from '../core/types';
import { strokeSpin, swipeSpin } from '../input/spin';
import { SPIN_PER_SWIPE_MAX, SPIN_SWIPE_FULL_PX } from '../input/tuning';
import { getClub } from './clubs';
import { launchBall } from './launch';
import { simulateShot } from './shot';
import { addSpin, canAddSpin } from './spin';
import { stepBall } from './step';
import { DT } from './tuning';
import { AIM_UP, makeHole } from './testing';

const hole = makeHole({ base: Surface.Green });
const FROM = { x: 60, y: 460 };

function launch(spin?: Vec2): BallState {
  const b = launchBall(FROM, AIM_UP, getClub('pw'), { power: 0.8, tempo: 1, shape: 0 }, Surface.Fairway, createRng(3));
  stepBall(b, hole, DT); // the ball is away: spin goes on after the strike
  if (spin) addSpin(b, spin);
  return b;
}

describe('spin added after the strike', () => {
  const plain = simulateShot(hole, launch());
  const back = simulateShot(hole, launch({ x: 0, y: -1 }));
  const top = simulateShot(hole, launch({ x: 0, y: 1 }));
  const right = simulateShot(hole, launch({ x: 1, y: 0 }));

  it('does not change the carry of a straight shot', () => {    expect(back.carryPos!.y).toBeCloseTo(plain.carryPos!.y, 6);
    expect(top.carryPos!.y).toBeCloseTo(plain.carryPos!.y, 6);
  });

  it('full backspin stops the ball and spins it back past where it landed', () => {
    expect(back.ball.phase).toBe('rest');
    expect(back.ball.pos.y).toBeGreaterThan(back.carryPos!.y); // shots travel toward -y
    expect(back.ball.pos.y).toBeGreaterThan(plain.ball.pos.y + 3);
  });

  it('full topspin rolls further than no spin', () => {
    expect(top.ball.pos.y).toBeLessThan(plain.ball.pos.y - 2);
  });

  it('side spin curves the flight and kicks the ball that way', () => {
    expect(right.carryPos!.x).toBeGreaterThan(FROM.x + 2);
    expect(right.ball.pos.x).toBeGreaterThan(right.carryPos!.x);
    expect(right.carryPos!.x).toBeGreaterThan(plain.carryPos!.x + 2);
  });

  it('more swipe means more spin, the opposite swipe takes it off, each axis stops at full', () => {
    const b = launch();
    addSpin(b, { x: 0.3, y: -0.4 });
    addSpin(b, { x: 0, y: 0.1 });
    expect(b.addedSpin!.x).toBeCloseTo(0.3);
    expect(b.addedSpin!.y).toBeCloseTo(-0.3);
    addSpin(b, { x: 5, y: -5 });
    expect(b.addedSpin).toEqual({ x: 1, y: -1 });
  });

  it('no more spin once the ball has touched the ground', () => {
    const b = launch();
    while (b.phase === 'flight' && (b.bounces ?? 0) === 0) stepBall(b, hole, DT);
    expect(canAddSpin(b)).toBe(false);
    addSpin(b, { x: 1, y: 1 });
    expect(b.addedSpin).toBeUndefined();
  });

  it('a swipe up the screen is topspin, sideways is side spin, SPIN_SWIPE_FULL_PX of swiping is full spin', () => {
    expect(swipeSpin(0, -SPIN_SWIPE_FULL_PX)).toEqual({ x: 0, y: 1 });
    expect(swipeSpin(SPIN_SWIPE_FULL_PX / 2, SPIN_SWIPE_FULL_PX / 4)).toEqual({ x: 0.5, y: -0.25 });
  });

  it('one swipe adds at most SPIN_PER_SWIPE_MAX per axis; full spin takes several swipes', () => {
    const b = launch();
    for (let swipe = 0; swipe < 2; swipe++) {
      let stroke: Vec2 = { x: 0, y: 0 };
      for (let i = 0; i < 20; i++) {
        const d = strokeSpin(stroke, swipeSpin(0, -50));
        stroke = { x: stroke.x + d.x, y: stroke.y + d.y };
        addSpin(b, d);
      }
      expect(stroke.y).toBeCloseTo(SPIN_PER_SWIPE_MAX);
    }
    expect(b.addedSpin?.y).toBeCloseTo(2 * SPIN_PER_SWIPE_MAX);
    expect(SPIN_PER_SWIPE_MAX).toBeLessThan(1);
  });

  it('a swipe can take back what it added and go the other way, still within the cap', () => {
    expect(strokeSpin({ x: 0.25, y: 0 }, { x: -0.4, y: 0 }, 0.25)).toEqual({ x: -0.4, y: 0 });
    expect(strokeSpin({ x: -0.2, y: 0.1 }, { x: -0.3, y: 0.05 }, 0.25).x).toBeCloseTo(-0.05);
    expect(strokeSpin({ x: -0.2, y: 0.1 }, { x: -0.3, y: 0.05 }, 0.25).y).toBeCloseTo(0.05);
  });
});
