export const B = {
  goldPerCommerceKPop: 0.25,
  foodPerAgriKPop: 1.5,
  upkeepGoldPerTroop: 0.05,
  upkeepFoodPerTroop: 0.05,
  recruitGoldPerTroop: 0.2,
  maxConscriptPopFrac: 0.08,
  developBaseGold: 40,
  trainFoodPerTroop: 0.02,
  searchGoldCost: 30,
} as const;

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

export const orderFactor = (order: number): number => 0.5 + clamp(order, 0, 100) / 200;

export function monthlyGoldIncome(
  commerce: number,
  pop: number,
  order: number,
  taxRate: number,
): number {
  return Math.round(
    commerce * (pop / 1000) * B.goldPerCommerceKPop * orderFactor(order) * taxRate,
  );
}

export function autumnFoodHarvest(
  agriculture: number,
  pop: number,
  order: number,
  weatherMul = 1,
): number {
  return Math.round(
    agriculture * (pop / 1000) * B.foodPerAgriKPop * weatherMul * orderFactor(order),
  );
}

export function monthlyTroopUpkeep(totalTroops: number): { gold: number; food: number } {
  return {
    gold: Math.round(totalTroops * B.upkeepGoldPerTroop),
    food: Math.round(totalTroops * B.upkeepFoodPerTroop),
  };
}
