import { describe, expect, it } from 'vitest';
import { Surface, type BallEvent } from '../core/types';
import { BALL_CUES, cueForBall, hapticForBall } from './cues';
import { createAudio } from './index';

const p = { x: 1, y: 2 };
const SAMPLES: { [K in BallEvent['type']]: Extract<BallEvent, { type: K }> } = {
  landed: { type: 'landed', pos: p, surface: Surface.Fairway, speed: 20 },
  bounced: { type: 'bounced', pos: p, surface: Surface.Sand, speed: 8 },
  hitTree: { type: 'hitTree', pos: p, tree: 0 },
  enteredWater: { type: 'enteredWater', pos: p, crossing: p },
  outOfBounds: { type: 'outOfBounds', pos: p, crossing: p },
  holed: { type: 'holed', pos: p },
  lipOut: { type: 'lipOut', pos: p, strength: 0.5 },
  stopped: { type: 'stopped', pos: p, surface: Surface.Green },
};

describe('ball event mapping', () => {
  it('has a handler for every BallEvent type, and samples for each', () => {
    expect(Object.keys(BALL_CUES).sort()).toEqual(Object.keys(SAMPLES).sort());
    for (const e of Object.values(SAMPLES)) expect(() => cueForBall(e)).not.toThrow();
  });

  it('plays the expected sounds and haptics', () => {
    expect(cueForBall(SAMPLES.landed)?.kind).toBe('thud');
    expect(cueForBall(SAMPLES.hitTree)?.kind).toBe('knock');
    expect(cueForBall(SAMPLES.enteredWater)?.kind).toBe('splash');
    expect(cueForBall(SAMPLES.holed)?.kind).toBe('cup');
    expect(cueForBall(SAMPLES.stopped)).toBeNull();
    expect(hapticForBall(SAMPLES.holed)).not.toBeNull();
    expect(hapticForBall(SAMPLES.landed)).toBeNull();
  });

  it('is silent and safe without a browser audio context', () => {
    const a = createAudio(() => ({ sound: true, haptics: true }));
    for (const e of Object.values(SAMPLES)) a.play('ball', e);
    a.play('tick');
    a.play('full');
  });
});
