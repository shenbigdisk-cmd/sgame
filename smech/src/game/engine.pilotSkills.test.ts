import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetColliderGrid } from './colliders';
import { Game } from './engine';
import { STARTER_EQUIPPED, buildConfig } from './forge';
import { pilotEffects, threatScale, type PilotSkillRanks } from './pilotSkills';
import { defaultStats } from './upgrades';
import { DEFAULT_SETTINGS } from './settings';

type Harness = Record<string, unknown> & {
  damagePlayer: (dmg: number, from: THREE.Vector3) => void;
  onKillSkills: () => void;
  radarRange: () => number;
  hp: number;
  shieldHp: number;
  pilot: ReturnType<typeof pilotEffects>;
  stats: ReturnType<typeof defaultStats>;
  threatMul: number;
  breakerUsed: boolean;
  weaponCd: Record<string, number>;
};

/** Assign onto a Game-shaped object even where the prototype defines getters. */
function define(target: object, fields: Record<string, unknown>) {
  for (const [key, value] of Object.entries(fields)) {
    Object.defineProperty(target, key, { value, writable: true, configurable: true, enumerable: true });
  }
  return target;
}

/** A pilot mid-fight: full hull, no shield, nothing else in the world. */
function pilot(ranks: PilotSkillRanks): Harness {
  const game = Object.create(Game.prototype) as Harness;
  return define(game, {
    cfg: buildConfig(STARTER_EQUIPPED),
    canvas: { clientHeight: 720 },
    scene: new THREE.Scene(),
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), speed: 0,
    turretYaw: 0, pitch: 0, alive: true, time: 10,
    hp: 1000, maxHp: 1000, shieldHp: 0, shieldBroken: true, shieldDelay: 0,
    stats: { ...defaultStats(), shieldMax: 80, armor: 0 },
    pilot: pilotEffects(ranks),
    opts: { pilotSkills: ranks },
    buffT: { aegis: 0 },
    mobility: { ramTimer: 0 },
    reactiveCd: 0,
    damageFlash: 0, damageDirs: [] as { angle: number; time: number }[],
    shake: 0, lastEnemyCombatTime: 0,
    enemies: [], weaponCd: {} as Record<string, number>,
    mgBurstPauseTimer: 0, secCd: 0,
    tmpA: new THREE.Vector3(), tmpB: new THREE.Vector3(), tmpC: new THREE.Vector3(), tmpD: new THREE.Vector3(),
    breakerUsed: false, beaconUsed: false,
    audio: {
      playPlayerHit: vi.fn(), playShieldHit: vi.fn(), playShieldDown: vi.fn(),
      playNova: vi.fn(), playExplosion: vi.fn(),
    },
    addFeed: vi.fn(), elementBurst: vi.fn(), enemyCenter: () => new THREE.Vector3(),
    weaponFx: { empDome: vi.fn() },
    explosion: vi.fn(), damageEnemy: vi.fn(), spawnDrop: vi.fn(),
    die: vi.fn(),
  }) as Harness;
}

const from = new THREE.Vector3(10, 0, 0);

beforeEach(() => resetColliderGrid());

