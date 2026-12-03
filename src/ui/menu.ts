// Menu bottom sheet (DESIGN 4.1, 4.4, 7): main page, score card, settings, course seed and modes,
// new-round confirmation and the nine-hole summary. Every control comes from the layout table.
import type { CourseTheme, Tier } from '../core/types';
import type { Mode, NineSummary, ScoreCard, Settings } from '../game';
import { THEMED_HOLES, buildSeedLink, seedFromText } from '../game';
import { button, el, setText, show, type Placer } from './dom';
import type { ControlId } from './layout';
import { courseLabel, holesLabel, modeLabel, roundInProgress, scoreRows, settingsText, shareLink, summaryLines, tierLabel, totalLine } from './menulogic';

export interface MenuHost {
  settings(): Settings;
  setSettings(s: Settings): void; // apply at once and save
  card(): ScoreCard;
  course(): { seed: number; mode: Mode; strokes: number; holeIndex: number; tier: Tier; woods: boolean; theme: CourseTheme | null };
  startCourse(mode: Mode, seed?: number): void; // endless: fresh seed, daily: today's, seeded: seed
  dismissSummary(): void;
  onClose(): void;
}

type Page = 'main' | 'card' | 'settings' | 'seed' | 'confirm' | 'summary';

const NOTE_MS = 2500; // how long "Link copied" stays in the title

/** The panel each page sits on: it hugs the page's rows, or fills the thumb zone for the score card. */
const PANEL: Record<Page, ControlId> = { main: 'sheet', seed: 'sheet', settings: 'sheetNote', card: 'sheetFull', confirm: 'sheetShort', summary: 'sheetShort' };

/** A two-line settings button: a small label over its value. */
function tile(b: HTMLButtonElement, label: string, value: string): void {
  if (!b.firstElementChild) {
    el('span', 'ohg-tile-label', b);
    el('span', 'ohg-tile-value', b);
  }
  setText(b.children[0] as HTMLElement, label);
  setText(b.children[1] as HTMLElement, value);
}

export class Menu {
  private readonly wrap: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly aside: HTMLDivElement; // dim note beside the title: the course, the running total
  private readonly body: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly handBtn: HTMLButtonElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly hapticsBtn: HTMLButtonElement;
  private readonly woodsBtn: HTMLButtonElement; // Trees: normal or heavy (woods holes)
  private readonly tierBtns: [Tier, HTMLButtonElement][];
  private readonly pages = new Map<Page, HTMLElement[]>();
  private page: Page = 'main';
  private pending: { mode: Mode; seed?: number } | null = null;
  private tierAsk: string | null = null; // set while the confirm page asks about switching to these holes (their holesLabel)
  private tierDeclined: string | null = null; // holes the player already said "not now" to this visit
  private summary: NineSummary | null = null;
  private note = '';
  private noteTimer = 0;
  private selHole: number | undefined; // score card row that Share sends
  private readonly cardShareBtn: HTMLButtonElement;

