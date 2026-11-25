// Putting view helpers (DESIGN 4.3, 8.2): the power ring labelled in feet of this putt's range,
// the cup mark on the ring, the plays-like readout and the putt aim line (the predicted roll). All feet come from sim/putt,
// so the feet shown are the feet rolled. The labels and mark follow the swing pad's anchor.
import type { Club, Hole, Surface, Vec2 } from '../core/types';
import { PuttPredictor } from '../sim/predict';
import { puttDistanceYd, puttSetup, type PuttSetup } from '../sim/putt';
import {
  FEET_PER_YD, PUTT_AIM_MIN_YD, PUTT_CUP_MARK_PX, PUTT_LABEL_GAP_PX, PUTT_PLAYS_DY_PX, PUTT_RING_LABELS, RING_RADIUS_PX,
} from './tuning';
import './putting.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Line on the holed banner when the gimme tapped the ball in. */
export const GIMME_NOTE = 'Tapped in (gimme)';

/** The putt to set the swing pad up with for this club from the ball's spot, or null for a full swing. */
export function padPutt(club: Club, hole: Hole, ball: Vec2): PuttSetup | null {
  return club.isPutter ? puttSetup(hole, ball) : null;
}

/** Feet a putt rolls on a flat green at this pull (0..1) inside its range, as shown on the ring. */
export function puttFeet(rangeYd: number, pull: number): number {
  return Math.round(puttDistanceYd(pull, rangeYd) * FEET_PER_YD);
}

/**
 * Length of the putt aim line in yards: the straight flat-green roll of the pull while the
 * backswing is under way (pull: 0..1), else the distance to the cup (never past the range).
 */
export function puttAimYd(setup: PuttSetup, pull: number | null): number {
  if (pull !== null) return puttDistanceYd(pull, setup.rangeYd);
  return Math.min(setup.rangeYd, Math.max(PUTT_AIM_MIN_YD, setup.toCupYd));
}

/**
 * Distance readout by the live feet figure: the feet to the cup and, when the slopes make the putt
 * play differently (setup.sloped), what it plays like: "18 ft, plays 21". Display only.
 */
export function playsLikeText(setup: PuttSetup): string {
  const ft = Math.round(setup.toCupYd * FEET_PER_YD);
  const plays = Math.round(setup.playsLikeYd * FEET_PER_YD);
  return setup.sloped && plays !== ft ? `${ft} ft, plays ${plays}` : `${ft} ft`;
}

/**
 * The putting aim line: the roll the sim predicts for the current aim at the cup mark's pull, or
 * at the pull so far once the backswing is under way (pull: 0..1, null before it). Re-simulates
 * only when the aim, pull or ball changed.
 */
export class PuttLine {
  private readonly predictor = new PuttPredictor();

  path(hole: Hole, ball: Vec2, lie: Surface, club: Club, setup: PuttSetup, aimRad: number, pull: number | null): PuttPredictor {
    this.predictor.update(hole, ball, aimRad, pull ?? setup.markPull, setup.rangeYd, lie, club);
    return this.predictor;
  }
}

/** Angle on the ring (radians, 0 = +x, clockwise) of a pull 0..1, starting at the top. */
const ringAngle = (pull: number): number => -Math.PI / 2 + pull * 2 * Math.PI;

/** Feet labels around the power ring, the cup mark on it and the live feet readout in its centre. */
export class PuttRingLabels {
  private readonly group: SVGGElement;
  private readonly labels: SVGTextElement[] = [];
  private readonly cup: SVGCircleElement;
  private readonly live: SVGTextElement;
  private readonly plays: SVGTextElement;
  private setup: PuttSetup | null = null;

  constructor(parent: SVGSVGElement) {
    this.group = document.createElementNS(SVG_NS, 'g');
    this.group.setAttribute('class', 'ohg-putt-labels');
    parent.appendChild(this.group);
    for (let i = 0; i < PUTT_RING_LABELS.length; i++) this.labels.push(this.text('ohg-putt-tick'));
    this.cup = document.createElementNS(SVG_NS, 'circle');
    this.cup.setAttribute('class', 'ohg-putt-cup');
    this.cup.setAttribute('r', String(PUTT_CUP_MARK_PX));
    this.group.appendChild(this.cup);
    this.live = this.text('ohg-putt-live');
    this.plays = this.text('ohg-putt-plays');
    this.setPutt(null);
  }

  private text(cls: string): SVGTextElement {
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('class', cls);
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('dominant-baseline', 'central');
    this.group.appendChild(t);
    return t;
  }

  /** This putt's setup (labels and cup mark shown) or null (any other club: hidden). */
  setPutt(setup: PuttSetup | null): void {
    this.setup = setup;
    this.group.style.display = setup ? '' : 'none';
    if (!setup) return;
    PUTT_RING_LABELS.forEach((f, i) => {
      this.labels[i].textContent = String(puttFeet(setup.rangeYd, f));
    });
    this.plays.textContent = playsLikeText(setup);
  }

  /** Follow the ring at anchor (ax, ay) in pad px with the current pull (0..1). */
  place(ax: number, ay: number, pull: number): void {
    const s = this.setup;
    if (!s) return;
    const r = RING_RADIUS_PX + PUTT_LABEL_GAP_PX;
    PUTT_RING_LABELS.forEach((f, i) => {
      const a = ringAngle(f);
      const t = this.labels[i];
      t.setAttribute('x', String(ax + Math.cos(a) * r));
      t.setAttribute('y', String(ay + Math.sin(a) * r));
      t.classList.toggle('passed', pull >= f - 1e-9);
    });
    const m = ringAngle(s.markPull);
    this.cup.setAttribute('cx', String(ax + Math.cos(m) * RING_RADIUS_PX));
    this.cup.setAttribute('cy', String(ay + Math.sin(m) * RING_RADIUS_PX));
    this.cup.classList.toggle('passed', pull >= s.markPull - 1e-9);
    this.live.setAttribute('x', String(ax));
    this.live.setAttribute('y', String(ay));
    this.live.textContent = `${puttFeet(s.rangeYd, pull)} ft`;
    this.plays.setAttribute('x', String(ax));
    this.plays.setAttribute('y', String(ay + PUTT_PLAYS_DY_PX));
  }
}
