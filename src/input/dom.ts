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
    // Every coalesced sample, not just one per frame, so a quick flick still shows its drawn shape.
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    let ev: SwingEvent | null = null;
    for (const p of list.length ? list : [e]) {
      ev = swing.pointerMove(p.clientX, p.clientY, p.timeStamp, e.pointerId);
      if (ev) break;
    }
    emit(ev);
  };
  const up = (e: PointerEvent): void => {
    emit(swing.pointerUp(e.clientX, e.clientY, e.timeStamp, e.pointerId));
  };
  const cancel = (e: PointerEvent): void => {
    emit(swing.cancel(e.pointerId));
  };
  // Capture lost without a pointerup (the browser took the touch): cancel, so the pad never stays
  // stuck in a backswing that ignores new touches. After a normal pointerup this is a no-op.
  const lost = (e: PointerEvent): void => {
    if (swing.live.phase === 'backswing') cancel(e);
  };
  el.addEventListener('lostpointercapture', lost);
  const detach = listen(el, down, move, up, cancel);
  return () => {
    el.removeEventListener('lostpointercapture', lost);
    detach();
  };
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
  const lost = (e: PointerEvent): void => {
    if (aim.active) cancel(e); // capture lost without a pointerup: free the strip for the next touch
  };
  el.addEventListener('lostpointercapture', lost);
  const detach = listen(el, down, move, up, cancel);
  return () => {
    el.removeEventListener('lostpointercapture', lost);
    detach();
  };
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
