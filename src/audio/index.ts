// Sound and haptics. One small interface: play(event, detail). Silent until the first touch.
import type { BallEvent, Club } from '../core/types';
import { cueForBall, hapticForBall, type AudioEvent, type Cue } from './cues';
import { makeNoise, synth } from './synth';
import * as A from './tuning';

export interface AudioSettings {
  sound: boolean;
  haptics: boolean;
}

export interface GameAudio {
  /** 'tick' UI tick; 'full' full backswing; 'impact' club strike (detail {power, club}); 'ball' a BallEvent. */
  play(event: AudioEvent, detail?: { power: number; club: Club } | BallEvent): void;
}

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* not allowed or unsupported: ignore */
  }
}

/** Settings are read on every call so toggles apply at once. */
export function createAudio(getSettings: () => AudioSettings): GameAudio {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let noise: AudioBuffer | null = null;

  const unlock = (): void => {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      out = ctx.createGain();
      out.gain.value = A.MASTER_GAIN;
      out.connect(ctx.destination);
      noise = makeNoise(ctx);
      void ctx.resume();
    } catch {
      ctx = null;
    }
  };
  if (typeof document !== 'undefined') {
    for (const type of ['pointerdown', 'touchend', 'keydown'])
      document.addEventListener(type, unlock, { passive: true, capture: true });
  }
  // src/pwa sends these when the page is hidden or shown (DESIGN 9: quiet in the background).
  if (typeof window !== 'undefined') {
    window.addEventListener('ohg:pause', () => {
      if (ctx && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    });
    window.addEventListener('ohg:resume', () => {
      if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined); // else the next touch resumes it
    });
  }

  const sound = (cue: Cue | null): void => {
    if (!cue || !ctx || !out || !noise || !getSettings().sound) return;
    try {
      synth({ ctx, out, noise }, cue);
    } catch {
      /* never let audio break the game */
    }
  };
  const buzz = (pattern: number | number[] | null): void => {
    if (pattern !== null && getSettings().haptics) vibrate(pattern);
  };

  return {
    play(event: AudioEvent, detail?: unknown): void {
      if (event === 'tick') sound({ kind: 'tick' });
      else if (event === 'full') buzz(A.HAPTIC_FULL_MS);
      else if (event === 'impact') {
        const d = detail as { power: number; club: Club };
        sound({ kind: 'strike', power: d.power, club: d.club });
        buzz(A.HAPTIC_IMPACT_MS);
      } else {
        const e = detail as BallEvent;
        sound(cueForBall(e));
        buzz(hapticForBall(e));
      }
    },
  };
}

export { BALL_CUES, cueForBall, hapticForBall } from './cues';
