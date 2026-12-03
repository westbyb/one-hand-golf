import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, clearRound, loadCard, loadRound, loadSettings, roundExpired, saveCard, saveRound, saveSettings, savedRoundDay } from './save';
import { Round } from './round';
import { newCard, recordHole } from './scoring';
import { SAVE_KEY_CARD, SAVE_KEY_ROUND, SAVE_KEY_SETTINGS, SAVE_VERSION } from './tuning';
import { fakeStorage } from './testing';

describe('save and load', () => {
  it('settings round trip and default merge', () => {
    const st = fakeStorage();
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    saveSettings(st, { leftHanded: true, sound: false, haptics: true, tier: 'pro', woods: true });
    expect(loadSettings(st)).toEqual({ leftHanded: true, sound: false, haptics: true, tier: 'pro', woods: true });
    st.setItem(SAVE_KEY_SETTINGS, JSON.stringify({ v: SAVE_VERSION, data: { tier: 'proplus' } }));
    expect(loadSettings(st).tier).toBe('pro'); // Pro+ was merged into Pro
    expect(DEFAULT_SETTINGS.tier).toBe('pro');
    st.setItem(SAVE_KEY_SETTINGS, JSON.stringify({ v: SAVE_VERSION, data: { leftHanded: 'yes', sound: false, tier: 'brutal' } }));
    expect(loadSettings(st)).toEqual({ ...DEFAULT_SETTINGS, sound: false });
  });

  it('endless and daily saves expire on a new day, shared seeds and undated saves do not', () => {
    const st = fakeStorage();
    const r = Round.start({ mode: 'endless', seed: 5, generate: () => Round.start({ mode: 'seeded', seed: 5 }).hole });
    saveRound(st, r);
    expect(savedRoundDay(st)).toBeNull();
    saveRound(st, r, '2026-12-02');
    expect(savedRoundDay(st)).toBe('2026-12-02');
    expect(loadRound(st)?.seed).toBe(5); // the day field does not break loading
    expect(roundExpired('endless', '2026-12-02', '2026-12-02')).toBe(false);
    expect(roundExpired('endless', '2026-12-02', '2026-12-03')).toBe(true);
    expect(roundExpired('daily', '2026-12-02', '2026-12-03')).toBe(true);
    expect(roundExpired('seeded', '2026-12-02', '2026-12-03')).toBe(false);
    expect(roundExpired('endless', null, '2026-12-03')).toBe(false);
  });

  it('rejects a save with an unknown course theme', () => {
    const st = fakeStorage();
    saveRound(st, Round.start({ mode: 'endless', seed: 9, theme: 'lakes', generate: () => Round.start({ mode: 'seeded', seed: 9 }).hole }));
    expect(loadRound(st)?.theme).toBe('lakes');
    const raw = JSON.parse(st.getItem(SAVE_KEY_ROUND)!);
    raw.data.theme = 'volcano';
    st.setItem(SAVE_KEY_ROUND, JSON.stringify(raw));
    expect(loadRound(st)).toBeNull();
  });

  it('round tier survives a save, and old saves without one load as easy', () => {
    const st = fakeStorage();
    const r = Round.start({ mode: 'seeded', seed: 99, tier: 'medium', generate: () => Round.start({ mode: 'seeded', seed: 99 }).hole });
    saveRound(st, r);
    expect(loadRound(st)?.tier).toBe('medium');
    const raw = JSON.parse(st.getItem(SAVE_KEY_ROUND)!);
    delete raw.data.tier;
    st.setItem(SAVE_KEY_ROUND, JSON.stringify(raw));
    expect(loadRound(st)?.tier).toBe('easy');
    raw.data.tier = 'brutal';
    st.setItem(SAVE_KEY_ROUND, JSON.stringify(raw));
    expect(loadRound(st)).toBeNull();
  });

  it('round woods survives a save and reaches the generator, and old saves without it load with it off', () => {
    const st = fakeStorage();
    const asked: (boolean | undefined)[] = [];
    const plain = Round.start({ mode: 'seeded', seed: 99 }).hole;
    const generate = (_s: number, _i: number, _t?: unknown, woods?: boolean) => {
      asked.push(woods);
      return plain;
    };
    const r = Round.start({ mode: 'seeded', seed: 99, woods: true, generate });
    expect(r.hole).toBe(plain);
    expect(asked).toEqual([true]);
    saveRound(st, r);
    expect(loadRound(st, generate)?.woods).toBe(true);
    const raw = JSON.parse(st.getItem(SAVE_KEY_ROUND)!);
    delete raw.data.woods;
    st.setItem(SAVE_KEY_ROUND, JSON.stringify(raw));
    expect(loadRound(st, generate)?.woods).toBe(false);
    raw.data.woods = 'lots';
    st.setItem(SAVE_KEY_ROUND, JSON.stringify(raw));
    expect(loadRound(st, generate)).toBeNull();
  });

  it('score card round trip', () => {
    const st = fakeStorage();
    const c = recordHole(newCard(), { index: 0, par: 4, strokes: 3, pickedUp: false });
    saveCard(st, c);
    expect(loadCard(st)).toEqual(c);
  });

  it('ignores unknown versions, garbage and bad shapes safely', () => {
    const st = fakeStorage();
    st.setItem(SAVE_KEY_SETTINGS, JSON.stringify({ v: SAVE_VERSION + 1, data: { sound: false } }));
    st.setItem(SAVE_KEY_ROUND, JSON.stringify({ v: SAVE_VERSION + 1, data: {} }));
    st.setItem(SAVE_KEY_CARD, '{not json');
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    expect(loadRound(st)).toBeNull();
    expect(loadCard(st)).toBeNull();
    st.setItem(SAVE_KEY_ROUND, JSON.stringify({ v: SAVE_VERSION, data: { mode: 'endless' } }));
    expect(loadRound(st)).toBeNull();
    st.setItem(SAVE_KEY_ROUND, 'null');
    expect(loadRound(st)).toBeNull();
  });

  it('survives a storage that throws', () => {
    const bad = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('no'); } };
    expect(saveSettings(bad, DEFAULT_SETTINGS)).toBe(false);
    expect(loadSettings(bad)).toEqual(DEFAULT_SETTINGS);
    expect(loadRound(bad)).toBeNull();
    expect(() => clearRound(bad)).not.toThrow();
  });

  it('clearRound keeps the card', () => {
    const st = fakeStorage();
    const r = Round.start({ mode: 'endless', seed: 1 }); // real generator
    saveRound(st, r);
    expect(loadRound(st)).not.toBeNull();
    clearRound(st);
    expect(loadRound(st)).toBeNull();
    expect(loadCard(st)).not.toBeNull();
  });
});

