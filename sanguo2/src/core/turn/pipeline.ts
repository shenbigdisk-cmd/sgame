import { registerEndTurnRunner } from '../commands';
import { runAiOrdersPhase } from '../ai/utility';
import { runSeasonalEvents } from '../events/dsl';
import type { GameEvent } from '../events';
import type { GameState } from '../types';
import { runArmiesPhase } from './armies';
import { runEconomyPhase } from './economy';
import { runLoyaltyDriftPhase } from './loyalty';
import { runVictoryCheck } from './victory';

function advanceDate(s: GameState): void {
  if (s.date.month === 12) {
    s.date.year += 1;
    s.date.month = 1;
  } else {
    s.date.month += 1;
  }
}

export function resumeAfterBattles(s: GameState, ev: GameEvent[]): void {
  if (s.pendingBattles.length > 0) return;

  runEconomyPhase(s, ev);
  runLoyaltyDriftPhase(s, ev);
  runSeasonalEvents(s, ev);
  runVictoryCheck(s, ev);

  advanceDate(s);
  s.turnSerial += 1;
  s.turnPhase = 'orders';
  ev.push({
    type: 'turnStarted',
    year: s.date.year,
    month: s.date.month,
    turnSerial: s.turnSerial,
  });
}

export function runEndTurnPipeline(
  s: GameState,
  ev: GameEvent[],
  pauseForPlayerBattle = true,
): void {
  s.turnPhase = 'resolving';

  runAiOrdersPhase(s, ev);

  // Reset per-turn general tasks & city order counters
  for (const g of s.generals) {
    if (g.task && g.task.monthsLeft <= 0) {
      delete g.task;
    } else if (g.task) {
      g.task.monthsLeft -= 1;
    }
  }
  for (const c of s.cities) {
    c.ordersUsedThisTurn = 0;
  }

  const paused = runArmiesPhase(s, ev, pauseForPlayerBattle);
  if (paused) return;

  resumeAfterBattles(s, ev);
}

registerEndTurnRunner(runEndTurnPipeline);
