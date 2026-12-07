import { z } from 'zod';
import citiesRaw from '../content/base/cities.json';
import roadsRaw from '../content/base/roads.json';
import generalsRaw from '../content/base/generals.json';
import itemsRaw from '../content/base/items.json';
import scenarioRaw from '../content/scenarios/189-kingdoms.json';
import {
  CityDefSchema,
  GeneralDefSchema,
  ItemDefSchema,
  RoadDefSchema,
  ScenarioDefSchema,
} from '../src/content/schemas';

const problems: string[] = [];
const cities = z.array(CityDefSchema).parse(citiesRaw);
const roads = z.array(RoadDefSchema).parse(roadsRaw);
const generals = z.array(GeneralDefSchema).parse(generalsRaw);
const items = z.array(ItemDefSchema).parse(itemsRaw);
const scenario = ScenarioDefSchema.parse(scenarioRaw);

cities.forEach((c, i) => {
  if (c.id !== i) problems.push(`city ${c.key}: id ${c.id} != index ${i}`);
});
generals.forEach((g, i) => {
  if (g.id !== i) problems.push(`general ${g.key}: id ${g.id} != index ${i}`);
});
items.forEach((it, i) => {
  if (it.id !== i) problems.push(`item ${it.key}: id ${it.id} != index ${i}`);
});

const cityKeys = new Set(cities.map((c) => c.key));
const generalKeys = new Set(generals.map((g) => g.key));
for (const f of scenario.factions) {
  if (!generalKeys.has(f.rulerKey)) problems.push(`scenario faction ${f.key}: unknown ruler ${f.rulerKey}`);
  if (!cityKeys.has(f.capitalKey)) problems.push(`scenario faction ${f.key}: unknown capital ${f.capitalKey}`);
}
for (const c of scenario.cities) {
  if (!cityKeys.has(c.cityKey)) problems.push(`scenario city ${c.cityKey}: not found`);
}
for (const g of generals) {
  if (!cityKeys.has(g.appearCity)) problems.push(`general ${g.key}: unknown appearCity ${g.appearCity}`);
}

for (let i = 0; i < cities.length; i++) {
  const reachable = roads.some((r) => r.a === i || r.b === i);
  if (!reachable) problems.push(`city ${cities[i]!.key} is isolated`);
}

const counts = new Map<string, number>();
for (const g of generals) counts.set(g.appearCity, (counts.get(g.appearCity) ?? 0) + 1);
for (const [city, n] of counts) {
  if (n > 10) problems.push(`${city} has ${n} generals (max 10 per city)`);
}

if (problems.length > 0) {
  for (const p of problems) console.error('✗', p);
  process.exit(1);
}
console.log(`✓ ${cities.length} cities, ${generals.length} generals, ${items.length} items, ${roads.length} roads`);
