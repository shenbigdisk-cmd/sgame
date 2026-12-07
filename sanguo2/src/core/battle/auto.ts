import { hexDist, hexNeighbors } from '../hex';
import type { GameEvent } from '../events';
import { nextRandom } from '../rng';
import { cityGenerals, generalWar } from '../selectors';
import { clamp } from '../rules';
import type { CityId, FactionId, FieldBattle, GameState, General, GeneralId } from '../types';
import {
  applyBattleOutcome,
  attackUnit,
  canMoveTo,
  evaluateOutcome,
  moveUnit,
  terrainAt,
} from './field';

/**
 * 全自动作战：用于 AI 对 AI，以及玩家的“自动作战”。
 * 与手动战斗规则相同，只是双方都由启发式决策，保证公平。
 */
export function autoResolveFieldBattle(s: GameState, b: FieldBattle, ev: GameEvent[]): void {
  let guard = 0;
  while (!b.outcome && guard < 400) {
    guard += 1;
    for (const side of ['attacker', 'defender'] as const) {
      for (const u of b.units.filter((x) => x.side === side && x.troops > 0 && x.stunned <= 0)) {
        const enemies = b.units.filter((x) => x.side !== u.side && x.troops > 0);
        if (enemies.length === 0) break;
        const nearest = enemies.slice().sort((a, c) => hexDist(u, a) - hexDist(u, c))[0]!;
        const g = s.generals[u.generalId];
        if (
          g &&
          g.int >= 70 &&
          u.tacticPoints >= 6 &&
          hexDist(u, nearest) <= 4 &&
          nextRandom(s) < 0.3
        ) {
          // 智力高者用计
          const dmg = Math.round(
            g.int * (terrainAt(b, nearest.q, nearest.r) === 'water' ? 2.2 : 1.1),
          );
          nearest.troops = Math.max(0, nearest.troops - dmg);
          u.tacticPoints -= 3;
          u.acted = true;
          b.log.unshift(`${g.key} 施展计策，敌军 -${dmg} 兵`);
          evaluateOutcome(b);
          continue;
        }
        if (hexDist(u, nearest) > 1 && !u.moved) {
          const step = hexNeighbors(u)
            .filter((h) => canMoveTo(b, u, h, s))
            .sort((a, c) => hexDist(a, nearest) - hexDist(c, nearest))[0];
          if (step) moveUnit(b, u.id, step, s);
        }
        if (hexDist(u, nearest) <= 1 && !u.acted) attackUnit(b, s, u.id, nearest.id);
      }
    }
    for (const u of b.units) {
      u.moved = false;
      u.acted = false;
      if (u.stunned > 0) u.stunned -= 1;
    }
    b.attackerRice = Math.max(
      0,
      b.attackerRice -
        Math.round(
          (b.units.filter((u) => u.side === 'attacker').reduce((a, u) => a + u.troops, 0) / 1000) *
            4,
        ),
    );
    if (b.attackerRice <= 0) {
      for (const u of b.units.filter((x) => x.side === 'attacker'))
        u.troops = Math.max(0, u.troops - 15);
    }
    b.day += 1;
    evaluateOutcome(b);
  }
  applyBattleOutcome(s, b, ev);
}

/**
 * 无战场地图的快速结算（AI 攻城用）：
 * 用“总战力对比 + 名将加成 + 城防”逐轮消耗，结果贴近自动作战的平均值。
 */
