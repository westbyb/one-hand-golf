// One-thumb swing recogniser (DESIGN.md 4.3). Pure: fed pointer samples, no DOM.
// Coordinates are CSS pixels with +y down; timestamps are milliseconds.

import type { SwingResult } from '../core/types';
import { readStroke, shotFromStroke } from './stroke';
import { PRO_SWING, SWING_TUNING, type Hand, type SwingTuning } from './tuning';

export type SwingPhase = 'idle' | 'backswing' | 'fired' | 'cancelled';

/** Snapshot for the UI, refreshed after every sample. */
export interface SwingLive {
  phase: SwingPhase;
  backswing: number; // 0..1, power the swing would fire with now (the ring fill)
  full: boolean; // backswing has reached 100% (UI plays its haptic tick on the rising edge)
  angleRad: number; // raw flick angle against straight up, positive right, before bias
  armed: boolean; // an upward flick is under way; crossing the anchor or lifting fires it
  anchor: { x: number; y: number } | null; // CSS px, where the thumb touched down
}

export type SwingEvent = { type: 'fired'; result: SwingResult } | { type: 'cancelled' };

export interface SwingOptions {
  hand?: Hand;
  putt?: boolean;
  tuning?: Partial<SwingTuning>;
}

interface Sample {
  x: number;
  y: number;
  t: number;
}

