import { describe, expect, it, vi } from 'vitest';
import { Game } from './engine';
import type { EnemyKind } from './types';

interface PendingSpawn {
  kind: EnemyKind;
  x?: number;
  z?: number;
  boss: boolean;
  elite: boolean;
}

interface Harness {
  alive: boolean;
  opts: { campaignMode?: boolean };
  victoryPending: boolean;
  waveActive: boolean;
  waveTimer: number;
  wave: number;
  enemies: { alive: boolean }[];
  spawnQueue: PendingSpawn[];
  spawnEnemy: ReturnType<typeof vi.fn>;
  drainSpawnQueue: (budgetMs?: number) => void;
  updateWaves: (dt: number) => void;
}

/** Exercise the real wave/spawn methods without constructing a WebGL renderer. */
function harness(pending = 0): Harness {
  const game = Object.assign(Object.create(Game.prototype) as Harness, {
    alive: true,
    opts: {},
    victoryPending: false,
    waveActive: true,
    waveTimer: 0,
    wave: 1,
    enemies: [] as { alive: boolean }[],
    spawnQueue: [] as PendingSpawn[],
    // the real spawner always puts a living hostile on the field
    spawnEnemy: vi.fn(() => {
      game.enemies.push({ alive: true });
    }),
  });
  for (let i = 0; i < pending; i++) {
    game.spawnQueue.push({ kind: 'tank', boss: false, elite: false });
  }
  return game;
}

describe('staggered hostile spawns', () => {
  it('drains the queue in order, a bounded slice at a time', () => {
    const game = harness();
    game.spawnQueue.push({ kind: 'tank', boss: false, elite: false });
    game.spawnQueue.push({ kind: 'heavy', x: 40, z: -12, boss: false, elite: false });
    game.spawnQueue.push({ kind: 'sniper', boss: false, elite: false });

    // an exhausted budget still lets one hostile in per call, so a wave always
    // makes progress even on a slow frame
    game.drainSpawnQueue(0);
    expect(game.spawnEnemy).toHaveBeenCalledTimes(1);
    expect(game.spawnEnemy).toHaveBeenLastCalledWith('tank', undefined, undefined, false, false);
    expect(game.spawnQueue).toHaveLength(2);

    game.drainSpawnQueue(0);
    expect(game.spawnEnemy).toHaveBeenLastCalledWith('heavy', 40, -12, false, false);

    game.drainSpawnQueue(50);
    expect(game.spawnQueue).toHaveLength(0);
    expect(game.spawnEnemy).toHaveBeenLastCalledWith('sniper', undefined, undefined, false, false);
  });

  it('never clears a wave while hostiles are still inbound', () => {
    const game = harness(3);
    game.updateWaves(0.016);
    expect(game.spawnEnemy).toHaveBeenCalledTimes(3);
    // the wave is live until the last queued hostile has been placed
    expect(game.waveActive).toBe(true);
    expect(game.victoryPending).toBe(false);
  });

  it('clears the wave once the queue and the field are empty', () => {
    const game = harness(0);
    Object.assign(game, {
      cfg: { shortName: 'WARDEN', maxHp: 100 },
      hp: 10,
      stats: {},
      zone: 3,
      arenaR: 200,
      pos: { x: 0, z: 0 },
      obstacles: [],
      drops: [],
      waveTag: '',
      audio: { playWaveClear: vi.fn(), playCheer: vi.fn() },
      setMessage: vi.fn(),
      addFeed: vi.fn(),
      spawnPickup: vi.fn(),
      expandPerimeter: vi.fn(),
    });
    game.updateWaves(0.016);
    expect(game.waveActive).toBe(false);
    expect(game.victoryPending).toBe(true);
  });
});
