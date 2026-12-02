// Player-level view (DESIGN 8.2): the hole seen from behind the ball near eye height, in
// perspective. Canvas 2D has no perspective transform, so the baked ground is drawn in thin
// horizontal strips, each under the affine map that matches the perspective at its middle row.
// Trees stand up as billboards, drawn far to near with the pin and ball slotted in by distance.
import type { BallState, Hole, Vec2 } from '../core/types';
import type { BakedHole, BakedLayer } from './bake';
import { makeCanvas, SUN_X, SUN_Y } from './bake';
import type { Camera, CameraMode } from './camera';
import { drawHorizon } from './horizon';
import { hash2 } from './noise';
import * as P from './palette';
import {
  drawBall, drawBallShadow, drawCup, drawPin, drawSlopeMarks, type SceneData, type SlopeMarkRef,
} from './scene';
import * as T from './tuning';

type Ctx = CanvasRenderingContext2D;

const sm: number[] = [1, 0, 0, 1, 0, 0];
const tmp: Vec2 = { x: 0, y: 0 };
const corner: Vec2 = { x: 0, y: 0 };

// Strip edges of the current frame, far to near, reused frame to frame: the device row each sits
// on over flat ground and, per terrain column edge, how far the terrain moves it (device px,
// negative = up).
const EDGES = T.PLAYER_TERRAIN_COLS + 1;
let edgeRow = new Int32Array(320);
let edgeShift = new Float32Array(320 * EDGES);
const liftTmp = new Float32Array(EDGES);

function growEdges(): void {
  const rows = new Int32Array(edgeRow.length * 2);
  rows.set(edgeRow);
  edgeRow = rows;
  const shifts = new Float32Array(edgeShift.length * 2);
  shifts.set(edgeShift);
  edgeShift = shifts;
}

