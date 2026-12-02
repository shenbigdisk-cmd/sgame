import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetColliderGrid } from './colliders';
import { Game } from './engine';
import { defaultStats } from './upgrades';
import { CHARGE_PER_BOSS_KILL, CHARGE_PER_KILL, SQUAD_METER_MAX } from './squadCallins';

type Harness = Record<string, unknown> & {
  callSquad: (id: 'havoc_barrage' | 'ghost_overwatch' | 'doc_repair') => boolean;
  canCallSquad: (id: 'havoc_barrage' | 'ghost_overwatch' | 'doc_repair') => boolean;
  bankSquadCharge: (boss: boolean) => void;
  radarRange: () => number;
  squadCharge: number;
  squadCallins: boolean;
  hp: number;
  shieldHp: number;
  shieldBroken: boolean;
  overwatchUntil: number;
  time: number;
  maxHp: number;
  stats: ReturnType<typeof defaultStats>;
  setMessage: (text: string) => void;
  addFeed: (text: string) => void;
};

function define(target: object, fields: Record<string, unknown>) {
  for (const [key, value] of Object.entries(fields)) {
    Object.defineProperty(target, key, { value, writable: true, configurable: true, enumerable: true });
  }
  return target;
}

/** A mech with Raven Squad on the radio and nothing else in the world. */
function soldier(fields: Record<string, unknown> = {}): Harness {
  const game = Object.create(Game.prototype) as Harness;
  return define(game, {
    squadCallins: true,
    squadCharge: 0,
    time: 10,
    overwatchUntil: -1,
    pos: new THREE.Vector3(),
    hullYaw: 0,
    turretYaw: 0,
    hp: 400,
    maxHp: 1000,
    shieldHp: 0,
    shieldBroken: true,
    shieldDelay: 0,
    stats: { ...defaultStats(), shieldMax: 80 },
    enemies: [],
    tmpA: new THREE.Vector3(),
    audio: { playNova: vi.fn(), playExplosion: vi.fn() },
    setMessage: vi.fn(),
    addFeed: vi.fn(),
    explosion: vi.fn(),
    damageEnemy: vi.fn(),
    pilot: { radarBonus: 0 },
    ...fields,
  }) as Harness;
}

beforeEach(() => resetColliderGrid());

describe('Raven Squad call-ins in the simulation', () => {
  it('banks charge per kill and more for a boss', () => {
    const g = soldier();
    g.bankSquadCharge(false);
    expect(g.squadCharge).toBe(CHARGE_PER_KILL);
    g.bankSquadCharge(true);
    expect(g.squadCharge).toBe(CHARGE_PER_KILL + CHARGE_PER_BOSS_KILL);
    // and the meter cannot overflow
    for (let i = 0; i < 40; i++) g.bankSquadCharge(true);
    expect(g.squadCharge).toBe(SQUAD_METER_MAX);
  });

  it('banks nothing outside a campaign sortie', () => {
    const g = soldier({ squadCallins: false });
    g.bankSquadCharge(false);
    expect(g.squadCharge).toBe(0);
    expect(g.callSquad('doc_repair')).toBe(false);
  });

  it('refuses a call-in without the charge and does not spend it', () => {
    const g = soldier({ squadCharge: 30 });
    expect(g.callSquad('havoc_barrage')).toBe(false);
    expect(g.squadCharge).toBe(30);
    expect(g.setMessage).toHaveBeenCalledWith('NO COMMAND CHARGE');
  });

  it('spends charge and patches hull + shield for Doc', () => {
    const g = soldier({ squadCharge: 60, hp: 300, maxHp: 1000, shieldHp: 0 });
    expect(g.callSquad('doc_repair')).toBe(true);
    expect(g.squadCharge).toBe(20);
    // 35% of max hull, clamped to max
    expect(g.hp).toBe(650);
    expect(g.shieldHp).toBe(80);
    expect(g.shieldBroken).toBe(false);
  });

  it('never heals past max hull', () => {
    const g = soldier({ squadCharge: 40, hp: 950, maxHp: 1000 });
    g.callSquad('doc_repair');
    expect(g.hp).toBe(1000);
  });

  it('Ghost takes the weakest hostile off the board and lights the sector', () => {
    const weak = { alive: true, hp: 20, pos: new THREE.Vector3(), boss: false };
    const strong = { alive: true, hp: 900, pos: new THREE.Vector3(), boss: false };
    const g = soldier({ squadCharge: 40, enemies: [strong, weak] });

    const before = g.radarRange();
    expect(g.callSquad('ghost_overwatch')).toBe(true);
    expect(g.damageEnemy).toHaveBeenCalledTimes(1);
    expect((g.damageEnemy as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0]).toBe(weak);
    expect(g.overwatchUntil).toBeGreaterThan(g.time);
    expect(g.radarRange()).toBeGreaterThan(before);
    expect(g.squadCharge).toBe(5);
  });

  it('Havoc only shells hostiles near the impact point ahead of the mech', () => {
    const near = { alive: true, hp: 200, pos: new THREE.Vector3(0, 0, 52), boss: false };
    const far = { alive: true, hp: 200, pos: new THREE.Vector3(0, 0, -120), boss: false };
    const g = soldier({ squadCharge: 50, enemies: [near, far] });

    expect(g.callSquad('havoc_barrage')).toBe(true);
    const calls = (g.damageEnemy as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(near);
    expect(g.explosion).toHaveBeenCalled();
    expect(g.squadCharge).toBe(0);
  });

  it('reports readiness the same way the HUD does', () => {
    const g = soldier({ squadCharge: SQUAD_METER_MAX });
    expect(g.canCallSquad('havoc_barrage')).toBe(true);
    expect(g.canCallSquad('ghost_overwatch')).toBe(true);
    expect(g.canCallSquad('doc_repair')).toBe(true);
  });
});
