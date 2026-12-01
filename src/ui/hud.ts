// HUD over the canvas (DESIGN 4.2): display-only info strip and messages up top; map toggle
// (the club icon is in clubpicker.ts), menu button and the tap catcher in the thumb zone; the menu sheet.
import { el, button, setText, show, type Placer } from './dom';
import { ICON_GREEN, ICON_MAP, ICON_MENU, ICON_VIEW, ICON_WIND, setIcon } from './icons';

export interface HudActions {
  toggleMap(): void;
  toggleGreen(): void; // green view on or off
  toggleView(): void; // bird's eye or player-level camera
  openMenu(): void;
  tap(): void; // tap catcher: skip or dismiss
}

export interface InfoText {
  hole: string;
  par: string;
  yards: string;
  strokes: string;
  toPar: string;
  wind: string;
  windArrowRad: number; // screen rotation of the wind arrow, clockwise from up
  pinLabel: string; // "Pin", or empty once the ball is holed
  pin: string; // distance to the pin, or "Holed"
  rise: string; // pin above or below the ball (arrow and yards), empty when about level
}

export interface MessageText {
  title: string;
  lines: string[];
}

export class Hud {
  readonly root: HTMLDivElement;
  private readonly info: Record<keyof Omit<InfoText, 'windArrowRad'>, HTMLSpanElement>;
  private readonly arrow: HTMLSpanElement;
  private lastArrow = NaN;
  private readonly mapBtn: HTMLButtonElement;
  private readonly greenBtn: HTMLButtonElement;
  private readonly viewBtn: HTMLButtonElement;
  private readonly aimingOnly: HTMLElement[];
  private readonly message: HTMLDivElement;
  private readonly msgTitle: HTMLDivElement;
  private readonly msgLines: HTMLDivElement;
  private readonly catcher: HTMLDivElement;
  private readonly catcherHint: HTMLDivElement;

  constructor(parent: HTMLElement, placer: Placer, a: HudActions) {
    const root = (this.root = el('div', 'ohg-root', parent));
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // Info strip (display only).
    const info = placer.place(el('div', 'ohg-info ohg-panel', root), 'info');
    // Three columns, each a strong line over a dim one: the hole, this shot (pin and wind), the score.
    const col = (cls: string): [HTMLDivElement, HTMLDivElement] => {
      const c = el('div', `ohg-info-col ${cls}`, info);
      return [el('div', 'ohg-info-top', c), el('div', 'ohg-info-sub', c)];
    };
    const [holeTop, holeSub] = col('ohg-info-hole');
    const hole = el('span', '', holeTop);
    const par = el('span', '', holeSub);
    el('span', 'ohg-info-dot', holeSub, '·');
    const yards = el('span', '', holeSub);
    const [shotTop, shotSub] = col('ohg-info-shot');
    const pinLabel = el('span', 'ohg-label', shotTop);
    const pin = el('span', '', shotTop);
    const rise = el('span', 'ohg-info-rise', shotTop);
    this.arrow = el('span', 'ohg-arrow', shotSub);
    this.arrow.innerHTML = ICON_WIND;
    const wind = el('span', '', shotSub);
    const [scoreTop, scoreSub] = col('ohg-info-score');
    const toPar = el('span', 'ohg-topar', scoreTop);
    const strokes = el('span', '', scoreSub);
    this.info = { hole, par, yards, strokes, toPar, wind, pinLabel, pin, rise };

    // Message card (display only): penalties, holed banner, score flash, hole title.
    this.message = placer.place(el('div', 'ohg-message', root), 'message');
    const card = el('div', 'ohg-message-card ohg-panel', this.message);
    this.msgTitle = el('div', 'ohg-message-title', card);
    this.msgLines = el('div', 'ohg-message-lines', card);
    show(this.message, false);

    // Thumb zone controls.
    this.mapBtn = placer.place(button('ohg-map-btn', root, 'Map', a.toggleMap), 'mapButton');
    setIcon(this.mapBtn, ICON_MAP, 'Map');
    this.mapBtn.setAttribute('aria-label', 'Map of the hole');
    this.greenBtn = placer.place(button('ohg-green-btn', root, 'Green', a.toggleGreen), 'greenButton');
    setIcon(this.greenBtn, ICON_GREEN, 'Green');
    this.greenBtn.setAttribute('aria-label', 'Green view');
    const menu = placer.place(button('ohg-menu-btn', root, 'Menu', a.openMenu), 'menuButton');
    setIcon(menu, ICON_MENU, 'Menu');
    menu.setAttribute('aria-label', 'Menu');
    this.viewBtn = placer.place(button('ohg-view-btn', root, 'Low', a.toggleView), 'viewButton');
    setIcon(this.viewBtn, ICON_VIEW, 'Low');
    this.viewBtn.setAttribute('aria-label', 'Player level camera');
    this.aimingOnly = [this.mapBtn, this.greenBtn, menu, this.viewBtn];

    // Tap catcher: the whole thumb zone while something can be skipped or dismissed.
    this.catcher = placer.place(el('div', 'ohg-catcher', root), 'tapCatcher');
    this.catcherHint = el('div', 'ohg-catcher-hint', el('div', 'ohg-catcher-row', this.catcher));
    this.catcher.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      a.tap();
    });
    show(this.catcher, false);
  }

  setInfo(t: InfoText): void {
    for (const k of Object.keys(this.info) as (keyof typeof this.info)[]) setText(this.info[k], t[k]);
    if (Math.abs(t.windArrowRad - this.lastArrow) > 0.01 || Number.isNaN(this.lastArrow)) {
      this.lastArrow = t.windArrowRad;
      this.arrow.style.transform = `rotate(${t.windArrowRad}rad)`;
    }
  }

  setMap(on: boolean): void {
    this.mapBtn.classList.toggle('on', on);
  }

  /** Lit while the green view is on. */
  setGreen(on: boolean): void {
    this.greenBtn.classList.toggle('on', on);
    this.greenBtn.setAttribute('aria-pressed', String(on));
  }

  /** Lit while the player-level camera is on. */
  setView(player: boolean): void {
    this.viewBtn.classList.toggle('on', player);
    this.viewBtn.setAttribute('aria-pressed', String(player));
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
    this.root.classList.toggle('ohg-busy', hint !== null); // nothing to swing at: the pad goes quiet
    if (hint !== null) setText(this.catcherHint, hint);
  }

  /** A bottom sheet is open: the controls under it step aside. */
  setSheetOpen(open: boolean): void {
    this.root.classList.toggle('ohg-sheet-open', open);
  }

  setLeftHanded(left: boolean): void {
    this.root.classList.toggle('ohg-left', left);
  }
}
