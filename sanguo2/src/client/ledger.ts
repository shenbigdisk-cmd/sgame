import type { GameEvent } from '@core/events';
import type { GameState } from '@core/types';
import { narratorLines } from '@ui/narrate';

/**
 * 月末结算单（第二十一批）。
 *
 * 原版每到月底会先弹一张「岁入 / 岁出」清单：这个月进了多少金米、折了多少兵、丢了哪座城。
 * 之前这里只把事件撒进战报，玩家得自己翻。这个模块是纯函数：吃「本月前 / 本月后的状态 + 事件」，
 * 吐一份可直接上屏的清单，方便单测，也不往 GameState 里塞任何临时字段。
 */
export interface Ledger {
  year: number;
  month: number;
  /** 本月收入（4 月金、10 月米，其余月多为 0） */
  goldIn: number;
  riceIn: number;
  /** 驻军耗粮 = 收米 - 实际存档变化，永远 ≥ 0 */
  riceOut: number;
  /** 我方兵力净变化（可为负） */
  troopDelta: number;
  /** 我方城池净变化 */
  cityDelta: number;
  /** 双方总兵力净变化（看 AI 有没有被削） */
  worldTroopDelta: number;
  /** 事件摘要，最多 4 条 */
  highlights: string[];
}

function totalTroops(s: GameState): number {
  return s.generals.reduce((a, g) => a + (g.status === 'active' ? g.troops : 0), 0);
}

function factionTroops(s: GameState, factionId: number | undefined): number {
  if (factionId === undefined) return 0;
  return s.generals.reduce(
    (a, g) => a + (g.status === 'active' && g.factionId === factionId ? g.troops : 0),
    0,
  );
}

function totalRice(s: GameState): number {
  return s.cities.reduce((a, c) => a + c.rice, 0);
}

/** 生成月末结算单 */
export function buildLedger(before: GameState, after: GameState, events: GameEvent[]): Ledger {
  const playerBefore = before.factions.find((f) => f.isPlayer);
  const playerAfter = after.factions.find((f) => f.isPlayer);
  const pidBefore = playerBefore?.id;
  const pidAfter = playerAfter?.id;

  let goldIn = 0;
  let riceIn = 0;
  for (const ev of events) {
    if (ev.type === 'economy') {
      if (ev.kind === 'gold') goldIn += ev.gold ?? 0;
      else riceIn += ev.rice ?? 0;
    }
  }
  // 驻军耗粮从「收米 - 库存净变化」反推，不依赖事件是否逐笔记账
  const riceDiff = totalRice(after) - totalRice(before);
  const riceOut = Math.max(0, riceIn - riceDiff);

  const citiesBefore =
    pidBefore === undefined ? 0 : before.cities.filter((c) => c.ownerId === pidBefore).length;
  const citiesAfter =
    pidAfter === undefined ? 0 : after.cities.filter((c) => c.ownerId === pidAfter).length;
  const gensBefore =
    pidBefore === undefined
      ? 0
      : before.generals.filter((g) => g.status === 'active' && g.factionId === pidBefore).length;
  const gensAfter =
    pidAfter === undefined
      ? 0
      : after.generals.filter((g) => g.status === 'active' && g.factionId === pidAfter).length;

  const highlights = narratorLines(events, 4);
  if (highlights.length === 0 && gensAfter !== gensBefore) {
    highlights.push(`武将 ${gensBefore} → ${gensAfter}`);
  }

  return {
    year: after.date.year,
    month: after.date.month,
    goldIn,
    riceIn,
    riceOut,
    troopDelta: factionTroops(after, pidAfter) - factionTroops(before, pidBefore),
    cityDelta: citiesAfter - citiesBefore,
    worldTroopDelta: totalTroops(after) - totalTroops(before),
    highlights,
  };
}

/** 结算单是否「无事发生」：全零且无摘要时 UI 可以直接跳过 */
export function ledgerIsQuiet(l: Ledger): boolean {
  return (
    l.goldIn === 0 &&
    l.riceIn === 0 &&
    l.riceOut === 0 &&
    l.troopDelta === 0 &&
    l.cityDelta === 0 &&
    l.highlights.length === 0
  );
}
