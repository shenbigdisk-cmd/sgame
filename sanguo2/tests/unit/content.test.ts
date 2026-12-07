import { describe, expect, it } from 'vitest';
import { createInitialState, loadStaticContent, START_SCENARIO } from '@content/load';
import { cityGenerals, factionCities } from '@core/selectors';
import { getAdjacency } from '@core/graph';
import { runAppearances } from '@core/turn/appear';
import type { FactionId } from '@core/types';

const content = loadStaticContent();

describe('内容数据', () => {
  it('30 城 / 76 将 / 道具与道路齐备', () => {
    expect(content.cities).toHaveLength(30);
    expect(content.generals).toHaveLength(76);
    expect(content.items.length).toBeGreaterThan(10);
    expect(content.roads.length).toBeGreaterThan(30);
  });

  it('城池与武将 ID 等于数组下标', () => {
    content.cities.forEach((c, i) => expect(c.id).toBe(i));
    content.generals.forEach((g, i) => expect(g.id).toBe(i));
    content.items.forEach((it, i) => expect(it.id).toBe(i));
  });

  it('每座城都能通过道路抵达其他城池', () => {
    const adj = getAdjacency();
    for (const city of content.cities) {
      expect((adj[city.id] ?? []).length).toBeGreaterThan(0);
    }
    // 连通性：从 0 号城做 BFS，应覆盖全部 30 城
    const seen = new Set<number>([0]);
    const queue = [0];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const e of adj[cur] ?? []) {
        if (!seen.has(e.to)) {
          seen.add(e.to);
          queue.push(e.to);
        }
      }
    }
    expect(seen.size).toBe(30);
  });

  it('剧本七君主与 11 座空城的初始格局', () => {
    const s = createInitialState(START_SCENARIO, 1, 0 as FactionId, 1);
    const owned = s.cities.filter((c) => c.ownerId !== undefined);
    expect(owned).toHaveLength(19);
    expect(s.cities.length - owned.length).toBe(11);
    expect(s.factions.filter((f) => f.alive)).toHaveLength(7);
    const keys = s.factions.map((f) => f.key).sort();
    expect(keys).toEqual([
      'caocao',
      'dongzhuo',
      'liubei',
      'liuzhang',
      'mateng',
      'sunce',
      'yuanshao',
    ]);
  });

  it('君主在都城出仕，其余武将按登场年在野', () => {
    const s = createInitialState(START_SCENARIO, 1, 0 as FactionId, 1);
    for (const f of s.factions) {
      const ruler = s.generals[f.rulerId]!;
      expect(ruler.status).toBe('active');
      expect(ruler.factionId).toBe(f.id);
      expect(ruler.location.cityId).toBe(f.capitalId);
      expect(factionCities(s, f.id).length).toBeGreaterThan(0);
    }
    // 赵云 190 年才登场，189 年应在野且尚未分配到势力
    const zhaoyun = s.generals.find((g) => g.key === 'zhaoyun')!;
    expect(zhaoyun.status).toBe('free');
    expect(zhaoyun.factionId).toBeUndefined();
  });

  it('登场年份到点后在指定城池出现（可被搜索）', () => {
    const s = createInitialState(START_SCENARIO, 1, 0 as FactionId, 1);
    const zhaoyun = s.generals.find((g) => g.key === 'zhaoyun')!;
    const youzhou = s.cities.find((c) => c.key === 'youzhou')!;
    s.date.year = 190;
    runAppearances(s, []);
    expect(zhaoyun.status).toBe('free');
    expect(zhaoyun.location.cityId).toBe(youzhou.id);
    // 再跑一次不会重复触发
    const again: unknown[] = [];
    runAppearances(s, again as never);
    expect(again).toHaveLength(0);
  });

  it('每城武将数在初始状态不超过 10', () => {
    const s = createInitialState(START_SCENARIO, 1, 0 as FactionId, 1);
    for (const c of s.cities) {
      expect(cityGenerals(s, c.id).length).toBeLessThanOrEqual(10);
    }
  });

  it('初始状态可 JSON 往返（存档前提）', () => {
    const s = createInitialState(START_SCENARIO, 42, 2 as FactionId, 1);
    const round = JSON.parse(JSON.stringify(s));
    expect(round).toEqual(s);
    expect(s.generals.every((g) => Number.isFinite(g.troops))).toBe(true);
  });
});

describe('208 剧本', () => {
  it('载入 208 年剧本：5 势力、年份 208、城市归属自洽', async () => {
    const { listScenarios, createInitialState } = await import('@content/load');
    const all = listScenarios();
    expect(all.map((x) => x.year)).toEqual([189, 208]);
    const s = createInitialState('208-redcliffs', 1234, 0 as never, 1);
    expect(s.date.year).toBe(208);
    expect(s.factions.filter((f) => f.alive).length).toBe(5);
    // 曹操在 208 年已据有洛阳
    const luoyang = s.cities.find((c) => c.key === 'luoyang')!;
    const caocao = s.factions.find((f) => f.key === 'caocao')!;
    expect(luoyang.ownerId).toBe(caocao.id);
    // 诸葛亮此时应当在刘备麾下（登场年 194 ≤ 208）
    const zhugeliang = s.generals.find((g) => g.key === 'zhugeliang')!;
    expect(zhugeliang.status).toBe('active');
    expect(zhugeliang.factionId).toBe(s.factions.find((f) => f.key === 'liubei')!.id);
  });
});
