/**
 * Player settings. Persisted to localStorage so a run always starts with the
 * cockpit the player left behind.
 */

export type QualityMode = 'auto' | 'high' | 'medium' | 'low';

export type PerfReadout = 'off' | 'fps' | 'detailed';

export interface Settings {
  /** Mouse / touch look sensitivity multiplier. */
  sensitivity: number;
  /** Horizontal field of view in degrees. */
  fov: number;
  /** Invert the vertical look axis. */
  invertY: boolean;
  /** Automatically adjust elevation/pitch towards targeted enemies. */
  pitchAssist: boolean;
  /** Rendering budget: adaptive, full quality or a light one. */
  quality: QualityMode;
  /** Enable sector weather and lightning. */
  weather: boolean;
  /** Master volume, 0..1. */
  volume: number;
  /** Music volume, 0..1. */
  music: number;
  /**
   * Performance readout detail.
   *
   * `off` draws nothing, `fps` is the old single number, and `detailed` adds
   * the frame-time percentiles and how many of the frames were real redraws
   * versus held still frames.
   */
  perfReadout: PerfReadout;
  /** Draw the cockpit crosshair. */
  crosshair: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  fov: 70,
  invertY: false,
  pitchAssist: true,
  quality: 'auto',
  weather: false,
  volume: 0.75,
  music: 0.6,
  perfReadout: 'off',
  crosshair: true,
};

export const SETTINGS_STORAGE_KEY = 'steel-horizon:settings:v1';

/**
 * Detect a phone or tablet, where "auto" starts at the top tier and then spends
 * the first seconds of the first sortie stepping down — visible stutter at the
 * exact moment a player is judging whether the game runs well.
 *
 * `pointer: coarse` is the honest signal: it means the primary input is touch,
 * so a touchscreen laptop with a mouse stays on desktop defaults. It is absent
 * in jsdom and in old browsers, which correctly reads as "not mobile".
 */
export function prefersMobileQuality(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Merge stored values over the defaults, ignoring anything malformed. */
export function normaliseSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Partial<Record<keyof Settings, unknown>>;
  const num = (key: 'sensitivity' | 'fov' | 'volume' | 'music') => {
    const v = src[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
  };
  num('sensitivity');
  num('fov');
  num('volume');
  num('music');
  if (typeof src.invertY === 'boolean') out.invertY = src.invertY;
  if (typeof src.pitchAssist === 'boolean') out.pitchAssist = src.pitchAssist;
  if (typeof src.weather === 'boolean') out.weather = src.weather;
  if (src.perfReadout === 'off' || src.perfReadout === 'fps' || src.perfReadout === 'detailed') {
    out.perfReadout = src.perfReadout;
  } else {
    // migrate the old boolean: it meant the single-number readout
    const legacy = (src as { showFps?: unknown }).showFps;
    if (typeof legacy === 'boolean') out.perfReadout = legacy ? 'fps' : 'off';
  }
  if (typeof src.crosshair === 'boolean') out.crosshair = src.crosshair;
  if (src.quality === 'auto' || src.quality === 'high' || src.quality === 'medium' || src.quality === 'low') out.quality = src.quality;
  out.sensitivity = clamp(out.sensitivity, 0.25, 3);
  out.fov = clamp(out.fov, 55, 105);
  out.volume = clamp(out.volume, 0, 1);
  out.music = clamp(out.music, 0, 1);
  return out;
}

/**
 * Defaults for *this* device.
 *
 * A phone starts at medium instead of auto: auto begins at the full bloom tier
 * and only steps down once frames are already late, so the first minute of the
 * first sortie stutters while the ladder catches up. Medium is the tier auto
 * was going to settle on anyway.
 */
export function defaultSettings(): Settings {
  return prefersMobileQuality()
    ? { ...DEFAULT_SETTINGS, quality: 'medium' }
    : { ...DEFAULT_SETTINGS };
}

export function loadSettings(): Settings {
  const fallback = defaultSettings();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    // A stored blob is an explicit player choice — including 'auto'. Never
    // second-guess it, or a phone that had already adapted would jump back up.
    return normaliseSettings(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: Settings) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage may be unavailable (private mode / embedded webviews) */
  }
}
