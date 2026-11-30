// Player-level view (DESIGN 8.2): the hole seen from behind the ball near eye height, in
// perspective. Canvas 2D has no perspective transform, so the baked ground is drawn in thin
// horizontal strips, each under the affine map that matches the perspective at its middle row.
// Trees stand up as billboards, drawn far to near with the pin and ball slotted in by distance.
import type { BallState, Hole, Vec2 } from '../core/types';
import type { BakedHole, BakedLayer } from './bake';
import { SUN_X, SUN_Y } from './bake';
import type { Camera, CameraMode } from './camera';
import * as P from './palette';
import {
  drawBall, drawBallShadow, drawCup, drawPin, drawSlopeMarks, type SceneData, type SlopeMarkRef,
} from './scene';
import * as T from './tuning';

type Ctx = CanvasRenderingContext2D;

const sm: number[] = [1, 0, 0, 1, 0, 0];
const tmp: Vec2 = { x: 0, y: 0 };
const corner: Vec2 = { x: 0, y: 0 };

// Ground strips of the current frame (device rows and terrain shift), reused frame to frame.
let stripTop = new Int32Array(256);
let stripBot = new Int32Array(256);
let stripShift = new Int32Array(256);

function growStrips(): void {
  const grow = (a: Int32Array<ArrayBuffer>): Int32Array<ArrayBuffer> => {
    const b = new Int32Array(a.length * 2);
    b.set(a);
    return b;
  };
  stripTop = grow(stripTop);
  stripBot = grow(stripBot);
  stripShift = grow(stripShift);
}

// Gradients are rebuilt only when the rows they span move.
let skyGrad: CanvasGradient | null = null;
let skyKey = '';
let hazeGrad: CanvasGradient | null = null;
let hazeKey = '';

/** Nearest and furthest distance along the view of a baked layer's corners. */
function layerDepths(cam: Camera, l: BakedLayer): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 4; i++) {
    corner.x = l.x + (i & 1 ? l.w : 0);
    corner.y = l.y + (i & 2 ? l.h : 0);
    const d = cam.depthAt(corner);
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

function drawLayer(ctx: Ctx, l: BakedLayer): void {
  ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h);
}

/** Sky, then the ground in perspective strips, then the distance haze. Leaves the context in CSS px. */
export function drawPlayerGround(ctx: Ctx, cam: Camera, baked: BakedHole, dpr: number): void {
  const w = cam.w;
  const h = cam.h;
  const hy = cam.horizonY;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (hy > 0) {
    const key = `${Math.round(hy)}`;
    if (!skyGrad || key !== skyKey) {
      skyGrad = ctx.createLinearGradient(0, 0, 0, hy);
      skyGrad.addColorStop(0, P.SKY_TOP);
      skyGrad.addColorStop(1, P.SKY_HORIZON);
      skyKey = key;
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, hy);
  }
  // Ground past the hole bounds and past the far limit.
  ctx.fillStyle = P.BACKDROP;
  ctx.fillRect(0, Math.max(0, hy), w, h - Math.max(0, hy));

  const [gLo, gHi] = layerDepths(cam, baked.green);
  const W = ctx.canvas.width;
  // Strips far to near: device rows d0..d1 of flat ground, and how far terrain moves them (device
  // px, negative = up). Nearer strips draw over farther ones, so a crest hides the ground beyond.
  let n = 0;
  let y = Math.max(0, cam.rowForDepth(T.PLAYER_FAR_YD));
  while (y < h) {
    const y1 = Math.min(h, y + Math.max(T.PLAYER_STRIP_MIN_PX, T.PLAYER_STRIP_FRAC * (y - hy)));
    // Whole device rows, so neighbouring strips meet with no seam.
    const d0 = Math.round(y * dpr);
    const d1 = Math.round(y1 * dpr);
    if (d1 > d0) {
      if (n >= stripTop.length) growStrips();
      const fz = cam.depthForRow((d0 + d1) / (2 * dpr));
      stripTop[n] = d0;
      stripBot[n] = d1;
      stripShift[n] = Math.round(-cam.liftAt(fz) * cam.scaleAtDepth(fz) * dpr);
      n++;
    }
    y = y1;
  }
  for (let k = 0; k < n; k++) {
    const d0 = stripTop[k];
    const d1 = stripBot[k];
    const shift = stripShift[k];
    // Where the ground climbs toward the view, stretch this strip down to meet the nearer one.
    const below = k + 1 < n ? Math.max(shift, stripShift[k + 1]) : shift;
    const top = d0 + shift;
    const bot = d1 + below;
    if (bot <= 0 || top >= ctx.canvas.height) continue;
    const ym = (d0 + d1) / (2 * dpr);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, W, bot - top);
    ctx.clip();
    cam.stripMatrix(ym, dpr, sm);
    ctx.setTransform(sm[0], sm[1], sm[2], sm[3], sm[4], sm[5] + shift);
    drawLayer(ctx, baked.ground);
    // The sharp green bake, only on strips that can reach it.
    if (cam.depthForRow(d0 / dpr) >= gLo && cam.depthForRow(d1 / dpr) <= gHi) drawLayer(ctx, baked.green);
    ctx.restore();
  }

  // Distance haze: softens the far ground into the sky and hides the thinnest strips.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const hazeEnd = hy + T.PLAYER_HAZE_FRAC * (cam.pose.ay - hy);
  if (hazeEnd > 0 && hazeEnd > hy) {
    const key = `${Math.round(hy)}:${Math.round(hazeEnd)}`;
    if (!hazeGrad || key !== hazeKey) {
      hazeGrad = ctx.createLinearGradient(0, hy, 0, hazeEnd);
      hazeGrad.addColorStop(0, P.HAZE);
      hazeGrad.addColorStop(1, P.HAZE_CLEAR);
      hazeKey = key;
    }
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, hy, w, hazeEnd - hy);
  }
}

