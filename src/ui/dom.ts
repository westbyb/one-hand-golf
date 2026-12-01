// Small DOM helpers. Controls are positioned only through the layout table (layout.ts).
import type { Hand } from '../input/tuning';
import { cssFor, type ControlId } from './layout';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** Keeps placed elements in step with the layout table and the handedness setting. */
export class Placer {
  private readonly placed: [HTMLElement, ControlId][] = [];

  constructor(private hand: Hand) {}

  place<T extends HTMLElement>(e: T, id: ControlId): T {
    this.placed.push([e, id]);
    this.apply(e, id);
    return e;
  }

  /** Moves an element that is already placed to another table entry (a sheet panel changing size). */
  move(e: HTMLElement, id: ControlId): void {
    const entry = this.placed.find((p) => p[0] === e);
    if (!entry || entry[1] === id) return;
    entry[1] = id;
    this.apply(e, id);
  }

  setHand(hand: Hand): void {
    this.hand = hand;
    for (const [e, id] of this.placed) this.apply(e, id);
  }

  private apply(e: HTMLElement, id: ControlId): void {
    e.style.position = 'absolute';
    Object.assign(e.style, cssFor(id, this.hand));
    e.dataset.control = id;
  }
}

/** Sets text only when it changed (the HUD refreshes every frame). */
export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

/** Shows or hides an element. */
export function show(e: HTMLElement, on: boolean): void {
  const v = on ? '' : 'none';
  if (e.style.display !== v) e.style.display = v;
}

/** A button that acts on a tap (pointer or keyboard click). */
export function button(cls: string, parent: HTMLElement, label: string, onTap: () => void): HTMLButtonElement {
  const b = el('button', `ohg-btn ${cls}`, parent);
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', (e) => {
    e.preventDefault();
    onTap();
  });
  return b;
}
