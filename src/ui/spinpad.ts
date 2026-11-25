// Spin after the strike: while the ball is in the air, a swipe on the swing pad adds spin in the
// swipe's direction (up topspin, down backspin, sideways side spin); swiping back takes it off.
// Each swipe adds at most a share of full spin, so more spin takes more swipes.
// Shows a small ball with a dot for the spin and a one-line readout in the middle of the pad.
// It listens on the window in the capture phase because during a shot the swing pad refuses
// touches and the tap catcher lies over it; it never stops those listeners from running.
import type { BallState, Vec2 } from '../core/types';
import { strokeSpin, swipeSpin } from '../input/spin';
import { addSpin, canAddSpin } from '../sim/spin';
import { el, setText } from './dom';
import './spin.css';

/** Readout for a spin, each axis -1..1. */
export function spinLabel(s: Vec2): string {
  const pct = (v: number): number => Math.round(Math.abs(v) * 100);
  const parts: string[] = [];
  if (pct(s.y) > 0) parts.push(`${s.y > 0 ? 'Topspin' : 'Backspin'} ${pct(s.y)}%`);
  if (pct(s.x) > 0) parts.push(`${s.x > 0 ? 'Right' : 'Left'} ${pct(s.x)}%`);
  return parts.length ? parts.join(' · ') : 'Swipe to add spin';
}

/**
 * Wires the spin swipe to the swing pad element. liveBall gives the ball in play while a shot is
 * moving, else null.
 */
export function attachSpinPad(pad: HTMLElement, liveBall: () => BallState | null): void {
  const root = el('div', 'ohg-spin', pad);
  const ball = el('div', 'ohg-spin-ball', root);
  el('div', 'ohg-spin-dot', ball);
  const label = el('div', 'ohg-spin-label', root);

  let pointer = -1;
  let last = { x: 0, y: 0 };
  let stroke: Vec2 = { x: 0, y: 0 }; // net spin this swipe has added (capped per swipe)
  let shot: BallState | null = null; // the ball the spin below belongs to
  let spin: Vec2 = { x: 0, y: 0 }; // spin swiped on this shot, kept for the readout after landing
  let shown = '';

  const inPad = (e: PointerEvent): boolean => {
    const r = pad.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  window.addEventListener(
    'pointerdown',
    (e) => {
      const b = liveBall();
      if (pointer >= 0 || !b || !canAddSpin(b) || !inPad(e)) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointer = e.pointerId;
      last = { x: e.clientX, y: e.clientY };
      stroke = { x: 0, y: 0 };
    },
    { capture: true },
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== pointer) return;
      const b = liveBall();
      if (b && canAddSpin(b)) {
        const d = strokeSpin(stroke, swipeSpin(e.clientX - last.x, e.clientY - last.y));
        const was = b.addedSpin ?? { x: 0, y: 0 };
        addSpin(b, d);
        const now = b.addedSpin ?? was; // count only what landed (full spin clamps)
        stroke = { x: stroke.x + now.x - was.x, y: stroke.y + now.y - was.y };
      }
      last = { x: e.clientX, y: e.clientY };
    },
    { capture: true },
  );
  const end = (e: PointerEvent): void => {
    if (e.pointerId === pointer) pointer = -1;
  };
  window.addEventListener('pointerup', end, { capture: true });
  window.addEventListener('pointercancel', end, { capture: true });

  const refresh = (): void => {
    requestAnimationFrame(refresh);
    const b = liveBall();
    if (b !== shot) {
      shot = b;
      spin = { x: 0, y: 0 };
    }
    const open = b !== null && canAddSpin(b);
    if (open && b.addedSpin) spin = { x: b.addedSpin.x, y: b.addedSpin.y };
    const on = open || (b !== null && (spin.x !== 0 || spin.y !== 0));
    if (!open) pointer = -1;
    const key = on ? `${open ? 1 : 0}:${spin.x.toFixed(3)}:${spin.y.toFixed(3)}` : '';
    if (key === shown) return;
    shown = key;
    pad.classList.toggle('ohg-spin-on', on);
    root.classList.toggle('locked', !open);
    ball.style.setProperty('--ohg-sx', String(spin.x));
    ball.style.setProperty('--ohg-sy', String(spin.y));
    setText(label, spinLabel(spin));
  };
  requestAnimationFrame(refresh);
}
