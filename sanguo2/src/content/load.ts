import { z } from 'zod';
import type { City, CityId, Faction, FactionId, GameState, General, GeneralId } from '@core/types';
import { initWorldGraph } from '@core/graph';
import { troopCapacity } from '@core/rules';
import {
  CityDefSchema,
  GeneralDefSchema,
  ItemDefSchema,
  RoadDefSchema,
  ScenarioDefSchema,
  type CityDef,
  type GeneralDef,
  type ItemDef,
  type RoadDef,
  type ScenarioDef,
} from './schemas';
import citiesRaw from '../../content/base/cities.json';
import roadsRaw from '../../content/base/roads.json';
import generalsRaw from '../../content/base/generals.json';
import itemsRaw from '../../content/base/items.json';
import scenario189Raw from '../../content/scenarios/189-kingdoms.json';
import scenario208Raw from '../../content/scenarios/208-redcliffs.json';

export interface StaticContent {
  cities: CityDef[];
  roads: RoadDef[];
  generals: GeneralDef[];
  items: ItemDef[];
  scenarios: Record<string, ScenarioDef>;
}

let cachedContent: StaticContent | null = null;

export function loadStaticContent(): StaticContent {
  if (cachedContent) return cachedContent;
  const cities = z.array(CityDefSchema).parse(citiesRaw);
  const roads = z.array(RoadDefSchema).parse(roadsRaw);
  const generals = z.array(GeneralDefSchema).parse(generalsRaw);
  const items = z.array(ItemDefSchema).parse(itemsRaw);
  const scenarios = z
    .array(ScenarioDefSchema)
    .parse([scenario189Raw, scenario208Raw])
    .sort((a, b) => a.year - b.year);
  initWorldGraph(cities.length, roads);
  cachedContent = {
    cities,
    roads,
    generals,
    items,
    scenarios: Object.fromEntries(scenarios.map((sc) => [sc.id, sc])),
  };
  return cachedContent;
}

export const START_SCENARIO = '189-kingdoms';

/** 全部剧本，按年份排序（新游戏面板、存档兼容都用它） */
export function listScenarios(): ScenarioDef[] {
  return Object.values(loadStaticContent().scenarios).sort((a, b) => a.year - b.year);
}

export function itemById(content: StaticContent, id: number | undefined): ItemDef | undefined {
  return id === undefined ? undefined : content.items[id];
}

/** 初始装备：按武力给不同档次的武器与防具 [D] */
function startingEquipment(
  def: GeneralDef,
  content: StaticContent,
): { weaponId?: number; armorId?: number } {
  const weapons = content.items.filter((i) => i.kind === 'weapon');
  const armors = content.items.filter((i) => i.kind === 'armor');
  const tier = def.war >= 95 ? 3 : def.war >= 85 ? 2 : def.war >= 70 ? 1 : 0;
  const weaponKey =
    tier === 3 ? 'dajian' : tier === 2 ? 'changjian' : tier === 1 ? 'mao' : 'duanjian';
  const armorKey = tier === 3 ? 'jiazou' : tier >= 1 ? 'dou' : 'lunjin';
  const weapon = weapons.find((w) => w.key === weaponKey);
  const armor = armors.find((a) => a.key === armorKey);
  return {
    ...(weapon?.id !== undefined ? { weaponId: weapon.id } : {}),
    ...(armor?.id !== undefined ? { armorId: armor.id } : {}),
  };
}

/**
 * 初始出仕：君主所在城的同城武将出仕；其余武将为“在野”，
 * 需通过【搜索】在对应城池被探索发现 [V]（如赵云在幽州、诸葛亮在荆州）。
 */
