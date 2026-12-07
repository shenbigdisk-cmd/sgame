import { RULES, clamp } from '../rules';
import type { GameEvent } from '../events';
import { factionCities } from '../selectors';
import type { GameState } from '../types';
import { nextRandom } from '../rng';
import { getAdjacency } from '../graph';

/**
 * 忠诚度每月轻微漂移，并处理叛变 [V]
 * 忠于 < 50 且无君主在侧时可能倒戈；君主本人不会叛变。
 */
export function runLoyaltyPhase(s: GameState, ev: GameEvent[]): void {
  for (const g of s.generals) {
    if (g.status !== 'active' || g.factionId === undefined) continue;
    const faction = s.factions[g.factionId];
    if (!faction || !faction.alive) continue;
    if (faction.rulerId === g.id) {
      g.loyalty = 100;
      continue;
    }
    const ruler = s.generals[faction.rulerId];
    const city = s.cities[g.location.cityId];
    const withRuler = ruler ? ruler.location.cityId === g.location.cityId : false;

    // 君主德望影响忠诚漂移
    const drift = ruler ? (ruler.virtue - 60) / 900 : -0.002;
    if (g.loyalty < RULES.loyaltyRewardThreshold) {
      g.loyalty = clamp(g.loyalty + drift + (withRuler ? 0.004 : 0), 0, 100);
    }

    if (g.loyalty < RULES.defectionLoyalty && !withRuler) {
      const pDefect = clamp((RULES.defectionLoyalty - g.loyalty) / 120, 0, 0.3);
      if (nextRandom(s) < pDefect) {
        // 投奔邻近的别家城池；若无，则在本势力内部调往别城（避祸）
        const neighbours = (getAdjacency()[g.location.cityId] ?? [])
          .map((e) => s.cities[e.to])
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        const enemyCity = neighbours
          .filter(
            (c) =>
              c.ownerId !== undefined && c.ownerId !== faction.id && s.factions[c.ownerId]?.alive,
          )
          .sort((a, b) => b.order - a.order)[0];
        if (enemyCity?.ownerId !== undefined) {
          const toFaction = enemyCity.ownerId;
          g.factionId = toFaction;
          g.location = { kind: 'city', cityId: enemyCity.id };
          g.loyalty = 45;
          g.usedThisMonth = true;
          ev.push({
            type: 'defect',
            generalId: g.id,
            fromFactionId: faction.id,
            toFactionId: toFaction,
          });
          continue;
        }
        const fallback = factionCities(s, faction.id)
          .filter((c) => c.id !== city?.id)
          .sort((a, b) => b.order - a.order)[0];
        if (fallback) {
          g.location = { kind: 'city', cityId: fallback.id };
          g.usedThisMonth = true;
        }
      }
    }
  }
}

/**
 * 收成对民心/忠诚的影响 [推定]：原版里治下安定会慢慢收服人心。
 * 4 月收金、10 月收米之后，统治度高（≥70）且君主德行好的城，武将忠诚缓慢上升。
 */
export function runHarvestGoodwill(s: GameState): void {
  const month = s.date.month;
  if (month !== RULES.goldHarvestMonth && month !== RULES.riceHarvestMonth) return;
  for (const g of s.generals) {
    if (g.status !== 'active' || g.factionId === undefined) continue;
    const faction = s.factions[g.factionId];
    const city = s.cities[g.location.cityId];
    if (!faction || !city || city.ownerId !== g.factionId) continue;
    const ruler = s.generals[faction.rulerId];
    if (city.order < 70 || (ruler?.virtue ?? 0) < 60) continue;
    g.loyalty = clamp(g.loyalty + 1, 0, 100);
  }
}

/**
 * 负伤自然恢复 [推定]：战伤不会好，久伤不愈会让玩家长期被医院卡住；
 * 每月按体力恢复，达到八成体力即视为康复。
 */
export function runWoundRecovery(s: GameState): void {
  for (const g of s.generals) {
    if (!g.wounded || g.status !== 'active') continue;
    g.hp = Math.min(100, g.hp + 4);
    if (g.hp >= 80) g.wounded = false;
  }
}
