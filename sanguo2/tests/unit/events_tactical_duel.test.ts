import { describe, expect, it } from 'vitest';
import '@core/turn/pipeline';
import { createInitialState } from '@content/load';
import { autoResolveDuel, initDuel, stepDuel } from '@core/battle/duel';
import {
  attackTacticalUnit,
  initTacticalBattle,
  moveTacticalUnit,
  stepTacticalAiUnit,
} from '@core/battle/tactical';
import { runScriptedEvents, type ScriptedEventDef } from '@core/events/dsl';
import { hexDist } from '@core/hex';
import type { ArmyId, CityId, FactionId, GameState, GeneralId } from '@core/types';
import eventsRaw from '../../content/base/events.json';

describe('M7/M9/M10 events DSL, tactical hex battle, and duel', () => {
  it('evaluates scripted events once when conditions match', () => {
    const s = createInitialState('190-dongzhuo', 100);
    s.date = { year: 190, month: 2 };
    const ev: Parameters<typeof runScriptedEvents>[2] = [];
    const prevGold = s.cities[2]!.gold;

    runScriptedEvents(s, eventsRaw as ScriptedEventDef[], ev);
    expect(s.cities[2]!.gold).toBe(prevGold + 500);
    expect(s.flags['event:coalition_supplies']).toBe(true);

    // Should not fire a second time
    runScriptedEvents(s, eventsRaw as ScriptedEventDef[], ev);
    expect(s.cities[2]!.gold).toBe(prevGold + 500);
  });

  it('runs deterministic duel rounds and auto-resolve', () => {
    const s1 = createInitialState('190-dongzhuo', 321);
    const s2 = createInitialState('190-dongzhuo', 321);
    const guanyu = 2 as GeneralId;
    const lvbu = 8 as GeneralId;

    const d1 = initDuel(s1, guanyu, lvbu);
    const d2 = initDuel(s2, guanyu, lvbu);
    stepDuel(s1, d1, 'strike');
    stepDuel(s2, d2, 'strike');
    expect(d1.log).toEqual(d2.log);

    autoResolveDuel(s1, d1);
    expect(d1.winner).toBeDefined();
  });

  it('runs tactical hex battle movement, attack, and AI step', () => {
    const s: GameState = createInitialState('190-dongzhuo', 555);
    const army = {
      id: 0 as ArmyId,
      factionId: 0 as FactionId,
      commanderId: 16 as GeneralId,
      deputyIds: [],
      fromCityId: 2 as CityId,
      toCityId: 3 as CityId,
      progress: 1,
      troops: { spear: 6000 },
      supplies: 2000,
      morale: 80,
    };
    const battle = initTacticalBattle(s, army, s.cities[3]!);
    expect(battle.units.length).toBeGreaterThanOrEqual(2);
    expect(hexDist({ q: 0, r: 0 }, { q: 2, r: 0 })).toBe(2);

    const atkUnit = battle.units.find((u) => u.side === 'attacker')!;
    const moved = moveTacticalUnit(battle, atkUnit.id, { q: atkUnit.hex.q + 2, r: atkUnit.hex.r });
    expect(moved).toBe(true);

    const defUnit = battle.units.find((u) => u.side === 'defender')!;
    stepTacticalAiUnit(s, battle, defUnit);
    expect(defUnit.acted).toBe(true);

    // Move adjacent and attack if not already
    if (hexDist(atkUnit.hex, defUnit.hex) <= 1) {
      const dmg = attackTacticalUnit(s, battle, atkUnit.id, defUnit.id);
      expect(dmg).toBeGreaterThan(0);
    }
  });
});
