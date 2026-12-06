import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  CityDefSchema,
  GeneralDefSchema,
  RoadDefSchema,
  ScenarioDefSchema,
} from '../src/content/schemas';

function readJson(relPath: string): unknown {
  const full = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function assertDenseIds(items: { id: number; key: string }[], label: string): void {
  const keys = new Set<string>();
  items.forEach((item, idx) => {
    if (item.id !== idx) {
      throw new Error(`${label}: expected id=${idx} at index ${idx}, got ${item.id}`);
    }
    if (keys.has(item.key)) {
      throw new Error(`${label}: duplicate key "${item.key}"`);
    }
    keys.add(item.key);
  });
}

function main(): void {
  const cities = z.array(CityDefSchema).parse(readJson('content/base/cities.json'));
  const roads = z.array(RoadDefSchema).parse(readJson('content/base/roads.json'));
  const generals = z.array(GeneralDefSchema).parse(readJson('content/base/generals.json'));
  const scenario = ScenarioDefSchema.parse(readJson('content/scenarios/190-dongzhuo.json'));

  assertDenseIds(cities, 'cities.json');
  assertDenseIds(generals, 'generals.json');
  assertDenseIds(scenario.factions, 'scenario.factions');

  const adj: number[][] = cities.map(() => []);
  for (const r of roads) {
    if (r.a >= cities.length || r.b >= cities.length || r.a === r.b) {
      throw new Error(`Invalid road edge: ${r.a} -> ${r.b}`);
    }
    adj[r.a]!.push(r.b);
    adj[r.b]!.push(r.a);
  }

  // BFS connectivity check
  const visited = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj[cur]!) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  if (visited.size !== cities.length) {
    throw new Error(`Road graph is not connected: visited ${visited.size}/${cities.length} cities`);
  }

  const cityKeys = new Set(cities.map((c) => c.key));
  const generalKeys = new Set(generals.map((g) => g.key));
  const factionKeys = new Set(scenario.factions.map((f) => f.key));

  for (const f of scenario.factions) {
    if (!generalKeys.has(f.rulerKey)) throw new Error(`Unknown rulerKey: ${f.rulerKey}`);
    if (!cityKeys.has(f.capitalKey)) throw new Error(`Unknown capitalKey: ${f.capitalKey}`);
  }
  for (const c of scenario.cities) {
    if (!cityKeys.has(c.cityKey)) throw new Error(`Unknown cityKey in scenario: ${c.cityKey}`);
    if (c.ownerKey && !factionKeys.has(c.ownerKey)) {
      throw new Error(`Unknown ownerKey in scenario: ${c.ownerKey}`);
    }
  }
  for (const g of scenario.generals) {
    if (!generalKeys.has(g.generalKey)) {
      throw new Error(`Unknown generalKey in scenario: ${g.generalKey}`);
    }
    if (!cityKeys.has(g.cityKey)) {
      throw new Error(`Unknown cityKey for general ${g.generalKey}: ${g.cityKey}`);
    }
    if (g.factionKey && !factionKeys.has(g.factionKey)) {
      throw new Error(`Unknown factionKey for general ${g.generalKey}: ${g.factionKey}`);
    }
  }

  console.log(
    `content-lint OK: ${cities.length} cities, ${roads.length} roads, ${generals.length} generals, ${scenario.factions.length} factions`,
  );
}

main();
