/**
 * Mixing and voice budgeting for the procedural synth.
 *
 * Measured problem (see docs in the commit message): a busy 20-hostile fight
 * creates ~300 Web Audio nodes and ~415 parameter-automation events per second,
 * peaks at ~38 simultaneous sources, and sums well over full scale before the
 * bus compressor. The compressor then applies 20 dB of gain reduction on every
 * shot cluster, which is what makes the mix duck and "break up" when a fight
 * gets loud, and the node churn is what makes it stutter on a loaded machine.
 *
 * This module holds the pure policy so it can be tested without a browser:
 *   - a concurrency budget that admits the important voices and evicts the
 *     least important ones when a fight turns into a wall of noise;
 *   - a governor that pulls the effects bus down as voices pile up, so the
 *     master compressor only catches transients instead of riding the mix.
 */

/** Priority tiers: 2 survives a crowd, 0 is the first thing dropped. */
export type VoicePriority = 0 | 1 | 2;

/** Absolute ceiling on simultaneous synthesised voices. */
export const MAX_VOICES = 34;

/**
 * Slots set aside for the tight tiers below the top one. Player-critical sounds
 * always have room to land: 8 for flavour (tier 0), 24 for the general bed
 * (tier 1), and the top tier may use whatever is left.
 */
export const PRIORITY_CAPS: Record<VoicePriority, number> = { 0: 8, 1: 24, 2: MAX_VOICES };

export interface VoiceSlot {
  end: number;
  priority: VoicePriority;
  id: number;
}

export interface Admission {
  admitted: boolean;
  id: number;
}

/**
 * Fixed-capacity ledger of in-flight voices.
 *
 * `register` is called once per synthesised source with the time it will stop.
 * Expired voices are pruned first; then the voice is admitted only if both the
 * overall ceiling and its own priority cap have room.
 *
 * Voices are dropped, never stolen. Stopping a voice mid-envelope is a click,
 * which is exactly the kind of artefact this whole exercise is trying to
 * remove; losing one distant explosion inside a thirty-voice wall is not.
 */
export class VoiceBudget {
  private slots: VoiceSlot[] = [];
  private nextId = 1;
  /** Voices skipped because the mix was already full, by priority. */
  dropped: Record<VoicePriority, number> = { 0: 0, 1: 0, 2: 0 };

  constructor(
    readonly max: number = MAX_VOICES,
    readonly caps: Record<VoicePriority, number> = PRIORITY_CAPS,
  ) {}

  /** Drop finished voices. */
  prune(now: number): void {
    if (this.slots.length === 0) return;
    this.slots = this.slots.filter((s) => s.end > now);
  }

  get active(): number {
    return this.slots.length;
  }

  /** How many voices of a tier are sounding. */
  countOf(priority: VoicePriority): number {
    return this.slots.reduce((n, s) => (s.priority === priority ? n + 1 : n), 0);
  }

  /** Whether a voice is still believed to be sounding. */
  has(id: number): boolean {
    return this.slots.some((s) => s.id === id);
  }

  register(now: number, end: number, priority: VoicePriority = 1): Admission {
    this.prune(now);
    const id = this.nextId++;
    const tierCap = Math.min(this.caps[priority] ?? this.max, this.max);
    if (this.slots.length >= this.max || this.countOf(priority) >= tierCap) {
      this.dropped[priority]++;
      return { admitted: false, id };
    }
    this.slots.push({ end, priority, id });
    return { admitted: true, id };
  }

  /** Remove a specific voice (it was stopped). */
  remove(id: number): void {
    this.slots = this.slots.filter((s) => s.id !== id);
  }

  clear(): void {
    this.slots = [];
  }

  get totalDropped(): number {
    return this.dropped[0] + this.dropped[1] + this.dropped[2];
  }
}

/** Voices below this many do not cost the mix anything. */
export const GOVERNOR_KNEE = 12;
/** How much gain is shed per voice above the knee. */
export const GOVERNOR_STEP = 0.05;
/** Never drop the effects bus below this (roughly -5 dB). */
export const GOVERNOR_FLOOR = 0.55;

/**
 * Effects-bus gain for a given number of live voices.
 *
 * 1 up to the knee, then approximately inverse-linear, floored so the mix
 * never sounds like it is being squashed from a distance.
 */
export function governorGain(voices: number): number {
  const n = Number.isFinite(voices) ? Math.max(0, voices) : 0;
  const over = Math.max(0, n - GOVERNOR_KNEE);
  const raw = 1 / (1 + over * GOVERNOR_STEP);
  return Math.min(1, Math.max(GOVERNOR_FLOOR, raw));
}
