import { z } from 'zod';
import type {
  City,
  CityId,
  Faction,
  FactionId,
  GameState,
  General,
  GeneralId,
} from '@core/types';
import { initWorldGraph } from '@core/graph';
import {
  CityDefSchema,
  GeneralDefSchema,
  RoadDefSchema,
  ScenarioDefSchema,
  type CityDef,
  type GeneralDef,
  type RoadDef,
  type ScenarioDef,
} from './schemas';
import citiesRaw from '../../content/base/cities.json';
import roadsRaw from '../../content/base/roads.json';
import generalsRaw from '../../content/base/generals.json';
import scenario190Raw from '../../content/scenarios/190-dongzhuo.json';

export interface StaticContent {
  cities: CityDef[];
  roads: RoadDef[];
  generals: GeneralDef[];
  scenarios: Record<string, ScenarioDef>;
}

let cachedContent: StaticContent | null = null;

export function loadStaticContent(): StaticContent {
  if (cachedContent) return cachedContent;
  const cities = z.array(CityDefSchema).parse(citiesRaw);
  const roads = z.array(RoadDefSchema).parse(roadsRaw);
  const generals = z.array(GeneralDefSchema).parse(generalsRaw);
  const scenario190 = ScenarioDefSchema.parse(scenario190Raw);
  initWorldGraph(cities.length, roads);
  cachedContent = {
    cities,
    roads,
    generals,
    scenarios: {
      [scenario190.id]: scenario190,
    },
  };
  return cachedContent;
}

export function createInitialState(scenarioId: string, seed = 19001): GameState {
  const content = loadStaticContent();
  const scenario = content.scenarios[scenarioId];
  if (!scenario) {
    throw new Error(`Unknown scenario: ${scenarioId}`);
  }

  const cityByKey = new Map(content.cities.map((c) => [c.key, c]));
  const generalByKey = new Map(content.generals.map((g) => [g.key, g]));
  const factionByKey = new Map(scenario.factions.map((f) => [f.key, f]));

  const factions: Faction[] = scenario.factions.map((f) => {
    const rulerDef = generalByKey.get(f.rulerKey);
    const capDef = cityByKey.get(f.capitalKey);
    if (!rulerDef || !capDef) {
      throw new Error(`Invalid faction definition: ${f.key}`);
    }
    return {
      id: f.id as FactionId,
      key: f.key,
      rulerId: rulerDef.id as GeneralId,
      capitalId: capDef.id as CityId,
      color: f.color,
      relations: {},
      personality: { ...f.personality },
      taxRate: 1,
      alive: true,
      isPlayer: f.isPlayer ?? false,
    };
  });

  const scenarioCityMap = new Map(scenario.cities.map((c) => [c.cityKey, c]));
  const cities: City[] = content.cities.map((def) => {
    const init = scenarioCityMap.get(def.key);
    const ownerFaction = init?.ownerKey ? factionByKey.get(init.ownerKey) : undefined;
    const troops: City['troops'] = {};
    if (init?.troops) {
      if (init.troops.spear !== undefined) troops.spear = init.troops.spear;
      if (init.troops.cav !== undefined) troops.cav = init.troops.cav;
      if (init.troops.xbow !== undefined) troops.xbow = init.troops.xbow;
    } else {
      troops.spear = 2000;
    }
    return {
      id: def.id as CityId,
      key: def.key,
      ...(ownerFaction ? { ownerId: ownerFaction.id as FactionId } : {}),
      pop: def.base.pop,
      agriculture: def.base.agriculture,
      commerce: def.base.commerce,
      order: init?.order ?? 70,
      defense: def.base.defense,
      loyalty: init?.loyalty ?? 70,
      gold: init?.gold ?? 3000,
      food: init?.food ?? 10000,
      troops,
      training: 60,
      morale: 70,
      weapons: { horse: 0, xbow: 0, siege: 0 },
      facilities: [],
      policy: 'balanced',
      ordersUsedThisTurn: 0,
      intel: {},
    };
  });

  const scenarioGenMap = new Map(scenario.generals.map((g) => [g.generalKey, g]));
  const generals: General[] = content.generals.map((def) => {
    const init = scenarioGenMap.get(def.key);
    const cityDef = init ? cityByKey.get(init.cityKey) : content.cities[0];
    const factionDef = init?.factionKey ? factionByKey.get(init.factionKey) : undefined;
    return {
      id: def.id as GeneralId,
      key: def.key,
      stats: { ...def.stats },
      loyalty: init?.loyalty ?? 70,
      ambition: def.ambition,
      duty: def.duty,
      affinity: def.affinity,
      birthYear: def.birth,
      ...(def.death !== undefined ? { deathYear: def.death } : {}),
      status: factionDef ? 'employed' : 'free',
      ...(factionDef ? { factionId: factionDef.id as FactionId } : {}),
      location: { kind: 'city', cityId: (cityDef?.id ?? 0) as CityId },
      traits: [...def.traits],
      skills: [...def.skills],
      items: [],
      relations: [],
    };
  });

  return {
    schema: 3,
    seed,
    rngState: seed,
    date: { year: scenario.year, month: scenario.month },
    scenarioId: scenario.id,
    turnPhase: 'orders',
    cities,
    generals,
    factions,
    armies: [],
    pendingBattles: [],
    flags: {},
    log: [],
    turnSerial: 0,
  };
}