  constructor(parent: HTMLElement, private readonly placer: Placer, private readonly host: MenuHost) {
    this.wrap = el('div', 'ohg-sheet-wrap', parent);
    const scrim = el('div', 'ohg-scrim', this.wrap);
    scrim.addEventListener('pointerdown', (e) => e.preventDefault());
    const panel = (this.panel = placer.place(el('div', 'ohg-sheet ohg-panel', this.wrap), 'sheet'));
    const head = el('div', 'ohg-sheet-head', panel);
    this.title = el('div', 'ohg-sheet-title', head);
    this.aside = el('div', 'ohg-sheet-aside', head);
    this.body = el('div', 'ohg-sheet-body', panel);

    const btn = (id: ControlId, label: string, tap: () => void): HTMLButtonElement =>
      placer.place(button('ohg-sheet-btn', this.wrap, label, tap), id);
    const sc = btn('menuScore', 'Score card', () => this.go('card'));
    const se = btn('menuSettings', 'Settings', () => this.go('settings'));
    const nr = btn('menuNewRound', 'New round', () => this.request('endless'));
    const sd = btn('menuSeed', 'Course seed', () => this.go('seed'));
    this.closeBtn = btn('sheetClose', 'Close', () => this.back());
    this.closeBtn.classList.add('ohg-sheet-close');

    this.list = placer.place(el('div', 'ohg-sheet-list', this.wrap), 'cardList');

    this.cardShareBtn = btn('cardShare', 'Share this hole', () => void this.share(this.selHole));
    this.handBtn = btn('setHand', '', () => this.change({ leftHanded: !this.host.settings().leftHanded }));
    this.soundBtn = btn('setSound', '', () => this.change({ sound: !this.host.settings().sound }));
    this.hapticsBtn = btn('setHaptics', '', () => this.change({ haptics: !this.host.settings().haptics }));
    const tierBtn = (id: ControlId, tier: Tier): [Tier, HTMLButtonElement] => [tier, btn(id, '', () => this.change({ tier }))];
    this.woodsBtn = btn('setWoods', '', () => this.change({ woods: !this.host.settings().woods }));
    for (const b of [this.handBtn, this.soundBtn, this.hapticsBtn, this.woodsBtn]) b.classList.add('ohg-tile');
    this.tierBtns = [tierBtn('setTierEasy', 'easy'), tierBtn('setTierMedium', 'medium'), tierBtn('setTierHard', 'hard'), tierBtn('setTierPro', 'pro')];
    for (const [, b] of this.tierBtns) b.classList.add('ohg-tile', 'ohg-tier');

    this.input = placer.place(el('input', 'ohg-sheet-input', this.wrap), 'seedInput');
    this.input.type = 'text';
    this.input.inputMode = 'numeric';
    this.input.placeholder = 'Seed';
    this.input.setAttribute('aria-label', 'Course seed');
    this.input.autocomplete = 'off';
    const goSeed = (): void => {
      const s = seedFromText(this.input.value);
      if (s !== null) this.request('seeded', s);
    };
    const go = btn('seedGo', 'Go', goSeed);
    this.input.enterKeyHint = 'go';
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') goSeed(); // the keyboard's own Go key works too
    });
    const en = btn('seedEndless', 'Endless', () => this.request('endless'));
    const da = btn('seedDaily', 'Daily', () => this.request('daily'));
    const sh = btn('seedShare', 'Share', () => void this.share());
    const no = btn('confirmNo', 'Not now', () => this.decline());
    const yes = btn('confirmYes', 'Start new', () => this.confirm());
    yes.classList.add('ohg-sheet-accent');

    this.pages.set('main', [sc, se, nr, sd, this.closeBtn]);
    this.pages.set('card', [this.list, this.cardShareBtn, this.closeBtn]);
    this.pages.set('settings', [...this.tierBtns.map(([, b]) => b), this.handBtn, this.soundBtn, this.hapticsBtn, this.woodsBtn, this.closeBtn]);
    this.pages.set('seed', [this.input, go, en, da, sh, this.closeBtn]);
    this.pages.set('confirm', [no, yes]);
    this.pages.set('summary', [this.closeBtn]);
    show(this.wrap, false);
  }

  get isOpen(): boolean {
    return this.wrap.style.display !== 'none';
  }

  open(): void {
    this.summary = null;
    this.tierDeclined = null;
    this.tierAsk = null;
    this.go('main');
    show(this.wrap, true);
  }

  close(): void {
    if (!this.isOpen) return;
    if (this.askTier()) return; // a new difficulty was picked: ask before leaving
    show(this.wrap, false);
    this.input.blur();
    this.host.onClose();
  }

  /** The nine-hole card: shown by the game after every ninth hole, one tap (Continue) dismisses it. */
  showSummary(n: NineSummary): void {
    this.summary = n;
    this.go('summary');
    show(this.wrap, true);
  }

  get summaryOpen(): boolean {
    return this.isOpen && this.page === 'summary';
  }

  // ---------------------------------------------------------------- pages

  private back(): void {
    if (this.page === 'summary') {
      show(this.wrap, false);
      this.summary = null;
      this.host.dismissSummary();
    } else if (this.page === 'main') this.close();
    else if (this.page === 'settings' && this.askTier()) return;
    else this.go('main');
  }

  /** When the chosen difficulty differs from the round in play, offers a new round on it. */
  private askTier(): boolean {
    const s = this.host.settings();
    const c = this.host.course();
    const want = holesLabel(s.tier, s.woods);
    if (this.page === 'confirm' || this.page === 'summary' || (s.tier === c.tier && s.woods === c.woods) || want === this.tierDeclined) return false;
    if (!roundInProgress({ strokes: c.strokes, holeIndex: c.holeIndex, played: this.host.card().played })) {
      this.start(c.mode, c.mode === 'seeded' ? c.seed : undefined); // nothing to lose: switch quietly
      return true;
    }
    this.tierAsk = want;
    this.pending = { mode: c.mode, seed: c.mode === 'seeded' ? c.seed : undefined };
    this.go('confirm');
    return true;
  }

  private decline(): void {
    if (this.tierAsk) {
      this.tierDeclined = this.tierAsk;
      this.tierAsk = null;
      this.pending = null;
      this.close();
    } else this.go('main');
  }

  private go(page: Page): void {
    this.page = page;
    for (const [p, els] of this.pages) for (const e of els) if (p !== page) show(e, false);
    for (const e of this.pages.get(page) ?? []) show(e, true);
    this.placer.move(this.panel, PANEL[page]);
    const h = this.host.course();
    let title = 'Menu';
    let aside = '';
    let body = '';
    let close = 'Back';
    if (page === 'main') {
      aside = courseLabel(h.mode, h.tier, h.woods, h.holeIndex < THEMED_HOLES ? h.theme : null);
      close = 'Close';
    } else if (page === 'card') {
      const card = this.host.card();
      title = 'Score card';
      aside = card.played === 0 ? '' : totalLine(card);
      this.fillList(card);
    } else if (page === 'settings') {
      title = 'Settings';
      body = settingsText(this.host.settings().tier, h.tier, this.host.settings().woods, h.woods);
      this.syncSettings();
    } else if (page === 'seed') {
      title = 'Course seed';
      aside = modeLabel(h.mode);
      this.input.value = String(h.seed);
    } else if (page === 'confirm') {
      title = this.tierAsk ? `Play ${this.tierAsk} holes?` : 'Start a new round?';
      body = this.tierAsk ? `Start a new round on ${this.tierAsk}.
Your current round will be lost.` : 'Your current round will be lost.';
    } else if (this.summary) {
      title = 'Nine holes done';
      body = summaryLines(this.summary).join('\n');
      close = 'Continue';
    }
    setText(this.title, this.note && (page === 'seed' || page === 'card') ? this.note : title);
    setText(this.aside, aside);
    setText(this.body, body);
    setText(this.closeBtn, close);
  }

  private fillList(card: ScoreCard): void {
    this.list.textContent = '';
    const rows = scoreRows(card);
    if (!rows.some((r) => r.hole === this.selHole)) this.selHole = rows.length ? rows[rows.length - 1].hole : undefined;
    this.cardShareBtn.disabled = this.selHole === undefined;
    setText(this.cardShareBtn, this.selHole === undefined ? 'Share a hole' : `Share hole ${this.selHole}`);
    if (rows.length === 0) el('div', 'ohg-sheet-empty', this.list, 'No holes finished yet.');
    for (const r of rows) {
      const row = el('div', 'ohg-sheet-row', this.list);
      el('span', 'ohg-sheet-hole', row, `Hole ${r.hole}`);
      el('span', 'ohg-sheet-dim', row, `Par ${r.par}`);
      el('span', 'ohg-sheet-strokes', row, `${r.strokes}`);
      el('span', 'ohg-sheet-dim ohg-sheet-name', row, r.name);
      el('span', 'ohg-strong ohg-sheet-topar', row, r.toPar);
      row.classList.toggle('ohg-sheet-sel', r.hole === this.selHole);
      row.addEventListener('click', () => {
        this.selHole = r.hole;
        this.fillList(card);
      });
    }
    this.list.scrollTop = this.list.scrollHeight; // newest holes in view
  }

  // ---------------------------------------------------------------- settings

  private change(patch: Partial<Settings>): void {
    this.host.setSettings({ ...this.host.settings(), ...patch });
    this.syncSettings();
  }

  private syncSettings(): void {
    const s = this.host.settings();
    const set = (b: HTMLButtonElement, name: string, on: boolean, text: string): void => {
      tile(b, name, text);
      b.classList.toggle('on', on);
    };
    set(this.handBtn, 'Hand', false, s.leftHanded ? 'Left' : 'Right');
    set(this.soundBtn, 'Sound', s.sound, s.sound ? 'On' : 'Off');
    set(this.hapticsBtn, 'Haptics', s.haptics, s.haptics ? 'On' : 'Off');
    for (const [tier, b] of this.tierBtns) set(b, 'Holes', s.tier === tier, tierLabel(tier));
    set(this.woodsBtn, 'Trees', s.woods, s.woods ? 'Heavy' : 'Normal');
    const c = this.host.course();
    if (this.page === 'settings') setText(this.body, settingsText(s.tier, c.tier, s.woods, c.woods));
  }

  // ---------------------------------------------------------------- modes

  /** Starts a course now, or asks first when a round is in progress. */
  private request(mode: Mode, seed?: number): void {
    const c = this.host.course();
    if (roundInProgress({ strokes: c.strokes, holeIndex: c.holeIndex, played: this.host.card().played })) {
      this.pending = { mode, seed };
      this.go('confirm');
    } else this.start(mode, seed);
  }

  private confirm(): void {
    const p = this.pending;
    this.pending = null;
    this.tierAsk = null;
    if (p) this.start(p.mode, p.seed);
    else this.go('main');
  }

  private start(mode: Mode, seed?: number): void {
    this.input.blur(); // drop the on-screen keyboard
    show(this.wrap, false);
    this.host.startCourse(mode, seed);
    this.host.onClose();
  }

  /** Shares a link to this course; with a hole number the link opens on that hole. */
  private async share(hole?: number): Promise<void> {
    const c = this.host.course();
    const url = buildSeedLink(location.href, c.seed, { tier: c.tier, hole, woods: c.woods, theme: c.theme });
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    const r = await shareLink(
      {
        share: typeof nav.share === 'function' ? (d) => nav.share!(d) : undefined,
        writeText: navigator.clipboard ? (t) => navigator.clipboard.writeText(t) : undefined,
      },
      'One Hand Golf course',
      url,
    );
    this.note = r === 'copied' ? 'Link copied' : r === 'failed' ? 'Could not share the link' : '';
    if ((this.page === 'seed' || this.page === 'card') && this.note) {
      setText(this.title, this.note);
      window.clearTimeout(this.noteTimer);
      this.noteTimer = window.setTimeout(() => {
        this.note = '';
        if (this.page === 'seed') setText(this.title, 'Course seed');
        else if (this.page === 'card') setText(this.title, 'Score card');
      }, NOTE_MS);
    }
  }
}
