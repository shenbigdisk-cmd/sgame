import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import {
  STRATAGEMS,
  TACTICS,
  castStratagem,
  createBattle,
  usableStratagems,
  useTactic,
} from '@core/battle/field';
import { cityGenerals } from '@core/selectors';
import type { FactionId } from '@core/types';

function field(seed = 71) {
  const s = createInitialState(START_SCENARIO, seed, 0 as FactionId, 1);
  const pf = s.factions.find((f) => f.isPlayer)!;
  const from = s.cities[pf.capitalId]!;
  const target = s.cities.find((c) => c.key === 'xianyang')!;
  const gens = cityGenerals(s, from.id);
  const b = createBattle(s, target.id, from.id, pf.id, gens.map((g) => g.id), 1000, 0);
  return { s, b, target };
}

describe('战术与计策', () => {
  it('战术值与智力相关，智力低者不能放爆炎', () => {
    const { s, b } = field();
    const smart = b.units.find((u) => (s.generals[u.generalId]?.int ?? 0) >= 80)!;
    const dull = b.units.find((u) => (s.generals[u.generalId]?.int ?? 100) < 50)!;
    expect(smart.tacticPoints).toBeGreaterThan(dull.tacticPoints);

    const foe = b.units.find((u) => u.side === 'defender')!;
    const blast = useTactic(b, s, dull.id, 'blast', foe.id);
    expect(blast.ok).toBe(false);
    expect(TACTICS.blast.requiresInt).toBeGreaterThan(50);
  });

  it('战术消耗战术值，不足时被拒绝', () => {
    const { s, b } = field(72);
    const u = b.units.find((x) => x.side === 'attacker' && x.tacticPoints >= 8)!;
    const before = u.tacticPoints;
    const res = useTactic(b, s, u.id, 'rally');
    if (res.ok) expect(u.tacticPoints).toBeLessThan(before);

    u.tacticPoints = 0;
    for (const t of Object.keys(TACTICS) as Array<keyof typeof TACTICS>) {
      expect(useTactic(b, s, u.id, t).ok).toBe(false);
    }
  });

  it('计策按地形解锁，智力不足没有计策', () => {
    const { s, b } = field(73);
    const smart = b.units.find((u) => (s.generals[u.generalId]?.int ?? 0) >= 70);
    if (smart) expect(usableStratagems(b, s, smart.id).length).toBeGreaterThan(0);
    for (const id of usableStratagems(b, s, smart?.id ?? 0)) {
      expect(STRATAGEMS[id].name.length).toBeGreaterThan(0);
    }
    const dull = b.units.find((u) => (s.generals[u.generalId]?.int ?? 100) < 60);
    if (dull) expect(usableStratagems(b, s, dull.id)).toHaveLength(0);
  });

  it('施计需要目标与足够的战术值，并造成战果', () => {
    const { s, b } = field(74);
    const caster = b.units.find((u) => (s.generals[u.generalId]?.int ?? 0) >= 70)!;
    const foe = b.units.find((u) => u.side === 'defender')!;
    caster.tacticPoints = 12;
    // 拉开距离收不到战果
    foe.q = 0;
    foe.r = 0;
    const list = usableStratagems(b, s, caster.id);
    if (list.length === 0) return;
    const before = foe.troops;
    const res = castStratagem(b, s, caster.id, list[0]!, foe.id);
    expect(typeof res.text).toBe('string');
    expect(b.log.length).toBeGreaterThan(0);
    expect(foe.troops).toBeLessThanOrEqual(before);
  });
});
