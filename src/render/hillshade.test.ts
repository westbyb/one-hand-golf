import { describe, expect, it } from 'vitest';
import type { HoleTerrain } from '../core/types';
import { castShadow, hillshadePixels } from './hillshade';
import * as P from './palette';

/** 8 x 8 samples, height = ax * x + ay * y (yards). */
function plane(ax: number, ay: number): HoleTerrain {
  const cell = 4;
  const cols = 8;
  const rows = 8;
  const data = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data[j * cols + i] = ax * i * cell + ay * j * cell;
  return { cell, cols, rows, data };
}

const SUN = { x: Math.SQRT1_2, y: Math.SQRT1_2 }; // shadows fall down-right, light from up-left
const alphaAt = (px: Uint8ClampedArray, i: number): number => px[i * 4 + 3];

describe('hill shading', () => {
  it('leaves flat ground untouched', () => {
    const px = hillshadePixels(plane(0, 0), SUN.x, SUN.y);
    for (let i = 0; i < 64; i++) expect(alphaAt(px, i)).toBe(0);
  });

  it('lights a slope facing the sun and shades one facing away', () => {
    // Rising toward the bottom right: the face looks up-left, into the light.
    const lit = hillshadePixels(plane(0.1, 0.1), SUN.x, SUN.y);
    const dark = hillshadePixels(plane(-0.1, -0.1), SUN.x, SUN.y);
    const i = 3 * 8 + 3;
    expect(alphaAt(lit, i)).toBeGreaterThan(10);
    expect(lit[i * 4]).toBe(P.HILLSHADE_LIGHT_RGB[0]);
    expect(alphaAt(dark, i)).toBeGreaterThan(10);
    expect(dark[i * 4]).toBe(P.HILLSHADE_SHADE_RGB[0]);
  });

  it('casts a soft shadow in the lee of a ridge, and none on its sunny side', () => {
    // A ridge 5 yards high along column 6 of a flat 16 x 8 field; shadows fall toward +x.
    const cols = 16;
    const rows = 8;
    const data = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) data[j * cols + 6] = 5;
    const t: HoleTerrain = { cell: 4, cols, rows, data };
    const cast = castShadow(t, 1, 0);
    const row = 4 * cols;
    expect(cast[row + 7]).toBeGreaterThan(0.5); // right behind the ridge
    expect(cast[row + 7]).toBeGreaterThanOrEqual(cast[row + 9]); // fading with distance
    expect(cast[row + 15]).toBe(0); // out of its reach
    expect(cast[row + 5]).toBe(0); // the side the sun is on
    expect(cast[row + 6]).toBe(0); // the top itself
    // The shadowed flat ground is darkened; flat ground in the open is not.
    const px = hillshadePixels(t, 1, 0);
    expect(px[(row + 8) * 4]).toBe(P.HILLSHADE_SHADE_RGB[0]);
    expect(alphaAt(px, row + 8)).toBeGreaterThan(5);
    expect(alphaAt(px, row + 1)).toBeLessThan(alphaAt(px, row + 8));
  });

  it('shades a long gentle slope more than its steepness alone would', () => {
    // A broad fall of 1 in 25 away from the light: far gentler than a mound, still clearly shaded.
    const cols = 40;
    const rows = 40;
    const data = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data[j * cols + i] = -(i + j) * 4 * 0.04 * Math.SQRT1_2;
    const px = hillshadePixels({ cell: 4, cols, rows, data }, SUN.x, SUN.y);
    const mid = 20 * cols + 20;
    expect(px[mid * 4]).toBe(P.HILLSHADE_SHADE_RGB[0]);
    // What the detail exaggeration alone would give for this slope.
    const ce = Math.cos(P.HILLSHADE_SUN_ELEV_RAD);
    const lz = Math.sin(P.HILLSHADE_SUN_ELEV_RAD);
    const g = 0.04 * P.HILLSHADE_EXAGGERATION;
    const plain = lz - (lz - g * ce) / Math.sqrt(g * g + 1);
    expect(alphaAt(px, mid)).toBeGreaterThan(255 * plain * P.HILLSHADE_DARK * 1.5);
  });

  it('caps the overlay on a cliff', () => {
    const px = hillshadePixels(plane(-5, -5), SUN.x, SUN.y);
    expect(alphaAt(px, 27)).toBeLessThanOrEqual(Math.ceil(255 * P.HILLSHADE_MAX_ALPHA));
  });
});
