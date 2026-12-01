// Control positions and sizes (DESIGN 4.1, 4.2). One table, so the thumb-zone test covers every
// control. Each length is f * (container width or height) + px, in CSS px; left/width use the
// width, top/height use the height. The table is drawn right-handed; left-handed mirrors it.
// Every interactive DOM control must be placed through this table (see place() in dom.ts).

import type { Hand } from '../input/tuning';

export const THUMB_ZONE_TOP = 0.55; // fraction of height where the thumb zone starts (DESIGN 4.1)
export const MIN_TARGET_PX = 48; // smallest allowed touch target side, CSS px (DESIGN 4.1)

export interface Len {
  f: number; // fraction of the container width (left, width) or height (top, height)
  px: number; // CSS px added
}

export interface ControlSpec {
  left: Len;
  top: Len;
  width: Len;
  height: Len;
  interactive: boolean; // takes touches; must sit in the thumb zone and be at least MIN_TARGET_PX
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const L = (f: number, px = 0): Len => ({ f, px });

const G = 16; // side gutter, CSS px
const GAP = 8; // gap between targets, CSS px
const BTN = 56; // preferred touch target side, CSS px
const ROW1 = GAP; // open course band below the thumb zone line: swipe here to aim (courseaim.ts)
const ROW2 = ROW1 + BTN + GAP; // club icon and map
const ROW3 = ROW2 + BTN + GAP; // swing pad starts here
const MAP_FROM_RIGHT = G + BTN; // map button's left edge, px from the right
const CLUB_ICON_W = 2 * BTN + GAP; // club icon button: picture plus name and carry
const CLUB_ICON_FROM_RIGHT = MAP_FROM_RIGHT + GAP + CLUB_ICON_W; // club icon's left edge, px from the right
const GREEN_FROM_RIGHT = CLUB_ICON_FROM_RIGHT + GAP + BTN; // green view button's left edge, px from the right
const CLUB_COLS = 5; // columns in the club picker grid (3 rows hold 14 clubs and Close)
const SHEET_ROWS = 3; // buttons in the menu sheet
const SHEET_TITLE = 48; // sheet title band, CSS px
const SHEET_NOTE = 44; // settings sheet: room for a two-line note under the title, CSS px
const SHEET_BODY = 76; // short sheets (confirm, nine-hole summary): room for three lines of text, CSS px
const INFO_H = 48; // info strip height, CSS px

const Z = THUMB_ZONE_TOP;
/** Width of one of n equal columns inside the gutters. */
const colW = (n: number): Len => L(1 / n, (-2 * G - (n - 1) * GAP) / n);
/** A button in column i of n at a sheet row. */
const colAt = (i: number, n: number, top: Len): ControlSpec => ({
  left: L(i / n, G + (i * (-2 * G - (n - 1) * GAP)) / n + i * GAP), top, width: colW(n), height: L(0, BTN), interactive: true,
});
const sheetRow = (i: number): Len => L(1, -(G + BTN) - (SHEET_ROWS - 1 - i) * (BTN + GAP));
/** A sheet panel that hugs its content: the title band, an optional text band and rows of buttons, from the bottom up. */
const sheetPanel = (rows: number, text = 0): ControlSpec => {
  const h = SHEET_TITLE + text + rows * BTN + (rows - 1) * GAP + G;
  return { left: L(0), top: L(1, -h), width: L(1), height: L(0, h), interactive: false };
};

export const LAYOUT = {
  // Display only (top 55%).
  info: { left: L(0, GAP), top: L(0, GAP), width: L(1, -2 * GAP), height: L(0, INFO_H), interactive: false },
  message: { left: L(0, G), top: L(0.26), width: L(1, -2 * G), height: L(0.22), interactive: false },

  // Thumb zone.
  // Club icon: tap to open the club picker (clubpicker.ts).
  clubIcon: { left: L(1, -CLUB_ICON_FROM_RIGHT), top: L(Z, ROW2), width: L(0, CLUB_ICON_W), height: L(0, BTN), interactive: true },
  mapButton: { left: L(1, -MAP_FROM_RIGHT), top: L(Z, ROW2), width: L(0, BTN), height: L(0, BTN), interactive: true },
  // Green view toggle: look at the green from wherever the ball lies (app.ts).
  greenButton: { left: L(1, -GREEN_FROM_RIGHT), top: L(Z, ROW2), width: L(0, BTN), height: L(0, BTN), interactive: true },
  swingPad: { left: L(0), top: L(Z, ROW3), width: L(1), height: L(1 - Z, -ROW3), interactive: true },
  menuButton: { left: L(1, -(G + BTN)), top: L(1, -(G + BTN)), width: L(0, BTN), height: L(0, BTN), interactive: true },
  // Camera toggle (bird's eye or player level): the corner opposite the menu button.
  viewButton: { left: L(0, G), top: L(1, -(G + BTN)), width: L(0, BTN), height: L(0, BTN), interactive: true },
  // Tap anywhere in the thumb zone: skip the intro, dismiss a message or the score flash.
  tapCatcher: { left: L(0), top: L(Z), width: L(1), height: L(1 - Z), interactive: true },

  // Menu bottom sheet (menu.ts): every page is built from these rows; the panel hugs what the page
  // shows (three rows, three rows under a note, one row under a few lines) or fills the thumb zone (score card).
  sheet: sheetPanel(SHEET_ROWS),
  sheetNote: sheetPanel(SHEET_ROWS, SHEET_NOTE),
  sheetShort: sheetPanel(1, SHEET_BODY),
  sheetFull: { left: L(0), top: L(Z), width: L(1), height: L(1 - Z), interactive: false },
  sheetClose: { left: L(0, G), top: sheetRow(2), width: L(1, -2 * G), height: L(0, BTN), interactive: true },
  confirmNo: colAt(0, 2, sheetRow(2)),
  confirmYes: colAt(1, 2, sheetRow(2)),
  menuScore: colAt(0, 2, sheetRow(0)),
  menuSettings: colAt(1, 2, sheetRow(0)),
  menuNewRound: colAt(0, 2, sheetRow(1)),
  menuSeed: colAt(1, 2, sheetRow(1)),
  cardList: { left: L(0, G), top: L(Z, SHEET_TITLE), width: L(1, -2 * G), height: L(1 - Z, -(SHEET_TITLE + G + 2 * (BTN + GAP))), interactive: true },
  cardShare: { left: L(0, G), top: sheetRow(1), width: L(1, -2 * G), height: L(0, BTN), interactive: true }, // shares the selected score card row
  setHand: colAt(0, 3, sheetRow(1)),
  setSound: colAt(1, 3, sheetRow(1)),
  setHaptics: colAt(2, 3, sheetRow(1)),
  // Hole difficulty tier for new rounds (settings page, top row).
  setTierEasy: colAt(0, 4, sheetRow(0)),
  setTierMedium: colAt(1, 4, sheetRow(0)),
  setTierHard: colAt(2, 4, sheetRow(0)),
  setTierPro: colAt(3, 4, sheetRow(0)),
  seedInput: { left: L(0, G), top: sheetRow(0), width: L(2 / 3, (-2 * G - 2 * GAP) * 2 / 3 + GAP), height: L(0, BTN), interactive: true },
  seedGo: colAt(2, 3, sheetRow(0)),
  seedEndless: colAt(0, 3, sheetRow(1)),
  seedDaily: colAt(1, 3, sheetRow(1)),
  seedShare: colAt(2, 3, sheetRow(1)),

  // Club picker sheet (clubpicker.ts): longest club first, row by row; Close in the last cell.
  clubPick0: colAt(0, CLUB_COLS, sheetRow(0)),
  clubPick1: colAt(1, CLUB_COLS, sheetRow(0)),
  clubPick2: colAt(2, CLUB_COLS, sheetRow(0)),
  clubPick3: colAt(3, CLUB_COLS, sheetRow(0)),
  clubPick4: colAt(4, CLUB_COLS, sheetRow(0)),
  clubPick5: colAt(0, CLUB_COLS, sheetRow(1)),
  clubPick6: colAt(1, CLUB_COLS, sheetRow(1)),
  clubPick7: colAt(2, CLUB_COLS, sheetRow(1)),
  clubPick8: colAt(3, CLUB_COLS, sheetRow(1)),
  clubPick9: colAt(4, CLUB_COLS, sheetRow(1)),
  clubPick10: colAt(0, CLUB_COLS, sheetRow(2)),
  clubPick11: colAt(1, CLUB_COLS, sheetRow(2)),
  clubPick12: colAt(2, CLUB_COLS, sheetRow(2)),
  clubPick13: colAt(3, CLUB_COLS, sheetRow(2)),
  clubPickClose: colAt(4, CLUB_COLS, sheetRow(2)),
} satisfies Record<string, ControlSpec>;

export type ControlId = keyof typeof LAYOUT;

/** Pairs that swap places when mirrored (none at the moment). */
const SWAP_ON_MIRROR: Partial<Record<ControlId, ControlId>> = {};

/** The spec a control uses for a hand, and whether it is mirrored. */
export function specFor(id: ControlId, hand: Hand): { spec: ControlSpec; mirrored: boolean } {
  if (hand === 'right') return { spec: LAYOUT[id], mirrored: false };
  return { spec: LAYOUT[SWAP_ON_MIRROR[id] ?? id], mirrored: true };
}

const len = (l: Len, dim: number): number => l.f * dim + l.px;

/** Rectangle in CSS px for a container of w x h. */
export function resolveRect(id: ControlId, w: number, h: number, hand: Hand): Rect {
  const { spec, mirrored } = specFor(id, hand);
  const rw = len(spec.width, w);
  const x = len(spec.left, w);
  return { x: mirrored ? w - x - rw : x, y: len(spec.top, h), w: rw, h: len(spec.height, h) };
}

const css = (l: Len): string => `calc(${l.f * 100}% + ${l.px}px)`;

/** Inline style for a control: percentages of its container plus px, mirrored with right:. */
export function cssFor(id: ControlId, hand: Hand): Record<'left' | 'right' | 'top' | 'width' | 'height', string> {
  const { spec, mirrored } = specFor(id, hand);
  const x = css(spec.left);
  return {
    left: mirrored ? 'auto' : x,
    right: mirrored ? x : 'auto',
    top: css(spec.top),
    width: css(spec.width),
    height: css(spec.height),
  };
}
