import { beforeEach, describe, expect, it } from 'vitest';
import {
  CALLINS,
  CHARGE_PER_BOSS_KILL,
  CHARGE_PER_KILL,
  SQUAD_METER_MAX,
  addSquadCharge,
  canCallCallin,
  spendSquadCharge,
  squadHudModel,
} from './squadCallins';

describe('squad call-in model', () => {
  it('banks charge up to the meter ceiling and never goes negative', () => {
    expect(addSquadCharge(0, CHARGE_PER_KILL)).toBe(8);
    expect(addSquadCharge(96, CHARGE_PER_KILL)).toBe(SQUAD_METER_MAX);
    expect(addSquadCharge(-20, CHARGE_PER_KILL)).toBe(8);
    expect(addSquadCharge(Number.NaN, 10)).toBe(10);
    expect(addSquadCharge(50, Number.NaN)).toBe(50);
  });

  it('gates each call-in on its own cost', () => {
    expect(CALLINS.havoc_barrage.cost).toBe(50);
    expect(CALLINS.ghost_overwatch.cost).toBe(35);
    expect(CALLINS.doc_repair.cost).toBe(40);
    expect(canCallCallin(49, 'havoc_barrage')).toBe(false);
    expect(canCallCallin(50, 'havoc_barrage')).toBe(true);
    expect(canCallCallin(0, 'ghost_overwatch')).toBe(false);
  });

  it('spends exactly the cost, and nothing when it is not ready', () => {
    expect(spendSquadCharge(80, 'havoc_barrage')).toBe(30);
    expect(spendSquadCharge(80, 'ghost_overwatch')).toBe(45);
    expect(spendSquadCharge(20, 'doc_repair')).toBe(20);
    expect(spendSquadCharge(40, 'doc_repair')).toBe(0);
  });

  it('a boss kill banks more charge than a regular kill', () => {
    expect(CHARGE_PER_BOSS_KILL).toBeGreaterThan(CHARGE_PER_KILL);
  });

  it('reports readiness for the HUD', () => {
    const empty = squadHudModel(0);
    expect(empty.max).toBe(SQUAD_METER_MAX);
    expect(empty.calls.map((c) => c.id)).toEqual(['havoc_barrage', 'ghost_overwatch', 'doc_repair']);
    expect(empty.calls.every((c) => !c.ready)).toBe(true);

    const funded = squadHudModel(45);
    expect(funded.calls.find((c) => c.id === 'ghost_overwatch')?.ready).toBe(true);
    expect(funded.calls.find((c) => c.id === 'doc_repair')?.ready).toBe(true);
    expect(funded.calls.find((c) => c.id === 'havoc_barrage')?.ready).toBe(false);

    expect(squadHudModel(500).charge).toBe(SQUAD_METER_MAX);
    expect(squadHudModel(-5).charge).toBe(0);
    expect(squadHudModel(Number.NaN).charge).toBe(0);
  });

  it('gives every call-in a radio callsign and a key the HUD can print', () => {
    for (const call of Object.values(CALLINS)) {
      expect(call.callsign.length).toBeGreaterThan(0);
      expect(call.key).toMatch(/^[A-Z]$/);
      expect(call.desc.length).toBeGreaterThan(10);
    }
  });
});

describe('squad call-in harness sanity', () => {
  beforeEach(() => {
    // no shared state: these are pure functions
  });

  it('keeps the meter independent of call order', () => {
    let charge = 0;
    for (let i = 0; i < 5; i++) charge = addSquadCharge(charge, CHARGE_PER_KILL);
    expect(charge).toBe(40);
    charge = spendSquadCharge(charge, 'ghost_overwatch');
    expect(charge).toBe(5);
    expect(canCallCallin(charge, 'havoc_barrage')).toBe(false);
  });
});
