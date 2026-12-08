import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  defaultSettings,
  loadSettings,
  normaliseSettings,
  prefersMobileQuality,
  saveSettings,
} from './settings';

if (typeof localStorage === 'undefined' || typeof localStorage.clear !== 'function') {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  } as Storage;
}

describe('settings normalisation', () => {
  it('falls back to the defaults for junk input', () => {
    expect(normaliseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normaliseSettings('nope')).toEqual(DEFAULT_SETTINGS);
    expect(normaliseSettings({ sensitivity: 'fast' })).toEqual(DEFAULT_SETTINGS);
  });

  it('clamps out-of-range values', () => {
    const s = normaliseSettings({ sensitivity: 99, fov: 10, volume: 4, music: -2 });
    expect(s.sensitivity).toBe(3);
    expect(s.fov).toBe(55);
    expect(s.volume).toBe(1);
    expect(s.music).toBe(0);
  });

  it('keeps valid values', () => {
    const s = normaliseSettings({ sensitivity: 1.5, fov: 90, invertY: true, pitchAssist: false, quality: 'low', perfReadout: 'detailed', crosshair: false });
    expect(s.sensitivity).toBe(1.5);
    expect(s.fov).toBe(90);
    expect(s.invertY).toBe(true);
    expect(s.pitchAssist).toBe(false);
    expect(s.quality).toBe('low');
    expect(s.perfReadout).toBe('detailed');
    expect(s.crosshair).toBe(false);
  });

  it('defaults weather off for old or malformed settings and accepts medium', () => {
    expect(DEFAULT_SETTINGS.weather).toBe(false);
    expect(normaliseSettings({ quality: 'medium' })).toMatchObject({ quality: 'medium', weather: false });
    expect(normaliseSettings({ weather: 'true' }).weather).toBe(false);
    expect(normaliseSettings({ weather: true }).weather).toBe(true);
  });

  it('rejects an unknown quality mode', () => {
    expect(normaliseSettings({ quality: 'ultra' }).quality).toBe('auto');
  });
});

describe('settings persistence', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips through localStorage', () => {
    const next = { ...DEFAULT_SETTINGS, sensitivity: 1.75, fov: 88, invertY: true, quality: 'medium' as const, weather: true };
    saveSettings(next);
    expect(loadSettings()).toEqual(next);
  });

  it('returns defaults when nothing was stored', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('survives a corrupted entry', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, '{ not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('device defaults', () => {
  const withPointer = (coarse: boolean) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: coarse && query === '(pointer: coarse)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
  };

  afterEach(() => vi.unstubAllGlobals());

  it('starts a touch-first device at medium instead of auto', () => {
    withPointer(true);
    expect(prefersMobileQuality()).toBe(true);
    expect(defaultSettings().quality).toBe('medium');
    // everything else still the desktop default
    expect(defaultSettings()).toEqual({ ...DEFAULT_SETTINGS, quality: 'medium' });
  });

  it('leaves a mouse-driven desktop on auto', () => {
    withPointer(false);
    expect(prefersMobileQuality()).toBe(false);
    expect(defaultSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to desktop defaults without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersMobileQuality()).toBe(false);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('never overrides a quality the player already chose', () => {
    withPointer(true);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ quality: 'high' }));
    expect(loadSettings().quality).toBe('high');
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ quality: 'auto' }));
    // 'auto' stored explicitly is still a choice, not an absent value
    expect(loadSettings().quality).toBe('auto');
  });

  it('gives a phone with no stored settings medium on first run', () => {
    withPointer(true);
    localStorage.clear();
    expect(loadSettings().quality).toBe('medium');
  });
});
