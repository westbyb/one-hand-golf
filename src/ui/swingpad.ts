// Swing pad (DESIGN 4.3): feeds src/input and shows the power ring, the flick trace and a short
// readout after the shot. Lifting without a flick cancels, and says so.
import type { SwingResult } from '../core/types';
import { attachSwing } from '../input/dom';
import { precisionTuning, SwingRecognizer, type SwingLive } from '../input/swing';
import { SWING_TUNING, type Hand } from '../input/tuning';
import { el, setText, type Placer } from './dom';
import { swingReadout } from './format';
import { PuttRingLabels, puttFeet } from './putting';
import type { PuttSetup } from '../sim/putt';
import {
  CANCEL_MSG_S, DEPTH_DOT_PX, PULL_MAX_PAD_FRAC, READOUT_S, RING_LIFT_PX, RING_RADIUS_PX, RING_TICKS, RING_TICK_LEN_PX, TRACE_FADE_S, TRACE_MAX_POINTS,
} from './tuning';

export interface SwingPadHooks {
  canStart(): boolean; // may a new swing begin now?
  onBegin(): void; // backswing started
  onFire(result: SwingResult): void;
  onCancel(): void;
  onFull(): void; // backswing reached 100%
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, cls: string, parent: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG_NS, tag);
  e.setAttribute('class', cls);
  parent.appendChild(e);
  return e;
}

export class SwingPad {
  readonly el: HTMLDivElement;
  readonly recognizer: SwingRecognizer;
  private readonly hooks: SwingPadHooks;
  private readonly hint: HTMLDivElement;
  private readonly readout: HTMLDivElement;
  private readonly gfx: SVGSVGElement;
  private readonly guide: SVGLineElement;
  private readonly ringBg: SVGCircleElement;
  private readonly ringFill: SVGCircleElement;
  private readonly ticks: SVGLineElement[] = [];
  private readonly depth: SVGCircleElement;
  private readonly trace: SVGPolylineElement;
  private readonly puttLabels: PuttRingLabels;
  private setup: PuttSetup | null = null;
  private origin = { x: 0, y: 0 }; // pad's client position at touch-down
  private points: string[] = [];
  private recording = false;
  private activeId = -1;
  private began = false;
  private wasFull = false;
  private maxPull = 0; // deepest backswing of this gesture, 0..1
  private readoutUntil = 0;
  private now = 0;

  constructor(parent: HTMLElement, placer: Placer, hand: Hand, hooks: SwingPadHooks) {
    this.hooks = hooks;
    this.recognizer = new SwingRecognizer({ hand });
    this.el = placer.place(el('div', 'ohg-pad', parent), 'swingPad');
    el('div', 'ohg-pad-face', this.el);
    this.hint = el('div', 'ohg-pad-hint', this.el);
    this.readout = el('div', 'ohg-pad-readout', this.el);
    this.gfx = svg('svg', 'ohg-pad-gfx', this.el);
    this.guide = svg('line', 'ohg-guide', this.gfx);
    this.trace = svg('polyline', 'ohg-trace', this.gfx);
    this.ringBg = svg('circle', 'ohg-ring-bg', this.gfx);
    this.ringFill = svg('circle', 'ohg-ring-fill', this.gfx);
    for (let i = 0; i < RING_TICKS.length; i++) this.ticks.push(svg('line', 'ohg-tick', this.gfx));
    this.depth = svg('circle', 'ohg-depth', this.gfx);
    this.puttLabels = new PuttRingLabels(this.gfx);
    this.ringBg.setAttribute('r', String(RING_RADIUS_PX));
    this.ringFill.setAttribute('r', String(RING_RADIUS_PX));
    this.depth.setAttribute('r', String(DEPTH_DOT_PX));
    this.gfx.style.setProperty('--ohg-fade', `${TRACE_FADE_S}s`);
    this.setPutt(null);
    this.gfx.style.display = 'none';
    this.listen();
  }

  setHand(hand: Hand): void {
    this.recognizer.hand = hand;
  }

  /** Pro tier: full swings read the stroke with tighter tolerances (input/tuning.ts PRO_SWING). */
  setPro(pro: boolean): void {
    Object.assign(this.recognizer.tuning, precisionTuning(pro));
  }

  /**
   * The putt being set up (putting mode, ring in feet of its range, cup mark) or null for a full
   * swing. Call it when the shot is set up, not during a backswing: the range stays fixed.
   */
  setPutt(setup: PuttSetup | null): void {
    this.setup = setup;
    this.recognizer.putt = setup !== null;
    this.puttLabels.setPutt(setup);
    this.idleHint();
  }

  /** The putt set up by setPutt (its range and cup mark), or null for a full swing. */
  get putt(): PuttSetup | null {
    return this.setup;
  }

  /** Drop any gesture in progress without an event (hole change, sheet opened). */
  abort(): void {
    this.recognizer.reset();
    this.recording = false;
    this.began = false;
    this.gfx.style.display = 'none';
    this.idleHint();
  }

  /** Per frame: hides the readout when its time is up. */
  update(now: number): void {
    this.now = now;
    if (this.readoutUntil && now >= this.readoutUntil) {
      this.readoutUntil = 0;
      this.readout.classList.remove('on', 'cancel');
      this.gfx.classList.remove('done', 'cancelled');
      if (!this.recording) this.gfx.style.display = 'none';
    }
  }

  private idleHint(): void {
    setText(this.hint, this.recognizer.putt ? 'Pull down, flick up to putt' : 'Pull down, flick up');
  }

