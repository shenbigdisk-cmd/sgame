export interface RngHost {
  rngState: number;
}

/** Deterministic mulberry32 PRNG whose state lives in GameState. */
export function nextRandom(g: RngHost): number {
  g.rngState = (g.rngState + 0x6d2b79f5) | 0;
  let t = g.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rngRange = (g: RngHost, a: number, b: number): number =>
  a + (b - a) * nextRandom(g);

export const rngInt = (g: RngHost, a: number, b: number): number =>
  Math.floor(rngRange(g, a, b + 1));

export function rngPick<T>(g: RngHost, xs: readonly T[]): T {
  const item = xs[rngInt(g, 0, xs.length - 1)];
  if (item === undefined) {
    throw new Error('rngPick called on empty array');
  }
  return item;
}
