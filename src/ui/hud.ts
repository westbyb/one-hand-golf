// HUD over the canvas (DESIGN 4.2): display-only info strip and messages up top; aim strip,
// club stepper, map toggle, menu button and the tap catcher in the thumb zone; the menu sheet.
import { el, button, setText, show, type Placer } from './dom';

export interface HudActions {
  clubLonger(): void;
  clubShorter(): void;
  toggleMap(): void;
  openMenu(): void;
  tap(): void; // tap catcher: skip or dismiss
  toggleHand(): void;
  newRound(): void;
  closeMenu(): void;
}

export interface InfoText {
  hole: string;
  par: string;
  yards: string;
  strokes: string;
  toPar: string;
  wind: string;
  windArrowRad: number; // screen rotation of the wind arrow, clockwise from up
  pin: string;
}

export interface MessageText {
  title: string;
  lines: string[];
}

export class Hud {
  readonly root: HTMLDivElement;
  readonly aimStrip: HTMLDivElement;
  private readonly info: Record<keyof Omit<InfoText, 'windArrowRad'>, HTMLSpanElement>;
  private readonly arrow: HTMLSpanElement;
  private lastArrow = NaN;
  private readonly aimLabel: HTMLSpanElement;
  private readonly clubName: HTMLDivElement;
  private readonly clubCarry: HTMLDivElement;
  private readonly mapBtn: HTMLButtonElement;
  private readonly aimingOnly: HTMLElement[];
  private readonly message: HTMLDivElement;
  private readonly msgTitle: HTMLDivElement;
  private readonly msgLines: HTMLDivElement;
  private readonly catcher: HTMLDivElement;
  private readonly catcherHint: HTMLDivElement;
  private readonly sheet: HTMLDivElement;
  private readonly handBtn: HTMLButtonElement;

  constructor(parent: HTMLElement, placer: Placer, a: HudActions) {
    const root = (this.root = el('div', 'ohg-root', parent));
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // Info strip (display only).
    const info = placer.place(el('div', 'ohg-info ohg-panel', root), 'info');
    const r1 = el('div', 'ohg-info-row', info);
    const hole = el('span', 'ohg-strong', r1);
    const par = el('span', '', r1);
    const yards = el('span', '', r1);
    el('span', 'ohg-spacer', r1);
    const strokes = el('span', '', r1);
    const toPar = el('span', 'ohg-topar', r1);
    const r2 = el('div', 'ohg-info-row ohg-sub', info);
    const wind = el('span', '', r2);
    this.arrow = el('span', 'ohg-arrow', r2, '↑');
    el('span', 'ohg-spacer', r2);
    const pin = el('span', '', r2);
    this.info = { hole, par, yards, strokes, toPar, wind, pin };

    // Message card (display only): penalties, holed banner, score flash, hole title.
    this.message = placer.place(el('div', 'ohg-message', root), 'message');
    const card = el('div', 'ohg-message-card ohg-panel', this.message);
    this.msgTitle = el('div', 'ohg-message-title', card);
    this.msgLines = el('div', 'ohg-message-lines', card);
    show(this.message, false);

    // Thumb zone controls.
    this.aimStrip = placer.place(el('div', 'ohg-aim ohg-panel', root), 'aimStrip');
    el('span', 'ohg-aim-end', this.aimStrip, '‹');
    this.aimLabel = el('span', 'ohg-aim-label', this.aimStrip);
    el('span', 'ohg-aim-end', this.aimStrip, '›');
    const minus = placer.place(button('ohg-club-btn', root, '−', a.clubShorter), 'clubMinus');
    minus.setAttribute('aria-label', 'Shorter club');
    const label = placer.place(el('div', 'ohg-club ohg-panel', root), 'clubLabel');
    this.clubName = el('div', 'ohg-club-name', label);
    this.clubCarry = el('div', 'ohg-club-carry', label);
    const plus = placer.place(button('ohg-club-btn', root, '+', a.clubLonger), 'clubPlus');
    plus.setAttribute('aria-label', 'Longer club');
    this.mapBtn = placer.place(button('ohg-map-btn', root, 'Map', a.toggleMap), 'mapButton');
    const menu = placer.place(button('ohg-menu-btn', root, '☰', a.openMenu), 'menuButton');
    menu.setAttribute('aria-label', 'Menu');
    this.aimingOnly = [this.aimStrip, minus, label, plus, this.mapBtn, menu];

    // Tap catcher: the whole thumb zone while something can be skipped or dismissed.
    this.catcher = placer.place(el('div', 'ohg-catcher', root), 'tapCatcher');
    this.catcherHint = el('div', 'ohg-catcher-hint', this.catcher);
    this.catcher.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      a.tap();
    });
    show(this.catcher, false);

    // Menu bottom sheet. The scrim only absorbs touches; the buttons are in the thumb zone.
    this.sheet = el('div', 'ohg-sheet-wrap', root);
    const scrim = el('div', 'ohg-scrim', this.sheet);
    scrim.addEventListener('pointerdown', (e) => e.preventDefault());
    const panel = placer.place(el('div', 'ohg-sheet ohg-panel', this.sheet), 'sheet');
    el('div', 'ohg-sheet-title', panel, 'Menu');
    this.handBtn = placer.place(button('ohg-sheet-btn', this.sheet, '', a.toggleHand), 'sheetHand');
    placer.place(button('ohg-sheet-btn', this.sheet, 'New round', a.newRound), 'sheetNewRound');
    placer.place(button('ohg-sheet-btn ohg-sheet-close', this.sheet, 'Close', a.closeMenu), 'sheetClose');
    show(this.sheet, false);
  }

  setInfo(t: InfoText): void {
    for (const k of Object.keys(this.info) as (keyof typeof this.info)[]) setText(this.info[k], t[k]);
    if (Math.abs(t.windArrowRad - this.lastArrow) > 0.01 || Number.isNaN(this.lastArrow)) {
      this.lastArrow = t.windArrowRad;
      this.arrow.style.transform = `rotate(${t.windArrowRad}rad)`;
    }
  }

  setAim(label: string): void {
    setText(this.aimLabel, label);
  }

  setClub(name: string, carry: string): void {
    setText(this.clubName, name);
    setText(this.clubCarry, carry);
  }

  setMap(on: boolean): void {
    this.mapBtn.classList.toggle('on', on);
  }

  /** Aiming controls are dimmed and inert outside the aiming phase. */
  setAimingEnabled(on: boolean): void {
    for (const e of this.aimingOnly) e.classList.toggle('ohg-off', !on);
  }

  setMessage(m: MessageText | null): void {
    show(this.message, m !== null);
    if (!m) return;
    setText(this.msgTitle, m.title);
    const text = m.lines.join('\n');
    setText(this.msgLines, text);
  }

  /** Shows the tap catcher with a hint, or hides it (null). */
  setCatcher(hint: string | null): void {
    show(this.catcher, hint !== null);
    if (hint !== null) setText(this.catcherHint, hint);
  }

  setMenu(open: boolean, leftHanded: boolean): void {
    show(this.sheet, open);
    setText(this.handBtn, `Hand: ${leftHanded ? 'Left' : 'Right'}`);
  }

  setLeftHanded(left: boolean): void {
    this.root.classList.toggle('ohg-left', left);
  }
}
