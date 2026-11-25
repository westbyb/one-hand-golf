import { describe, expect, it } from 'vitest';
import { SwingRecognizer, pushFromAngle, type SwingEvent } from './swing';
import { SWING_TUNING } from './tuning';

const DEG = Math.PI / 180;
const FRAME = 16; // ms between synthetic samples
const AX = 200; // anchor, CSS px
const AY = 500;
const ID = 1;

/** Recognizer with no hand bias, so angles read straight through. */
function noBias(putt = false): SwingRecognizer {
  return new SwingRecognizer({ putt, tuning: { handBiasDeg: { right: 0, left: 0 } } });
}

interface Clock {
  t: number;
}

/** Touch at the anchor and pull straight down by pull px at 400 px/s; returns the clock. */
function backswing(r: SwingRecognizer, pull: number, jitter = 0): Clock {
  const c = { t: 1000 };
  r.pointerDown(AX, AY, c.t, ID);
  const steps = Math.max(1, Math.ceil(pull / (400 * FRAME / 1000)));
  for (let i = 1; i <= steps; i++) {
    c.t += FRAME;
    const j = jitter ? (i % 2 ? jitter : -jitter) : 0;
    const ev = r.pointerMove(AX + j, AY + (pull * i) / steps + j, c.t, ID);
    expect(ev).toBeNull();
  }
  c.t += 200; // a pause at the top of the backswing
  return c;
}

/**
 * Flick from the current bottom at speed px/s and angle deg (positive right) until the
 * swing fires or y reaches stopY; optionally lift there. Returns the first event.
 */
function flick(
  r: SwingRecognizer,
  c: Clock,
  bottomY: number,
  speed: number,
  angleDeg: number,
  opts: { stopY?: number; lift?: boolean; x0?: number } = {},
): SwingEvent | null {
  const stopY = opts.stopY ?? AY - 40;
  const dx = Math.sin(angleDeg * DEG);
  const dy = -Math.cos(angleDeg * DEG);
  const step = (speed * FRAME) / 1000;
  let x = opts.x0 ?? AX;
  let y = bottomY;
  while (y > stopY) {
    c.t += FRAME;
    const k = Math.min(1, (y - stopY) / (-dy * step)); // shorten the last step to land on stopY
    x += dx * step * k;
    y += dy * step * k;
    const ev = r.pointerMove(x, y, c.t, ID);
    if (ev) return ev;
  }
  if (opts.lift) return r.pointerUp(x, y, c.t + FRAME, ID);
  return null;
}

function fired(ev: SwingEvent | null) {
  expect(ev?.type).toBe('fired');
  if (ev?.type !== 'fired') throw new Error('did not fire');
  return ev.result;
}

