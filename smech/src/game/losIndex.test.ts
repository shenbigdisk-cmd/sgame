import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game } from './engine';
import { generateLayout } from './layout';
import { buildMap } from './mapBuilder';
import { heightAt } from './layout';
import { resetColliderGrid, type Obstacle } from './colliders';
import { createTankMesh, ENEMY_PALETTES } from './enemyMeshes';

beforeAll(() => {
  const result = () => ({ addColorStop() {}, width: 10 });
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind !== '2d') return null;
    return new Proxy({ canvas: this } as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k as string] : () => result()),
      set: (t, k, v) => { t[k as string] = v; return true; },
    }) as never;
  } as never;
});

type LosGame = {
  obstacles: Obstacle[];
  losIndex?: Map<number, number[]>;
  losIndexMin: { x: number; z: number };
  losCell: number;
  losObstacleCount: number;
  losCand: Obstacle[];
  hasLOS: (a: THREE.Vector3, b: THREE.Vector3, ah?: number, bh?: number) => boolean;
};

/** The pre-index line walk, kept verbatim as the reference implementation. */
function referenceLos(game: LosGame, from: THREE.Vector3, to: THREE.Vector3, fromH = 3, toH = 2) {
  const fy = from.y + fromH;
  const ty = to.y + toH;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 2) return true;
  const cand: Obstacle[] = [];
  for (const o of game.obstacles) {
    const ox = o.x - from.x;
    const oz = o.z - from.z;
    const t = Math.max(0, Math.min(1, (ox * dx + oz * dz) / (dist * dist)));
    const px = from.x + dx * t - o.x;
    const pz = from.z + dz * t - o.z;
    if (px * px + pz * pz < o.r * o.r) cand.push(o);
  }
  const steps = Math.ceil(dist / 3);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = from.x + dx * t;
    const z = from.z + dz * t;
    const y = fy + (ty - fy) * t;
    if (heightAt(x, z) > y) return false;
    for (const o of cand) {
      const ddx = x - o.x;
      const ddz = z - o.z;
      let d: number;
      if (!o.box) d = Math.hypot(ddx, ddz) - o.r;
      else {
        const b = o.box;
        const lx = ddx * b.c - ddz * b.s;
        const lz = ddx * b.s + ddz * b.c;
        const qx = Math.abs(lx) - b.hw;
        const qz = Math.abs(lz) - b.hd;
        d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
      }
      if (y < o.y0 + o.h && d < 0) return false;
    }
  }
  return true;
}

describe('line-of-sight index', () => {
  it('answers exactly like the full obstacle walk', () => {
    resetColliderGrid();
    const root = new THREE.Group();
    const obstacles: Obstacle[] = [];
    buildMap(root, obstacles, () => createTankMesh(ENEMY_PALETTES.wreck).group, generateLayout('LOS-INDEX'));
    expect(obstacles.length).toBeGreaterThan(100);

    const game = Object.create(Game.prototype) as LosGame;
    game.obstacles = obstacles;
    game.losIndex = undefined;
    game.losCell = 8;
    game.losIndexMin = { x: 0, z: 0 };
    game.losObstacleCount = 0;
    game.losCand = [];

    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let checked = 0;
    let blocked = 0;
    for (let i = 0; i < 4000; i++) {
      const from = new THREE.Vector3(rnd() * 700 - 350, rnd() * 12, rnd() * 700 - 350);
      const to = new THREE.Vector3(rnd() * 700 - 350, rnd() * 12, rnd() * 700 - 350);
      const fast = game.hasLOS(from, to, 1.5, 2);
      const slow = referenceLos(game, from, to, 1.5, 2);
      expect(fast, `from ${from.x.toFixed(1)},${from.z.toFixed(1)} to ${to.x.toFixed(1)},${to.z.toFixed(1)}`).toBe(slow);
      checked++;
      if (!fast) blocked++;
    }
    expect(checked).toBe(4000);
    // the sample has to actually hit geometry, otherwise this proves nothing
    expect(blocked).toBeGreaterThan(400);
  }, 120000);
});
