// Aim by swiping the course (DESIGN 4.4): a sideways drag on the canvas turns the aim, a tap near
// either side edge nudges it one step. Only while aiming; presses at other times are ignored.
import type { AimControl } from '../input/aim';
import { attachAim } from '../input/dom';

/** Wires the course canvas to the aim control. canAim says whether a press may start now. */
export function attachCourseAim(canvas: HTMLElement, aim: AimControl, canAim: () => boolean): () => void {
  // A capture listener stops the press before the control sees it.
  const gate = (e: PointerEvent): void => {
    if (!canAim()) e.stopImmediatePropagation();
  };
  canvas.addEventListener('pointerdown', gate, { capture: true });
  const detach = attachAim(canvas, aim, () => undefined); // the game reads the aim every frame
  return () => {
    canvas.removeEventListener('pointerdown', gate, { capture: true });
    detach();
  };
}
