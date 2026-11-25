import { describe, expect, it } from 'vitest';
import type { BallState } from '../core/types';
import { Camera, fitZoom, puttZoom } from './camera';
import {
  AIM_TOP_MARGIN, BALL_ANCHOR_Y, PUTT_BOTTOM_MARGIN, PUTT_CUP_Y, PUTT_MAX_FIT_YD, PUTT_MIN_FIT_YD,
  PUTT_RESULT_HOLD_S, PUTT_SIDE_MARGIN,
} from './tuning';

const ball = (x: number, y: number): BallState => ({
  pos: { x, y }, z: 0, vel: { x: 0, y: 0 }, vz: 0, spin: 0, phase: 'rest',
});

function aimedCamera(aimRad: number, clubYd = 160, at = ball(100, 300)): Camera {
  const cam = new Camera();
  cam.setViewport(390, 844);
  cam.follow('aiming', at, aimRad, clubYd, { x: 0, y: 0 });
  cam.snap();
  return cam;
}

describe('Camera', () => {
  it('round-trips world to screen and back', () => {
    for (const aim of [0, 0.7, -2.1, Math.PI]) {
      const cam = aimedCamera(aim);
      for (const p of [{ x: 0, y: 0 }, { x: 123.4, y: -56.7 }, { x: 410, y: 900 }]) {
        const back = cam.screenToWorld(cam.worldToScreen(p));
        expect(back.x).toBeCloseTo(p.x, 6);
        expect(back.y).toBeCloseTo(p.y, 6);
      }
    }
  });

  it('puts the ball at the anchor and the aim direction straight up', () => {
    for (const aim of [0, Math.PI / 2, 2.5, -1]) {
      const cam = aimedCamera(aim);
      const b = cam.worldToScreen({ x: 100, y: 300 });
      expect(b.x).toBeCloseTo(390 / 2, 6);
      expect(b.y).toBeCloseTo(844 * BALL_ANCHOR_Y, 6);
      const ahead = cam.worldToScreen({ x: 100 + Math.cos(aim) * 50, y: 300 + Math.sin(aim) * 50 });
      expect(ahead.x).toBeCloseTo(b.x, 6);
      expect(ahead.y).toBeLessThan(b.y);
      // Clockwise of the aim (positive angle) goes to the right of the screen.
      const right = cam.worldToScreen({ x: 100 + Math.cos(aim + 0.3) * 50, y: 300 + Math.sin(aim + 0.3) * 50 });
      expect(right.x).toBeGreaterThan(b.x);
    }
  });

  it('zooms so the club distance lands near the top', () => {
    for (const club of [70, 160, 250]) {
      const aim = 0.4;
      const cam = aimedCamera(aim, club);
      const land = cam.worldToScreen({ x: 100 + Math.cos(aim) * club, y: 300 + Math.sin(aim) * club });
      expect(land.y).toBeCloseTo(844 * AIM_TOP_MARGIN, 6);
      expect(cam.pose.zoom).toBeCloseTo(fitZoom(844, club), 9);
    }
  });

  it('matrix matches worldToScreen', () => {
    const cam = aimedCamera(1.1);
    const m = cam.matrix(2, []);
    const p = { x: 37, y: 250 };
    const s = cam.worldToScreen(p);
    expect((m[0] * p.x + m[2] * p.y + m[4]) / 2).toBeCloseTo(s.x, 6);
    expect((m[1] * p.x + m[3] * p.y + m[5]) / 2).toBeCloseTo(s.y, 6);
  });

  describe('putting', () => {
    const views: [number, number][] = [[390, 844], [360, 640], [430, 932], [768, 1024]];
    const cupDir = 0.7;
    const at = { x: 100, y: 300 };
    const cupAt = (dYd: number) => ({ x: at.x + Math.cos(cupDir) * dYd, y: at.y + Math.sin(cupDir) * dYd });

    function puttCam(w: number, h: number, dYd: number, offDeg: number): Camera {
      const cam = new Camera();
      cam.setViewport(w, h);
      cam.follow('putting', ball(at.x, at.y), cupDir + (offDeg * Math.PI) / 180, 10, cupAt(dYd));
      cam.snap();
      return cam;
    }

    it('keeps ball at the anchor and the cup in frame with margins for any aim within 30 degrees', () => {
      for (const [w, h] of views) {
        for (const ft of [2, 10, 30, 90]) {
          const d = ft / 3;
          const zooms: number[] = [];
          for (const off of [0, 10, -10, 30, -30]) {
            const cam = puttCam(w, h, d, off);
            zooms.push(cam.pose.zoom);
            const b = cam.worldToScreen(at);
            expect(b.x).toBeCloseTo(w / 2, 6);
            expect(b.y).toBeCloseTo(h * BALL_ANCHOR_Y, 6);
            const c = cam.worldToScreen(cupAt(d));
            expect(c.y).toBeGreaterThanOrEqual(h * PUTT_CUP_Y - 1e-6);
            expect(c.y).toBeLessThan(b.y);
            expect(c.x).toBeGreaterThanOrEqual(w * PUTT_SIDE_MARGIN - 1e-6);
            expect(c.x).toBeLessThanOrEqual(w * (1 - PUTT_SIDE_MARGIN) + 1e-6);
          }
          // Turning the aim never changes the zoom.
          for (const z of zooms) expect(z).toBeCloseTo(zooms[0], 9);
        }
      }
    });

    it('puts the cup at PUTT_CUP_Y when aimed at it on a phone', () => {
      for (const ft of [10, 30, 90]) {
        const cam = puttCam(390, 844, ft / 3, 0);
        expect(cam.worldToScreen(cupAt(ft / 3)).y).toBeCloseTo(844 * PUTT_CUP_Y, 6);
      }
    });

    it('clamps to the closest and furthest zoom', () => {
      for (const [w, h] of views) {
        const close = puttZoom(w, h, PUTT_MIN_FIT_YD);
        const far = puttZoom(w, h, PUTT_MAX_FIT_YD);
        expect(puttZoom(w, h, 0)).toBeCloseTo(close, 9);
        expect(puttZoom(w, h, 2 / 3)).toBeCloseTo(close, 9);
        expect(puttZoom(w, h, 500)).toBeCloseTo(far, 9);
        expect(puttCam(w, h, 0.3, 0).pose.zoom).toBeCloseTo(close, 9);
        expect(puttCam(w, h, 200, 0).pose.zoom).toBeCloseTo(far, 9);
      }
      expect(puttZoom(390, 844, PUTT_MIN_FIT_YD)).toBeCloseTo((844 * (BALL_ANCHOR_Y - PUTT_CUP_Y)) / PUTT_MIN_FIT_YD, 9);
    });

    it('closes in while rolling, never backs out on a small miss, and holds the result', () => {
      const [w, h] = [390, 844];
      const cup = { x: 120, y: 300 };
      const cam = new Camera();
      cam.setViewport(w, h);
      const b = ball(100, 300);
      cam.follow('putting', b, 0, 10, cup);
      cam.snap();
      b.phase = 'roll';
      let last = 0;
      // Rolls along +x with a little break, 0.6 yd past the cup.
      for (let x = 100; x <= 120.6; x += 0.1) {
        b.pos.x = x;
        b.pos.y = 300 + 0.3 * Math.sin(((x - 100) / 20.6) * Math.PI);
        cam.follow('putting', b, 0, 10, cup);
        expect(cam.target.zoom).toBeGreaterThanOrEqual(last - 1e-9);
        last = cam.target.zoom;
        cam.update(1 / 60);
        for (const p of [b.pos, cup]) {
          const s = cam.worldToScreen(p);
          expect(s.x).toBeGreaterThan(0);
          expect(s.x).toBeLessThan(w);
          expect(s.y).toBeGreaterThan(0);
          expect(s.y).toBeLessThan(h);
        }
      }
      expect(last).toBeCloseTo(puttZoom(w, h, PUTT_MIN_FIT_YD), 9);
      // Stops: the next state's camera waits for the hold.
      b.phase = 'rest';
      cam.follow('putting', b, 0, 10, cup);
      const held = { ...cam.target };
      cam.follow('aiming', b, 0, 25, cup);
      expect(cam.target).toEqual(held);
      for (let t = 0; t < PUTT_RESULT_HOLD_S - 0.05; t += 1 / 60) cam.update(1 / 60);
      cam.follow('aiming', b, 0, 25, cup);
      expect(cam.target).toEqual(held);
      for (let i = 0; i < 6; i++) cam.update(1 / 60);
      cam.follow('aiming', b, 0, 25, cup);
      expect(cam.target.zoom).toBeCloseTo(fitZoom(h, 25), 9);
    });

    it('backs out when the ball runs well past', () => {
      const cup = { x: 110, y: 300 };
      const cam = new Camera();
      cam.setViewport(390, 844);
      const b = ball(100, 300);
      b.phase = 'roll';
      for (let x = 100; x <= 120; x += 0.1) {
        b.pos.x = x;
        cam.follow('putting', b, 0, 10, cup);
      }
      cam.snap();
      const s = cam.worldToScreen(cup);
      expect(s.y).toBeLessThanOrEqual(844 * (1 - PUTT_BOTTOM_MARGIN) + 1e-6);
      expect(cam.target.zoom).toBeLessThan(puttZoom(390, 844, PUTT_MIN_FIT_YD));
    });
  });

  it('eases toward a new target and overview fits all points', () => {
    const cam = aimedCamera(0);
    const pts = [{ x: 50, y: 500 }, { x: 60, y: 20 }, { x: 10, y: 260 }, { x: 90, y: 260 }];
    cam.setOverview(pts, -Math.PI / 2);
    cam.follow('overview', ball(0, 0), 0, 160, { x: 0, y: 0 });
    cam.update(1 / 60);
    expect(cam.pose.zoom).not.toBeCloseTo(cam.target.zoom, 3);
    for (let i = 0; i < 600; i++) cam.update(1 / 60);
    for (const p of pts) {
      const s = cam.worldToScreen(p);
      expect(s.x).toBeGreaterThanOrEqual(-1e-6);
      expect(s.x).toBeLessThanOrEqual(390 + 1e-6);
      expect(s.y).toBeGreaterThanOrEqual(-1e-6);
      expect(s.y).toBeLessThanOrEqual(844 + 1e-6);
    }
  });
});
