import { RULES } from '../rules';
import type { GameEvent } from '../events';
import { areConnected } from '../graph';
import { nextRandom } from '../rng';
import { factionCities, cityGenerals } from '../selectors';
import type { GameState } from '../types';

/** 年初：本年登场的武将以“在野”身份出现在指定城池 [V] */
export function runAppearances(s: GameState, ev: GameEvent[]): void {
  for (const g of s.generals) {
    if (g.status !== 'free') continue;
    const appear = g.appearYear ?? 0;
    if (appear !== s.date.year) continue;
    if (s.flags[`appeared:${g.key}`]) continue;
    s.flags[`appeared:${g.key}`] = true;
    const city = s.cities.find((c) => c.key === g.appearCityKey);
    if (!city) continue;
    let placed = city;
    if (cityGenerals(s, city.id).length >= RULES.maxGeneralsPerCity) {
      const alt = s.cities.find(
        (c) => c.id !== city.id && cityGenerals(s, c.id).length < RULES.maxGeneralsPerCity && areConnected(city.id, c.id),
      );
      if (alt) placed = alt;
    }
    g.location = { kind: 'city', cityId: placed.id };
    ev.push({ type: 'appeared', generalId: g.id, cityId: placed.id });
  }
}

/**
 * AI 处置俘虏：德行高者多招降，招不到就释放；否则可能处斩。
 * 若不处置，长期对局会把武将永久锁在「captured」状态，双方都无将可用。
 */
export function runAiCaptives(s: GameState): void {
  const MAX_CAPTIVES = 3;
  for (const faction of s.factions) {
    if (!faction.alive || faction.isPlayer) continue;
    const ruler = s.generals[faction.rulerId];
    for (const city of factionCities(s, faction.id)) {
      const captives = s.generals.filter(
        (g) => g.status === 'captured' && g.location.cityId === city.id,
      );
      let kept = 0;
      for (const g of captives) {
        const room = cityGenerals(s, city.id).length < RULES.maxGeneralsPerCity;
        const charm = ruler ? ruler.virtue / 100 : 0.6;
        if (room && nextRandom(s) < 0.35 + charm * 0.3) {
          g.status = 'active';
          g.factionId = faction.id;
          g.loyalty = 58;
          g.usedThisMonth = true;
          continue;
        }
        if (kept < MAX_CAPTIVES && nextRandom(s) < 0.5) {
          kept += 1;
          continue;
        }
        g.status = 'free';
        delete g.factionId;
        g.usedThisMonth = true;
      }
    }
  }
}

/** 君主收纳同城在野武将（德望高时更容易）[D] */
export function runFactionAbsorb(s: GameState): void {
  for (const faction of s.factions) {
    if (!faction.alive || faction.isPlayer) continue;
    const ruler = s.generals[faction.rulerId];
    if (!ruler || ruler.status !== 'active') continue;
    for (const city of factionCities(s, faction.id)) {
      const rulerHere = ruler.location.cityId === city.id;
      for (const g of s.generals) {
        if (g.status !== 'free' || g.location.cityId !== city.id) continue;
        if (cityGenerals(s, city.id).length >= RULES.maxGeneralsPerCity) continue;
        const chance = (rulerHere ? 0.14 : 0.05) + ruler.virtue / 900;
        if (nextRandom(s) < chance) {
          g.status = 'active';
          g.factionId = faction.id;
          g.loyalty = 62;
          g.usedThisMonth = true;
        }
      }
    }
  }
}
