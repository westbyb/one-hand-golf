// Hand-made Hole fixtures for sim tests (no dependency on src/gen).
// Layout: portrait hole, tee near the bottom, cup toward the top, shots aim up (AIM_UP).
import { Surface } from '../core/types';
import type { Hole, TreeObstacle, Vec2, GreenBump } from '../core/types';

export const AIM_UP = -Math.PI / 2; // straight up the screen (-y)

export type Paint =
  | { rect: [number, number, number, number]; surface: Surface } // x0, y0, x1, y1
  | { circle: Vec2; r: number; surface: Surface };

export interface FixtureOptions {
  width?: number;
  height?: number;
  base?: Surface; // surface everywhere before painting
  tee?: Vec2;
  cup?: Vec2;
  cupRadius?: number;
  paints?: Paint[];
  trees?: TreeObstacle[];
  tilt?: Vec2;
  bumps?: GreenBump[];
  windMph?: number;
  windDir?: number; // radians, direction the wind blows toward
}

function polygonOf(p: Paint): Vec2[] {
  if ('rect' in p) {
    const [x0, y0, x1, y1] = p.rect;
    return [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
  }
  const pts: Vec2[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push({ x: p.circle.x + Math.cos(a) * p.r, y: p.circle.y + Math.sin(a) * p.r });
  }
  return pts;
}

function covers(p: Paint, x: number, y: number): boolean {
  if ('rect' in p) return x >= p.rect[0] && x < p.rect[2] && y >= p.rect[1] && y < p.rect[3];
  return Math.hypot(x - p.circle.x, y - p.circle.y) <= p.r;
}

/** Builds a Hole with a 1 yard grid. Later paints win. */
export function makeHole(opts: FixtureOptions = {}): Hole {
  const width = opts.width ?? 120;
  const height = opts.height ?? 480;
  const base = opts.base ?? Surface.Fairway;
  const tee = opts.tee ?? { x: width / 2, y: height - 20 };
  const cup = opts.cup ?? { x: width / 2, y: 40 };
  const paints = opts.paints ?? [];
  const cell = 1;
  const cols = width;
  const rows = height;
  const data = new Uint8Array(cols * rows).fill(base);
  for (const p of paints) {
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        if (covers(p, cx + 0.5, cy + 0.5)) data[cy * cols + cx] = p.surface;
      }
    }
  }
  const polys = (s: Surface): Vec2[][] =>
    paints.filter((p) => p.surface === s).map(polygonOf);
  return {
    courseSeed: 1,
    index: 0,
    par: 4,
    lengthYd: Math.hypot(cup.x - tee.x, cup.y - tee.y),
    width,
    height,
    tee,
    cup,
    cupRadius: opts.cupRadius ?? 0.06,
    centerline: [tee, cup],
    shapes: {
      tee: [],
      fairway: [[{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }]],
      green: polys(Surface.Green)[0] ?? [],
      bunkers: polys(Surface.Sand),
      water: polys(Surface.Water),
    },
    trees: opts.trees ?? [],
    grid: { cell, cols, rows, data },
    green: { tilt: opts.tilt ?? { x: 0, y: 0 }, bumps: opts.bumps ?? [] },
    wind: { dir: opts.windDir ?? 0, speedMph: opts.windMph ?? 0 },
  };
}

/** All fairway, no wind, no hazards. */
export const fairwayHole = (o: FixtureOptions = {}): Hole => makeHole(o);

/** Fairway with a band of rough across the whole width between y0 and y1. */
export function roughStripHole(y0 = 150, y1 = 300, o: FixtureOptions = {}): Hole {
  return makeHole({ ...o, paints: [{ rect: [0, y0, 120, y1], surface: Surface.Rough }, ...(o.paints ?? [])] });
}

/** Fairway with a circular pond. */
export function pondHole(centre: Vec2 = { x: 60, y: 200 }, r = 20, o: FixtureOptions = {}): Hole {
  return makeHole({ ...o, paints: [{ circle: centre, r, surface: Surface.Water }, ...(o.paints ?? [])] });
}

/** Flat green (radius 30) around the cup, fairway elsewhere. */
export function flatGreenHole(o: FixtureOptions = {}): Hole {
  const cup = o.cup ?? { x: 60, y: 100 };
  return makeHole({ ...o, cup, paints: [{ circle: cup, r: 30, surface: Surface.Green }, ...(o.paints ?? [])] });
}

/** Same green with a tilt: yards of fall per 100 yards, ball is pushed along tilt. */
export function tiltedGreenHole(tilt: Vec2 = { x: 4, y: 0 }, o: FixtureOptions = {}): Hole {
  return flatGreenHole({ ...o, tilt });
}

/** Fairway with one tree (radius 6, height 20) straight up the line from the tee. */
export function treeHole(tree: Partial<TreeObstacle> = {}, o: FixtureOptions = {}): Hole {
  const t: TreeObstacle = { pos: { x: 60, y: 300 }, radius: 6, height: 20, ...tree };
  return makeHole({ ...o, trees: [t, ...(o.trees ?? [])] });
}

/** Fairway with out of bounds on the left and right edges (x < 20, x > 100). */
export function corridorHole(o: FixtureOptions = {}): Hole {
  return makeHole({
    ...o,
    paints: [
      { rect: [0, 0, 20, 480], surface: Surface.OutOfBounds },
      { rect: [100, 0, 120, 480], surface: Surface.OutOfBounds },
      ...(o.paints ?? []),
    ],
  });
}
