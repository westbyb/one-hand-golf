// The playable game: round state machine (src/game) driven by a fixed 120 Hz simulation and a
// requestAnimationFrame render with interpolation (DESIGN 10.4), behind the one-thumb HUD.
import { Surface, type BallEvent, type BallState, type Club, type SwingResult, type Vec2 } from '../core/types';
import {
  Round, carryOverGround, clearRound, dailySeed, dailyTheme, dateKey, effectiveCarry, loadRound, loadSettings, newCard, parseHoleParam, parseSeedParam, parseThemeParam, parseTierParam, parseWoodsParam, roundExpired, saveRound, saveSettings, savedRoundDay,
  THEMED_HOLES, type KeyValueStorage, type Mode, type Settings, type ShotOutcome,
} from '../game';
import { AimControl, wrapAngle } from '../input/aim';
import type { Hand } from '../input/tuning';
import { createRenderer, type CameraMode, type PuttPathView, type Renderer } from '../render';
import { CLUBS, groundHeightAt, launchBall, stepBall } from '../sim';
import { createAudio } from '../audio';
import { DT, MAX_SHOT_SECONDS } from '../sim/tuning';
import { Placer } from './dom';
import { attachCourseAim } from './courseaim';
import { formatDistance, formatRise, formatToPar, scoreName, shortClubName } from './format';
import { Hud, type MessageText } from './hud';
import { ClubPicker } from './clubpicker';
import { FixedStep } from './loop';
import { Menu } from './menu';
import { themeIntro } from './menulogic';
import { GIMME_NOTE, padPutt, puttAimYd, PuttLine } from './putting';
import { SwingPad } from './swingpad';
import { attachSpinPad } from './spinpad';
import * as T from './tuning';
import './styles.css';

const SEED_PARAM = 'seed';

/** localStorage, or a throwaway in-memory store when it is blocked (private mode, sandbox). */
function safeStorage(): KeyValueStorage {
  try {
    const s = window.localStorage;
    const probe = '__ohg_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  }
}

function freshSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] >>> 0;
}

const restBall = (p: Vec2, phase: BallState['phase'] = 'rest'): BallState => ({
  pos: { x: p.x, y: p.y }, z: 0, vel: { x: 0, y: 0 }, vz: 0, spin: 0, phase,
});

const copyBall = (from: BallState, to: BallState): void => {
  to.pos.x = from.pos.x;
  to.pos.y = from.pos.y;
  to.z = from.z;
  to.vel.x = from.vel.x;
  to.vel.y = from.vel.y;
  to.phase = from.phase;
};

interface IntroPath {
  pts: Vec2[]; // cup first, tee last
  cum: number[]; // yards along the path to each point
  total: number;
  speed: number; // yards per second
}

export class Game {
  private readonly storage = safeStorage();
  private settings: Settings;
  private readonly audio = createAudio(() => this.settings);
  private round: Round;
  private readonly renderer: Renderer;
  private readonly placer: Placer;
  private readonly hud: Hud;
  private readonly clubs: ClubPicker;
  private readonly pad: SwingPad;
  private readonly menu: Menu;
  private readonly aim = new AimControl();
  private readonly loop = new FixedStep(DT, T.MAX_FRAME_S, T.MAX_STEPS_PER_FRAME);

  private shownHole = ''; // seed:index the renderer holds
  private clubIndex = 0;
  private mapOn = false;
  private greenOn = false; // green view: look at the green from wherever the ball lies
  private menuOpen = false;
  private phaseTime = 0; // seconds in the current round phase (or sub-step)
  private lastFrame = NaN;
  private now = 0;

  // Ball in motion: the latest fixed step, the one before it, and the blended copy drawn.
  private ball: BallState = restBall({ x: 0, y: 0 });
  private prevBall: BallState = restBall({ x: 0, y: 0 });
  private drawBall: BallState = restBall({ x: 0, y: 0 });
  private events: BallEvent[] = [];
  private shotTime = 0;
  private shotAim = 0;
  private shotClub: Club = CLUBS[0];
  private stoppedFor = -1; // seconds since the ball stopped, -1 while it moves

