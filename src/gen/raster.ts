// Surface grid: stamping polygons and the out-of-bounds corridor, O(1) lookups.
import type { Hole, Vec2 } from '../core/types';
import { Surface } from '../core/types';

export type Grid = Hole['grid'];

/** A cols x rows grid of cell-yard cells, all Rough. */
export function makeGrid(cols: number, rows: number, cell: number): Grid {
  return { cell, cols, rows, data: new Uint8Array(cols * rows) };
}

/** Surface at p; anything outside the grid is out of bounds. */
export function surfaceIn(grid: Grid, p: Vec2): Surface {
  const c = Math.floor(p.x / grid.cell);
  const r = Math.floor(p.y / grid.cell);
  if (!(c >= 0 && r >= 0 && c < grid.cols && r < grid.rows)) return Surface.OutOfBounds;
  return grid.data[r * grid.cols + c] as Surface;
}

/** Sets every cell whose centre lies inside poly (scanline, even-odd). */
export function fillPolygon(grid: Grid, poly: readonly Vec2[], value: Surface): void {
  const { cell, cols, rows, data } = grid;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const r0 = Math.max(0, Math.floor(minY / cell));
  const r1 = Math.min(rows - 1, Math.ceil(maxY / cell));
  const xs: number[] = [];
  for (let r = r0; r <= r1; r++) {
    const y = (r + 0.5) * cell;
    xs.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j];
      const b = poly[i];
      if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(xs[k] / cell - 0.5));
      const c1 = Math.min(cols - 1, Math.floor(xs[k + 1] / cell - 0.5));
      for (let c = c0; c <= c1; c++) data[r * cols + c] = value;
    }
  }
}

/**
 * Marks cells farther from the line than padAt(arc length) as out of bounds. Each segment
 * only visits the cells within maxPad of it, so cost grows with line length, not segments.
 */
export function stampOutOfBounds(
  grid: Grid,
  line: readonly Vec2[],
  padAt: (s: number) => number,
  minPad: number,
  maxPad: number,
): void {
  const { cell, cols, rows, data } = grid;
  const best = new Float32Array(cols * rows).fill(Infinity);
  const bestS = new Float32Array(cols * rows);
  let acc = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i];
    const b = line[i + 1];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l2 = ex * ex + ey * ey;
    const l = Math.sqrt(l2);
    const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - maxPad) / cell));
    const c1 = Math.min(cols - 1, Math.ceil((Math.max(a.x, b.x) + maxPad) / cell));
    const r0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - maxPad) / cell));
    const r1 = Math.min(rows - 1, Math.ceil((Math.max(a.y, b.y) + maxPad) / cell));
    for (let r = r0; r <= r1; r++) {
      const py = (r + 0.5) * cell;
      for (let c = c0; c <= c1; c++) {
        const px = (c + 0.5) * cell;
        let t = l2 > 0 ? ((px - a.x) * ex + (py - a.y) * ey) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = a.x + ex * t - px;
        const dy = a.y + ey * t - py;
        const d2 = dx * dx + dy * dy;
        const k = r * cols + c;
        if (d2 < best[k]) {
          best[k] = d2;
          bestS[k] = acc + t * l;
        }
      }
    }
    acc += l;
  }
  const min2 = minPad * minPad;
  for (let k = 0; k < best.length; k++) {
    if (best[k] <= min2) continue;
    const pad = padAt(bestS[k]);
    if (best[k] > pad * pad) data[k] = Surface.OutOfBounds;
  }
}