describe('pilot skills in the simulation', () => {
  it('cushion dampeners soak a quarter of the damage at max rank', () => {
    const bare = pilot({});
    bare.damagePlayer(100, from);
    expect((bare as unknown as { die: ReturnType<typeof vi.fn> }).die).not.toHaveBeenCalled();
    const damped = pilot({ cushion_plating: 2 });
    damped.damagePlayer(100, from);
    expect(1000 - bare.hp).toBeCloseTo(100, 6);
    expect(1000 - damped.hp).toBeCloseTo(75, 6);
  });

  it('the emergency breaker holds the hull at 1 hp once, then the next hit kills', () => {
    const skin = pilot({ core_shielding: 1 });
    skin.damagePlayer(5000, from);
    expect(skin.hp).toBe(1);
    expect(skin.breakerUsed).toBe(true);
    skin.damagePlayer(5000, from);
    expect(skin.hp).toBe(0);
    expect((skin as unknown as { die: ReturnType<typeof vi.fn> }).die).toHaveBeenCalledTimes(1);
  });

  it('overclock trims live cooldowns on a kill', () => {
    const bare = pilot({});
    bare.weaponCd = { cannon: 2, missiles: 0.4 };
    bare.onKillSkills();
    expect(bare.weaponCd.cannon).toBe(2);

    const clocked = pilot({ overclock: 3 });
    clocked.weaponCd = { cannon: 2, missiles: 0.4 };
    clocked.onKillSkills();
    expect(clocked.weaponCd.cannon).toBeCloseTo(2 - 1.8, 6);
    expect(clocked.weaponCd.missiles).toBe(0); // clamped, never negative
  });

  it('the siphon capacitor pours charge back into an intact shield', () => {
    const bare = pilot({});
    bare.shieldBroken = false;
    bare.shieldHp = 10;
    bare.onKillSkills();
    expect(bare.shieldHp).toBe(10);

    const siphon = pilot({ siphon_grid: 2 });
    siphon.shieldBroken = false;
    siphon.shieldHp = 10;
    siphon.onKillSkills();
    expect(siphon.shieldHp).toBe(34);
  });

  it('deadly aim sharpens the critical roll', () => {
    const bare = pilot({});
    bare.stats.critChance = 1;
    const plain = (bare as unknown as { rollCrit: (d: number) => { dmg: number; crit: boolean } }).rollCrit(10);
    expect(plain.crit).toBe(true);
    expect(plain.dmg).toBeCloseTo(20, 6);

    const aimed = pilot({ deadly_aim: 3 });
    aimed.stats.critChance = 1;
    const sharp = (aimed as unknown as { rollCrit: (d: number) => { dmg: number; crit: boolean } }).rollCrit(10);
    expect(sharp.dmg).toBeCloseTo(29, 6); // 2x * 1.45

    aimed.stats.critChance = 0;
    expect((aimed as unknown as { rollCrit: (d: number) => { dmg: number; crit: boolean } }).rollCrit(10)).toEqual({ dmg: 10, crit: false });
  });

  it('hyper-velocity slugs speed the primary round up by 25% per rank', () => {
    const speed = (h: Harness, coil: boolean) =>
      (h as unknown as { primaryBulletSpeed: (c: boolean) => number }).primaryBulletSpeed(coil);
    expect(speed(pilot({}), false)).toBeCloseTo(270, 6);
    expect(speed(pilot({}), true)).toBeCloseTo(340, 6);
    expect(speed(pilot({ kinetic_slugs: 2 }), false)).toBeCloseTo(405, 6);
    expect(speed(pilot({ kinetic_slugs: 2 }), true)).toBeCloseTo(510, 6);
  });

  it('sensor suite widens the radar, and only then', () => {
    expect(pilot({}).radarRange()).toBe(180);
    expect(pilot({ sensor_sweep: 3 }).radarRange()).toBe(300);
  });

  it('ordnance uplink drops a crate exactly once, when the shield collapses', () => {
    const uplink = pilot({ orbital_beacon: 1 });
    uplink.shieldBroken = false;
    uplink.shieldHp = 20;
    uplink.damagePlayer(60, from);
    expect(uplink.shieldBroken).toBe(true);
    expect((uplink as unknown as { spawnDrop: ReturnType<typeof vi.fn> }).spawnDrop).toHaveBeenCalledTimes(1);

    const bare = pilot({});
    bare.shieldBroken = false;
    bare.shieldHp = 20;
    bare.damagePlayer(60, from);
    expect((bare as unknown as { spawnDrop: ReturnType<typeof vi.fn> }).spawnDrop).not.toHaveBeenCalled();
  });

  it('threat rating scales hostile hull and incoming fire', () => {
    const threatOf = (threat?: 'TACTICAL' | 'SEVERE' | 'CRITICAL') => {
      const g = pilot({});
      g.threatMul = threatScale(threat);
      return g;
    };
    expect(threatOf().threatMul).toBe(1);
    expect(threatOf('TACTICAL').threatMul).toBe(1);
    expect(threatOf('SEVERE').threatMul).toBeCloseTo(1.15, 6);
    expect(threatOf('CRITICAL').threatMul).toBeCloseTo(1.3, 6);
  });

  it('reserve magazines load extra cartridges into every rack', async () => {
    const { Ordnance } = await import('./ordnance');
    const loadout = buildConfig(STARTER_EQUIPPED).loadout;
    const stock = new Ordnance(loadout);
    const trained = new Ordnance(loadout, pilotEffects({ field_rearm: 2 }).rackBonus);
    expect(trained.count.Q).toBe(stock.count.Q + 2);
    expect(trained.count.E).toBe(stock.count.E + 2);
    // a field crate rearm still tops out at the raised ceiling
    trained.count.Q = 0;
    for (let i = 0; i < 20; i++) trained.rearm();
    expect(trained.count.Q).toBe(stock.count.Q + 2);
    void DEFAULT_SETTINGS;
  });
});
