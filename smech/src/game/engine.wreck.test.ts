import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Game } from './engine';
import { heightAt } from './world';

type WreckHarness = {
  scene: THREE.Scene;
  pos: THREE.Vector3;
  wrecks: { group: THREE.Group; life: number }[];
  craters: unknown[];
  smoke: { emit: ReturnType<typeof vi.fn> };
  fire: { emit: ReturnType<typeof vi.fn> };
  leaveWreck(enemy: unknown): void;
  updateWrecks(dt: number): void;
};

function harness(): WreckHarness {
  return Object.assign(Object.create(Game.prototype), {
    scene: new THREE.Scene(), pos: new THREE.Vector3(), wrecks: [], craters: [],
    smoke: { emit: vi.fn() }, fire: { emit: vi.fn() },
  }) as WreckHarness;
}

function enemy(kind: string, y: number) {
  const group = new THREE.Group();
  group.position.set(0, y, 0);
  const torso = new THREE.Group();
  group.add(torso);
  const armor = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0x778899, emissive: 0xff0000, emissiveIntensity: 2 }));
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, alphaTest: 0.04 }));
  decal.name = 'hull-decal-test';
  torso.add(armor, decal);
  return { kind, group, torso, pos: group.position.clone(), armor, decal };
}

describe('enemy wrecks', () => {
  it('settles gradually and preserves transparent decals rather than replacing them with opaque panels', () => {
    const game = harness();
    const e = enemy('mech', 1);
    const armorMat = e.armor.material;
    const decalMat = e.decal.material;
    const originalColor = armorMat.color.clone();
    const disposeArmor = vi.spyOn(armorMat, 'dispose');
    const disposeDecal = vi.spyOn(decalMat, 'dispose');
    game.scene.add(e.group);
    game.leaveWreck(e);
    expect(e.group.position.y).toBe(1);
    expect(e.armor.material).toBe(armorMat);
    expect(e.decal.material).toBe(decalMat);
    expect(decalMat.transparent).toBe(true);
    expect(decalMat.alphaTest).toBe(0.04);
    game.updateWrecks(0.2);
    expect(e.group.position.y).toBeLessThan(1);
    expect(e.group.position.y).toBeGreaterThan(0.82);
    expect(armorMat.color.equals(originalColor)).toBe(false);
    expect(armorMat.emissiveIntensity).toBeLessThan(2);
    game.updateWrecks(25);
    expect(game.wrecks).toHaveLength(1);
    game.updateWrecks(1);
    expect(decalMat.opacity).toBeGreaterThan(0);
    expect(decalMat.opacity).toBeLessThan(0.6);
    game.updateWrecks(2);
    expect(game.wrecks).toHaveLength(0);
    expect(game.scene.children).not.toContain(e.group);
    expect(disposeArmor).toHaveBeenCalledTimes(1);
    expect(disposeDecal).toHaveBeenCalledTimes(1);
  });

  it('brings a destroyed skimmer down over time instead of teleporting it to the ground', () => {
    const game = harness();
    const ground = heightAt(0, 0);
    const e = enemy('skimmer', ground + 7);
    game.leaveWreck(e);
    expect(e.group.position.y).toBeCloseTo(ground + 7);
    game.updateWrecks(0.25);
    expect(e.group.position.y).toBeLessThan(ground + 7);
    expect(e.group.position.y).toBeGreaterThan(ground);
    game.updateWrecks(1.1);
    expect(e.group.position.y).toBeCloseTo(ground);
  });

  it('does not move an explosion centre when stamping a ground scorch', () => {
    const point = new THREE.Vector3(0, heightAt(0, 0) + 1, 0);
    const game = Object.assign(Object.create(Game.prototype), {
      opts: {}, tmpD: point, pos: new THREE.Vector3(100, 0, 100), shake: 0,
      weaponFx: { shockwave: vi.fn(), scorch: vi.fn() },
      fire: { emit: vi.fn() }, smoke: { emit: vi.fn() },
      flashLights: [new THREE.PointLight()],
    });
    const original = point.clone();
    game.explosion(point, 1, false);
    expect(point.equals(original)).toBe(true);
    expect(game.weaponFx.shockwave).not.toHaveBeenCalled();
    expect(game.weaponFx.scorch).toHaveBeenCalled();
  });
});
