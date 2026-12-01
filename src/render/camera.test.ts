import { describe, expect, it } from 'vitest';
import type { BallState } from '../core/types';
import { Camera, NO_CREST, fitZoom, puttZoom } from './camera';
import {
  AIM_TOP_MARGIN, BALL_ANCHOR_Y, GREEN_VIEW_BOTTOM, OVERVIEW_TOP_RESERVE, PLAYER_CUP_TOP_Y, PLAYER_HORIZON_Y, PLAYER_LOOK_UP_MAX, PLAYER_TERRAIN_COLS, PLAYER_TERRAIN_EXAGGERATION, PUTT_BOTTOM_MARGIN, PUTT_CUP_Y, PUTT_MAX_FIT_YD, PUTT_MIN_FIT_YD,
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

  it('map after a shot leaves out the course behind the ball and turns the ball-to-cup line up', () => {
    const cam = new Camera();
    cam.setViewport(390, 844);
    // A straight hole up the screen: tee at y 500, cup at y 0, ball 300 yards along at y 200.
    const pts = [{ x: 0, y: 500 }, { x: 0, y: 400 }, { x: 0, y: 300 }, { x: 0, y: 200 }, { x: 0, y: 100 }, { x: 0, y: 0 }, { x: -20, y: 10 }, { x: 20, y: -10 }];
    cam.setOverview(pts, -Math.PI / 2);
    cam.follow('overview', ball(0, 500), 0, 160, { x: 0, y: 0 });
    cam.snap();
    const fromTee = cam.pose.zoom;
    for (const p of pts) expect(cam.worldToScreen(p).y).toBeLessThanOrEqual(844 + 1e-6);
    cam.follow('overview', ball(0, 200), 0, 160, { x: 0, y: 0 });
    cam.snap();
    expect(cam.pose.zoom).toBeGreaterThan(fromTee * 1.5);
    expect(cam.worldToScreen({ x: 0, y: 500 }).y).toBeGreaterThan(844); // the tee is off screen
    const b = cam.worldToScreen({ x: 0, y: 200 });
    const c = cam.worldToScreen({ x: 0, y: 0 });
    expect(c.y).toBeLessThan(b.y);
    expect(c.x).toBeCloseTo(b.x, 6);
    expect(b.y).toBeLessThanOrEqual(844);
  });

  it('green view fits the green above the thumb zone with the ball-to-cup line pointing up', () => {
    const green = [{ x: 380, y: 30 }, { x: 410, y: 40 }, { x: 405, y: 70 }, { x: 375, y: 62 }];
    const cup = { x: 392, y: 50 };
    for (const from of [ball(100, 300), ball(400, 400), ball(390, 48)]) {
      const cam = new Camera();
      cam.setViewport(390, 844);
      cam.view = 'player'; // the green view is always top-down
      cam.setGreen(green);
      cam.follow('green', from, 0, 160, cup);
      cam.snap();
      expect(cam.perspective).toBe(false);
      for (const p of green) {
        const s = cam.worldToScreen(p);
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x).toBeLessThanOrEqual(390);
        expect(s.y).toBeGreaterThanOrEqual(844 * OVERVIEW_TOP_RESERVE);
        expect(s.y).toBeLessThanOrEqual(844 * GREEN_VIEW_BOTTOM);
      }
      const c = cam.worldToScreen(cup);
      const b = cam.worldToScreen(from.pos);
      expect(b.x).toBeCloseTo(c.x, 6); // ball straight below the cup on screen
      expect(b.y).toBeGreaterThan(c.y);
    }
  });
});