// ---- Trees ----

let order = new Int32Array(0); // tree indices to draw, far to near
let depth = new Float64Array(0); // distance along the view per tree index
let nOrder = 0;
let cursor = 0;

/** Pick the trees in view and sort them far to near. Call once a frame before drawTreesBeyond. */
function sortTrees(cam: Camera, hole: Hole): void {
  const n = hole.trees.length;
  if (order.length < n) {
    order = new Int32Array(n);
    depth = new Float64Array(n);
  }
  nOrder = 0;
  cursor = 0;
  for (let i = 0; i < n; i++) {
    const t = hole.trees[i];
    const d = cam.depthAt(t.pos);
    depth[i] = d;
    if (d < T.PLAYER_NEAR_YD + t.radius || d > T.PLAYER_FAR_YD) continue;
    const s = cam.worldToScreen(t.pos, tmp);
    const r = t.radius * cam.scaleAt(t.pos);
    if (s.x + r < 0 || s.x - r > cam.w) continue;
    order[nOrder++] = i;
  }
  // Insertion sort, far first: a few hundred trees at most, mostly in order frame to frame.
  for (let i = 1; i < nOrder; i++) {
    const v = order[i];
    let j = i - 1;
    while (j >= 0 && depth[order[j]] < depth[v]) {
      order[j + 1] = order[j];
      j--;
    }
    order[j + 1] = v;
  }
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Draw the sorted trees further away than minDepth that are not drawn yet. */
function drawTreesBeyond(ctx: Ctx, cam: Camera, hole: Hole, minDepth: number): void {
  // Lit side of the canopy, across the screen: light comes from opposite the shadow direction.
  const rot = cam.pose.rot;
  const sunSide = -Math.sign(SUN_X * Math.cos(rot) - SUN_Y * Math.sin(rot)) || -1;
  const ballBack = cam.pose.back;
  const fadeFrom = T.PLAYER_FAR_YD * T.PLAYER_TREE_FADE_FROM;
  while (cursor < nOrder && depth[order[cursor]] > minDepth) {
    const i = order[cursor++];
    const t = hole.trees[i];
    const d = depth[i];
    const s = cam.scaleAt(t.pos);
    const r = t.radius * s;
    if (r < 0.4) continue;
    const near = d < ballBack ? T.PLAYER_NEAR_TREE_ALPHA : 1;
    const a = near * (1 - smoothstep(fadeFrom, T.PLAYER_FAR_YD, d));
    if (a <= 0.01) continue;
    const base = cam.worldToScreen(t.pos, tmp);
    const bx = base.x;
    const by = base.y;
    const midH = Math.max(t.radius, t.height - t.radius); // canopy centre height, yards
    const cy = by - midH * s;
    ctx.globalAlpha = a;
    // Trunk from the ground into the canopy.
    const tw = Math.max(1, r * T.PLAYER_TRUNK_FRAC);
    ctx.fillStyle = P.TRUNK;
    ctx.fillRect(bx - tw / 2, cy, tw, by - cy);
    // Canopy: dark body, sunlit upper blob on the light side, soft shade underneath.
    ctx.fillStyle = P.CANOPY_DARK;
    ctx.beginPath();
    ctx.ellipse(bx, cy, r, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.CANOPY_LIGHT;
    ctx.beginPath();
    ctx.ellipse(bx + sunSide * r * 0.22, cy - r * 0.25, r * 0.68, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.CANOPY_HILITE;
    ctx.beginPath();
    ctx.ellipse(bx + sunSide * r * 0.35, cy - r * 0.42, r * 0.36, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.CANOPY_SHADE;
    ctx.beginPath();
    ctx.ellipse(bx - sunSide * r * 0.1, cy + r * 0.45, r * 0.8, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export interface PlayerSceneView {
  ball: BallState;
  mode: CameraMode;
  time: number;
}

/**
 * The whole player-view world: ground, slope marks while putting, cup and ball shadow on the
 * ground, then trees, pin and ball far to near. Leaves the context in CSS px (scaled by dpr).
 */
export function drawPlayerScene(
  ctx: Ctx, cam: Camera, hole: Hole, baked: BakedHole, scene: SceneData, view: PlayerSceneView, dpr: number, markRef: SlopeMarkRef,
): void {
  drawPlayerGround(ctx, cam, baked, dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const putting = view.mode === 'putting';
  if (putting) drawSlopeMarks(ctx, scene, view.time, cam.scaleAt(hole.cup), markRef, cam);
  drawCup(ctx, cam, hole, view.ball, putting, view.time);
  drawBallShadow(ctx, cam, view.ball);
  sortTrees(cam, hole);
  const bd = cam.depthAt(view.ball.pos);
  const cd = cam.depthAt(hole.cup);
  if (cd >= bd) {
    drawTreesBeyond(ctx, cam, hole, cd);
    drawPin(ctx, cam, hole, view.time);
    drawTreesBeyond(ctx, cam, hole, bd);
    drawBall(ctx, cam, view.ball);
  } else {
    drawTreesBeyond(ctx, cam, hole, bd);
    drawBall(ctx, cam, view.ball);
    drawTreesBeyond(ctx, cam, hole, cd);
    drawPin(ctx, cam, hole, view.time);
  }
  drawTreesBeyond(ctx, cam, hole, -Infinity);
}
