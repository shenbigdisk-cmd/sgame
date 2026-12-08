import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game } from './engine';
import { defaultStats } from './upgrades';
import { VEHICLES, WEAPON_INFO } from './vehicles';

/**
 * The RX-78's Minovsky beam cannon.
 *
 * It is the heavy button on the mobile suit, so the properties that make it
 * worth a 9-second cooldown are exactly what is pinned here: it hits harder
 * than the railgun it replaced, it does not stop at the first hull, and the
 * far end of the shot is a real area effect.
 */

type Target = {
  alive: boolean;
  pos: THREE.Vector3;
  radius: number;
  height: number;
  kind: 'tank';
  hp: number;
  lockTimer: number;
  cfg: { name: string; fireRange: number };
};

const targetAt = (x: number, z: number): Target => ({
  alive: true,
  pos: new THREE.Vector3(x, 0, z),
  radius: 2.2,
  height: 3.4,
  kind: 'tank',
  hp: 400,
  lockTimer: 0,
  cfg: { name: 'HOSTILE', fireRange: 100 },
});

/** Drives the real fireBeamCannon against a bare prototype. */
function harness(enemies: Target[]): Game & { dealt: number[] } {
  const dealt: number[] = [];
  const playerPos = new THREE.Vector3(0, 0, 0);
  const game = Object.assign(Object.create(Game.prototype), {
    enemies,
    stats: { ...defaultStats(), railDmgMul: 1 },
    explosiveBarrels: [],
    pos: playerPos,
    camera: {
      updateMatrixWorld: () => undefined,
      localToWorld: (v: THREE.Vector3) => v.clone().add(new THREE.Vector3(0, 2, 0)),
    },
    muzzleLocal: () => new THREE.Vector3(0, 2, -1),
    getAimSightline: () => ({
      origin: playerPos.clone(),
      dir: new THREE.Vector3(0, 0, 1),
      camOrigin: playerPos.clone(),
      camBackSkip: 0,
    }),
    assistTarget: () => null,
    traceCover: () => 400,
    heightAt: () => 0,
    enemyCenter: (e: Target) => new THREE.Vector3(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z),
    linkTarget: () => null,
    damageEnemy: vi.fn((e: Target, dmg: number) => {
      e.hp -= dmg;
      dealt.push(dmg);
    }),
    damageBarrel: vi.fn(),
    elementBurst: vi.fn(),
    flashLight: vi.fn(),
    explosion: vi.fn(),
    makeNoise: vi.fn(),
    addFeed: vi.fn(),
    wakeRender: vi.fn(),
    shake: 0,
    evolved: () => false,
    audio: { playBeamCannon: vi.fn() },
    weaponFx: {
      minovskyBeam: vi.fn(),
      beam: vi.fn(),
      shockwave: vi.fn(),
    },
    muzzleLight: { position: new THREE.Vector3(), intensity: 0 },
    fwdTmp: new THREE.Vector3(),
  });
  (game as unknown as { dealt: number[] }).dealt = dealt;
  return game as Game & { dealt: number[] };
}

type Fireable = { fireBeamCannon: () => void };

describe('Minovsky beam cannon', () => {
  beforeEach(() => vi.clearAllMocks());

  it('hits harder than the railgun it replaced', () => {
    const enemy = targetAt(0, 60);
    const game = harness([enemy]);
    (game as unknown as Fireable).fireBeamCannon();
    expect(enemy.hp).toBeLessThan(400 - 115);
    expect(game.dealt[0]).toBeGreaterThan(150);
  });

  it('pierces: every hull on the line takes damage, nearest first', () => {
    const near = targetAt(0, 30);
    const mid = targetAt(0.4, 60);
    const far = targetAt(0, 95);
    const offLine = targetAt(14, 60);
    const game = harness([far, offLine, mid, near]);
    (game as unknown as Fireable).fireBeamCannon();
    expect(near.hp).toBeLessThan(400);
    expect(mid.hp).toBeLessThan(400);
    expect(far.hp).toBeLessThan(400);
    expect(offLine.hp).toBe(400);
    // falloff is real: the nearest hull takes the most
    expect(near.hp).toBeLessThan(mid.hp);
    expect(mid.hp).toBeLessThan(far.hp);
  });

  it('detonates at the far end and catches hulls that were off the line', () => {
    const line = targetAt(0, 50);
    // sits just past the beam's end, inside the shockwave radius
    const beside = targetAt(6, 62);
    const game = harness([line, beside]);
    (game as unknown as Fireable).fireBeamCannon();
    expect(beside.hp).toBeLessThan(400);
  });

  it('throws surviving hulls back instead of leaving them planted', () => {
    const enemy = targetAt(0, 40);
    const before = enemy.pos.z;
    const game = harness([enemy]);
    (game as unknown as Fireable).fireBeamCannon();
    expect(enemy.pos.z).toBeGreaterThan(before);
    expect(enemy.lockTimer).toBeGreaterThan(0);
  });

  it('plays the full beam treatment, not a thin rail line', () => {
    const game = harness([targetAt(0, 40)]);
    (game as unknown as Fireable).fireBeamCannon();
    const fx = game as unknown as { weaponFx: Record<string, ReturnType<typeof vi.fn>> };
    expect(fx.weaponFx.minovskyBeam).toHaveBeenCalledTimes(1);
    expect(fx.weaponFx.shockwave).toHaveBeenCalled();
    expect((game as unknown as { audio: { playBeamCannon: ReturnType<typeof vi.fn> } }).audio.playBeamCannon).toHaveBeenCalled();
    // a heavy weapon should visibly kick the cockpit
    expect((game as unknown as { shake: number }).shake).toBeGreaterThan(0.3);
  });

  it('is actually mounted on the RX-78, with missiles on Q', () => {
    expect(VEHICLES.gundam.loadout.abilityQ).toBe('missiles');
    expect(VEHICLES.gundam.loadout.abilityE).toBe('beamcannon');
    expect(WEAPON_INFO.beamcannon.name).toBe('MINOVSKY BEAM CANNON');
    expect(WEAPON_INFO.beamcannon.cooldown).toBeGreaterThan(WEAPON_INFO.rail.cooldown);
  });
});
