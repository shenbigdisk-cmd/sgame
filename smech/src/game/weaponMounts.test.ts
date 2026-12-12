import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Game } from './engine';
import { Ordnance } from './ordnance';
import { VEHICLES } from './vehicles';

function makeMountHarness(missileRack: 'Q' | 'E') {
  const camera = new THREE.PerspectiveCamera();
  camera.updateMatrixWorld(true);
  const mech = new THREE.Group();
  const q = new THREE.Object3D(); q.position.set(3, 4, 5); mech.add(q);
  const e = new THREE.Object3D(); e.position.set(-3, 4, 5); mech.add(e);
  const primary = new THREE.Object3D(); mech.add(primary);
  const secondary = new THREE.Object3D(); mech.add(secondary);
  const loadout = { ...VEHICLES.warden.loadout, abilityQ: missileRack === 'Q' ? 'missiles' as const : 'rail' as const, abilityE: missileRack === 'E' ? 'missiles' as const : 'beamcannon' as const };
  const projectiles: { mesh: THREE.Mesh }[] = [];
  return Object.assign(Object.create(Game.prototype), {
    camera, playerMech: mech, playerMechRig: { shoulderQ: { muzzle: q }, shoulderE: { muzzle: e } },
    mechMuzzlePrimary: primary, mechMuzzleSecondary: secondary, mechMuzzleUtility: q,
    ordnance: new Ordnance(loadout), thirdPerson: true, zoom: false,
    tmpC: new THREE.Vector3(), tmpD: new THREE.Vector3(), missileQueue: 2,
    turretYaw: 0, stats: { missileDmgMul: 1, splashMul: 1, surge: 0, assistMul: 1 },
    vehicle: 'warden', projectiles, mats: { playerRocket: new THREE.MeshBasicMaterial() },
    getAimSightline: () => ({ origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), camBackSkip: 0 }),
    assistTarget: () => null, closestEnemyToAimCross: () => null,
    spawnProjectile: vi.fn(() => projectiles.push({ mesh: new THREE.Mesh() })),
    weaponFx: { muzzleRing: vi.fn() }, muzzleFlash: vi.fn(), audio: { playMissile: vi.fn() }, makeNoise: vi.fn(), shake: 0,
  });
}

describe('weapon hardpoints', () => {
  it('fires the complete missile salvo from its mounted Q or E pod', () => {
    for (const rack of ['Q', 'E'] as const) {
      const game = makeMountHarness(rack);
      game.fireMissile();
      game.missileQueue = 1;
      game.fireMissile();
      const shots = game.spawnProjectile.mock.calls;
      expect(shots).toHaveLength(2);
      for (const shot of shots) expect((shot[2] as THREE.Vector3).x).toBe(rack === 'Q' ? 3 : -3);
    }
  });

  it('gives the swarm pod extra, lighter rockets in either rack', () => {
    for (const rack of ['Q', 'E'] as const) {
      const game = makeMountHarness(rack);
      game.opts = { equipped: rack === 'Q' ? { specialQ: 'x_swarm' } : { specialE: 'x_swarm' } };
      game.cfg = { loadout: rack === 'Q' ? { abilityQ: 'missiles', abilityE: 'beamcannon' } : { abilityQ: 'rail', abilityE: 'missiles' } };
      game.alive = true;
      game.paused = false;
      game.upgrading = false;
      game.owned = new Set(['missiles']);
      game.weaponCd = { missiles: 0 };
      game.stats.missileCount = 4;
      game.spendPower = () => true;
      game.weaponCooldown = () => 6;
      game.addFeed = vi.fn();
      game.useWeapon('missiles');
      expect(game.missileQueue).toBe(6);
      expect(game.ordnance.count[rack]).toBe(rack === 'Q' ? 4 : 2);
      game.fireMissile();
      expect(game.spawnProjectile.mock.calls[0][4]).toBeCloseTo(23 * 0.75);
    }
  });

  it('resolves each special weapon to its own hardpoint in third and first person', () => {
    const game = makeMountHarness('Q');
    const qPosition = game.muzzleLocal('utility', 'missiles').clone();
    const ePosition = game.muzzleLocal('utility', 'beamcannon').clone();
    expect(qPosition.x).toBe(3);
    expect(ePosition.x).toBe(-3);
    game.thirdPerson = false;
    expect(game.muzzleLocal('utility', 'missiles').x).toBeGreaterThan(0);
    expect(game.muzzleLocal('utility', 'beamcannon').x).toBeLessThan(0);
  });
});
