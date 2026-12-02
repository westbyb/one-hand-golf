// Green relief shading for the bake: makes the height field read on screen. Rolls and tier banks
// get a soft hillshade (lit toward the sun, shaded away) that rises fast on gentle slopes, so they
// still show, and levels off on steep ones; the whole green gets a height tint (high side lighter and a touch warmer, low side darker and cooler)
// so the overall tilt reads as a gradient, plus the old weak tilt hillshade.
import type { Hole, Vec2 } from '../core/types';
import { reliefField, type TierSample } from '../gen/green';
import * as P from './palette';

type Green = Hole['green'];

/** Per-pixel shade factors over one green. Call at(x, y), then read r, g, b multipliers. */
export class GreenShade {
  r = 1;
  g = 1;
  b = 1;
  private refH: number;
  private relief: TierSample = { h: 0, x: 0, y: 0 };

  /** ref: the point whose height counts as zero (the green's centre). sun: unit shadow direction. */
  constructor(private green: Green, private ref: Vec2, private sunX: number, private sunY: number) {
    this.refH = reliefField(green, ref.x, ref.y, this.relief).h;
  }

  at(x: number, y: number): void {
    const gr = this.green;
    // Height and downhill slope of the rolls and tiers (the same field the ball rolls on).
    const { h, x: sx, y: sy } = reliefField(gr, x, y, this.relief);
    // Downhill toward the light (against the shadow direction) faces the sun.
    const lit = -(sx * this.sunX + sy * this.sunY);
    const hill = (P.GREEN_BUMP_SHADE_MAX * lit) / (Math.abs(lit) + P.GREEN_BUMP_SHADE_SLOPE);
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
