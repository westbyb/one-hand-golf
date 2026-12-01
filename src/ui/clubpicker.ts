// Club icon and club picker (DESIGN 4.2): a button on the thumb's side showing a picture of the
// club in hand with its name and carry; tapping it opens a sheet of every club to choose from.
import type { Club } from '../core/types';
import { CLUBS } from '../sim';
import { el, button, setText, show, type Placer } from './dom';
import { shortClubName } from './format';
import type { ControlId } from './layout';

export interface ClubPickerHost {
  open(): void; // the icon was tapped: the host checks the phase and calls show()
  pick(index: number): void; // a club in CLUBS was chosen
  close(): void; // dismissed without choosing
}

/** Layout ids of the picker cells, one per club in CLUBS order. */
const PICK_IDS: readonly ControlId[] = [
  'clubPick0', 'clubPick1', 'clubPick2', 'clubPick3', 'clubPick4',
  'clubPick5', 'clubPick6', 'clubPick7', 'clubPick8', 'clubPick9',
  'clubPick10', 'clubPick11', 'clubPick12', 'clubPick13',
];

export type ClubKind = 'wood' | 'iron' | 'wedge' | 'putter';

/** Which head shape a club is drawn with. */
export function clubKind(c: Club): ClubKind {
  if (c.isPutter) return 'putter';
  if (c.id === 'driver' || (c.id.endsWith('w') && /^\d/.test(c.id))) return 'wood';
  if (/^\d/.test(c.id)) return 'iron';
  return 'wedge';
}

// Icon drawing, in a 40 x 40 view box: the shaft runs down from the top right to the head.
const SHAFT_TOP = '31,3';
const WOOD_RX_PER_YD = 0.045; // wood head half-width per yard of carry (driver biggest)
const BLADE_H_BASE = 5; // iron and wedge blade height at zero loft
const BLADE_H_PER_DEG = 0.16; // extra blade height per degree of loft (wedges look taller)

/** Inline SVG of the club's head and shaft, drawn in currentColor. */
export function clubIconSvg(c: Club): string {
  const kind = clubKind(c);
  let head: string;
  let hosel: string;
  if (kind === 'wood') {
    const rx = (c.carryYd * WOOD_RX_PER_YD).toFixed(1);
    head = `<ellipse cx="16" cy="31" rx="${rx}" ry="6"/>`;
    hosel = '23,27';
  } else if (kind === 'putter') {
    head = '<rect x="5" y="29" width="22" height="6" rx="2"/>';
    hosel = '22,29';
  } else {
    const h = BLADE_H_BASE + ((c.loftRad * 180) / Math.PI) * BLADE_H_PER_DEG;
    const top = (35 - h).toFixed(1);
    head = `<path d="M23 26 L25 33 Q25 35 22 35 L8 36 Q5 36 5 33 L6 ${top} Z"/>`;
    hosel = '23,27';
  }
  return (
    `<svg class="ohg-clubicon-svg" viewBox="0 0 40 40" aria-hidden="true">` +
    `<polyline points="${SHAFT_TOP} ${hosel}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>` +
    `<g fill="currentColor">${head}</g></svg>`
  );
}

export class ClubPicker {
  readonly icon: HTMLButtonElement;
  private readonly iconArt: HTMLSpanElement;
  private readonly iconName: HTMLSpanElement;
  private readonly iconCarry: HTMLSpanElement;
  private readonly wrap: HTMLDivElement;
  private readonly picks: { btn: HTMLButtonElement; carry: HTMLSpanElement }[] = [];
  private shownId = '';

  constructor(parent: HTMLElement, placer: Placer, host: ClubPickerHost) {
    this.icon = placer.place(button('ohg-clubicon', parent, '', () => host.open()), 'clubIcon');
    this.icon.setAttribute('aria-label', 'Choose club');
    this.iconArt = el('span', 'ohg-clubicon-art', this.icon);
    const text = el('span', 'ohg-clubicon-text', this.icon);
    this.iconName = el('span', 'ohg-club-name', text);
    this.iconCarry = el('span', 'ohg-club-carry', text);

    this.wrap = el('div', 'ohg-sheet-wrap', parent);
    const scrim = el('div', 'ohg-scrim', this.wrap);
    scrim.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      host.close();
    });
    const panel = placer.place(el('div', 'ohg-sheet ohg-panel', this.wrap), 'sheet');
    const head = el('div', 'ohg-sheet-head', panel);
    el('div', 'ohg-sheet-title', head, 'Choose a club');
    el('div', 'ohg-sheet-aside', head, 'Carry from this lie');
    CLUBS.forEach((c, i) => {
      const btn = placer.place(button('ohg-sheet-btn ohg-clubpick', this.wrap, '', () => host.pick(i)), PICK_IDS[i]);
      btn.setAttribute('aria-label', c.name);
      el('span', 'ohg-clubpick-art', btn).innerHTML = clubIconSvg(c);
      el('span', 'ohg-clubpick-name', btn, shortClubName(c));
      this.picks.push({ btn, carry: el('span', 'ohg-clubpick-carry', btn) });
    });
    const closeBtn = placer.place(button('ohg-sheet-btn ohg-sheet-close', this.wrap, 'Close', () => host.close()), 'clubPickClose');
    closeBtn.classList.add('ohg-clubpick-close');
    show(this.wrap, false);
  }

  /** Refreshes the icon for the club in hand; dimmed and inert when not aiming. */
  update(c: Club, carry: string, enabled: boolean): void {
    if (c.id !== this.shownId) {
      this.shownId = c.id;
      this.iconArt.innerHTML = clubIconSvg(c);
    }
    setText(this.iconName, shortClubName(c));
    setText(this.iconCarry, carry);
    this.icon.classList.toggle('ohg-off', !enabled);
  }

  /** Opens the sheet with the club in hand lit and each club's carry from this lie. */
  show(current: number, carry: (c: Club) => string): void {
    CLUBS.forEach((c, i) => {
      setText(this.picks[i].carry, carry(c));
      this.picks[i].btn.classList.toggle('on', i === current);
    });
    show(this.wrap, true);
  }

  hide(): void {
    show(this.wrap, false);
  }
}
