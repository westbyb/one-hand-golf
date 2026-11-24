import { describe, expect, it } from 'vitest';
import type { BallState } from '../core/types';
import { Camera, fitZoom } from './camera';
import { AIM_TOP_MARGIN, BALL_ANCHOR_Y } from './tuning';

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
