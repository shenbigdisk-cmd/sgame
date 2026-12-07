import { expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { advanceDate, settleMonth, startMonth } from '@core/turn/pipeline';
import { runAiFrom } from '@core/ai/ai';
import type { GameEvent } from '@core/events';
import type { FactionId } from '@core/types';
import { cityGenerals } from '@core/selectors';

/**
 * 长跑模拟：把玩家势力也交给 AI，检查 40 年（480 月）内引擎是否稳定。
 * 只断言不变量：数值非负、城池数守恒、无 NaN、最终必定分出胜负或到达年限。
 */
it('长期模拟：480 个月内数值不越界、城池不丢失', () => {
  const s = createInitialState(START_SCENARIO, 5150, 0 as FactionId, 1);
  for (const f of s.factions) f.isPlayer = false;
  s.phase = 'orders';
  const ev: GameEvent[] = [];

  let months = 0;
  for (; months < 480; months++) {
    runAiFrom(s, ev, 0);
    settleMonth(s, ev);
    if (s.flags.gameOver) {
      s.phase = 'over';
      break;
    }
    advanceDate(s);
    s.turnSerial += 1;
    startMonth(s, ev);

    for (const c of s.cities) {
      expect(c.gold).toBeGreaterThanOrEqual(0);
      expect(c.rice).toBeGreaterThanOrEqual(0);
      expect(c.order).toBeLessThanOrEqual(100);
      expect(Number.isFinite(c.land)).toBe(true);
      expect(Number.isInteger(c.pop)).toBe(true);
    }
    for (const g of s.generals) {
      expect(Number.isFinite(g.troops)).toBe(true);
      expect(g.troops).toBeGreaterThanOrEqual(0);
      expect(g.troops).toBeLessThanOrEqual(1000);
    }
    expect(s.cities).toHaveLength(30);
  }

  const owned = s.cities.filter((c) => c.ownerId !== undefined).length;
  const alive = s.factions.filter((f) => f.alive).length;
  console.log(
    `${s.date.year}年${s.date.month}月 phase=${s.phase} 有主城=${owned} 存活势力=${alive} 事件=${ev.length}`,
  );
  expect(owned).toBeLessThanOrEqual(30);
  expect(alive).toBeGreaterThanOrEqual(1);
}, 120000);

it('任何城池的武将数都不超过 10', () => {
  const s = createInitialState(START_SCENARIO, 909, 0 as FactionId, 1);
  for (const f of s.factions) f.isPlayer = false;
  const ev: GameEvent[] = [];
  for (let m = 0; m < 120; m++) {
    runAiFrom(s, ev, 0);
    settleMonth(s, ev);
    if (s.flags.gameOver) break;
    advanceDate(s);
    s.turnSerial += 1;
    startMonth(s, ev);
    for (const c of s.cities) {
      expect(cityGenerals(s, c.id).length).toBeLessThanOrEqual(10);
    }
  }
}, 60000);

/**
 * 208 剧本（赤壁）长局回归：无人干预下 AI 必须能推进统一，不能卡死在开局均势。
 * 基准（seed 5150）：176 个月内分出胜负，最大势力曾囊括 28 城。
 */
it('208 赤壁剧本：AI 能自行推进到统一（长局回归）', () => {
  const s = createInitialState('208-redcliffs', 5150, 0 as FactionId, 1);
  for (const f of s.factions) f.isPlayer = false;
  s.phase = 'orders';
  const ev: GameEvent[] = [];
  const owned = (f: (typeof s.factions)[number]) =>
    s.cities.filter((c) => c.ownerId === f.id).length;
  let maxOwned = Math.max(...s.factions.map(owned));
  let months = 0;

  for (; months < 480; months++) {
    runAiFrom(s, ev, 0);
    settleMonth(s, ev);
    if (s.flags.gameOver) {
      s.phase = 'over';
      break;
    }
    advanceDate(s);
    s.turnSerial += 1;
    startMonth(s, ev);
    for (const f of s.factions) maxOwned = Math.max(maxOwned, owned(f));
  }

  expect(s.flags.gameOver).toBe(true);
  expect(months).toBeLessThan(240);
  expect(maxOwned).toBeGreaterThanOrEqual(25);
  expect(s.cities).toHaveLength(30);
  expect(ev.some((e) => e.type === 'cityCaptured')).toBe(true);
  expect(ev.some((e) => e.type === 'gameEnded')).toBe(true);
}, 120000);
