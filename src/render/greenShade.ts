// Green relief shading for the bake: makes the height field read on screen. Bumps get a soft
// hillshade (lit toward the sun, shaded away), with a knee so gentle rolls still show; the whole
// green gets a height tint (high side lighter and a touch warmer, low side darker and cooler)
// so the overall tilt reads as a gradient, plus the old weak tilt hillshade.
import type { Hole, Vec2 } from '../core/types';
import { tierField, type TierSample } from '../gen/green';
import * as P from './palette';

type Green = Hole['green'];

/** Height (yards) of all bumps at p. */
function bumpHeight(green: Green, x: number, y: number): number {
  let h = 0;
  for (const b of green.bumps) {
    const dx = x - b.pos.x;
    const dy = y - b.pos.y;
    const t2 = (dx * dx + dy * dy) / (b.radius * b.radius);
    if (t2 < 1) h += b.height * (1 - t2) * (1 - t2);
  }
  return h;
}

/** Per-pixel shade factors over one green. Call at(x, y), then read r, g, b multipliers. */
export class GreenShade {
  r = 1;
  g = 1;
  b = 1;
  private refH: number;
  private tier: TierSample = { h: 0, x: 0, y: 0 };

  /** ref: the point whose height counts as zero (the green's centre). sun: unit shadow direction. */
  constructor(private green: Green, private ref: Vec2, private sunX: number, private sunY: number) {
    this.refH = bumpHeight(green, ref.x, ref.y) + (green.tiers ? tierField(green.tiers, ref.x, ref.y, this.tier).h : 0);
  }

  at(x: number, y: number): void {
    const gr = this.green;
    // Bump height and downhill slope in one pass (same field as gen/green fieldSlope).
    let h = 0, sx = 0, sy = 0;
    for (const b of gr.bumps) {
      const dx = x - b.pos.x;
      const dy = y - b.pos.y;
      const r2 = b.radius * b.radius;
      const t2 = (dx * dx + dy * dy) / r2;
      if (t2 >= 1) continue;
      const k = (4 * b.height * (1 - t2)) / r2;
      sx += dx * k;
      sy += dy * k;
      h += b.height * (1 - t2) * (1 - t2);
    }
    // Tier shelves and their banks (gen/green tierField): banks shade like steep bumps.
    if (gr.tiers) {
      const t = tierField(gr.tiers, x, y, this.tier);
      h += t.h;
      sx += t.x;
      sy += t.y;
    }
    // Downhill toward the light (against the shadow direction) faces the sun.
    const lit = -(sx * this.sunX + sy * this.sunY);
    const hill = Math.sign(lit) * P.GREEN_BUMP_SHADE_MAX * (1 - Math.exp(-Math.abs(lit) / P.GREEN_BUMP_SHADE_SLOPE));
    const tilt = -((gr.tilt.x * this.sunX + gr.tilt.y * this.sunY) / 100) * P.GREEN_SLOPE_SHADE;
    const height = h - this.refH - (gr.tilt.x * (x - this.ref.x) + gr.tilt.y * (y - this.ref.y)) / 100;
    const ht = Math.max(-P.GREEN_HEIGHT_MAX, Math.min(P.GREEN_HEIGHT_MAX, height * P.GREEN_HEIGHT_SHADE));
    const f = 1 + hill + tilt + ht;
    const warm = ht * P.GREEN_HEIGHT_WARM;
    this.r = f * (1 + warm);
    this.g = f;
    this.b = f * (1 - warm);
  }
}