  private intro: IntroPath | null = null;
  private readonly introFocus: BallState = restBall({ x: 0, y: 0 });
  private message: MessageText | null = null;

  constructor(canvas: HTMLCanvasElement, hudParent: HTMLElement) {
    this.settings = loadSettings(this.storage);
    this.renderer = createRenderer(canvas);
    this.placer = new Placer(this.hand);
    this.hud = new Hud(hudParent, this.placer, {
      toggleMap: () => this.toggleMap(),
      toggleGreen: () => this.toggleGreen(),
      openMenu: () => this.setMenu(true),
      tap: () => this.tap(),
    });
    this.pad = new SwingPad(this.hud.root, this.placer, this.hand, {
      canStart: () => this.round.phase === 'aiming' && !this.menuOpen,
      onBegin: () => this.beginSwing(),
      onFire: (r) => this.fire(r),
      onCancel: () => this.cancelSwing(),
      onFull: () => this.audio.play('full'),
    });
    attachSpinPad(this.pad.el, () => (this.round.phase === 'ballMoving' ? this.ball : null));
    this.menu = new Menu(this.hud.root, this.placer, {
      settings: () => this.settings,
      setSettings: (s) => this.applySettings(s),
      card: () => this.round.card,
      course: () => ({ seed: this.round.seed, mode: this.round.mode, strokes: this.round.strokes, holeIndex: this.round.holeIndex, tier: this.round.tier, woods: this.round.woods, theme: this.round.theme }),
      startCourse: (mode, seed) => this.startCourse(mode, seed),
      dismissSummary: () => {
        this.menuOpen = false; // the summary sheet set it; leaving it on would freeze the next hole
        this.toNextHole();
      },
      onClose: () => void (this.menuOpen = false),
    });
    this.clubs = new ClubPicker(this.hud.root, this.placer, { open: () => this.setClubPicker(true), pick: (i) => this.pickClub(i), close: () => this.setClubPicker(false) });
    this.hud.setLeftHanded(this.settings.leftHanded);

    attachCourseAim(canvas, this.aim, () => this.round.phase === 'aiming' && !this.menuOpen); // swipe the course to aim

    this.round = this.initialRound();
    this.enterRound();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden') return;
      // A backswing held while the page hides may never get its pointerup: drop it, no stroke.
      this.pad.abort();
      this.cancelSwing();
      this.save();
    });
    requestAnimationFrame((ms) => this.frame(ms));
  }

  private get hand(): Hand {
    return this.settings.leftHanded ? 'left' : 'right';
  }

  private get club(): Club {
    return CLUBS[this.clubIndex];
  }

  // ---------------------------------------------------------------- round setup

  private initialRound(): Round {
    const urlSeed = parseSeedParam(location.search);
    const today = dateKey(new Date());
    const saved = loadRound(this.storage);
    // Endless and daily rounds are a day's course: coming back on a new day opens a fresh one on hole 1.
    const expired = saved !== null && roundExpired(saved.mode, savedRoundDay(this.storage), today);
    if (saved && !expired && (urlSeed === null || saved.seed === urlSeed)) return saved;
    if (urlSeed !== null) {
      // A shared link may carry the tier and hole it was shared from.
      const linkTier = parseTierParam(location.search);
      const tier = linkTier ?? this.settings.tier;
      // A link with a tier says exactly which holes it means; a bare seed plays the player's own settings.
      const woods = parseWoodsParam(location.search) || (linkTier === null && this.settings.woods);
      return Round.start({ mode: 'seeded', seed: urlSeed, card: newCard(saved?.card.bests), tier, woods, theme: parseThemeParam(location.search), holeIndex: parseHoleParam(location.search) });
    }
    if (expired && saved.mode === 'daily') {
      return Round.start({ mode: 'daily', seed: dailySeed(today), card: newCard(saved.card.bests), tier: this.settings.tier, woods: this.settings.woods, theme: dailyTheme(today) });
    }
    return Round.start({ mode: 'endless', seed: freshSeed(), card: newCard(saved?.card.bests), tier: this.settings.tier, woods: this.settings.woods, theme: dailyTheme(today) });
  }

  /** Endless (fresh seed), daily (today's seed) or a given seed; the URL follows the course. */
  private startCourse(mode: Mode, seed?: number): void {
    clearRound(this.storage);
    const today = dateKey(new Date());
    const s = mode === 'daily' ? dailySeed(today) : mode === 'seeded' ? (seed ?? freshSeed()) : freshSeed();
    // Endless and daily rounds open on today's themed course; a typed seed plays its plain holes.
    const theme = mode === 'seeded' ? null : dailyTheme(today);
    this.round = Round.start({ mode, seed: s, card: newCard(this.round.card.bests), tier: this.settings.tier, woods: this.settings.woods, theme });
    const url = new URL(location.href);
    if (mode === 'seeded') url.searchParams.set(SEED_PARAM, String(s));
    else url.searchParams.delete(SEED_PARAM);
    history.replaceState(null, '', url.toString());
    this.menuOpen = false;
    this.message = null;
    this.enterRound();
  }

  /** Sync everything to the round as it stands (start, restore, new round). */
  private enterRound(): void {
    this.pad.abort();
    this.pad.setPro(this.round.proSwing); // pro and pro+: tighter full swings for the whole round
    this.ensureHole();
    this.mapOn = this.greenOn = false;
    const r = this.round;
    this.shotAim = Math.atan2(r.hole.cup.y - r.hole.tee.y, r.hole.cup.x - r.hole.tee.x);
    if (r.phase === 'swinging') r.cancelSwing(); // never restored, but be safe
    if (r.phase === 'aiming' || r.phase === 'penalty') this.prepareShot();
    if (r.phase === 'intro') this.startIntro();
    if (r.phase === 'holed' || r.phase === 'scoreCard') this.ball = restBall(r.hole.cup, 'holed');
    if (r.phase === 'penalty') this.message = this.penaltyMessage(r.penalty === 'water' ? 'water' : 'outOfBounds', 1);
    if (r.phase === 'holed') this.message = this.holedMessage();
    if (r.phase === 'scoreCard') this.message = this.cardMessage();
    this.phaseTime = 0;
    this.save();
    this.maybeSummary();
  }

  private ensureHole(): void {
    const key = `${this.round.seed}:${this.round.holeIndex}`;
    if (key !== this.shownHole) {
      this.shownHole = key;
      this.renderer.setHole(this.round.hole);
    }
  }

  private save(): void {
    saveRound(this.storage, this.round, dateKey(new Date()));
  }

  /** Default aim and auto club for a new shot from the ball's spot (putter on the green). */
  private prepareShot(): void {
    const s = this.round.suggest();
    this.aim.set(s.aimRad);
    this.shotAim = s.aimRad;
    this.clubIndex = Math.max(0, CLUBS.indexOf(s.club));
    this.ball = restBall(this.round.ball);
    this.mapOn = this.greenOn = false;
    this.pad.setPutt(padPutt(this.club, this.round.hole, this.round.ball));
  }

  // ---------------------------------------------------------------- intro fly-over

  private startIntro(): void {
    const h = this.round.hole;
    // Skip waypoints right by the cup (the green centre): a leg of a few yards points anywhere
    // and would spin the opening view.
    const pts: Vec2[] = [h.cup];
    for (const p of [...h.centerline].reverse()) {
      const q = pts[pts.length - 1];
      if (Math.hypot(p.x - q.x, p.y - q.y) >= T.INTRO_MIN_LEG_YD) pts.push(p);
    }
    const last = pts[pts.length - 1];
    if (last.x !== h.tee.x || last.y !== h.tee.y) pts.push(h.tee);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = cum[cum.length - 1];
    const speed = Math.max(T.INTRO_SPEED_YDS, total / T.INTRO_MAX_FLY_S);
    this.intro = { pts, cum, total, speed };
    this.ball = restBall(h.tee);
    this.message = {
      title: `Hole ${this.round.holeIndex + 1}`,
      lines: [`Par ${h.par} · ${Math.round(h.lengthYd)} yards`, ...themeIntro(this.round.theme, this.round.holeIndex, THEMED_HOLES)],
    };
  }

  /** Focus point and look direction of the fly-over at time t. Returns true when finished. */
  private introAt(t: number, focus: Vec2): { aim: number; done: boolean } {
    const p = this.intro!;
    const s = Math.min(p.total, Math.max(0, t - T.INTRO_HOLD_START_S) * p.speed);
    let i = 1;
    while (i < p.pts.length - 1 && p.cum[i] < s) i++;
    const a = p.pts[i - 1];
    const b = p.pts[i];
    const seg = p.cum[i] - p.cum[i - 1];
    const k = seg > 0 ? (s - p.cum[i - 1]) / seg : 1;
    focus.x = a.x + (b.x - a.x) * k;
    focus.y = a.y + (b.y - a.y) * k;
    const aim = seg > 0 ? Math.atan2(a.y - b.y, a.x - b.x) : Math.atan2(this.round.hole.cup.y - focus.y, this.round.hole.cup.x - focus.x);
    const done = t >= T.INTRO_HOLD_START_S + p.total / p.speed + T.INTRO_HOLD_END_S;
    return { aim, done };
  }

  private endIntro(): void {
    if (this.round.phase !== 'intro') return;
    this.round.skipIntro();
    this.intro = null;
    this.message = null;
    this.prepareShot();
    this.phaseTime = 0;
    this.save();
  }

  // ---------------------------------------------------------------- input

  private tap(): void {
    const r = this.round;
    if (this.menuOpen) return;
    if (r.phase === 'intro') this.endIntro();
    else if (r.phase === 'penalty') this.endPenalty();
    else if (r.phase === 'holed') this.toCard();
    else if (r.phase === 'scoreCard') this.toNextHole();
  }

  /** Opens or closes the club picker; it holds the swing like the menu does. */
  private setClubPicker(open: boolean): void {
    if (open && (this.round.phase !== 'aiming' || this.menuOpen)) return;
    this.menuOpen = open;
    if (open) {
      this.pad.abort();
      this.clubs.show(this.clubIndex, (c) => this.carryText(c));
    } else this.clubs.hide();
  }

  private pickClub(index: number): void {
    this.setClubPicker(false);
    if (this.round.phase !== 'aiming') return;
    this.clubIndex = Math.min(CLUBS.length - 1, Math.max(0, index));
    this.pad.setPutt(padPutt(this.club, this.round.hole, this.round.ball));
    this.audio.play('tick');
  }

  /** Carry shown for a club from the ball's lie (a putter shows its longest putt here). */
  private carryText(c: Club): string {
    if (!c.isPutter) return formatDistance(effectiveCarry(c, this.round.lie), false);
    const range = c === this.club ? this.pad.putt?.rangeYd : undefined;
    return `${formatDistance(range ?? c.maxPowerYd, true)} max`;
  }

  private toggleMap(): void {
    if (this.round.phase !== 'aiming' || this.menuOpen) return;
    this.mapOn = !this.mapOn;
    this.greenOn = false;
  }

  /** Green view on or off: the whole green from above, seen from the ball's side. */
  private toggleGreen(): void {
    if (this.round.phase !== 'aiming' || this.menuOpen) return;
    this.greenOn = !this.greenOn;
    this.mapOn = false;
  }

  private setMenu(open: boolean): void {
    if (open && this.round.phase !== 'aiming') return;
    this.menuOpen = open;
    if (open) {
      this.pad.abort();
      this.menu.open();
    } else this.menu.close();
  }

  /** Settings take effect at once and are saved. */
  private applySettings(s: Settings): void {
    this.settings = s;
    saveSettings(this.storage, s);
    this.placer.setHand(this.hand);
    this.pad.setHand(this.hand);
    this.hud.setLeftHanded(s.leftHanded);
  }

  /** After every ninth hole the summary card waits for one tap (the menu sheet shows it). */
  private maybeSummary(): void {
    const n = this.round.phase === 'scoreCard' ? this.round.summary : null;
    if (!n) return;
    this.menuOpen = true;
    this.menu.showSummary(n);
  }

  private beginSwing(): void {
    if (this.round.phase !== 'aiming') return;
    this.round.beginSwing();
    this.mapOn = this.greenOn = false;
  }

  private cancelSwing(): void {
    if (this.round.phase === 'swinging') this.round.cancelSwing();
  }

  private fire(result: SwingResult): void {
    const r = this.round;
    if (r.phase !== 'swinging') return;
    const club = this.club;
    const rng = r.shotRng(); // before launch(): keyed to the stroke about to be taken
    this.shotAim = this.aim.aimRad;
    this.shotClub = club;
    this.ball = launchBall(r.ball, this.aim.aimRad + (result.push ?? 0), club, result, r.lie, rng);
    this.prevBall = { ...this.ball, pos: { ...this.ball.pos }, vel: { ...this.ball.vel } };
    this.drawBall = { ...this.ball, pos: { ...this.ball.pos }, vel: { ...this.ball.vel } };
    this.events = [];
    this.shotTime = 0;
    this.stoppedFor = -1;
    this.loop.reset();
    r.launch();
    this.save(); // saves the spot before this swing, so a reload replays it
    this.audio.play('impact', { power: result.power, club });
  }

  // ---------------------------------------------------------------- flow

  private simulate(frameS: number): void {
    if (this.round.phase !== 'ballMoving') return;
    const moving = (): boolean => this.ball.phase === 'flight' || this.ball.phase === 'roll';
    const n = this.loop.advance(frameS);
    for (let i = 0; i < n && moving(); i++) {
      copyBall(this.ball, this.prevBall);
      for (const e of stepBall(this.ball, this.round.hole, DT)) {
        this.events.push(e);
        this.audio.play('ball', e);
      }
      this.shotTime += DT;
      if (this.shotTime >= MAX_SHOT_SECONDS && moving()) {
        // Safety net, same as simulateShot: never leave a ball moving.
        this.ball.vel = { x: 0, y: 0 };
        this.ball.vz = 0;
        this.ball.z = 0;
        this.ball.phase = 'rest';
      }
    }
    if (moving()) return;
    if (this.stoppedFor < 0) {
      this.stoppedFor = 0;
      copyBall(this.ball, this.prevBall);
      return;
    }
    this.stoppedFor += frameS;
    const wait = this.ball.phase === 'holed' ? T.HOLED_SETTLE_S : T.SETTLE_S;
    if (this.stoppedFor >= wait) this.finishShot();
  }

  private finishShot(): void {
    const o: ShotOutcome = this.round.finishShot(this.events, this.ball.pos);
    this.phaseTime = 0;
    if (o.kind === 'holed' || o.kind === 'pickedUp') {
      this.ball = restBall(this.round.hole.cup, 'holed');
      this.message = this.holedMessage();
      if (o.gimme) {
        this.message.lines.unshift(GIMME_NOTE);
        this.audio.play('ball', { type: 'holed', pos: { ...this.round.hole.cup } }); // cup sound and buzz for the tap-in too
      }
    } else if (o.kind === 'water' || o.kind === 'outOfBounds') {
      this.ball = restBall(this.round.ball);
      this.message = this.penaltyMessage(o.kind, o.penalty);
    } else {
      this.prepareShot();
    }
    this.save();
  }

  private endPenalty(): void {
    if (this.round.phase !== 'penalty') return;
    this.round.continueAfterPenalty();
    this.message = null;
    this.prepareShot();
    this.phaseTime = 0;
    this.save();
  }

  private toCard(): void {
    if (this.round.phase !== 'holed') return;
    this.round.showCard();
    this.message = this.cardMessage();
    this.phaseTime = 0;
    this.save();
    this.maybeSummary();
  }

  private toNextHole(): void {
    if (this.round.phase !== 'scoreCard') return;
    this.round.nextHole();
    this.message = null;
    this.enterRound();
  }

  /** Timed steps of the flow; every one of them can also be tapped away. */
  private advanceTimers(): void {
    const r = this.round;
    const t = this.phaseTime;
    if (r.phase === 'penalty' && t >= T.PENALTY_MSG_S) this.endPenalty();
    else if (r.phase === 'holed' && t >= T.HOLED_BANNER_S) this.toCard();
    else if (r.phase === 'scoreCard' && !r.summary && t >= T.CARD_S) this.toNextHole();
  }

  // ---------------------------------------------------------------- messages

  private penaltyMessage(kind: 'water' | 'outOfBounds', strokes: number): MessageText {
    const s = strokes === 1 ? '1 penalty stroke' : `${strokes} penalty strokes`;
    return kind === 'water'
      ? { title: 'In the water', lines: [`${s}. Dropped near where it went in.`] }
      : { title: 'Out of bounds', lines: [`${s}. Play again from the same spot.`] };
  }

  private holedMessage(): MessageText {
    const res = this.round.result;
    const par = this.round.hole.par;
    if (!res) return { title: 'Holed', lines: [] };
    return { title: scoreName(res.score, par, res.pickedUp), lines: [`${res.score} on a par ${par}`] };
  }

  private cardMessage(): MessageText {
    const r = this.round;
    const res = r.result;
    const lines = [
      res ? `Hole ${r.holeIndex + 1}: ${res.score} (${formatToPar(res.score - r.hole.par)})` : `Hole ${r.holeIndex + 1}`,
      `Total ${formatToPar(r.toPar)} after ${r.card.played} ${r.card.played === 1 ? 'hole' : 'holes'}`,
    ];
    const nine = r.summary;
    if (nine) {
      lines.push(`Holes ${nine.fromHole + 1}-${nine.toHole + 1}: ${nine.strokes} (${formatToPar(nine.toPar)})${nine.isBestNine ? ', best nine!' : ''}`);
    }
    return { title: 'Score card', lines };
  }

  // ---------------------------------------------------------------- frame

  private frame(ms: number): void {
    requestAnimationFrame((m) => this.frame(m));
    const t = ms / 1000;
    const dt = Number.isFinite(this.lastFrame) ? Math.max(0, t - this.lastFrame) : 0;
    this.lastFrame = t;
    this.now = t;
    this.phaseTime += Math.min(dt, T.MAX_FRAME_S);
    this.ensureHole();

    this.simulate(dt);
    this.advanceTimers();
    this.pad.update(t);
    this.render();
    this.refreshHud();
  }

  private aimLength(): number {
    const c = this.club;
    const putt = this.pad.putt;
    // Full swings: where the shot comes down once the hills are counted (DESIGN 6.2.9).
    if (!c.isPutter || !putt) return carryOverGround(this.round.hole, this.round.ball, this.aim.aimRad, c, this.round.lie);
    return puttAimYd(putt, this.round.phase === 'swinging' ? this.pad.recognizer.live.backswing : null);
  }

  /** The aim the view is turned to right now (also orients the wind arrow). */
  private viewAim = 0;
  /** Putting aim line: the predicted roll, re-simulated only when aim, pull or ball change. */
  private readonly puttLine = new PuttLine();

  private render(): void {
    const r = this.round;
    let mode: CameraMode = 'aiming';
    let ball = this.ball;
    let aimRad = this.aim.aimRad;
    let clubYd = this.aimLength();
    let showAim = false;
    let focus: BallState | undefined;
    let puttPath: PuttPathView | undefined;

    if (r.phase === 'intro' && this.intro) {
      const { aim, done } = this.introAt(this.phaseTime, this.introFocus.pos);
      focus = this.introFocus;
      aimRad = aim;
      clubYd = T.INTRO_FIT_YD;
      if (done) this.endIntro();
    } else if (r.phase === 'aiming' || r.phase === 'swinging') {
      mode = this.mapOn ? 'overview' : this.greenOn ? 'green' : this.club.isPutter ? 'putting' : 'aiming';
      showAim = true;
      // Pro reads the green alone: no predicted roll, only the straight aim line.
      if (mode === 'putting' && this.pad.putt && !r.proSwing) puttPath = this.puttLine.path(r.hole, r.ball, r.lie, this.club, this.pad.putt, aimRad, r.phase === 'swinging' ? this.pad.recognizer.live.backswing : null);
    } else if (r.phase === 'ballMoving') {
      const a = this.stoppedFor >= 0 ? 1 : this.loop.alpha;
      const p = this.prevBall;
      const c = this.ball;
      const d = this.drawBall;
      d.pos.x = p.pos.x + (c.pos.x - p.pos.x) * a;
      d.pos.y = p.pos.y + (c.pos.y - p.pos.y) * a;
      d.z = p.z + (c.z - p.z) * a;
      d.vel.x = c.vel.x;
      d.vel.y = c.vel.y;
      d.phase = c.phase;
      ball = d;
      aimRad = this.shotAim;
      clubYd = this.shotClub.isPutter ? clubYd : effectiveCarry(this.shotClub, r.shotLie);
      mode = this.shotClub.isPutter ? 'putting' : 'flight';
    } else {
      // Penalty, holed, score card: rest on the ball's spot, looking along the last aim.
      aimRad = this.shotAim;
    }
    this.viewAim = aimRad;
    this.renderer.camera.view = 'player'; // the Low view; the map and green view stay top-down
    this.renderer.draw({ ball, aimRad, clubYd, mode, time: this.now, showAim, focus, puttPath });
  }

  private refreshHud(): void {
    const r = this.round;
    const h = r.hole;
    // Feet on the green, and with the putter in hand off it (fringe putts), to match the ring.
    const onGreen = (r.lie === Surface.Green || this.club.isPutter) && r.phase !== 'holed' && r.phase !== 'scoreCard';
    const toCup = Math.hypot(h.cup.x - r.ball.x, h.cup.y - r.ball.y);
    const done = r.phase === 'holed' || r.phase === 'scoreCard';
    this.hud.setInfo({
      hole: `Hole ${r.holeIndex + 1}`,
      par: `Par ${h.par}`,
      yards: `${Math.round(h.lengthYd)} y`,
      strokes: `Strokes ${done && r.result ? r.result.score : r.strokes}`,
      toPar: formatToPar(r.toPar),
      wind: `${Math.round(h.wind.speedMph)} mph`,
      windArrowRad: wrapAngle(h.wind.dir - this.viewAim),
      pinLabel: done ? '' : 'Pin',
      pin: done ? 'Holed' : formatDistance(toCup, onGreen),
      rise: done || onGreen ? '' : formatRise(groundHeightAt(h, h.cup) - groundHeightAt(h, r.ball)).trim(),
    });
    const c = this.club;
    this.aim.setPutt(c.isPutter ? toCup : null, h.cupRadius * 2); // putter aim steps scale with the distance to the cup
    this.hud.setMap(this.mapOn);
    this.hud.setGreen(this.greenOn);
    const aiming = r.phase === 'aiming' || r.phase === 'swinging';
    this.hud.setAimingEnabled(aiming && !this.menuOpen);
    this.hud.setSheetOpen(this.menuOpen);
    this.clubs.update(c, this.carryText(c), aiming && !this.menuOpen);
    this.hud.setMessage(this.message);
    const hint =
      r.phase === 'intro' ? 'Tap to skip' :
      r.phase === 'penalty' || r.phase === 'holed' || r.phase === 'scoreCard' ? 'Tap to continue' :
      r.phase === 'ballMoving' ? '' : null;
    this.hud.setCatcher(hint);
  }
}

export function startGame(canvas: HTMLCanvasElement, hud: HTMLElement): Game {
  return new Game(canvas, hud);
}