describe('SwingRecognizer', () => {
  it('full straight swing gives full power, full tempo, no shape', () => {
    const r = noBias();
    const c = backswing(r, 130);
    expect(r.live.backswing).toBe(1);
    expect(r.live.full).toBe(true);
    const res = fired(flick(r, c, AY + 130, 1500, 0));
    expect(res.power).toBe(1);
    expect(res.tempo).toBeCloseTo(1, 5);
    expect(res.shape).toBe(0);
    expect(r.live.phase).toBe('fired');
  });

  it('a right-handed natural arc reads as straight with default bias', () => {
    const r = new SwingRecognizer({ hand: 'right' });
    const c = backswing(r, 130);
    const res = fired(flick(r, c, AY + 130, 1500, SWING_TUNING.handBiasDeg.right));
    expect(res.shape).toBe(0);
  });

  it('half swing gives half power', () => {
    const r = noBias();
    const c = backswing(r, 60);
    expect(r.live.backswing).toBeCloseTo(0.5, 5);
    const res = fired(flick(r, c, AY + 60, 1500, 0));
    expect(res.power).toBeCloseTo(0.5, 5);
    expect(res.tempo).toBeCloseTo(1, 5);
  });

  it('slow flick fires but loses power through tempo', () => {
    const r = noBias();
    const c = backswing(r, 120);
    const res = fired(flick(r, c, AY + 120, 350, 0));
    expect(res.power).toBeCloseTo(1, 2);
    expect(res.tempo).toBeGreaterThanOrEqual(0.8);
    expect(res.tempo).toBeLessThan(0.9);
    expect(res.power * res.tempo).toBeLessThan(0.9);
  });

  it('a faster flick gets a better tempo than a slower one', () => {
    const tempos = [300, 500, 700].map((v) => {
      const r = noBias();
      return fired(flick(r, backswing(r, 100), AY + 100, v, 0)).tempo;
    });
    expect(tempos[0]).toBeLessThan(tempos[1]);
    expect(tempos[1]).toBeLessThan(tempos[2]);
  });

  it('a straight flick angled right or left starts the ball off line with no curve', () => {
    const T = SWING_TUNING;
    const full = T.startPushMaxDeg * DEG;
    const right = noBias();
    const rr = fired(flick(right, backswing(right, 100), AY + 100, 1500, 20));
    expect(rr.shape).toBe(0);
    expect(rr.push).toBeCloseTo(0.5 * full, 3); // (20 - 5) / (35 - 5)
    const left = noBias();
    const rl = fired(flick(left, backswing(left, 100), AY + 100, 1500, -20));
    expect(rl.shape).toBe(0);
    expect(rl.push).toBeCloseTo(-0.5 * full, 3);
    const wide = noBias();
    expect(fired(flick(wide, backswing(wide, 100), AY + 100, 1500, 50)).push).toBeCloseTo(full, 9);
  });

  it('angles inside the dead zone are straight', () => {
    for (const a of [-4.5, -2, 0, 3, 4.5]) {
      const r = noBias();
      const res = fired(flick(r, backswing(r, 100), AY + 100, 1500, a));
      expect(res.shape).toBe(0);
      expect(res.push).toBe(0);
    }
  });

  it('hand bias shifts the result', () => {
    const pushFor = (r: SwingRecognizer) => fired(flick(r, backswing(r, 100), AY + 100, 1500, 15)).push!;
    const tuning = { handBiasDeg: { right: -4, left: 4 } };
    const full = SWING_TUNING.startPushMaxDeg * DEG;
    const none = pushFor(noBias());
    const right = pushFor(new SwingRecognizer({ hand: 'right', tuning }));
    const left = pushFor(new SwingRecognizer({ hand: 'left', tuning }));
    expect(none).toBeCloseTo((10 / 30) * full, 4);
    expect(right).toBeCloseTo((14 / 30) * full, 4);
    expect(left).toBeCloseTo((6 / 30) * full, 4);
  });

  describe('drawn shot shape', () => {
    /** No hand or curve bias, so the drawn path reads straight through. */
    const plain = () => new SwingRecognizer({ tuning: { handBiasDeg: { right: 0, left: 0 }, curveBiasDeg: { right: 0, left: 0 } } });

    /** Draws the up-stroke from bottomY at speedUp px/s; lateral(u) is the x offset at u (0 bottom, 1 anchor). */
    function draw(r: SwingRecognizer, c: Clock, bottomY: number, speedUp: number, lateral: (u: number) => number): SwingEvent | null {
      const depth = bottomY - AY;
      const step = (speedUp * FRAME) / 1000;
      for (let v = step; v <= depth + 3 * step; v += step) {
        c.t += FRAME;
        const ev = r.pointerMove(AX + lateral(v / depth), bottomY - v, c.t, ID);
        if (ev) return ev;
      }
      return null;
    }
    const shot = (lateral: (u: number) => number, r = plain()) => fired(draw(r, backswing(r, 100), AY + 100, 600, lateral));

    it('a stroke that starts straight and bends right curves right without a start offset', () => {
      const res = shot((u) => 30 * u * u);
      expect(res.shape).toBeGreaterThan(0.2);
      expect(res.push).toBe(0);
      const hook = shot((u) => -30 * u * u);
      expect(hook.shape).toBeCloseTo(-res.shape, 9);
      expect(hook.push).toBe(0);
    });

    it('a stroke that starts left and bends back right starts left and curves right', () => {
      const res = shot((u) => 40 * (u * u - u));
      expect(res.shape).toBeGreaterThan(0.4);
      expect(res.push!).toBeLessThan(0);
      const mirror = shot((u) => -40 * (u * u - u));
      expect(mirror.shape).toBeLessThan(-0.4);
      expect(mirror.push!).toBeGreaterThan(0);
    });

    it('a bigger bend gives more curve, capped at 1', () => {
      const small = shot((u) => 25 * u * u).shape;
      const big = shot((u) => 45 * u * u).shape;
      expect(big).toBeGreaterThan(small);
      expect(shot((u) => 200 * u * u).shape).toBe(1);
    });

    it('takes the general idea, not every wiggle: an S wobble or jitter reads as straight', () => {
      const s = shot((u) => 4 * Math.sin(u * 4 * Math.PI));
      expect(s.shape).toBe(0);
      expect(s.push).toBe(0);
      const noisy = shot((u) => 30 * u * u + (Math.round(u * 50) % 2 ? 2 : -2));
      const clean = shot((u) => 30 * u * u);
      expect(Math.abs(noisy.shape - clean.shape)).toBeLessThan(0.15);
    });

    it('a slight natural bend inside the dead zone stays straight', () => {
      expect(shot((u) => 6 * u * u).shape).toBe(0);
      // The default right-hand curve bias absorbs a thumb's small leftward bend.
      const r = new SwingRecognizer({ hand: 'right' });
      const res = fired(draw(r, backswing(r, 100), AY + 100, 600, (u) => -10 * u * u));
      expect(res.shape).toBe(0);
    });

    it('a very short flick has no room to show a bend and reads as a straight line', () => {
      const r = plain();
      const c = backswing(r, 20);
      const res = fired(draw(r, c, AY + 20, 600, (u) => 8 * u * u));
      expect(res.shape).toBe(0);
    });
  });

  it('lifting during the backswing cancels', () => {
    const r = noBias();
    const c = backswing(r, 80);
    const ev = r.pointerUp(AX, AY + 80, c.t, ID);
    expect(ev).toEqual({ type: 'cancelled' });
    expect(r.live.phase).toBe('cancelled');
  });

  it('easing back up slowly then lifting cancels', () => {
    const r = noBias();
    const c = backswing(r, 100);
    let y = AY + 100;
    while (y > AY + 40) {
      c.t += FRAME;
      y -= 1;
      expect(r.pointerMove(AX, y, c.t, ID)).toBeNull();
    }
    expect(r.live.armed).toBe(false);
    expect(r.live.backswing).toBeLessThan(0.7); // power follows a slow ease-off
    expect(r.pointerUp(AX, y, c.t + FRAME, ID)?.type).toBe('cancelled');
  });

  it('lifting before the anchor while moving up still fires', () => {
    const r = noBias();
    const c = backswing(r, 100);
    const ev = flick(r, c, AY + 100, 1200, 0, { stopY: AY + 40, lift: true });
    const res = fired(ev);
    expect(res.power).toBeCloseTo(100 / 120, 5);
  });

  it('a jittery trace does not fire early', () => {
    const r = noBias();
    const c = { t: 1000 };
    r.pointerDown(AX, AY, c.t, ID);
    // Jitter around the anchor right after touching.
    for (let i = 0; i < 10; i++) {
      c.t += FRAME;
      expect(r.pointerMove(AX + (i % 2 ? 3 : -3), AY + (i % 2 ? 3 : -3), c.t, ID)).toBeNull();
    }
    // Jittery pull down, then a jittery hold at the bottom.
    let y = AY;
    for (let i = 0; i < 25; i++) {
      c.t += FRAME;
      y += 4;
      expect(r.pointerMove(AX, y + (i % 2 ? 3 : -3), c.t, ID)).toBeNull();
    }
    for (let i = 0; i < 30; i++) {
      c.t += FRAME;
      expect(r.pointerMove(AX + (i % 2 ? 2 : -2), y + (i % 2 ? 3 : -3), c.t, ID)).toBeNull();
      expect(r.live.armed).toBe(false);
    }
    expect(r.live.phase).toBe('backswing');
    const res = fired(flick(r, c, y, 1500, 0));
    expect(res.power).toBeCloseTo((y + 3 - AY) / 120, 5);
    expect(res.shape).toBe(0);
  });

  it('ignores a second finger', () => {
    const r = noBias();
    const c = backswing(r, 90);
    expect(r.pointerDown(50, 300, c.t, 2)).toBeNull();
    for (let i = 1; i <= 10; i++) expect(r.pointerMove(50, 300 - i * 30, c.t + i * FRAME, 2)).toBeNull();
    expect(r.pointerUp(50, 0, c.t + 11 * FRAME, 2)).toBeNull();
    expect(r.live.phase).toBe('backswing');
    expect(r.live.anchor).toEqual({ x: AX, y: AY });
    c.t += 12 * FRAME;
    const res = fired(flick(r, c, AY + 90, 1500, 0));
    expect(res.power).toBeCloseTo(0.75, 5);
  });

  it('live state reports backswing, angle and armed while flicking', () => {
    const r = noBias();
    const c = backswing(r, 120);
    expect(r.live.armed).toBe(false);
    expect(r.live.angleRad).toBe(0);
    flick(r, c, AY + 120, 1500, 10, { stopY: AY + 60 });
    expect(r.live.phase).toBe('backswing');
    expect(r.live.armed).toBe(true);
    expect(r.live.backswing).toBe(1);
    expect(r.live.angleRad).toBeCloseTo(10 * DEG, 5);
  });

  it('putt mode replaces shape with a small push', () => {
    const T = SWING_TUNING;
    const r = noBias(true);
    const c = backswing(r, 60);
    const res = fired(flick(r, c, AY + 60, 600, 25));
    expect(res.power).toBeCloseTo(0.5, 5);
    expect(res.tempo).toBeCloseTo(1, 5);
    expect(res.shape).toBe(0);
    const want = ((25 - T.puttDeadZoneDeg) / (T.puttFullPushDeg - T.puttDeadZoneDeg)) * T.puttPushMaxDeg * DEG;
    expect(res.push).toBeCloseTo(want, 5);
    const l = noBias(true);
    const rl = fired(flick(l, backswing(l, 60), AY + 60, 600, -2));
    expect(rl.push).toBe(0);
  });

  it('putt push limits: a wide dead zone and a tiny maximum', () => {
    const T = SWING_TUNING;
    expect(T.puttDeadZoneDeg).toBeGreaterThanOrEqual(8);
    expect(T.puttPushMaxDeg).toBeLessThanOrEqual(0.75);
    for (const deg of [-T.puttDeadZoneDeg, -6, 0, 4, T.puttDeadZoneDeg]) expect(pushFromAngle(deg * DEG, 0)).toBe(0);
    expect(pushFromAngle(15 * DEG, 0)).toBeGreaterThan(0);
    expect(pushFromAngle(-15 * DEG, 0)).toBeLessThan(0);
    expect(pushFromAngle(90 * DEG, 0)).toBeCloseTo(T.puttPushMaxDeg * DEG, 9);
    expect(pushFromAngle(-90 * DEG, 0)).toBeCloseTo(-T.puttPushMaxDeg * DEG, 9);
    // Even the fullest push misses the line by less than the generator's cup (0.09 yd) at 15 ft.
    expect(Math.tan(T.puttPushMaxDeg * DEG) * 5).toBeLessThan(0.09 * 0.7);
    // The hand bias comes off first: a right thumb's natural leftward arc reads as straight.
    expect(pushFromAngle(T.handBiasDeg.right * DEG, T.handBiasDeg.right)).toBe(0);
  });

  it('putt flick speed never changes the putt: any flick that fires gives tempo 1', () => {
    const results = [200, 400, 900, 1500].map((v) => {
      const r = noBias(true);
      return fired(flick(r, backswing(r, 72), AY + 72, v, 0));
    });
    for (const res of results) {
      expect(res.tempo).toBe(1);
      expect(res.power).toBeCloseTo(0.6, 5);
    }
  });

  it('a new touch after firing starts a fresh swing', () => {
    const r = noBias();
    fired(flick(r, backswing(r, 120), AY + 120, 1500, 0));
    const c = backswing(r, 60);
    expect(r.live.phase).toBe('backswing');
    expect(fired(flick(r, c, AY + 60, 1500, 0)).power).toBeCloseTo(0.5, 5);
  });
});
