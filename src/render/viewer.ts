// Temporary look viewer (replaced by the real game later). ?seed=N&hole=H (1-based).
// Optional &mode=aiming|flight|putting|overview. Tap cycles camera modes; swipe sideways changes hole.
import { createRng } from '../core/rng';
import { Surface, type BallState, type Hole } from '../core/types';
import { generateHole } from '../gen';
import { CLUBS, launchBall, stepBall } from '../sim';
import { createRenderer, type CameraMode } from './index';

const MODES: CameraMode[] = ['aiming', 'flight', 'putting', 'overview'];
const SWIPE_PX = 50; // horizontal travel that counts as a swipe

export function startViewer(canvas: HTMLCanvasElement): void {
  const q = new URLSearchParams(location.search);
  const seed = Number(q.get('seed') ?? 1) | 0;
  let index = Math.max(0, (Number(q.get('hole') ?? 1) | 0) - 1);
  const r = createRenderer(canvas);
  let hole: Hole;
  let mode = Math.max(0, MODES.indexOf(q.get('mode') as CameraMode));
  let ball: BallState;
  let aim = 0;
  let club = CLUBS[0];

  const rest = (x: number, y: number): BallState =>
    ({ pos: { x, y }, z: 0, vel: { x: 0, y: 0 }, vz: 0, spin: 0, phase: 'rest' });

  function setup(): void {
    const m = MODES[mode];
    const next = hole.centerline[1] ?? hole.cup;
    if (m === 'putting') {
      const dx = hole.tee.x - hole.cup.x;
      const dy = hole.tee.y - hole.cup.y;
      const d = Math.hypot(dx, dy) || 1;
      ball = rest(hole.cup.x + (dx / d) * 7, hole.cup.y + (dy / d) * 7);
      aim = Math.atan2(hole.cup.y - ball.pos.y, hole.cup.x - ball.pos.x);
      club = CLUBS[CLUBS.length - 1];
      return;
    }
    ball = rest(hole.tee.x, hole.tee.y);
    aim = Math.atan2(next.y - hole.tee.y, next.x - hole.tee.x);
    const want = Math.hypot(next.x - hole.tee.x, next.y - hole.tee.y);
    club = CLUBS.find((c) => !c.isPutter && c.carryYd <= want) ?? CLUBS[CLUBS.length - 2];
    if (m === 'flight') {
      ball = launchBall(hole.tee, aim, club, { power: 1, tempo: 1, shape: 0 }, Surface.Tee, createRng(seed + index));
    }
  }

  function load(): void {
    hole = generateHole(seed, index);
    r.setHole(hole);
    q.set('seed', String(seed));
    q.set('hole', String(index + 1));
    history.replaceState(null, '', `?${q}`);
    setup();
  }

  let downX = 0, downY = 0;
  canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    const dx = e.clientX - downX;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - downY)) {
      index = Math.max(0, index + (dx < 0 ? 1 : -1));
      load();
    } else {
      mode = (mode + 1) % MODES.length;
      setup();
    }
  });

  load();
  let last = performance.now() / 1000;
  const frame = (ms: number): void => {
    const t = ms / 1000;
    const dt = Math.min(0.05, t - last);
    last = t;
    if (MODES[mode] === 'flight') {
      for (let s = 0; s < 6; s++) stepBall(ball, hole, dt / 6);
      if (ball.phase === 'rest' || ball.phase === 'holed') setup();
    }
    r.draw({ ball, aimRad: aim, clubYd: club.isPutter ? 10 : club.carryYd, mode: MODES[mode], time: t });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
