// Small line icons for the HUD buttons and the info strip, drawn in currentColor (24 x 24 view box).
import { el } from './dom';

const svg = (body: string, cls = 'ohg-icon'): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** Whole-hole overview: a folded map. */
export const ICON_MAP = svg('<path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5z"/><path d="M9 4.5v13M15 6.5v13"/>');
/** Green view: a flag standing on the green. */
export const ICON_GREEN = svg('<ellipse cx="12" cy="18" rx="8.5" ry="3"/><path d="M10 18V3.5"/><path d="M10 4l7 2.6-7 2.6z" fill="currentColor"/>');
/** Player-level camera: an eye. */
export const ICON_VIEW = svg('<path d="M2.5 12c2.6-4.4 5.8-6.5 9.5-6.5s6.9 2.1 9.5 6.5c-2.6 4.4-5.8 6.5-9.5 6.5S5.1 16.4 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>');
/** Menu: three lines. */
export const ICON_MENU = svg('<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>');
/** Wind arrow, pointing up before it is turned to the wind. */
export const ICON_WIND = svg('<path d="M12 20V4.5M6 10.5l6-6 6 6"/>', 'ohg-wind');

/** Fills a button with an icon above a small label. */
export function setIcon(b: HTMLElement, icon: string, label: string): void {
  b.textContent = '';
  b.classList.add('ohg-iconbtn');
  el('span', 'ohg-iconbtn-art', b).innerHTML = icon;
  el('span', 'ohg-iconbtn-label', b, label);
}
