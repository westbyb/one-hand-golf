// Tree canopies in the top view (DESIGN 8.1): the two baked canopy layers drawn over the ground,
// each a touch larger about the middle of the screen. Tall things seen from straight above lean
// away from the point under the camera, so the crowns slide out over the bodies and the trees
// stand up; near the ball (the middle of the screen while aiming) they stay true.
import type { BakedHole } from './bake';
import type { Camera } from './camera';
import * as P from './palette';

type Ctx = CanvasRenderingContext2D;

/**
 * How far the crowns lean, as a fraction of their distance from the middle of the screen: a tree
 * TREE_LEAN_YD tall under a camera TREE_LEAN_ALTITUDE screen heights up, capped for close views.
 */
export function canopyLean(zoom: number, viewH: number): number {
  const altitude = (P.TREE_LEAN_ALTITUDE * viewH) / Math.max(zoom, 1e-6); // yards
  if (altitude <= P.TREE_LEAN_YD) return P.TREE_LEAN_MAX;
  return Math.min(P.TREE_LEAN_MAX, P.TREE_LEAN_YD / (altitude - P.TREE_LEAN_YD));
}

/** Draw both canopy layers under the top view's world transform m (from Camera.matrix at dpr). */
export function drawCanopies(ctx: Ctx, cam: Camera, baked: BakedHole, m: readonly number[], dpr: number): void {
  const lean = canopyLean(cam.pose.zoom, cam.h);
  const cx = (cam.w / 2) * dpr;
  const cy = (cam.h / 2) * dpr;
  for (let i = 0; i < 2; i++) {
    const l = i === 0 ? baked.canopy : baked.canopyTop;
    const k = 1 + lean * (i === 0 ? P.TREE_LEAN_BODY : 1);
    ctx.setTransform(m[0] * k, m[1] * k, m[2] * k, m[3] * k, cx + (m[4] - cx) * k, cy + (m[5] - cy) * k);
    ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h);
  }
}