describe('Camera player view', () => {
  function playerCamera(aimRad: number, mode: 'aiming' | 'putting' | 'flight' = 'aiming', at = ball(100, 300)): Camera {
    const cam = new Camera();
    cam.setViewport(390, 844);
    cam.view = 'player';
    cam.follow(mode, at, aimRad, 160, { x: 100 + Math.cos(aimRad) * 10, y: 300 + Math.sin(aimRad) * 10 });
    cam.snap();
    return cam;
  }

  it('stands behind the ball: ball at the anchor, horizon above, the aim straight ahead and up the screen', () => {
    for (const aim of [0, 0.7, -2.1, Math.PI]) {
      const cam = playerCamera(aim);
      expect(cam.perspective).toBe(true);
      const b = cam.worldToScreen({ x: 100, y: 300 });
      expect(b.x).toBeCloseTo(390 / 2, 6);
      expect(b.y).toBeCloseTo(844 * BALL_ANCHOR_Y, 6);
      let lastY = b.y;
      for (const d of [20, 80, 200]) {
        const s = cam.worldToScreen({ x: 100 + Math.cos(aim) * d, y: 300 + Math.sin(aim) * d });
        expect(s.x).toBeCloseTo(b.x, 6);
        expect(s.y).toBeLessThan(lastY);
        expect(s.y).toBeGreaterThan(844 * PLAYER_HORIZON_Y);
        lastY = s.y;
      }
      // Right of the aim is right on screen.
      const right = cam.worldToScreen({ x: 100 - Math.sin(aim) * 5, y: 300 + Math.cos(aim) * 5 });
      expect(right.x).toBeGreaterThan(b.x);
      // Height lifts a point up the screen.
      expect(cam.worldToScreen({ x: 100, y: 300 }, undefined, 3).y).toBeLessThan(b.y);
    }
  });

  it('round-trips ground points below the horizon', () => {
    const cam = playerCamera(0.4);
    for (const p of [{ x: 130, y: 320 }, { x: 250, y: 380 }, { x: 102, y: 299 }]) {
      const back = cam.screenToWorld(cam.worldToScreen(p));
      expect(back.x).toBeCloseTo(p.x, 6);
      expect(back.y).toBeCloseTo(p.y, 6);
    }
  });

  it('far things are smaller and flatter', () => {
    const cam = playerCamera(0, 'putting');
    const near = { x: 100, y: 300 };
    const far = { x: 250, y: 300 };
    expect(cam.scaleAt(far)).toBeLessThan(cam.scaleAt(near));
    expect(cam.squashAt(far)).toBeLessThan(cam.squashAt(near));
    expect(cam.squashAt(near)).toBeLessThanOrEqual(1);
  });

  it('a ground strip transform matches the projection along its row', () => {
    const cam = playerCamera(1.1);
    const m: number[] = [];
    for (const y of [200, 420, 700]) {
      cam.stripMatrix(y, 2, m);
      for (const sx of [10, 195, 380]) {
        const p = cam.screenToWorld({ x: sx, y });
        const dx = (m[0] * p.x + m[2] * p.y + m[4]) / 2;
        const dy = (m[1] * p.x + m[3] * p.y + m[5]) / 2;
        expect(dx).toBeCloseTo(sx, 6);
        expect(dy).toBeCloseTo(y, 6);
      }
    }
  });

  it('putting stands closer and lower than aiming; flight keeps the ball on its row as it climbs', () => {
    const aim = playerCamera(0, 'aiming');
    const putt = playerCamera(0, 'putting');
    expect(putt.target.back).toBeLessThan(aim.target.back);
    expect(putt.target.eyeH).toBeLessThan(aim.target.eyeH);
    const high = ball(100, 300);
    high.z = 25;
    high.phase = 'flight';
    const fly = playerCamera(0, 'flight', high);
    expect(fly.worldToScreen(high.pos, undefined, high.z).y).toBeCloseTo(844 * BALL_ANCHOR_Y, 6);
  });

  it('the map stays top-down, and switching views jumps instead of easing', () => {
    const cam = playerCamera(0);
    cam.setOverview([{ x: 0, y: 0 }, { x: 100, y: 400 }], -Math.PI / 2);
    cam.follow('overview', ball(100, 300), 0, 160, { x: 0, y: 0 });
    expect(cam.perspective).toBe(false);
    cam.update(1 / 60);
    expect(cam.pose.zoom).toBeCloseTo(cam.target.zoom, 9);
    cam.view = 'top';
    cam.follow('aiming', ball(100, 300), 0, 160, { x: 0, y: 0 });
    expect(cam.perspective).toBe(false);
  });

  it('player view lifts ground and things on it by the terrain ahead, never the ball', () => {
    const playerCam = (ground: ((p: { x: number; y: number }) => number) | null): Camera => {
      const cam = new Camera();
      cam.setViewport(390, 844);
      cam.view = 'player';
      cam.setGround(ground);
      cam.follow('aiming', ball(100, 300), -Math.PI / 2, 160, { x: 0, y: 0 });
      cam.snap();
      return cam;
    };
    // Ground climbs 1 yard per 10 yards up the screen (toward -y), level at the ball.
    const flat = playerCam(null);
    const hill = playerCam((p) => (300 - p.y) / 10);
    const atBall = { x: 100, y: 300 };
    const ahead = { x: 100, y: 150 };
    expect(hill.worldToScreen(atBall).y).toBeCloseTo(flat.worldToScreen(atBall).y, 6);
    // Drawn taller than it plays, by the exaggeration.
    expect(hill.liftAt(hill.depthAt(ahead))).toBeCloseTo(15 * PLAYER_TERRAIN_EXAGGERATION, 0);
    expect(hill.worldToScreen(ahead).y).toBeLessThan(flat.worldToScreen(ahead).y - 10);
    // Top view ignores terrain.
    const top = new Camera();
    top.setGround((p) => p.y);
    expect(top.liftAt(50)).toBe(0);
  });

  it('player view lifts ground to the side of the line by the terrain there', () => {
    const cam = new Camera();
    cam.setViewport(390, 844);
    cam.view = 'player';
    // Looking up the screen toward -y: the ground climbs 1 yard per 10 yards to the right (+x).
    cam.setGround((p) => (p.x - 100) / 10);
    cam.follow('aiming', ball(100, 300), -Math.PI / 2, 160, { x: 0, y: 0 });
    cam.snap();
    expect(cam.terrainOn).toBe(true);
    const depth = cam.depthAt({ x: 100, y: 200 });
    expect(cam.liftAt(depth)).toBeCloseTo(0, 6);
    expect(cam.liftAt(depth, 390)).toBeGreaterThan(1);
    expect(cam.liftAt(depth, 0)).toBeCloseTo(-cam.liftAt(depth, 390), 6);
    // A point out to the right is drawn higher than the same point on flat ground, one to the left lower.
    const flat = new Camera();
    flat.setViewport(390, 844);
    flat.view = 'player';
    flat.follow('aiming', ball(100, 300), -Math.PI / 2, 160, { x: 0, y: 0 });
    flat.snap();
    const right = { x: 120, y: 200 };
    const left = { x: 80, y: 200 };
    expect(cam.worldToScreen(right).y).toBeLessThan(flat.worldToScreen(right).y - 1);
    expect(cam.worldToScreen(left).y).toBeGreaterThan(flat.worldToScreen(left).y + 1);
    expect(cam.worldToScreen(right).x).toBeCloseTo(flat.worldToScreen(right).x, 6);
    // Every column edge at one depth, left to right.
    const across = new Float32Array(PLAYER_TERRAIN_COLS + 1);
    cam.liftAcross(depth, across);
    for (let j = 1; j < across.length; j++) expect(across[j]).toBeGreaterThan(across[j - 1]);
  });

  it('player view knows what a crest hides', () => {
    const playerCam = (ground: ((p: { x: number; y: number }) => number) | null): Camera => {
      const cam = new Camera();
      cam.setViewport(390, 844);
      cam.view = 'player';
      cam.setGround(ground);
      cam.follow('aiming', ball(100, 300), -Math.PI / 2, 160, { x: 0, y: 0 });
      cam.snap();
      return cam;
    };
    // A ridge 12 yards high across the line, 60 to 100 yards ahead of the ball; level beyond.
    const ridge = playerCam((p) => {
      const d = 300 - p.y;
      return d > 60 && d < 100 ? 12 * Math.sin(((d - 60) / 40) * Math.PI) : 0;
    });
    const behind = { x: 100, y: 150 }; // level ground past the ridge
    const front = { x: 100, y: 260 }; // level ground short of it
    expect(ridge.crestRow(behind)).toBeLessThan(ridge.worldToScreen(behind).y - 5);
    expect(ridge.crestRow(front)).toBeGreaterThan(ridge.worldToScreen(front).y);
    // Flat ground and the top view hide nothing.
    const flat = playerCam(null);
    expect(flat.crestRow(behind)).toBe(NO_CREST);
    const level = playerCam(() => 3);
    expect(level.crestRow(behind)).toBeGreaterThan(level.worldToScreen(behind).y);
    const top = new Camera();
    top.setGround((p) => p.y);
    expect(top.crestRow(behind)).toBe(NO_CREST);
  });

  it('player view looks up a hill so the cup stays clear of the info strip', () => {
    const playerCam = (ground: ((p: { x: number; y: number }) => number) | null, cupY: number): Camera => {
      const cam = new Camera();
      cam.setViewport(390, 844);
      cam.view = 'player';
      cam.setGround(ground);
      cam.follow('aiming', ball(100, 300), -Math.PI / 2, 160, { x: 100, y: cupY });
      cam.snap();
      return cam;
    };
    const base = PLAYER_HORIZON_Y * 844;
    // Flat ground, a gentle climb and a downhill hole: the horizon stays where it is.
    expect(playerCam(null, 100).pose.hy).toBeCloseTo(base, 6);
    expect(playerCam((p) => (300 - p.y) / 100, 100).pose.hy).toBeCloseTo(base, 6);
    expect(playerCam((p) => (p.y - 300) / 10, 100).pose.hy).toBeCloseTo(base, 6);
    // A steep climb to a cup 200 yards up the line: the horizon moves down, the cup keeps to its limit.
    const steep = playerCam((p) => (300 - p.y) / 12, 100);
    expect(steep.pose.hy).toBeGreaterThan(base + 5);
    expect(steep.pose.hy).toBeLessThanOrEqual(base + PLAYER_LOOK_UP_MAX * 844 + 1e-6);
    const cupRow = steep.worldToScreen({ x: 100, y: 100 }).y;
    if (steep.pose.hy < base + PLAYER_LOOK_UP_MAX * 844 - 1e-6) expect(cupRow).toBeGreaterThan(PLAYER_CUP_TOP_Y * 844 - 3);
    // The ball keeps its row and the ground its size at the ball.
    const flat = playerCam(null, 100);
    expect(steep.worldToScreen({ x: 100, y: 300 }).y).toBeCloseTo(flat.worldToScreen({ x: 100, y: 300 }).y, 6);
    expect(steep.scaleAt({ x: 100, y: 300 })).toBeCloseTo(flat.scaleAt({ x: 100, y: 300 }), 6);
    // A cup beside the ball or behind it never moves the horizon.
    expect(playerCam((p) => (300 - p.y) / 12, 310).pose.hy).toBeCloseTo(base, 6);
  });

  it('player view bearings fan out across the screen around the aim', () => {
    const cam = new Camera();
    cam.setViewport(390, 844);
    cam.view = 'player';
    cam.follow('aiming', ball(100, 300), -Math.PI / 2, 160, { x: 0, y: 0 });
    cam.snap();
    expect(cam.bearingAt(195)).toBeCloseTo(-Math.PI / 2, 6);
    // Clockwise on screen: columns to the right look further clockwise (toward +x when aiming up).
    expect(cam.bearingAt(390)).toBeGreaterThan(cam.bearingAt(195));
    expect(cam.bearingAt(0)).toBeCloseTo(-Math.PI - cam.bearingAt(390), 6);
  });
});
