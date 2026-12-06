import { RULES, clamp } from '../rules';
import type { GameEvent } from '../events';
import { factionCities } from '../selectors';
import type { GameState } from '../types';
import { nextRandom } from '../rng';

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
      const pDefect = clamp((RULES.defectionLoyalty - g.loyalty) / 200, 0, 0.25);
      if (nextRandom(s) < pDefect) {
        const nearest = factionCities(s, faction.id)
          .filter((c) => c.id !== city?.id)
          .sort((a, b) => b.order - a.order)[0];
        const toFaction = nearest?.ownerId ?? faction.id;
        if (!city || toFaction === faction.id) {
          if (nearest) {
            g.location = { kind: 'city', cityId: nearest.id };
            g.usedThisMonth = true;
          }
          continue;
        }
        g.factionId = toFaction;
        g.loyalty = 45;
        g.usedThisMonth = true;
        ev.push({ type: 'defect', generalId: g.id, fromFactionId: faction.id, toFactionId: toFaction });
      }
    }
  }
}
