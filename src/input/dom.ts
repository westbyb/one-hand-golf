// Thin DOM adapter: pointer listeners on an element feed the pure SwingRecognizer and
// AimControl. No logic lives here. Each attach returns a detach function.

import type { AimControl } from './aim';
import type { SwingEvent, SwingLive, SwingRecognizer } from './swing';

export interface SwingHandlers {
  onLive?: (live: SwingLive) => void;
  onEvent?: (ev: SwingEvent) => void;
}

export function attachSwing(el: HTMLElement, swing: SwingRecognizer, h: SwingHandlers): () => void {
  const emit = (ev: SwingEvent | null): void => {
    h.onLive?.(swing.live);
    if (ev) h.onEvent?.(ev);
  };
  const down = (e: PointerEvent): void => {
    e.preventDefault();
    const ev = swing.pointerDown(e.clientX, e.clientY, e.timeStamp, e.pointerId);
    if (swing.live.phase === 'backswing') el.setPointerCapture?.(e.pointerId);
    emit(ev);
  };
  const move = (e: PointerEvent): void => {
    emit(swing.pointerMove(e.clientX, e.clientY, e.timeStamp, e.pointerId));
  };
  const up = (e: PointerEvent): void => {
    emit(swing.pointerUp(e.clientX, e.clientY, e.timeStamp, e.pointerId));
  };
  const cancel = (e: PointerEvent): void => {
    emit(swing.cancel(e.pointerId));
  };
  return listen(el, down, move, up, cancel);
}

export function attachAim(el: HTMLElement, aim: AimControl, onAim: (aimRad: number) => void): () => void {
  const localX = (e: PointerEvent): number => {
    const r = el.getBoundingClientRect();
    aim.widthPx = r.width;
    return e.clientX - r.left;
  };
  const down = (e: PointerEvent): void => {
    e.preventDefault();
    aim.pointerDown(localX(e), e.pointerId);
    if (aim.active) el.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent): void => {
    if (aim.active) onAim(aim.pointerMove(localX(e), e.pointerId));
  };
  const up = (e: PointerEvent): void => {
    if (aim.active) onAim(aim.pointerUp(localX(e), e.pointerId));
  };
  const cancel = (e: PointerEvent): void => {
    aim.cancel(e.pointerId);
    onAim(aim.aimRad);
  };
  return listen(el, down, move, up, cancel);
}

type Handler = (e: PointerEvent) => void;

function listen(el: HTMLElement, down: Handler, move: Handler, up: Handler, cancel: Handler): () => void {
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
  };
}
