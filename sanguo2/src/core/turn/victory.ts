import type { GameEvent } from '../events';
import { factionCities } from '../selectors';
import type { GameState } from '../types';

export function runVictoryCheck(s: GameState, ev: GameEvent[]): void {
  if (s.flags.gameOver) return;

  const player = s.factions.find((f) => f.isPlayer);
  if (player) {
    const pCities = factionCities(s, player.id);
    if (pCities.length === 0) {
      player.alive = false;
      s.flags.gameOver = true;
      s.flags.playerWon = false;
      ev.push({ type: 'gameEnded', reason: 'player_eliminated' });
      return;
    }
    if (pCities.length === s.cities.length) {
      s.flags.gameOver = true;
      s.flags.playerWon = true;
      s.flags.winnerId = player.id;
      ev.push({ type: 'gameEnded', winnerFactionId: player.id, reason: 'unified' });
      return;
    }
  }

  const aliveFactions = s.factions.filter((f) => f.alive && factionCities(s, f.id).length > 0);
  if (aliveFactions.length === 1) {
    const winner = aliveFactions[0]!;
    s.flags.gameOver = true;
    s.flags.playerWon = winner.isPlayer;
    s.flags.winnerId = winner.id;
    ev.push({ type: 'gameEnded', winnerFactionId: winner.id, reason: 'unified' });
  }
}
