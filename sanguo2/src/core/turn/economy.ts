import {
  autumnFoodHarvest,
  clamp,
  monthlyGoldIncome,
  monthlyTroopUpkeep,
} from '../balance';
import type { GameEvent } from '../events';
import { sumTroops } from '../selectors';
import type { City, GameState, TroopType } from '../types';

function reduceTroopsProportionally(city: City, ratioToLose: number): void {
  const types: TroopType[] = ['spear', 'cav', 'xbow', 'archer', 'siege', 'navy'];
  for (const t of types) {
    const count = city.troops[t];
    if (count && count > 0) {
      city.troops[t] = Math.max(0, Math.floor(count * (1 - ratioToLose)));
    }
  }
}

export function runEconomyPhase(s: GameState, ev: GameEvent[]): void {
  const isHarvestMonth = s.date.month === 9;

  for (const city of s.cities) {
    const owner = city.ownerId !== undefined ? s.factions[city.ownerId] : undefined;
    const taxRate = owner?.taxRate ?? 1;
    const totalTroops = sumTroops(city.troops);

    const goldIn = monthlyGoldIncome(city.commerce, city.pop, city.order, taxRate);
    const foodIn = isHarvestMonth ? autumnFoodHarvest(city.agriculture, city.pop, city.order, 1) : 0;
    const upkeep = monthlyTroopUpkeep(totalTroops);

    const prevGold = city.gold;
    const prevFood = city.food;

    city.gold = Math.max(0, city.gold + goldIn - upkeep.gold);
    let starved = false;

    const netFood = city.food + foodIn - upkeep.food;
    if (netFood < 0) {
      starved = true;
      city.food = 0;
      reduceTroopsProportionally(city, 0.15);
      city.morale = clamp(city.morale - 10, 0, 100);
      city.loyalty = clamp(city.loyalty - 6, 0, 100);
    } else {
      city.food = netFood;
    }

    // Population growth
    const faminePenalty = starved ? 0.01 : 0;
    const growth = clamp(
      ((city.order - 50) / 50) * 0.003 + ((city.loyalty - 50) / 50) * 0.002 - faminePenalty,
      -0.02,
      0.01,
    );
    city.pop = Math.max(1000, Math.round(city.pop * (1 + growth)));

    ev.push({
      type: 'economyTick',
      cityId: city.id,
      goldDelta: city.gold - prevGold,
      foodDelta: city.food - prevFood,
      starved,
    });
  }
}
