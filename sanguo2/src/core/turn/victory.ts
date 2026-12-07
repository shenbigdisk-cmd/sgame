import type { GameEvent } from '../events';
import { factionCities } from '../selectors';
import type { GameState } from '../types';

/** 占领全部城池或仅剩一势力即统一 [V] */
export function runVictoryCheck(s: GameState, ev: GameEvent[]): void {
  if (s.flags.gameOver) return;

  for (const f of s.factions) {
    if (!f.alive) continue;
    const cities = factionCities(s, f.id);
    if (cities.length === 0) {
      f.alive = false;
      ev.push({ type: 'factionEliminated', factionId: f.id });
    }
  }

  const player = s.factions.find((f) => f.isPlayer);
  if (player && !player.alive) {
    s.flags.gameOver = true;
    s.flags.playerWon = false;
    s.phase = 'over';
    ev.push({ type: 'gameEnded', reason: 'eliminated' });
    return;
  }

  const alive = s.factions.filter((f) => f.alive && factionCities(s, f.id).length > 0);
  if (alive.length === 1) {
    const winner = alive[0]!;
    s.flags.gameOver = true;
    s.flags.playerWon = winner.isPlayer;
    s.flags.winnerId = winner.id;
    s.phase = 'over';
    ev.push({ type: 'gameEnded', winnerFactionId: winner.id, reason: 'unified' });
  }
}
