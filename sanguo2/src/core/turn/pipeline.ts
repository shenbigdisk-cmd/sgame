import { commandBooksFor } from '../rules';
import type { GameEvent } from '../events';
import { factionCities } from '../selectors';
import type { FactionId, GameState } from '../types';
import {
  runDisasters,
  runHarvest,
  runPopulation,
  runRevolt,
  runUpkeep,
  runWeather,
} from './economy';
import { runHarvestGoodwill, runLoyaltyPhase, runWoundRecovery } from './loyalty';
import {
  enforceCityCapacity,
  runAiCaptives,
  runAppearances,
  runDeaths,
  runFactionAbsorb,
} from './appear';
import { runVictoryCheck } from './victory';
import { runAiFrom } from '../ai/ai';

export function advanceDate(s: GameState): void {
  if (s.date.month === 12) {
    s.date.year += 1;
    s.date.month = 1;
  } else {
    s.date.month += 1;
  }
}

/** 月初：重置武将行动、发放命令书、新武将登场 [V] */
export function startMonth(s: GameState, ev: GameEvent[]): void {
  for (const g of s.generals) {
    g.usedThisMonth = false;
    if (g.troops < 0) g.troops = 0;
  }
  for (const f of s.factions) {
    if (!f.alive) continue;
    f.commandBooksLeft = commandBooksFor(factionCities(s, f.id).length, s.difficulty);
    for (const key of Object.keys(f.alliances)) {
      const other = Number(key);
      const t = f.alliances[other]!;
      t.monthsLeft -= 1;
      if (t.monthsLeft <= 0) {
        delete f.alliances[other];
        // 双向解除：避免一方到期另一方还留着「同盟」记录
        const otherFaction = s.factions[other];
        if (otherFaction) delete otherFaction.alliances[f.id];
        if (f.isPlayer) ev.push({ type: 'allianceEnded', a: f.id, b: other as FactionId });
      }
    }
  }
  runAppearances(s, ev);
  runDeaths(s, ev);
  runWeather(s);
  ev.push({
    type: 'turnStarted',
    year: s.date.year,
    month: s.date.month,
    turnSerial: s.turnSerial,
  });
}

/** 月终结算 */
export function settleMonth(s: GameState, ev: GameEvent[]): void {
  runHarvest(s, ev);
  runUpkeep(s, ev);
  runDisasters(s, ev);
  runLoyaltyPhase(s, ev);
  runRevolt(s, ev);
  runPopulation(s);
  runFactionAbsorb(s);
  runAiCaptives(s);
  enforceCityCapacity(s);
  runWoundRecovery(s);
  runHarvestGoodwill(s);
  runVictoryCheck(s, ev);
}

/**
 * 玩家结束本月：
 * 1. AI 势力依次行动（可能对玩家发起战斗 → 暂停）
 * 2. 月终结算（收金收米、耗粮、灾害、忠诚、暴动）
 * 3. 进入下月，发命令书
 * 若 AI 对玩家开战，则 phase 变为 battle，UI 处理后再调用 resumeEndTurn。
 */
export function runPlayerEndTurn(s: GameState, ev: GameEvent[]): { battle: boolean } {
  s.phase = 'orders';
  const resumed = runAiFrom(s, ev, 0);
  if (resumed.battle) return { battle: true };

  settleMonth(s, ev);
  if (s.flags.gameOver) {
    s.phase = 'over';
    return { battle: false };
  }
  advanceDate(s);
  s.turnSerial += 1;
  startMonth(s, ev);
  return { battle: false };
}

/** 战斗结束后继续未完成的 AI 行动与月终结算 */
export function resumeEndTurn(s: GameState, ev: GameEvent[]): void {
  s.phase = 'orders';
  const from = typeof s.flags.aiResumeFrom === 'number' ? (s.flags.aiResumeFrom as number) : 0;
  delete s.flags.aiResumeFrom;
  const resumed = runAiFrom(s, ev, from);
  if (resumed.battle) return;

  settleMonth(s, ev);
  if (s.flags.gameOver) {
    s.phase = 'over';
    return;
  }
  advanceDate(s);
  s.turnSerial += 1;
  startMonth(s, ev);
}
