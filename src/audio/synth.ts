// Web Audio synthesis of each cue. Short, soft, built from filtered noise and quick sine decays.
import { Surface } from '../core/types';
import type { Cue } from './cues';
import * as A from './tuning';

interface Ctx {
  ctx: AudioContext;
  out: AudioNode;
  noise: AudioBuffer;
}

export function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * A.NOISE_SECONDS), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; // sound only, not game logic
  return buf;
}

/** Filtered noise burst with a fast attack and exponential decay. */
function noise(c: Ctx, t: number, dur: number, type: BiquadFilterType, hz: number, q: number, gain: number, hzEnd = hz): void {
  const src = c.ctx.createBufferSource();
  src.buffer = c.noise;
  const f = c.ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(hz, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, hzEnd), t + dur);
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(c.out);
  src.start(t, Math.random() * (A.NOISE_SECONDS - dur - 0.01), dur + 0.01);
}

/** Sine with a pitch drop and exponential decay. */
function tone(c: Ctx, t: number, hz: number, hzEnd: number, dur: number, gain: number): void {
  const o = c.ctx.createOscillator();
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, hzEnd), t + dur);
  const g = c.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function synth(c: Ctx, cue: Cue): void {
  const t = c.ctx.currentTime + 0.005;
  switch (cue.kind) {
    case 'strike': {
      const p = cue.power;
      const g = A.STRIKE_GAIN_MIN + (A.STRIKE_GAIN_MAX - A.STRIKE_GAIN_MIN) * p;
      if (cue.club.isPutter) {
        tone(c, t, A.PUTT_TAP_HZ, A.PUTT_TAP_HZ * 0.6, 0.05, A.PUTT_TAP_GAIN * (0.4 + 0.6 * p));
        noise(c, t, 0.025, 'bandpass', 2400, 1.5, 0.12 * (0.4 + 0.6 * p));
        break;
      }
      // Lower loft (woods) gives a deeper, longer crack; high loft a crisper click.
      const wood = clamp((A.STRIKE_DRIVER_LOFT_RAD * 2 - cue.club.loftRad) / A.STRIKE_DRIVER_LOFT_RAD, 0, 1);
      const hz = A.STRIKE_CLICK_HZ_LOW + (A.STRIKE_CLICK_HZ_HIGH - A.STRIKE_CLICK_HZ_LOW) * (1 - wood);
      noise(c, t, 0.03 + 0.03 * wood, 'bandpass', hz, 1.2, g * 0.7);
      tone(c, t, A.STRIKE_THUMP_HZ * (1 + 0.5 * (1 - wood)), 55, 0.09 + 0.05 * wood, g * 0.6);
      break;
    }
    case 'thud':
      thud(c, t, cue.surface, cue.gain);
      break;
    case 'splash':
      noise(c, t, 0.5, 'bandpass', 1800, 0.8, 0.5, 450);
      noise(c, t + 0.06, 0.35, 'lowpass', 900, 0.5, 0.3, 300);
      tone(c, t + 0.12, 500, 900, 0.07, 0.1); // a bubble
      break;
    case 'knock':
      for (const [dt, hz, g] of [[0, 240, 0.5], [0.07, 200, 0.3]] as const) {
        tone(c, t + dt, hz, hz * 0.7, 0.08, g);
        noise(c, t + dt, 0.04, 'bandpass', 700, 1, g * 0.6);
      }
      noise(c, t + 0.03, 0.18, 'highpass', 3500, 0.5, 0.08, 2500); // leaves
      break;
    case 'cup':
      // Ball rattling round the cup, then settling with a low thunk.
      for (const [dt, hz, g] of [[0, 2000, 0.25], [0.07, 1700, 0.2], [0.13, 1500, 0.14]] as const) {
        tone(c, t + dt, hz, hz * 0.8, 0.03, g);
      }
      tone(c, t + 0.2, 170, 90, 0.14, 0.45);
      noise(c, t + 0.2, 0.06, 'lowpass', 600, 0.7, 0.2);
      break;
    case 'tick':
      tone(c, t, 1500, 1200, 0.025, 0.06);
      break;
  }
}

function thud(c: Ctx, t: number, surface: Surface, gain: number): void {
  switch (surface) {
    case Surface.Sand:
      noise(c, t, 0.22, 'bandpass', 1500, 0.7, gain * 0.45, 700);
      break;
    case Surface.Green:
      tone(c, t, 150, 80, 0.07, gain * 0.3);
      noise(c, t, 0.05, 'lowpass', 900, 0.7, gain * 0.25);
      break;
    case Surface.Rough:
    case Surface.DeepRough: // the first cut is firm enough to sound like turf
      noise(c, t, 0.16, 'bandpass', 800, 0.6, gain * 0.5, 400);
      tone(c, t, 100, 60, 0.08, gain * 0.2);
      break;
    case Surface.Water:
      noise(c, t, 0.3, 'bandpass', 1400, 0.8, gain * 0.4, 500);
      break;
    default: // fairway, tee, out of bounds: firm turf
      tone(c, t, 120, 60, 0.1, gain * 0.5);
      noise(c, t, 0.07, 'lowpass', 700, 0.7, gain * 0.4);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
