import type { CityId } from './types';

export type RoadTerrain = 'road' | 'mountain' | 'river' | 'pass';

export interface RoadEdge {
  to: CityId;
  terrain: RoadTerrain;
}

/** 移动力消耗 [D]：原版只能沿道路移动，远近由地理决定 */
export const EDGE_COST: Record<RoadTerrain, number> = {
  road: 1,
  river: 1.5,
  mountain: 2,
  pass: 2,
};

let cachedAdj: RoadEdge[][] = [];

export function buildAdjacency(
  numCities: number,
  roads: readonly { a: number; b: number; terrain: RoadTerrain }[],
): RoadEdge[][] {
  const adj: RoadEdge[][] = Array.from({ length: numCities }, () => []);
  for (const r of roads) {
    adj[r.a]?.push({ to: r.b as CityId, terrain: r.terrain });
    adj[r.b]?.push({ to: r.a as CityId, terrain: r.terrain });
  }
  return adj;
}

export function initWorldGraph(
  numCities: number,
  roads: readonly { a: number; b: number; terrain: RoadTerrain }[],
): void {
  cachedAdj = buildAdjacency(numCities, roads);
}

export function getAdjacency(): RoadEdge[][] {
  return cachedAdj;
}

export function findEdge(from: CityId, to: CityId, adj = cachedAdj): RoadEdge | undefined {
  return adj[from]?.find((e) => e.to === to);
}

export function areConnected(from: CityId, to: CityId): boolean {
  return Boolean(findEdge(from, to));
}

/** 多跳最短路径（按移动力），用于 AI 行军与外交距离 */
export function shortestPath(from: CityId, to: CityId): CityId[] {
  const adj = cachedAdj;
  const n = adj.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return [];

  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  dist[from] = 0;

  for (let i = 0; i < n; i++) {
    let u = -1;
    let best = Infinity;
    for (let v = 0; v < n; v++) {
      if (!visited[v] && dist[v]! < best) {
        best = dist[v]!;
        u = v;
      }
    }
    if (u === -1 || u === to) break;
    visited[u] = true;
    for (const e of adj[u] ?? []) {
      const alt = dist[u]! + EDGE_COST[e.terrain];
      if (alt < dist[e.to]!) {
        dist[e.to] = alt;
        prev[e.to] = u;
      }
    }
  }

  if (prev[to] === -1) return [];
  const path: CityId[] = [];
  let cur: number = to;
  while (cur !== -1) {
    path.push(cur as CityId);
    if (cur === from) break;
    cur = prev[cur]!;
  }
  return path.reverse();
}

/** 与给定城池相邻的城池 */
export function neighborsOf(cityId: CityId): CityId[] {
  return (cachedAdj[cityId] ?? []).map((e) => e.to);
}
