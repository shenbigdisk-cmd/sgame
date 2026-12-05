/**
 * Deterministic dice suite.
 *
 * Every roll in the game goes through a Dice instance so combats can be
 * reproduced from a seed (useful for tests, replays and bug reports).
 */

export interface RollDetail {
  /** Sum of every die plus modifiers. */
  total: number;
  /** Natural die results, in order. */
  dice: number[];
  /** Flat modifier added after the dice. */
  mod: number;
  /** The notation that produced this roll, e.g. "2d6+1". */
  notation: string;
}

export type Rng = () => number;

/** Mulberry32 — small, fast, good enough for a game and trivially seedable. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DICE_RE = /^(\d*)d(\d+)(?:([+-])(\d+))?$/i;

/** Parse "2d6+1", "d20", "3d4-2". Throws on garbage. */
export function parseDice(notation: string): { count: number; sides: number; mod: number } {
  const m = DICE_RE.exec(notation.trim());
  if (!m) throw new Error(`Bad dice notation: ${notation}`);
  const count = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  const mod = m[3] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0;
  return { count, sides, mod };
}

export class Dice {
  readonly rng: Rng;
  /** Every roll since construction, newest last (debug / replay). */
  readonly log: RollDetail[] = [];

  constructor(seed = 0x5a17) {
    this.rng = makeRng(seed);
  }

  /** Uniform integer in [1, sides]. */
  die(sides: number): number {
    return 1 + Math.floor(this.rng() * sides);
  }

  /** Uniform integer in [min, max]. */
  range(min: number, max: number): number {
    return min + Math.floor(this.rng() * (max - min + 1));
  }

  chance(percent: number): boolean {
    return this.rng() * 100 < percent;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.rng() * items.length)];
  }

  roll(notation: string): RollDetail {
    const { count, sides, mod } = parseDice(notation);
    const dice: number[] = [];
    for (let i = 0; i < count; i++) dice.push(this.die(sides));
    const detail: RollDetail = {
      total: dice.reduce((a, b) => a + b, 0) + mod,
      dice,
      mod,
      notation,
    };
    this.log.push(detail);
    if (this.log.length > 512) this.log.shift();
    return detail;
  }
}