const DEG = Math.PI / 180;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class SwingRecognizer {
  hand: Hand;
  putt: boolean;
  readonly tuning: SwingTuning;

  private phase: SwingPhase = 'idle';
  private pointerId: number | null = null;
  private anchor: Sample | null = null;
  private samples: Sample[] = []; // recent samples, trimmed to the speed window
  private holdY = 0; // y that sets power: deepest point, eased up by slow retreat
  private turn: Sample | null = null; // where the current up-stroke began
  private stroke: Sample[] = []; // the current up-stroke's path from the turn (its drawn shape)
  private strokeTopY = 0; // highest y (smallest) since the turn
  private armed = false;
  private peakSpeed = 0; // fastest upward speed during the armed stroke, px/s
  private last: Sample | null = null;

  constructor(opts: SwingOptions = {}) {
    this.hand = opts.hand ?? 'right';
    this.putt = opts.putt ?? false;
    this.tuning = { ...SWING_TUNING, ...opts.tuning };
  }

  /** Back to idle, dropping any gesture in progress (no event). */
  reset(): void {
    this.phase = 'idle';
    this.pointerId = null;
    this.anchor = null;
    this.samples = [];
    this.turn = null;
    this.stroke = [];
    this.armed = false;
    this.peakSpeed = 0;
    this.last = null;
  }

  get live(): SwingLive {
    const backswing = this.power();
    return {
      phase: this.phase,
      backswing,
      full: backswing >= 1,
      angleRad: this.angle(),
      armed: this.armed,
      anchor: this.anchor ? { x: this.anchor.x, y: this.anchor.y } : null,
    };
  }

  pointerDown(x: number, y: number, t: number, id: number): SwingEvent | null {
    if (this.phase === 'backswing' && id !== this.pointerId) return null; // second finger
    this.reset();
    const s = { x, y, t };
    this.phase = 'backswing';
    this.pointerId = id;
    this.anchor = s;
    this.holdY = y;
    this.turn = s;
    this.stroke = [s];
    this.strokeTopY = y;
    this.samples = [s];
    this.last = s;
    return null;
  }

  pointerMove(x: number, y: number, t: number, id: number): SwingEvent | null {
    if (this.phase !== 'backswing' || id !== this.pointerId) return null;
    this.step({ x, y, t });
    if (this.armed && this.anchor && y <= this.anchor.y) return this.fire();
    return null;
  }

  pointerUp(x: number, y: number, t: number, id: number): SwingEvent | null {
    if (this.phase !== 'backswing' || id !== this.pointerId) return null;
    const ev = this.pointerMove(x, y, t, id);
    if (ev) return ev;
    if (this.armed) return this.fire();
    return this.cancel(id);
  }

  /** The platform cancelled the pointer (or the UI wants out): no stroke. */
  cancel(id: number): SwingEvent | null {
    if (this.phase !== 'backswing' || id !== this.pointerId) return null;
    this.phase = 'cancelled';
    this.armed = false;
    this.pointerId = null;
    return { type: 'cancelled' };
  }

  private step(s: Sample): void {
    const T = this.tuning;
    const anchor = this.anchor!;
    const prev = this.last!;
    if (s.t <= prev.t) s = { ...s, t: prev.t + 1 }; // keep time strictly increasing
    this.last = s;

    // Upward speed over the trailing window. A long gap between samples is a pause (no move
    // events while the thumb is still), so each gap counts for at most maxGapMs.
    this.samples.push(s);
    while (this.samples.length > 2 && this.samples[1].t <= s.t - T.speedWindowMs) this.samples.shift();
    let dtMs = 0;
    for (let i = 1; i < this.samples.length; i++) {
      dtMs += Math.min(this.samples[i].t - this.samples[i - 1].t, T.maxGapMs);
    }
    const speedUp = dtMs > 0 ? ((this.samples[0].y - s.y) * 1000) / dtMs : 0;

    if (this.armed && s.y > this.strokeTopY + T.disarmPx) {
      // The flick reversed: back to backswing, measuring a fresh stroke from here.
      this.armed = false;
      this.peakSpeed = 0;
      this.turn = s;
      this.strokeTopY = s.y;
    }

    if (!this.armed && (s.y >= this.turn!.y || s.y > this.strokeTopY + T.armTravelPx / 2)) {
      // Back at or below the stroke base (beyond jitter): a new up-stroke would start here.
      this.turn = s;
      this.strokeTopY = s.y;
    } else if (s.y < this.strokeTopY) {
      this.strokeTopY = s.y;
    }
    this.trackStroke(s);

    const minSpeed = this.putt ? T.puttFlickMinSpeed : T.flickMinSpeed;
    if (!this.armed) {
      const travel = this.turn!.y - s.y;
      const pull = this.holdY - anchor.y;
      if (speedUp >= minSpeed && travel >= T.armTravelPx && pull >= T.minPullPx) {
        this.armed = true;
        this.peakSpeed = speedUp;
      }
    } else if (speedUp > this.peakSpeed) {
      this.peakSpeed = speedUp;
    }

    if (!this.armed) {
      if (s.y > this.holdY) this.holdY = s.y;
      else if (speedUp < minSpeed && this.holdY - s.y > T.easeTolerancePx) {
        this.holdY = s.y + T.easeTolerancePx; // easing off an overpull
      }
    }
  }

  /** Keeps the path of the current up-stroke: it restarts whenever the turn point moves. */
  private trackStroke(s: Sample): void {
    if (this.turn === s) this.stroke = [s];
    else this.stroke.push(s);
    if (this.stroke.length > this.tuning.strokeMaxSamples) this.stroke.shift();
  }

  private power(): number {
    if (!this.anchor || this.phase === 'idle') return 0;
    return clamp01((this.holdY - this.anchor.y) / this.tuning.pullFullPx);
  }

  private angle(): number {
    const turn = this.turn;
    const last = this.last;
    if (!turn || !last) return 0;
    const up = turn.y - last.y;
    if (up < this.tuning.angleMinTravelPx) return 0;
    return Math.atan2(last.x - turn.x, up);
  }

  private fire(): SwingEvent {
    const T = this.tuning;
    const power = this.power();
    const bias = T.handBiasDeg[this.hand];
    this.phase = 'fired';
    this.armed = false;
    this.pointerId = null;
    // A putt has no tempo: once the flick is fast enough to fire, the pull alone sets the length.
    if (this.putt) return { type: 'fired', result: { power, tempo: 1, shape: 0, push: pushFromAngle(this.angle(), bias, T) } };
    const f = clamp01((this.peakSpeed - T.flickMinSpeed) / (T.flickFullSpeed - T.flickMinSpeed));
    const tempo = T.tempoMin + (1 - T.tempoMin) * Math.pow(f, T.tempoCurve);
    const { shape, push } = shotFromStroke(readStroke(this.stroke, T), this.hand, T);
    const result: SwingResult = { power, tempo, shape, push };
    return { type: 'fired', result };
  }
}

/**
 * Swing tuning fields that the pro tier tightens: pro values when pro, the normal ones otherwise.
 * Assign it over a recogniser's tuning to switch without touching other live fields.
 */
export function precisionTuning(pro: boolean): Partial<SwingTuning> {
  const out: Partial<SwingTuning> = {};
  for (const k of Object.keys(PRO_SWING) as (keyof typeof PRO_SWING)[]) out[k] = pro ? PRO_SWING[k] : SWING_TUNING[k];
  return out;
}

/** Raw flick angle (radians, positive right) to a putt's push in radians, after bias and the putt dead zone. */
export function pushFromAngle(angleRad: number, biasDeg: number, T: SwingTuning = SWING_TUNING): number {
  const a = angleRad / DEG - biasDeg;
  const mag = clamp01((Math.abs(a) - T.puttDeadZoneDeg) / (T.puttFullPushDeg - T.puttDeadZoneDeg));
  return mag === 0 ? 0 : Math.sign(a) * mag * T.puttPushMaxDeg * DEG;
}
