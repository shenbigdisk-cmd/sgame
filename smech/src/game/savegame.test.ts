import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_STORAGE_KEY } from './campaign';
import { GARAGE_STORAGE_KEY, LEGACY_GARAGE_STORAGE_KEY } from './garage';
import { ONBOARDING_STORAGE_KEY } from './onboarding';
import { RECORDS_STORAGE_KEY } from './records';
import { resetAllProgress, SAVE_KEYS } from './savegame';
import { SETTINGS_STORAGE_KEY } from './settings';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
}

describe('reset all progress', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('clears every progress save, including the legacy garage format', () => {
    for (const key of SAVE_KEYS) storage.setItem(key, '{"x":1}');
    expect(resetAllProgress()).toEqual({ cleared: SAVE_KEYS.length, failed: false });
    for (const key of SAVE_KEYS) expect(storage.getItem(key)).toBeNull();
  });

  it('covers the four progress keys the game actually writes', () => {
    expect(SAVE_KEYS).toContain(CAMPAIGN_STORAGE_KEY);
    expect(SAVE_KEYS).toContain(GARAGE_STORAGE_KEY);
    expect(SAVE_KEYS).toContain(LEGACY_GARAGE_STORAGE_KEY);
    expect(SAVE_KEYS).toContain(ONBOARDING_STORAGE_KEY);
    expect(SAVE_KEYS).toContain(RECORDS_STORAGE_KEY);
  });

  // Preferences are not progress: a player resetting a broken campaign should
  // keep their FOV, volume and quality, and settings have their own "defaults".
  it('leaves settings alone', () => {
    storage.setItem(SETTINGS_STORAGE_KEY, '{"fov":88}');
    resetAllProgress();
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toBe('{"fov":88}');
  });

  it('reports how many saves existed rather than how many keys it tried', () => {
    storage.setItem(GARAGE_STORAGE_KEY, '{}');
    expect(resetAllProgress().cleared).toBe(1);
  });

  it('survives storage that throws instead of stranding the player', () => {
    vi.stubGlobal('localStorage', {
      ...memoryStorage(),
      removeItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage);
    expect(resetAllProgress()).toEqual({ cleared: 0, failed: true });
  });

  it('is a no-op when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(resetAllProgress()).toEqual({ cleared: 0, failed: false });
  });
});
