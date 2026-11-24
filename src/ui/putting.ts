// Putting view helpers (DESIGN 4.3, 8.2): the power ring labelled in feet and the live length of
// the putt aim line. The ring's tick labels and centre readout follow the swing pad's anchor.
import type { Club } from '../core/types';
import { puttDistanceYd } from '../sim/putt';
import { FEET_PER_YD, PUTT_AIM_MIN_YD, PUTT_LABEL_GAP_PX, PUTT_RING_LABELS, RING_RADIUS_PX } from './tuning';
import './putting.css';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Line on the holed banner when the gimme tapped the ball in. */
export const GIMME_NOTE = 'Tapped in (gimme)';

/** Feet a putt rolls on a flat green at this pull (0..1), as shown on the ring. */
export function puttFeet(club: Club, pull: number): number {
  return Math.round(puttDistanceYd(pull, club.maxPowerYd) * FEET_PER_YD);
}

/**
 * Length of the putt aim line in yards: the straight flat-green roll of the pull while the
 * backswing is under way (pull: 0..1), else the distance to the cup.
 */
export function puttAimYd(club: Club, pull: number | null, toCupYd: number): number {
  if (pull !== null) return puttDistanceYd(pull, club.maxPowerYd);
  return Math.min(club.maxPowerYd, Math.max(PUTT_AIM_MIN_YD, toCupYd));
}

/** Feet labels around the power ring plus the live feet readout in its centre. */
export class PuttRingLabels {
  private readonly group: SVGGElement;
  private readonly labels: SVGTextElement[] = [];
  private readonly live: SVGTextElement;
  private club: Club | null = null;

  constructor(parent: SVGSVGElement) {
    this.group = document.createElementNS(SVG_NS, 'g');
    this.group.setAttribute('class', 'ohg-putt-labels');
    parent.appendChild(this.group);
    for (let i = 0; i < PUTT_RING_LABELS.length; i++) this.labels.push(this.text('ohg-putt-tick'));
    this.live = this.text('ohg-putt-live');
    this.setClub(null);
  }

  private text(cls: string): SVGTextElement {
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('class', cls);
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('dominant-baseline', 'central');
    this.group.appendChild(t);
    return t;
  }

  /** The putter (labels shown) or null (any other club: hidden). */
  setClub(club: Club | null): void {
    this.club = club;
    this.group.style.display = club ? '' : 'none';
    if (!club) return;
    PUTT_RING_LABELS.forEach((f, i) => {
      this.labels[i].textContent = String(puttFeet(club, f));
    });
  }

  /** Follow the ring at anchor (ax, ay) in pad px with the current pull (0..1). */
  place(ax: number, ay: number, pull: number): void {
    if (!this.club) return;
    const r = RING_RADIUS_PX + PUTT_LABEL_GAP_PX;
    PUTT_RING_LABELS.forEach((f, i) => {
      const a = -Math.PI / 2 + f * 2 * Math.PI;
      const t = this.labels[i];
      t.setAttribute('x', String(ax + Math.cos(a) * r));
      t.setAttribute('y', String(ay + Math.sin(a) * r));
      t.classList.toggle('passed', pull >= f - 1e-9);
    });
    this.live.setAttribute('x', String(ax));
    this.live.setAttribute('y', String(ay));
    this.live.textContent = `${puttFeet(this.club, pull)} ft`;
  }
}
