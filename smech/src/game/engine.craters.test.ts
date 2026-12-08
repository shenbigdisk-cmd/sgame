import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Game } from './engine';

/**
 * Craters are the one piece of battle scar tissue that owns a material each:
 * they fade out on their own opacity, so they cannot share one. Both removal
 * paths (time-out and the 40-crater cap) used to drop the mesh without handing
 * the material back, which is a slow leak over a long run.
 */
type Crater = { mesh: THREE.Mesh; life: number };
type Harness = {
  geo: { crater: THREE.PlaneGeometry };
  scene: THREE.Scene;
  craters: Crater[];
  wrecks: unknown[];
  /** crater stamping announces a redraw, so the wake flag has to exist */
  wakeRender: () => void;
  dirty: boolean;
  frameAwake: boolean;
};

function harness(): { game: Harness; disposed: () => number; watch: () => void } {
  const game: Harness = {
    geo: { crater: new THREE.PlaneGeometry(6, 6) },
    scene: new THREE.Scene(),
    craters: [],
    wrecks: [],
    wakeRender: () => undefined,
    dirty: false,
    frameAwake: false,
  };
  let count = 0;
  const watch = () => {
    for (const c of game.craters) (c.mesh.material as THREE.Material).addEventListener('dispose', () => count++);
  };
  return { game, disposed: () => count, watch };
}

const addCrater = (game: Harness, i: number) =>
  (Game.prototype as unknown as { addCrater: (p: THREE.Vector3, s: number) => void }).addCrater.call(
    game as unknown as Game,
    new THREE.Vector3(6 + i, 0, 4),
    1,
  );

const updateWrecks = (game: Harness, dt: number) =>
  (Game.prototype as unknown as { updateWrecks: (dt: number) => void }).updateWrecks.call(game as unknown as Game, dt);

describe('crater resources', () => {
  it('hands back the material of every crater it evicts at the cap', () => {
    const { game, disposed, watch } = harness();
    for (let i = 0; i < 40; i++) addCrater(game, i);
    expect(game.craters).toHaveLength(40);
    watch();

    for (let i = 40; i < 60; i++) addCrater(game, i);

    expect(game.craters).toHaveLength(40);
    expect(disposed()).toBe(20);
    // the survivors still own their own material
    expect(new Set(game.craters.map((c) => c.mesh.material)).size).toBe(40);
  });

  it('hands back the material of every crater that fades out', () => {
    const { game, disposed, watch } = harness();
    for (let i = 0; i < 6; i++) addCrater(game, i);
    watch();
    for (const c of game.craters) c.life = 0.01;

    updateWrecks(game, 0.05);

    expect(game.craters).toHaveLength(0);
    expect(disposed()).toBe(6);
    expect(game.scene.children).toHaveLength(0);
  });
});
