// Hill shading for the course terrain (DESIGN 8.1): slopes facing the sun lighten, slopes facing
// away darken, and high ground is a touch lighter than low ground. One RGBA pixel per terrain sample, upscaled with
// smoothing into the ground bake, so the shading is as soft as the ground itself.
import type { HoleTerrain } from '../core/types';
import * as P from './palette';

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
  let mean = 0;
  for (let i = 0; i < data.length; i++) mean += data[i];
  mean /= Math.max(1, data.length);
  for (let j = 0; j < rows; j++) {
    const j0 = Math.max(0, j - 1);
    const j1 = Math.min(rows - 1, j + 1);
    for (let i = 0; i < cols; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(cols - 1, i + 1);
      const gx = i1 > i0 ? ((data[j * cols + i1] - data[j * cols + i0]) / ((i1 - i0) * cell)) * ex : 0;
      const gy = j1 > j0 ? ((data[j1 * cols + i] - data[j0 * cols + i]) / ((j1 - j0) * cell)) * ex : 0;
      // Normal (-gx, -gy, 1) normalised, against the light; flat ground gives lz.
      // High ground a touch lighter, low ground a touch darker, so climbs and drops read from above.
      const rel = Math.max(-P.HILLSHADE_HEIGHT_SPAN_YD, Math.min(P.HILLSHADE_HEIGHT_SPAN_YD, data[j * cols + i] - mean));
      const lit = (-gx * lx - gy * ly + lz) / Math.sqrt(gx * gx + gy * gy + 1) - lz + P.HILLSHADE_HEIGHT_TINT * rel;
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
