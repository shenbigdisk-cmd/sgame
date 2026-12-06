import { describe, expect, it } from 'vitest';
import { createInitialState, loadStaticContent } from '@content/load';
import { cityGenerals, cityOrderCap, factionCities, sumTroops } from '@core/selectors';
import type { CityId, FactionId } from '@core/types';

describe('content & selectors', () => {
  it('loads static content and builds 190-dongzhuo state', () => {
    const content = loadStaticContent();
    expect(content.cities).toHaveLength(20);
    expect(content.roads.length).toBeGreaterThanOrEqual(20);
    expect(content.generals).toHaveLength(24);

    const state = createInitialState('190-dongzhuo', 42);
    expect(state.date).toEqual({ year: 190, month: 1 });
    expect(state.turnPhase).toBe('orders');
    expect(state.cities).toHaveLength(20);
    expect(state.generals).toHaveLength(24);
    expect(state.factions).toHaveLength(6);
  });

  it('derives city generals, troop sums, and order caps accurately', () => {
    const state = createInitialState('190-dongzhuo', 42);
    const xuchang = state.cities[2]!;
    expect(sumTroops(xuchang.troops)).toBe(8500);
    expect(cityOrderCap(xuchang)).toBe(2); // defense 72 -> 1 + floor(72/50) = 2

    const xuchangGenerals = cityGenerals(state, 2 as CityId);
    expect(xuchangGenerals.map((g) => g.key)).toEqual(['caocao', 'xiahoudun', 'xunyu']);

    const caoCities = factionCities(state, 0 as FactionId);
    expect(caoCities.map((c) => c.key)).toEqual(['xuchang', 'puyang']);
  });
});
