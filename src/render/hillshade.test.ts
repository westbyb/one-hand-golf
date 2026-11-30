import { describe, expect, it } from 'vitest';
import type { HoleTerrain } from '../core/types';
import { hillshadePixels } from './hillshade';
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

  it('caps the overlay on a cliff', () => {
    const px = hillshadePixels(plane(-5, -5), SUN.x, SUN.y);
    expect(alphaAt(px, 27)).toBeLessThanOrEqual(Math.ceil(255 * P.HILLSHADE_MAX_ALPHA));
  });
});
