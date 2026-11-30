// Renderer API for the game: createRenderer(canvas), setHole(hole), draw(view).
import type { BallState, Hole, Vec2 } from '../core/types';
import { terrainHeight } from '../gen/terrain';
import { bakeHole, type BakedHole, type BakedLayer } from './bake';
import { Camera, type CameraMode } from './camera';
import * as P from './palette';
import {
  buildSceneData, drawAim, drawBall, drawBallShadow, drawCup, drawPin, drawSlopeMarks,
  drawWaterHighlights, makeWaterPattern, type SceneData,
  drawPuttPath, type PuttPathView, type SlopeMarkRef,
} from './scene';
import { drawPlayerScene } from './player';
import { GREEN_BAKE_MIN_ZOOM, HOLE_FADE_S, MAX_DPR, VIEW_SWITCH_FADE_S } from './tuning';

export { Camera, fitZoom, puttZoom, rotationForAim } from './camera';
export type { CameraMode, CameraPose, CameraView } from './camera';

export interface RenderView {
  ball: BallState;
  aimRad: number; // radians, 0 = +x, clockwise on screen
  clubYd: number; // yards, current club's full distance (sets aiming zoom and the aim line)
  mode: CameraMode;
  time: number; // seconds, monotonic (drives easing, water, flag, slope marks)
  showAim?: boolean; // default: true when aiming or putting
  snap?: boolean; // jump the camera instead of easing this frame
  focus?: BallState; // camera follows this instead of the ball (hole intro fly-over)
  puttPath?: PuttPathView; // putting: the predicted roll, drawn instead of the straight aim line
}
export type { PuttPathView } from './scene';

export interface Renderer {
  setHole(hole: Hole): void;
  draw(view: RenderView): void;
  readonly camera: Camera;
}

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!;
  const camera = new Camera();
  const pattern = makeWaterPattern(ctx);
  const m: number[] = [1, 0, 0, 1, 0, 0];
  let hole: Hole | null = null;
  let baked: BakedHole | undefined;
  let scene: SceneData | null = null;
  let needSnap = true;
  let softSnap = false;
  let fadeLeft = 0; // seconds of new-hole (or view switch) fade-in still to go
  let lastPersp = false; // the camera was in the player view last frame
  let lastTime = NaN;
  const markRef: SlopeMarkRef = { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, zoom: 0 };
  let cssW = 0, cssH = 0, dpr = 1;

  function fitCanvas(): void {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const d = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (w === cssW && h === cssH && d === dpr) return;
    cssW = w;
    cssH = h;
    dpr = d;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    camera.setViewport(w, h);
  }

  function setHole(h: Hole): void {
    hole = h;
    baked = bakeHole(h, baked);
    scene = buildSceneData(h);
    const pts: Vec2[] = [...h.centerline, ...h.shapes.tee, ...h.shapes.green, h.tee, h.cup];
    for (const f of h.shapes.fairway) pts.push(...f);
    for (const b of h.shapes.bunkers) pts.push(...b);
    for (const w of h.shapes.water) pts.push(...w);
    camera.setOverview(pts, Math.atan2(h.cup.y - h.tee.y, h.cup.x - h.tee.x));
    camera.setGreen(h.shapes.green);
    const terrain = h.terrain;
    camera.setGround(terrain ? (p) => terrainHeight(terrain, p) : null);
    camera.clearHold();
    softSnap = !needSnap; // a later hole fades in and eases its zoom; the first one just appears
    needSnap = true;
  }

  function layer(l: BakedLayer): void {
    ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h);
  }

  function draw(view: RenderView): void {
    fitCanvas();
    const dt = Number.isFinite(lastTime) ? Math.min(0.1, Math.max(0, view.time - lastTime)) : 0;
    lastTime = view.time;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = P.BACKDROP;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!hole || !baked || !scene) return;

    camera.follow(view.mode, view.focus ?? view.ball, view.aimRad, view.clubYd, hole.cup);
    if (needSnap || view.snap) {
      const soft = softSnap && !view.snap;
      camera.snap(soft);
      if (soft) fadeLeft = HOLE_FADE_S;
      needSnap = false;
      softSnap = false;
    } else {
      camera.update(dt);
    }
    if (camera.perspective !== lastPersp) {
      // Top and player views switched: a short dip through the backdrop instead of a hard cut.
      if (Number.isFinite(dt) && dt > 0) fadeLeft = Math.max(fadeLeft, VIEW_SWITCH_FADE_S);
      lastPersp = camera.perspective;
    }

    if (view.ball.phase !== 'roll' && view.ball.phase !== 'flight') {
      // Marks thin and clear for the putt at hand, and hold still while it rolls.
      // The green view reads the whole green: no clear lane from a ball that may be far off.
      const from = view.mode === 'green' ? hole.cup : view.ball.pos;
      markRef.from.x = from.x;
      markRef.from.y = from.y;
      markRef.zoom = camera.scaleAt(hole.cup);
    }
    markRef.to = hole.cup;
    ctx.imageSmoothingEnabled = true;

    if (camera.perspective) {
      drawPlayerScene(ctx, camera, hole, baked, scene, view, dpr, markRef);
    } else {
      // World layers (yards).
      camera.matrix(dpr, m);
      ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      layer(baked.ground);
      if (camera.pose.zoom >= GREEN_BAKE_MIN_ZOOM) layer(baked.green);
      drawWaterHighlights(ctx, scene, pattern, view.time);
      if (view.mode === 'putting' || view.mode === 'green') drawSlopeMarks(ctx, scene, view.time, camera.pose.zoom, markRef);

      // Screen layers (CSS px).
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const high = view.ball.z > P.BALL_HIGH_YD;
      drawCup(ctx, camera, hole, view.ball, view.mode === 'putting', view.time);
      drawBallShadow(ctx, camera, view.ball);
      if (!high) drawBall(ctx, camera, view.ball);
      ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
      layer(baked.canopy);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPin(ctx, camera, hole, view.time);
      if (high) drawBall(ctx, camera, view.ball);
    }
    const showAim = view.showAim ?? (view.mode === 'aiming' || view.mode === 'putting');
    if (showAim && view.ball.phase !== 'holed') {
      if (view.mode === 'putting' && view.puttPath) drawPuttPath(ctx, camera, view.puttPath);
      else drawAim(ctx, camera, view.ball, view.aimRad, view.clubYd);
    }
    if (fadeLeft > 0) {
      // New hole fading in from the backdrop.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.min(1, fadeLeft / HOLE_FADE_S);
      ctx.fillStyle = P.BACKDROP;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
      fadeLeft = Math.max(0, fadeLeft - dt);
    }
  }

  return { setHole, draw, camera };
}
