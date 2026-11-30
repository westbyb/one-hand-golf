import { describe, expect, it } from 'vitest';
import { getClub } from '../sim/clubs';
import { formatDistance, formatRise, formatToPar, scoreName, shortClubName, swingReadout } from './format';

describe('HUD text', () => {
  it('formats score to par and distances', () => {
    expect(formatToPar(0)).toBe('E');
    expect(formatToPar(3)).toBe('+3');
    expect(formatToPar(-2)).toBe('-2');
    expect(formatDistance(156.4, false)).toBe('156 y');
    expect(formatDistance(4, true)).toBe('12 ft');
  });

  it('names scores', () => {
    expect(scoreName(3, 4, false)).toBe('Birdie');
    expect(scoreName(1, 3, false)).toBe('Hole in one!');
    expect(scoreName(9, 4, true)).toBe('Picked up');
    expect(scoreName(9, 4, false)).toBe('+5');
  });

  it('reads out the swing', () => {
    expect(swingReadout({ power: 0.82, tempo: 1, shape: 0 }, false)).toBe('82% · Straight');
    expect(swingReadout({ power: 1, tempo: 1, shape: -0.9 }, false)).toBe('100% · Left');
    expect(swingReadout({ power: 0.5, tempo: 1, shape: 0.2 }, false)).toBe('50% · Slight right');
    expect(swingReadout({ power: 0.3, tempo: 0.8, shape: 0, push: 0.01 }, true)).toBe('30% · Pushed right · soft flick');
  });

  it('reads out a drawn full-shot shape: start line, curve, or both', () => {
    expect(swingReadout({ power: 1, tempo: 1, shape: 0, push: 0 }, false)).toBe('100% · Straight');
    expect(swingReadout({ power: 1, tempo: 1, shape: 0, push: -0.03 }, false)).toBe('100% · Pulled left');
    expect(swingReadout({ power: 1, tempo: 1, shape: 0.7, push: -0.03 }, false)).toBe('100% · Left to right');
    expect(swingReadout({ power: 1, tempo: 1, shape: -0.7, push: 0.03 }, false)).toBe('100% · Right to left');
    expect(swingReadout({ power: 1, tempo: 1, shape: 0.7, push: 0.03 }, false)).toBe('100% · Pushed, curves right');
    expect(swingReadout({ power: 1, tempo: 1, shape: -0.2, push: 0 }, false)).toBe('100% · Slight left');
  });

  it('shortens long club names', () => {
    expect(shortClubName(getClub('pw'))).toBe('PW');
    expect(shortClubName(getClub('7i'))).toBe('7 Iron');
  });

  it('shows the pin above or below the ball only when it matters', () => {
    expect(formatRise(0.4)).toBe('');
    expect(formatRise(-1.2)).toBe('');
    expect(formatRise(6.4)).toBe(' ↑6');
    expect(formatRise(-11.6)).toBe(' ↓12');
  });
});
