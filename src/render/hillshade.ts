// Hill shading for the course terrain (DESIGN 8.1), seen from above. Slopes facing the sun
// lighten and slopes facing away darken; the hole's broad shape (its climb, valley, crest or step)
// is shaded more steeply than the small mounds riding on it, so the big form reads first; ground in
// the lee of a bank or mound lies in a soft cast shadow; and high ground is a touch lighter than
// low ground. One RGBA pixel per terrain sample, upscaled with smoothing into the ground bake, so
// the shading is as soft as the ground itself.
import type { HoleTerrain } from '../core/types';
import * as P from './palette';

/** Box blur of a height grid (radius in cells, edges clamped), run passes times; two are close to a soft bell. */
export function blurHeights(src: Float32Array, cols: number, rows: number, radius: number, passes: number): Float32Array {
  const a = Float32Array.from(src);
  if (radius < 1) return a;
  const b = new Float32Array(src.length);
  const n = 2 * radius + 1;
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < rows; j++) {
      const o = j * cols;
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += a[o + Math.min(cols - 1, Math.max(0, k))];
      for (let i = 0; i < cols; i++) {
        b[o + i] = sum / n;
        sum += a[o + Math.min(cols - 1, i + radius + 1)] - a[o + Math.max(0, i - radius)];
      }
    }
    for (let i = 0; i < cols; i++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += b[Math.min(rows - 1, Math.max(0, k)) * cols + i];
      for (let j = 0; j < rows; j++) {
        a[j * cols + i] = sum / n;
        sum += b[Math.min(rows - 1, j + radius + 1) * cols + i] - b[Math.max(0, j - radius) * cols + i];
      }
    }
  }
  return a;
}

/** Height at fractional sample (x, y), bilinear, edges clamped. */
function heightAt(data: Float32Array, cols: number, rows: number, x: number, y: number): number {
  const cx = Math.min(cols - 1, Math.max(0, x));
  const cy = Math.min(rows - 1, Math.max(0, y));
  const i = Math.min(cols - 2, Math.floor(cx));
  const j = Math.min(rows - 2, Math.floor(cy));
  const u = cx - i;
  const v = cy - j;
  const k = j * cols + i;
  return (data[k] * (1 - u) + data[k + 1] * u) * (1 - v) + (data[k + cols] * (1 - u) + data[k + cols + 1] * u) * v;
}

/**
 * How deep each sample lies in the cast shadow of higher ground toward the sun, 0 (in the light)
 * to 1. The ground is marched toward the light; a sample is shaded by how far the highest ground on
 * the way stands above the sun's ray, softened over HILLSHADE_CAST_SOFT_YD. Heights count
 * HILLSHADE_EXAGGERATION times, as they do for the slope shading.
 */
export function castShadow(t: HoleTerrain, sunX: number, sunY: number): Float32Array {
  const { cols, rows, cell, data } = t;
  const out = new Float32Array(cols * rows);
  if (cols < 2 || rows < 2) return out;
  const steps = Math.max(1, Math.round(P.HILLSHADE_CAST_REACH_YD / cell));
  const climb = cell * Math.tan(P.HILLSHADE_CAST_ELEV_RAD); // the sun's ray climbs this much per sample marched
  const ex = P.HILLSHADE_EXAGGERATION;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const h0 = data[j * cols + i];
      let over = 0;
      for (let s = 1; s <= steps; s++) {
        over = Math.max(over, (heightAt(data, cols, rows, i - sunX * s, j - sunY * s) - h0) * ex - s * climb);
      }
      out[j * cols + i] = Math.min(1, over / P.HILLSHADE_CAST_SOFT_YD);
    }
  }
  return out;
}

/**
 * RGBA pixels (terrain cols x rows) of a light-or-shade overlay. sunX, sunY: unit direction the
 * shadows fall, so the light comes from the opposite side.
 */
export function hillshadePixels(t: HoleTerrain, sunX: number, sunY: number): Uint8ClampedArray {
  const { cols, rows, cell, data } = t;
  const out = new Uint8ClampedArray(cols * rows * 4);
  const ce = Math.cos(P.HILLSHADE_SUN_ELEV_RAD);
  const lx = -sunX * ce;
  const ly = -sunY * ce;
  const lz = Math.sin(P.HILLSHADE_SUN_ELEV_RAD);
  const ex = P.HILLSHADE_EXAGGERATION;
  // The broad shape takes its own, larger exaggeration: its slopes are far gentler than a mound's.
  const broad = blurHeights(data, cols, rows, Math.round(P.HILLSHADE_BROAD_YD / cell), 2);
  const exBroad = P.HILLSHADE_BROAD_EXAGGERATION - ex;
  const cast = castShadow(t, sunX, sunY);
  let mean = 0;
  for (let i = 0; i < data.length; i++) mean += data[i];
  mean /= Math.max(1, data.length);
  for (let j = 0; j < rows; j++) {
    const j0 = Math.max(0, j - 1);
    const j1 = Math.min(rows - 1, j + 1);
    for (let i = 0; i < cols; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(cols - 1, i + 1);
      const a = j * cols + i1;
      const b = j * cols + i0;
      const c = j1 * cols + i;
      const d = j0 * cols + i;
      const gx = i1 > i0 ? ((data[a] - data[b]) * ex + (broad[a] - broad[b]) * exBroad) / ((i1 - i0) * cell) : 0;
      const gy = j1 > j0 ? ((data[c] - data[d]) * ex + (broad[c] - broad[d]) * exBroad) / ((j1 - j0) * cell) : 0;
      // Normal (-gx, -gy, 1) normalised, against the light; flat ground gives lz.
      // High ground a touch lighter, low ground a touch darker, so climbs and drops read from above.
      const rel = Math.max(-P.HILLSHADE_HEIGHT_SPAN_YD, Math.min(P.HILLSHADE_HEIGHT_SPAN_YD, data[j * cols + i] - mean));
      const lit = (-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1) - lz + P.HILLSHADE_HEIGHT_TINT * rel
        - P.HILLSHADE_CAST * cast[j * cols + i];
      const k = (j * cols + i) * 4;
      if (lit >= 0) {
        out[k] = P.HILLSHADE_LIGHT_RGB[0];
        out[k + 1] = P.HILLSHADE_LIGHT_RGB[1];
        out[k + 2] = P.HILLSHADE_LIGHT_RGB[2];
        out[k + 3] = 255 * Math.min(P.HILLSHADE_MAX_ALPHA, lit * P.HILLSHADE_LIGHT);
      } else {
        out[k] = P.HILLSHADE_SHADE_RGB[0];
        out[k + 1] = P.HILLSHADE_SHADE_RGB[1];
        out[k + 2] = P.HILLSHADE_SHADE_RGB[2];
        out[k + 3] = 255 * Math.min(P.HILLSHADE_MAX_ALPHA, -lit * P.HILLSHADE_DARK);
      }
    }
  }
  return out;
}
