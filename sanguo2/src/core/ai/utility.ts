import { estimateBattleOdds } from '../battle/quick';
import { dispatch, forecastCommand, registry, type Command, type Handler } from '../commands';
import type { GameEvent } from '../events';
import { getAdjacency } from '../graph';
import { cityGenerals, cityOrderCap, factionCities, sumTroops } from '../selectors';
import type { City, Faction, GameState, General } from '../types';

export interface Candidate {
  cmd: Command;
  score: number;
  why: string[];
}

function bestIdleGeneral(
  gens: General[],
  stat: keyof General['stats'],
): General | undefined {
  return gens
    .filter((g) => g.status === 'employed' && !g.task)
    .slice()
    .sort((a, b) => b.stats[stat] - a.stats[stat])[0];
}

function isBorderCity(s: GameState, city: City, factionId: Faction['id']): boolean {
  const adj = getAdjacency()[city.id] ?? [];
  return adj.some((e) => {
    const neighbor = s.cities[e.to];
    return neighbor && neighbor.ownerId !== factionId;
  });
}

export function scoreCandidates(s: GameState, faction: Faction): Candidate[] {
  const p = faction.personality;
  const out: Candidate[] = [];
  const adj = getAdjacency();

  for (const city of factionCities(s, faction.id)) {
    if (city.ordersUsedThisTurn >= cityOrderCap(city)) continue;
    const gens = cityGenerals(s, city.id).filter((g) => g.status === 'employed' && !g.task);
    if (gens.length === 0) continue;

    const myTroops = sumTroops(city.troops);
    const border = isBorderCity(s, city, faction.id);

    // 1. Conscript if low troops or threatened
    if (myTroops < 5000 && city.gold >= 300) {
      const g = bestIdleGeneral(gens, 'lea');
      if (g) {
        const amount = Math.min(1000, Math.floor(city.pop * 0.05), Math.floor(city.gold / 0.25));
        if (amount >= 200) {
          const cmd: Command = {
            type: 'conscript',
            cityId: city.id,
            generalId: g.id,
            amount,
            troopType: 'spear',
          };
          if (registry.conscript.validate(s, cmd).ok) {
            out.push({
              cmd,
              score: (border ? 45 : 25) * (1 + p.caution * 0.5),
              why: [border ? 'Border garrison low' : 'Build reserve troops'],
            });
          }
        }
      }
    }

    // 2. Train if troops > 0 and training < 85
    if (myTroops >= 1000 && city.training < 85 && city.food >= 200) {
      const g = bestIdleGeneral(gens, 'lea');
      if (g) {
        const cmd: Command = { type: 'train', cityId: city.id, generalId: g.id };
        if (registry.train.validate(s, cmd).ok) {
          out.push({
            cmd,
            score: 22 * (1 + p.aggression * 0.3),
            why: [`Training ${city.training}/100`],
          });
        }
      }
    }

    // 3. Develop economy / defense
    const polGen = bestIdleGeneral(gens, 'pol');
    if (polGen && city.gold >= 80) {
      const kind =
        city.food < 12000 || city.agriculture < city.commerce
          ? 'agri'
          : border && city.defense < 75
            ? 'defense'
            : 'commerce';
      const cmd: Command = { type: 'develop', cityId: city.id, generalId: polGen.id, kind };
      if (registry.develop.validate(s, cmd).ok) {
        out.push({
          cmd,
          score: 28 * (1.2 - p.aggression * 0.4),
          why: [`Grow ${kind} in ${city.key}`],
        });
      }
    }

    // 4. Search for free officers in city
    const freeHere = s.generals.some(
      (g) => g.status === 'free' && g.location.kind === 'city' && g.location.cityId === city.id,
    );
    if (freeHere && city.gold >= 50) {
      const intGen = bestIdleGeneral(gens, 'cha');
      if (intGen) {
        const cmd: Command = { type: 'search', cityId: city.id, generalId: intGen.id };
        if (registry.search.validate(s, cmd).ok) {
          out.push({
            cmd,
            score: 48 * (0.7 + p.greed * 0.5),
            why: [`Unaffiliated officer rumored in ${city.key}`],
          });
        }
      }
    }

    // 5. March / Attack weaker neighbor (must keep >= 1 general in city)
    if (gens.length >= 2 && myTroops >= 4500 && city.food >= 3000) {
      const cmdGen = bestIdleGeneral(gens, 'lea');
      if (cmdGen) {
        for (const edge of adj[city.id] ?? []) {
          const target = s.cities[edge.to];
          if (!target || target.ownerId === faction.id) continue;
          const sendSpear = Math.floor((city.troops.spear ?? 0) * 0.65);
          const sendCav = Math.floor((city.troops.cav ?? 0) * 0.65);
          const sendXbow = Math.floor((city.troops.xbow ?? 0) * 0.65);
          const marchTroops = { spear: sendSpear, cav: sendCav, xbow: sendXbow };
          if (sumTroops(marchTroops) < 2500) continue;

          const odds = estimateBattleOdds(marchTroops, cmdGen, target);
          const threshold = 0.66 - 0.14 * p.aggression;
          if (odds >= threshold) {
            const cmd: Command = {
              type: 'march',
              fromId: city.id,
              toId: target.id,
              commanderId: cmdGen.id,
              troops: marchTroops,
              supplies: Math.min(Math.floor(city.food * 0.4), sumTroops(marchTroops) * 0.3),
            };
            if (registry.march.validate(s, cmd).ok) {
              out.push({
                cmd,
                score: 65 * odds * (0.6 + p.ambition * 0.6) * (1.2 - p.caution * 0.4),
                why: [`Attack ${target.key} (${Math.round(odds * 100)}% win)`],
              });
            }
          }
        }
      }
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

export function runAiOrdersPhase(s: GameState, ev: GameEvent[]): void {
  for (const faction of s.factions) {
    if (!faction.alive || faction.isPlayer) continue;
    const candidates = scoreCandidates(s, faction);
    for (const cand of candidates) {
      const h = registry[cand.cmd.type] as Handler<Command>;
      if (h.validate(s, cand.cmd).ok) {
        const res = dispatch(s, cand.cmd);
        if (res.result.ok) {
          ev.push(...res.events);
        }
      }
    }
  }
}

export function getAdvisorSuggestions(
  s: GameState,
  factionId: Faction['id'],
  limit = 3,
): Array<{ cmd: Command; score: number; why: string[]; summary: string }> {
  const faction = s.factions[factionId];
  if (!faction || !faction.alive) return [];
  return scoreCandidates(s, faction)
    .slice(0, limit)
    .map((c) => ({
      ...c,
      summary: forecastCommand(s, c.cmd).summary,
    }));
}