export function quickResolve(
  s: GameState,
  cityId: CityId,
  attackerFactionId: FactionId,
  attackerGeneralIds: GeneralId[],
  ev: GameEvent[],
  fromCityId: CityId,
): void {
  const city = s.cities[cityId]!;
  const atkGens = attackerGeneralIds
    .map((id) => s.generals[id])
    .filter((g): g is General => Boolean(g));
  const defGens =
    city.ownerId !== undefined
      ? cityGenerals(s, cityId).filter((g) => g.factionId === city.ownerId)
      : [];
  const atkStart = atkGens.reduce((a, g) => a + g.troops, 0);
  const defStart =
    defGens.reduce((a, g) => a + g.troops, 0) + (defGens.length === 0 ? 400 + city.order * 4 : 0);

  // 守方已是孤城时士气崩溃（原版「兵临城下」的效果）[推定]
  const lastStand =
    city.ownerId !== undefined && s.cities.filter((c) => c.ownerId === city.ownerId).length <= 1;
  const atkPower = atkGens.reduce(
    (a, g) => a + g.troops * (0.7 + Math.max(generalWar(g), g.int) / 150),
    0,
  );
  const defPower =
    defGens.reduce(
      (a, g) =>
        a + g.troops * (0.7 + Math.max(generalWar(g), g.int) / 150) * (1 + city.order / 200),
      0,
    ) *
      (lastStand ? 0.78 : 1) +
    (defGens.length === 0 ? defStart * 0.8 : 0);

  // 优势判定：比「略占上风」更保守——守方有城防，攻方需明显优势才能破城，
  // 否则长期模拟里两强会无休止地互推边界（拉锯）[推定]
  const total = atkPower + defPower + 1;
  const edge = atkPower / total - 0.5;
  const attackerWon = edge > 0.04 + nextRandom(s) * 0.07 - edge * 0.5;
  const intensity = clamp(0.35 + nextRandom(s) * 0.3, 0.2, 0.8);

  const atkLoss = Math.round(atkStart * intensity * (attackerWon ? 0.6 : 1.1));
  const defLoss = Math.round(defStart * intensity * (attackerWon ? 1.1 : 0.5));

  // 逐将扣兵
  let remaining = atkLoss;
  for (const g of atkGens) {
    const take = Math.min(g.troops, Math.round(remaining / Math.max(1, atkGens.length)));
    g.troops -= take;
    remaining -= take;
    if (g.troops <= 0) g.troops = 0;
  }
  remaining = defLoss;
  for (const g of defGens) {
    const take = Math.min(g.troops, Math.round(remaining / Math.max(1, defGens.length)));
    g.troops -= take;
    remaining -= take;
  }

  const oldOwner = city.ownerId;
  if (attackerWon) {
    city.ownerId = attackerFactionId;
    city.order = clamp(city.order - 8, 0, 100);
    // 击败武将额外经验：败方「智/武」较高者 × 1% [V]
    const defeatedBonus = defGens.reduce((a, g) => a + Math.round(Math.max(g.int, g.war) / 100), 0);
    for (const g of atkGens) {
      g.location = { kind: 'city', cityId: city.id };
      g.usedThisMonth = true;
      g.exp += Math.floor(defLoss / 100) + defeatedBonus;
    }
    for (const g of defGens) {
      g.exp += Math.floor(atkLoss / 100);
      if (g.troops <= 0 && nextRandom(s) < 0.5) {
        g.status = 'captured';
        delete g.factionId;
        g.location = { kind: 'city', cityId: city.id };
      } else {
        const fallback =
          oldOwner !== undefined
            ? s.cities.find((c) => c.ownerId === oldOwner && c.id !== city.id)
            : undefined;
        if (fallback) g.location = { kind: 'city', cityId: fallback.id };
        else {
          g.status = 'free';
          delete g.factionId;
        }
        g.usedThisMonth = true;
      }
    }
    if (oldOwner !== undefined && !s.cities.some((c) => c.ownerId === oldOwner)) {
      s.factions[oldOwner]!.alive = false;
      ev.push({ type: 'factionEliminated', factionId: oldOwner });
    }
    ev.push({
      type: 'battleResolved',
      cityId: city.id,
      attackerFactionId,
      ...(oldOwner !== undefined ? { defenderFactionId: oldOwner } : {}),
      attackerWon: true,
      attackerLosses: atkLoss,
      defenderLosses: defLoss,
      capturedGenerals: 0,
    });
    ev.push({ type: 'cityCaptured', cityId: city.id, factionId: attackerFactionId });
  } else {
    const heldBonus = atkGens.reduce((a, g) => a + Math.round(Math.max(g.int, g.war) / 100), 0);
    for (const g of atkGens) {
      g.exp += Math.floor(defLoss / 100);
      g.location = { kind: 'city', cityId: fromCityId };
      g.usedThisMonth = true;
    }
    for (const g of defGens) g.exp += Math.floor(atkLoss / 100) + heldBonus;
    // 攻方虽退，守方也伤元气：城防/统治度下降，长期围攻才能破城 [推定]
    city.order = clamp(city.order - (4 + Math.floor(nextRandom(s) * 4)), 0, 100);
    ev.push({
      type: 'battleResolved',
      cityId: city.id,
      attackerFactionId,
      ...(oldOwner !== undefined ? { defenderFactionId: oldOwner } : {}),
      attackerWon: false,
      attackerLosses: atkLoss,
      defenderLosses: defLoss,
      capturedGenerals: 0,
    });
  }
}
