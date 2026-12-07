import { RULES } from '../rules';
import type { GameEvent } from '../events';
import { areConnected } from '../graph';
import { nextRandom } from '../rng';
import { factionCities, cityGenerals } from '../selectors';
import type { GameState, GeneralId } from '../types';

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
      const hasRoom = (c: (typeof s.cities)[number]): boolean =>
        c.id !== city.id && cityGenerals(s, c.id).length < RULES.maxGeneralsPerCity;
      // 先找相邻城池，其次全图任意有空位者（保证不会超编）
      const alt =
        s.cities.find((c) => hasRoom(c) && areConnected(city.id, c.id)) ?? s.cities.find(hasRoom);
      if (alt) placed = alt;
    }
    g.location = { kind: 'city', cityId: placed.id };
    ev.push({ type: 'appeared', generalId: g.id, cityId: placed.id });
  }
}

/** 每名武将的寿命由 id 与 key 决定，同一局内稳定 */
export function lifespanOf(g: { id: number; key: string }): number {
  let h = g.id * 2654435761;
  for (let i = 0; i < g.key.length; i++) h = (h ^ g.key.charCodeAt(i)) * 16777619;
  const span = RULES.lifespanMax - RULES.lifespanMin;
  return RULES.lifespanMin + (Math.abs(h) % (span + 1));
}

/**
 * 每年年初：年迈武将寿终 [D]。
 * 若无此机制，长局里 189 年登场的武将能活到 260 年以后，君主永远不换人。
 */
export function runDeaths(s: GameState, ev: GameEvent[]): void {
  for (const g of s.generals) {
    if (g.status !== 'active') continue;
    const born = (g.appearYear ?? s.date.year) - RULES.appearAge;
    if (s.date.year - born < lifespanOf(g)) continue;
    g.status = 'dead';
    g.troops = 0;
    const fid = g.factionId;
    let heirId: GeneralId | undefined;
    if (fid !== undefined) {
      const faction = s.factions[fid];
      if (faction && faction.rulerId === g.id) {
        // 继位者必须在同一年也还活着，否则会把帅印交给马上病逝的人
        const heir = s.generals
          .filter(
            (x) =>
              x.status === 'active' &&
              x.factionId === fid &&
              x.id !== g.id &&
              s.date.year - ((x.appearYear ?? s.date.year) - RULES.appearAge) < lifespanOf(x),
          )
          .sort((a, b) => b.virtue - a.virtue || b.int - a.int)[0];
        // 实在没有「还能活」的人，就交给任一在职武将，避免帅印跟着死人
        const picked =
          heir ??
          s.generals
            .filter((x) => x.status === 'active' && x.factionId === fid && x.id !== g.id)
            .sort((a, b) => b.virtue - a.virtue)[0];
        if (picked) {
          faction.rulerId = picked.id;
          picked.loyalty = 100;
          heirId = picked.id;
        } else if (factionCities(s, fid).length === 0) {
          faction.alive = false;
        }
      }
    }
    ev.push({
      type: 'died',
      generalId: g.id,
      ...(fid !== undefined ? { factionId: fid } : {}),
      ...(heirId !== undefined ? { heirId } : {}),
    });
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

/**
 * 每城最多 10 名武将 [V]。
 * 战斗结束后残兵败将可能一拥而入，导致单城 15+ 将、其余城池无人，
 * 因此每次月结都做一次溢出迁移：把超编武将调往本势力有空位的城池。
 */
export function enforceCityCapacity(s: GameState): void {
  for (const faction of s.factions) {
    if (!faction.alive) continue;
    const owned = factionCities(s, faction.id);
    for (const city of owned) {
      let room = RULES.maxGeneralsPerCity - cityGenerals(s, city.id).length;
      if (room >= 0) continue;
      const surplus = cityGenerals(s, city.id)
        .filter((g) => g.factionId === faction.id && g.id !== faction.rulerId)
        .sort((a, b) => a.troops - b.troops);
      for (const g of surplus) {
        if (room >= 0) break;
        const dest = owned
          .filter(
            (c) => c.id !== city.id && cityGenerals(s, c.id).length < RULES.maxGeneralsPerCity,
          )
          .sort((a, b) => cityGenerals(s, a.id).length - cityGenerals(s, b.id).length)[0];
        if (dest) {
          g.location = { kind: 'city', cityId: dest.id };
        } else {
          // 无处安置：武将转为在野（原版一城最多 10 将）
          g.status = 'free';
          delete g.factionId;
          g.loyalty = 50;
        }
        room += 1;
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