export function createInitialState(
  scenarioId: string,
  seed = 18901,
  playerFactionId?: FactionId,
  difficulty = 1,
): GameState {
  const content = loadStaticContent();
  const scenario = content.scenarios[scenarioId];
  if (!scenario) throw new Error(`Unknown scenario: ${scenarioId}`);

  const cityByKey = new Map(content.cities.map((c) => [c.key, c]));
  const generalByKey = new Map(content.generals.map((g) => [g.key, g]));

  const factions: Faction[] = scenario.factions.map((f) => {
    const rulerDef = generalByKey.get(f.rulerKey);
    const capDef = cityByKey.get(f.capitalKey);
    if (!rulerDef || !capDef) throw new Error(`Invalid faction definition: ${f.key}`);
    return {
      id: f.id as FactionId,
      key: f.key,
      rulerId: rulerDef.id as GeneralId,
      capitalId: capDef.id as CityId,
      color: f.color,
      personality: { ...f.personality },
      isPlayer: playerFactionId !== undefined ? f.id === playerFactionId : (f.isPlayer ?? false),
      alive: true,
      commandBooksLeft: 3,
      alliances: {},
    };
  });

  const cityOwner = new Map<string, Faction>();
  for (const c of scenario.cities) {
    if (!c.ownerKey) continue;
    const f = factions.find((x) => x.key === c.ownerKey);
    if (f) cityOwner.set(c.cityKey, f);
  }

  const cities: City[] = content.cities.map((def) => {
    const owner = cityOwner.get(def.key);
    return {
      id: def.id as CityId,
      key: def.key,
      ...(owner ? { ownerId: owner.id as FactionId } : {}),
      order: def.base.order,
      gold: def.base.gold,
      rice: def.base.rice,
      land: def.base.land,
      industry: def.base.industry,
      pop: def.base.pop,
      treasure: def.base.treasure,
      floodCtrl: def.base.floodCtrl,
      terrain: def.terrain,
      facilities: { ...def.facilities },
      intel: {},
    };
  });

  const initialLoyalty = scenario.initialLoyalty ?? {};
  const factionByKey = new Map(scenario.factions.map((f) => [f.key, f]));
  const rulerFactionByKey = new Map(scenario.factions.map((f) => [f.rulerKey, f]));

  const generals: General[] = content.generals.map((def) => {
    const homeDef = cityByKey.get(def.appearCity) ?? content.cities[0]!;
    const rulerFaction = rulerFactionByKey.get(def.key);
    const isRuler = Boolean(rulerFaction);
    const eq = startingEquipment(def, content);
    // 史实归属覆盖：208 剧本里赵云/诸葛亮已经在刘备麾下，不能按出场城的归属算
    const overrideKey = scenario.generalFaction?.[def.key];
    const overrideFaction = overrideKey ? factionByKey.get(overrideKey) : undefined;
    const overrideActive =
      overrideFaction !== undefined &&
      def.appearYear <= scenario.year &&
      overrideFaction.key !== def.key;
    const owner: Faction | undefined = isRuler
      ? factions.find((f) => f.key === def.key)
      : overrideActive
        ? factions.find((f) => f.key === overrideFaction.key)
        : cityOwner.get(def.appearCity);
    const homeCityDef = isRuler && rulerFaction ? cityByKey.get(rulerFaction.capitalKey) : homeDef;
    // 覆盖归属的武将落在所属势力的都城；该城满 10 将则顺延到该势力下一座城
    if (!isRuler && overrideActive && owner) {
      const owned = cities.filter((c) => c.ownerId === owner!.id);
      // 覆盖武将按 key 排序依次铺开，避免一次性全塞进都城
      const idx = Object.keys(scenario.generalFaction ?? {})
        .filter((k) => scenario.generalFaction?.[k] === overrideFaction.key)
        .sort()
        .indexOf(def.key);
      const placed = owned[idx % Math.max(1, owned.length)] ?? owned[0];
      const active = def.appearYear <= scenario.year;
      return {
        id: def.id as GeneralId,
        key: def.key,
        hp: def.hp,
        war: def.war,
        int: def.int,
        virtue: def.virtue,
        loyalty: initialLoyalty[def.key] ?? 72,
        exp: 0,
        terrain: (def.terrain === 'desert' ? 'plain' : def.terrain) as
          'plain' | 'water' | 'mountain',
        troops: active ? 600 : 0,
        wounded: false,
        status: active ? 'active' : 'free',
        ...(active ? { factionId: owner.id as FactionId } : {}),
        location: {
          kind: 'city',
          cityId: (placed?.id ?? homeDef.id) as CityId,
        },
        ...eq,
        usedThisMonth: false,
        appearYear: def.appearYear,
        appearCityKey: def.appearCity,
        traits: [...def.traits],
      };
    }
    const active = Boolean(owner) && (isRuler || def.appearYear <= scenario.year);
    const levelTroops = troopCapacity(1);
    return {
      id: def.id as GeneralId,
      key: def.key,
      hp: def.hp,
      war: def.war,
      int: def.int,
      virtue: def.virtue,
      loyalty: initialLoyalty[def.key] ?? (isRuler ? 100 : 72),
      exp: 0,
      terrain: (def.terrain === 'desert' ? 'plain' : def.terrain) as 'plain' | 'water' | 'mountain',
      troops: active ? (isRuler ? levelTroops : 600) : 0,
      wounded: false,
      status: active ? 'active' : 'free',
      ...(active && owner ? { factionId: owner.id as FactionId } : {}),
      location: {
        kind: 'city',
        cityId: (isRuler ? (homeCityDef?.id ?? homeDef.id) : homeDef.id) as CityId,
      },
      ...eq,
      usedThisMonth: false,
      appearYear: def.appearYear,
      appearCityKey: def.appearCity,
      traits: [...def.traits],
    };
  });

  // 太守：君主所在城由君主担任，其余由德最高者 [V]
  for (const city of cities) {
    if (city.ownerId === undefined) continue;
    const gens = generals.filter((g) => g.status === 'active' && g.location.cityId === city.id);
    const rulerId = factions[city.ownerId]?.rulerId;
    const gov =
      gens.find((g) => g.id === rulerId) ?? gens.slice().sort((a, b) => b.virtue - a.virtue)[0];
    if (gov) city.governorId = gov.id;
  }

  return {
    schema: 4,
    seed,
    rngState: seed,
    date: { year: scenario.year, month: scenario.month },
    scenarioId: scenario.id,
    phase: 'orders',
    difficulty,
    cities,
    generals,
    factions,
    flags: {},
    log: [],
    turnSerial: 0,
    weather: 'clear',
  };
}