  private local(e: PointerEvent): { x: number; y: number } {
    return { x: e.clientX - this.origin.x, y: e.clientY - this.origin.y };
  }

  private listen(): void {
    // Runs before the recogniser's own listeners on the same element (capture at target).
    this.el.addEventListener(
      'pointerdown',
      (e) => {
        const busy = this.recognizer.live.phase === 'backswing';
        if (busy) return; // a second finger: the recogniser ignores it
        if ((e.pointerType === 'mouse' && e.button !== 0) || !this.hooks.canStart()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        const r = this.el.getBoundingClientRect();
        this.origin = { x: r.left, y: r.top };
        // On short screens the pad is shorter than a full pull: shrink the pull so 100% stays reachable.
        if (r.height > 0) this.recognizer.tuning.pullFullPx = Math.min(SWING_TUNING.pullFullPx, Math.round(r.height * PULL_MAX_PAD_FRAC));
        const p = this.local(e);
        this.points = [`${p.x},${p.y}`];
        this.recording = true;
        this.activeId = e.pointerId;
        this.began = false;
        this.wasFull = false;
        this.maxPull = 0;
        this.readoutUntil = 0;
        this.readout.classList.remove('on', 'cancel');
        this.gfx.classList.remove('done', 'cancelled');
        this.gfx.style.display = '';
      },
      { capture: true },
    );
    this.el.addEventListener(
      'pointermove',
      (e) => {
        if (!this.recording || e.pointerId !== this.activeId) return;
        const p = this.local(e);
        this.points.push(`${p.x},${p.y}`);
        if (this.points.length > TRACE_MAX_POINTS) this.points.shift();
      },
      { capture: true },
    );
    attachSwing(this.el, this.recognizer, {
      onLive: (live) => this.onLive(live),
      onEvent: (ev) => {
        this.recording = false;
        this.began = false;
        if (ev.type === 'fired') {
          const p = this.setup;
          const result: SwingResult = p ? { ...ev.result, puttRangeYd: p.rangeYd } : ev.result;
          this.flash(swingReadout(result, p !== null, p ? puttFeet(p.rangeYd, result.power) : undefined), false, READOUT_S);
          this.gfx.classList.add('done');
          this.hooks.onFire(result);
        } else {
          const T = this.recognizer.tuning;
          if (this.maxPull * T.pullFullPx >= T.minPullPx) {
            this.flash('Cancelled, no stroke', true, CANCEL_MSG_S);
            this.gfx.classList.add('cancelled');
          } else {
            this.gfx.style.display = 'none'; // a plain tap: nothing to cancel, nothing to say
          }
          this.hooks.onCancel();
        }
        this.idleHint();
      },
    });
  }

  private flash(text: string, cancel: boolean, seconds: number): void {
    setText(this.readout, text);
    this.readout.classList.add('on');
    this.readout.classList.toggle('cancel', cancel);
    this.readoutUntil = this.now + seconds;
  }

  private onLive(live: SwingLive): void {
    if (live.phase !== 'backswing' || !live.anchor) {
      this.trace.setAttribute('points', this.points.join(' '));
      return;
    }
    if (!this.began) {
      this.began = true;
      this.hooks.onBegin();
    }
    this.maxPull = Math.max(this.maxPull, live.backswing);
    if (live.full && !this.wasFull) this.hooks.onFull();
    this.wasFull = live.full;
    setText(this.hint, live.armed ? 'Release to hit' : live.backswing > 0 ? 'Flick up to hit, lift to cancel' : 'Pull down');

    const ax = live.anchor.x - this.origin.x;
    const ay = live.anchor.y - this.origin.y;
    const pull = this.recognizer.tuning.pullFullPx;
    const R = RING_RADIUS_PX;
    const C = 2 * Math.PI * R;
    const ry = ay - RING_LIFT_PX; // ring centre, above the thumb
    for (const c of [this.ringBg, this.ringFill]) {
      c.setAttribute('cx', String(ax));
      c.setAttribute('cy', String(ry));
    }
    this.ringFill.setAttribute('stroke-dasharray', `${C * live.backswing} ${C}`);
    this.ringFill.setAttribute('transform', `rotate(-90 ${ax} ${ry})`);
    this.gfx.classList.toggle('full', live.full);
    this.gfx.classList.toggle('armed', live.armed);
    RING_TICKS.forEach((f, i) => {
      const a = -Math.PI / 2 + f * 2 * Math.PI;
      const r0 = R - RING_TICK_LEN_PX / 2;
      const r1 = R + RING_TICK_LEN_PX / 2;
      const t = this.ticks[i];
      t.setAttribute('x1', String(ax + Math.cos(a) * r0));
      t.setAttribute('y1', String(ry + Math.sin(a) * r0));
      t.setAttribute('x2', String(ax + Math.cos(a) * r1));
      t.setAttribute('y2', String(ry + Math.sin(a) * r1));
      t.classList.toggle('passed', live.backswing >= f);
    });
    this.guide.setAttribute('x1', String(ax));
    this.guide.setAttribute('y1', String(ay));
    this.guide.setAttribute('x2', String(ax));
    this.guide.setAttribute('y2', String(ay + pull));
    this.depth.setAttribute('cx', String(ax));
    this.depth.setAttribute('cy', String(ay + live.backswing * pull));
    this.puttLabels.place(ax, ry, live.backswing);
    this.trace.setAttribute('points', this.points.join(' '));
  }
}