/** True when strip edge k runs straight (to within tol device px) from column edge a to column edge b. */
function straight(k: number, a: number, b: number, tol: number): boolean {
  const o = k * EDGES;
  const sa = edgeShift[o + a];
  const step = (edgeShift[o + b] - sa) / (b - a);
  for (let m = a + 1; m < b; m++) {
    if (Math.abs(edgeShift[o + m] - (sa + step * (m - a))) > tol) return false;
  }
  return true;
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

/** Sky and skyline, then the ground in perspective strips with its distance haze. Leaves the context in CSS px. */
export function drawPlayerGround(ctx: Ctx, cam: Camera, baked: BakedHole, dpr: number, skylineSeed = 0): void {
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
    drawHorizon(ctx, cam, skylineSeed);
  }
  // Ground past the hole bounds and past the far limit.
  ctx.fillStyle = P.BACKDROP;
  ctx.fillRect(0, Math.max(0, hy), w, h - Math.max(0, hy));

  // Distance haze reaches PLAYER_HAZE_FRAC of the way from the horizon to the ball (but never
  // nearer than PLAYER_HAZE_MIN_YD from the eye, so a hill close behind a chip is not fogged), and
  // holds to the same ground when the eye climbs with a shot in flight. It is painted on its own
  // layer: first by screen row for the ground past the far limit, then strip by strip below.
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const hazeFrom = Math.max(cam.pose.back / T.PLAYER_HAZE_FRAC, T.PLAYER_HAZE_MIN_YD); // yards from the eye where the haze starts
  const hazeEnd = hy + (cam.pose.zoom * cam.pose.back * cam.pose.eyeH) / hazeFrom;
  const hazeOn = hazeEnd > 0 && hazeEnd > hy;
  const hctx = hazeLayer(W, H);
  let hazeTop = H; // device rows of the haze layer painted this frame
  let hazeBot = 0;
  if (hazeOn) {
    const g0 = Math.round(hy * dpr);
    const g1 = Math.round(hazeEnd * dpr);
    const key = `${g0}:${g1}`;
    if (!hazeGrad || key !== hazeKey) {
      hazeGrad = hctx.createLinearGradient(0, g0, 0, g1);
      hazeGrad.addColorStop(0, P.HAZE);
      hazeGrad.addColorStop(1, P.HAZE_CLEAR);
      hazeKey = key;
    }
    hctx.fillStyle = hazeGrad;
    hctx.fillRect(0, g0, W, g1 - g0);
    // Below the far limit's row the strips take over. Where far ground that lies low leaves a gap
    // above them, the ground seen there is past the limit too: as hazy as the limit itself.
    const far = Math.round(cam.rowForDepth(T.PLAYER_FAR_YD) * dpr);
    if (far > g0 && far < g1) {
      hctx.clearRect(0, far, W, g1 - far);
      hctx.globalAlpha = 1 - (far - g0) / (g1 - g0);
      hctx.fillStyle = P.HAZE;
      hctx.fillRect(0, far, W, g1 - far);
      hctx.globalAlpha = 1;
    }
    hazeTop = g0;
    hazeBot = g1;
  }

  const [gLo, gHi] = layerDepths(cam, baked.green);
  const terrain = cam.terrainOn;
  // Strip edges far to near, on whole device rows so flat strips meet with no seam. Over terrain
  // the ground is followed a little below the screen too: near ground that rises comes into view.
  const yEnd = terrain ? h * (1 + T.PLAYER_GROUND_OVERSCAN) : h;
  let n = 0;
  let y = Math.max(0, cam.rowForDepth(T.PLAYER_FAR_YD));
  for (;;) {
    const d = Math.round(y * dpr);
    if (n === 0 || d > edgeRow[n - 1]) {
      if (n >= edgeRow.length) growEdges();
      edgeRow[n] = d;
      const fz = cam.depthForRow(d / dpr);
      const k = -cam.scaleAtDepth(fz) * dpr;
      cam.liftAcross(fz, liftTmp);
      for (let j = 0; j < EDGES; j++) edgeShift[n * EDGES + j] = liftTmp[j] * k;
      n++;
    }
    if (y >= yEnd) break;
    y = Math.min(yEnd, y + Math.max(T.PLAYER_STRIP_MIN_PX, T.PLAYER_STRIP_FRAC * (y - hy)));
  }
  // Each strip is the ground between two edges, drawn far to near so nearer ground covers what a
  // crest hides. Where the terrain bends across the view the strip is cut at the column edges and
  // each piece tilted and stretched to its four corners; straight runs stay one piece.
  const g = baked.ground;
  const cols = T.PLAYER_TERRAIN_COLS;
  const tol = T.PLAYER_TERRAIN_TOL_PX * dpr;
  for (let k = 0; k + 1 < n; k++) {
    const d0 = edgeRow[k];
    const d1 = edgeRow[k + 1];
    const ym = (d0 + d1) / (2 * dpr);
    cam.stripMatrix(ym, dpr, sm);
    // The sharp green bake, only on strips that can reach it.
    const green = cam.depthForRow(d0 / dpr) >= gLo && cam.depthForRow(d1 / dpr) <= gHi;
    const haze = hazeOn ? Math.min(1, Math.max(0, 1 - (ym - hy) / (hazeEnd - hy))) : 0;
    const o0 = k * EDGES;
    const o1 = o0 + EDGES;
    const last = terrain && k + 2 === n;
    let a = 0;
    while (a < cols) {
      let b = a + 1;
      while (b < cols && straight(k, a, b + 1, tol) && straight(k + 1, a, b + 1, tol)) b++;
      const xl = Math.round((a * W) / cols);
      const xr = Math.round((b * W) / cols);
      const tl = d0 + edgeShift[o0 + a];
      const tr = d0 + edgeShift[o0 + b];
      let bl = d1 + edgeShift[o1 + a];
      let br = d1 + edgeShift[o1 + b];
      a = b;
      if (last) {
        // Nothing nearer is drawn: run the last strip to the bottom of the screen.
        bl = Math.max(bl, H);
        br = Math.max(br, H);
      }
      const tall = (bl + br - tl - tr) / 2;
      // Ground that faces away from the eye (the far side of a crest) is not seen.
      if (tall <= 0.05 || Math.max(bl, br) <= 0 || Math.min(tl, tr) >= H) continue;
      // Whole device rows around the piece, for the plain fills under its clip.
      const top = Math.floor(Math.min(tl, tr));
      const bot = Math.ceil(Math.max(bl, br, top) + STRIP_PAD_PX);
      const flat = Math.abs(tl - tr) < 0.01 && Math.abs(bl - br) < 0.01 && Math.abs(tall - (d1 - d0)) < 0.01;
      // The piece's outline, device px: its four corners, run on a little under the nearer strip.
      let shift = 0;
      if (flat) {
        shift = Math.round(tl) - d0;
        quad[0] = quad[3] = d0 + shift;
        quad[1] = quad[2] = d1 + shift + STRIP_PAD_PX;
      } else {
        quad[0] = tl;
        quad[3] = tr;
        quad[2] = Math.max(br, tr) + STRIP_PAD_PX;
        quad[1] = Math.max(bl, tl) + STRIP_PAD_PX;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save();
      traceQuad(ctx, xl, xr);
      ctx.clip();
      fillOutside(ctx, cam, g, xl, xr, d0, d1, top, bot, dpr);
      if (flat) {
        ctx.setTransform(sm[0], sm[1], sm[2], sm[3], sm[4], sm[5] + shift);
      } else {
        // Flat-ground rows d0..d1 stretch to the piece's height and lean with its tilt across.
        const vs = tall / (d1 - d0);
        const lean = (tr - tl + br - bl) / (2 * (xr - xl));
        const off = (tl + tr) / 2 - vs * d0 - (lean * (xl + xr)) / 2;
        ctx.setTransform(sm[0], vs * sm[1] + lean * sm[0], sm[2], vs * sm[3] + lean * sm[2], sm[4], vs * sm[5] + lean * sm[4] + off);
      }
      drawLayer(ctx, g);
      if (green) drawLayer(ctx, baked.green);
      ctx.restore();
      // Distance haze by how far the ground is, not by its screen row, so a far hill that stands
      // above the horizon is as hazy as the ground at its foot. Nearer ground takes the haze of
      // what it covers away with it.
      if (haze > 0 || top < hazeBot) {
        hctx.globalCompositeOperation = 'destination-out';
        hctx.globalAlpha = 1;
        hctx.fillStyle = HAZE_ERASE;
        traceQuad(hctx, xl, xr);
        hctx.fill();
        if (haze > 0) {
          hctx.globalCompositeOperation = 'lighter';
          hctx.globalAlpha = haze;
          hctx.fillStyle = P.HAZE;
          hctx.fill();
          hazeTop = Math.min(hazeTop, top);
          hazeBot = Math.max(hazeBot, bot);
        }
      }
    }
  }
  if (hazeBot > hazeTop) {
    const y0 = Math.max(0, hazeTop);
    const y1 = Math.min(H, hazeBot);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (y1 > y0) ctx.drawImage(hazeCanvas!, 0, y0, W, y1 - y0, 0, y0, W, y1 - y0);
  }
  hazeUsed = Math.min(H, Math.max(0, hazeBot));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// The strips' haze is painted on its own layer and laid over the ground in one go: painted
// straight onto the ground, every strip's soft top edge would show as a thin dark line.
// Its gradient is rebuilt when the layer is, or when the rows it spans move.
let hazeCanvas: HTMLCanvasElement | null = null;
let hazeCtx: Ctx | null = null;
let hazeUsed = 0; // device rows from the top painted last frame

function hazeLayer(w: number, h: number): Ctx {
  if (!hazeCanvas || !hazeCtx || hazeCanvas.width !== w || hazeCanvas.height !== h) {
    hazeCanvas = makeCanvas(w, h, hazeCanvas ?? undefined);
    hazeCtx = hazeCanvas.getContext('2d')!;
    hazeGrad = null;
    hazeUsed = h;
  }
  hazeCtx.globalCompositeOperation = 'source-over';
  hazeCtx.globalAlpha = 1;
  hazeCtx.clearRect(0, 0, w, hazeUsed);
  return hazeCtx;
}

const HAZE_ERASE = '#000'; // any opaque colour: wipes the haze layer where a nearer strip piece covers it
const quad = [0, 0, 0, 0]; // device rows of a strip piece's corners: top left, bottom left, bottom right, top right

/** Path of the current strip piece (quad) between device columns xl and xr. */
function traceQuad(ctx: Ctx, xl: number, xr: number): void {
  ctx.beginPath();
  ctx.moveTo(xl, quad[0]);
  ctx.lineTo(xl, quad[1]);
  ctx.lineTo(xr, quad[2]);
  ctx.lineTo(xr, quad[3]);
  ctx.closePath();
}

const STRIP_PAD_PX = T.PLAYER_STRIP_PAD_PX;

/**
 * Ground past the hole bounds is not in the bake: where a strip piece (device px xl..xr, flat rows
 * d0..d1) may reach it, paint it (device px rows top..bot, inside the caller's clip) in the backdrop
 * colour first, so the ground carries on to the sides and rises and falls with the rest.
 */
function fillOutside(
  ctx: Ctx, cam: Camera, g: BakedLayer, xl: number, xr: number, d0: number, d1: number, top: number, bot: number, dpr: number,
): void {
  let inside = true;
  for (let i = 0; i < 4 && inside; i++) {
    corner.x = (i & 1 ? xr : xl) / dpr;
    corner.y = (i & 2 ? d1 + STRIP_PAD_PX : d0) / dpr;
    const p = cam.screenToWorld(corner, tmp);
    inside = p.x > g.x && p.y > g.y && p.x < g.x + g.w && p.y < g.y + g.h;
  }
  if (inside) return;
  ctx.fillStyle = P.BACKDROP;
  ctx.fillRect(xl, top, xr - xl, bot - top);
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
    const topH = t.height * s;
    // A tree behind a crest shows only above it.
    const crest = cam.crestRow(t.pos);
    if (crest <= by - topH) continue;
    const cut = crest < by - 1;
    if (cut) clipAbove(ctx, cam, crest);
    ctx.globalAlpha = a;
    drawTree(ctx, i, bx, by, r, Math.min(t.base ?? 0, t.height) * s, topH, sunSide);
    if (cut) ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function oval(ctx: Ctx, fill: string, x: number, y: number, rx: number, ry: number): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * One standing tree, foot at (x, y) on screen: a trunk with two limbs up into a canopy that
 * fills the egg the ball meets (sim/step.ts), r px wide each side, from baseH px above the foot
 * to topH. The air under the canopy stays open, so the way under the branches can be seen. Each
 * tree (index i) keeps its own limbs and lobes from frame to frame.
 */
function drawTree(ctx: Ctx, i: number, x: number, y: number, r: number, baseH: number, topH: number, sunSide: number): void {
  const hz = (topH - baseH) / 2; // canopy half height
  const cy = y - baseH - hz; // canopy centre
  const tw = Math.max(1, r * T.PLAYER_TRUNK_FRAC);
  const detail = r >= T.PLAYER_TREE_DETAIL_PX;
  const rnd = (k: number): number => hash2(T.PLAYER_TREE_SHAPE_SEED, i, k);
  // Trunk: flared at the foot, tapering up into the leaves.
  ctx.fillStyle = P.TRUNK;
  ctx.beginPath();
  ctx.moveTo(x - tw * 0.6, y);
  ctx.lineTo(x - tw * 0.4, cy);
  ctx.lineTo(x + tw * 0.4, cy);
  ctx.lineTo(x + tw * 0.6, y);
  ctx.fill();
  if (detail && baseH > tw) {
    // A limb each side, forking off under the canopy and up into it.
    ctx.strokeStyle = P.TRUNK;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, tw * 0.4);
    ctx.beginPath();
    for (let k = 0; k < 2; k++) {
      ctx.moveTo(x, y - baseH * (0.5 + 0.35 * rnd(k)));
      ctx.lineTo(x + (k === 0 ? -1 : 1) * r * (0.3 + 0.25 * rnd(k + 2)), cy + hz * 0.35);
    }
    ctx.stroke();
  }
  // Canopy: the shaded underside, the body over it, lobes that break the outline, then the light.
  oval(ctx, P.CANOPY_UNDER, x, cy, r, hz);
  oval(ctx, P.CANOPY_DARK, x, cy - hz * 0.1, r * 0.97, hz * 0.9);
  if (detail) {
    const lobe = T.PLAYER_TREE_LOBE;
    oval(ctx, P.CANOPY_DARK, x - r * (1.05 - lobe), cy + hz * (0.2 - 0.45 * rnd(4)), r * lobe, hz * 0.5);
    oval(ctx, P.CANOPY_DARK, x + r * (1.05 - lobe), cy + hz * (0.2 - 0.45 * rnd(5)), r * lobe, hz * 0.5);
    oval(ctx, P.CANOPY_DARK, x + r * 0.5 * (rnd(6) - 0.5), cy - hz * (1.05 - lobe), r * 0.55, hz * lobe);
    oval(ctx, P.CANOPY_LIGHT, x - sunSide * r * 0.4, cy - hz * 0.05, r * 0.38, hz * 0.34);
  }
  oval(ctx, P.CANOPY_LIGHT, x + sunSide * r * 0.22, cy - hz * 0.28, r * 0.68, hz * 0.62);
  oval(ctx, P.CANOPY_HILITE, x + sunSide * r * 0.35, cy - hz * 0.45, r * 0.36, hz * 0.32);
  oval(ctx, P.CANOPY_SHADE, x - sunSide * r * 0.1, cy + hz * 0.5, r * 0.8, hz * 0.42);
}

/** Clip to the screen above row y (CSS px): what a crest at that row leaves in view. Pair with ctx.restore(). */
function clipAbove(ctx: Ctx, cam: Camera, y: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, cam.w, Math.max(0, y));
  ctx.clip();
}

/** The cup, hidden where a crest stands in front of it (it lies on the ground beyond). */
function drawCupBehind(ctx: Ctx, cam: Camera, hole: Hole, view: PlayerSceneView, putting: boolean): void {
  const crest = cam.crestRow(hole.cup);
  const cut = crest < cam.worldToScreen(hole.cup, tmp).y - 1;
  if (cut) clipAbove(ctx, cam, crest);
  drawCup(ctx, cam, hole, view.ball, putting, view.time);
  if (cut) ctx.restore();
}

/**
 * The pin. Behind a crest only the part standing above it is solid; the rest shows through the
 * hill faintly, so the target is never lost.
 */
function drawPinBehind(ctx: Ctx, cam: Camera, hole: Hole, time: number): void {
  const crest = cam.crestRow(hole.cup);
  if (crest >= cam.worldToScreen(hole.cup, tmp).y - 1) {
    drawPin(ctx, cam, hole, time);
    return;
  }
  drawPin(ctx, cam, hole, time, T.PLAYER_HIDDEN_PIN_ALPHA);
  clipAbove(ctx, cam, crest);
  drawPin(ctx, cam, hole, time);
  ctx.restore();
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
  drawPlayerGround(ctx, cam, baked, dpr, hole.courseSeed);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const putting = view.mode === 'putting';
  if (putting) drawSlopeMarks(ctx, scene, view.time, cam.scaleAt(hole.cup), markRef, cam);
  drawCupBehind(ctx, cam, hole, view, putting);
  drawBallShadow(ctx, cam, view.ball);
  sortTrees(cam, hole);
  const bd = cam.depthAt(view.ball.pos);
  const cd = cam.depthAt(hole.cup);
  if (cd >= bd) {
    drawTreesBeyond(ctx, cam, hole, cd);
    drawPinBehind(ctx, cam, hole, view.time);
    drawTreesBeyond(ctx, cam, hole, bd);
    drawBall(ctx, cam, view.ball);
  } else {
    drawTreesBeyond(ctx, cam, hole, bd);
    drawBall(ctx, cam, view.ball);
    drawTreesBeyond(ctx, cam, hole, cd);
    drawPinBehind(ctx, cam, hole, view.time);
  }
  drawTreesBeyond(ctx, cam, hole, -Infinity);
}
