import { clamp } from '../balance';
import { rngPick, rngRange } from '../rng';
import type { GameState, GeneralId } from '../types';

export type DuelStance = 'strike' | 'guard' | 'feint' | 'special';

export interface DuelRoundLog {
  round: number;
  challengerStance: DuelStance;
  defenderStance: DuelStance;
  dmgToChallenger: number;
  dmgToDefender: number;
  note: string;
}

export interface DuelState {
  challengerId: GeneralId;
  defenderId: GeneralId;
  challengerHp: number;
  challengerMaxHp: number;
  defenderHp: number;
  defenderMaxHp: number;
  challengerSpirit: number;
  defenderSpirit: number;
  round: number;
  maxRounds: number;
  winner?: 'challenger' | 'defender' | 'draw';
  log: DuelRoundLog[];
}

export function initDuel(
  s: GameState,
  challengerId: GeneralId,
  defenderId: GeneralId,
): DuelState {
  const c = s.generals[challengerId]!;
  const d = s.generals[defenderId]!;
  const cMax = 100 + c.stats.war;
  const dMax = 100 + d.stats.war;
  return {
    challengerId,
    defenderId,
    challengerHp: cMax,
    challengerMaxHp: cMax,
    defenderHp: dMax,
    defenderMaxHp: dMax,
    challengerSpirit: 0,
    defenderSpirit: 0,
    round: 1,
    maxRounds: 8,
    log: [],
  };
}

function rpsMultiplier(a: DuelStance, b: DuelStance): number {
  if (a === 'special') return 1.6;
  if (b === 'special') return 0.7;
  if (
    (a === 'strike' && b === 'feint') ||
    (a === 'feint' && b === 'guard') ||
    (a === 'guard' && b === 'strike')
  ) {
    return 1.35;
  }
  if (a === b) return 1.0;
  return 0.7;
}

export function stepDuel(
  s: GameState,
  duel: DuelState,
  challengerStance: DuelStance,
): DuelRoundLog {
  if (duel.winner) {
    return duel.log[duel.log.length - 1]!;
  }
  const c = s.generals[duel.challengerId]!;
  const d = s.generals[duel.defenderId]!;

  const cStance: DuelStance =
    challengerStance === 'special' && duel.challengerSpirit < 100 ? 'strike' : challengerStance;

  const aiChoices: DuelStance[] =
    duel.defenderSpirit >= 100 ? ['special', 'strike', 'guard'] : ['strike', 'guard', 'feint'];
  const dStance = rngPick(s, aiChoices);

  const cMul = rpsMultiplier(cStance, dStance);
  const dMul = rpsMultiplier(dStance, cStance);

  const dmgToDefender = Math.round(
    c.stats.war * rngRange(s, 0.35, 0.55) * cMul * (cStance === 'guard' ? 0.5 : 1),
  );
  const dmgToChallenger = Math.round(
    d.stats.war * rngRange(s, 0.35, 0.55) * dMul * (dStance === 'guard' ? 0.5 : 1),
  );

  duel.defenderHp = Math.max(0, duel.defenderHp - dmgToDefender);
  duel.challengerHp = Math.max(0, duel.challengerHp - dmgToChallenger);

  duel.challengerSpirit =
    cStance === 'special' ? 0 : clamp(duel.challengerSpirit + 35, 0, 100);
  duel.defenderSpirit =
    dStance === 'special' ? 0 : clamp(duel.defenderSpirit + 35, 0, 100);

  const entry: DuelRoundLog = {
    round: duel.round,
    challengerStance: cStance,
    defenderStance: dStance,
    dmgToChallenger,
    dmgToDefender,
    note: `R${duel.round}: ${cStance} vs ${dStance}`,
  };
  duel.log.push(entry);

  if (duel.defenderHp <= 0 && duel.challengerHp <= 0) {
    duel.winner = 'draw';
  } else if (duel.defenderHp <= 0) {
    duel.winner = 'challenger';
  } else if (duel.challengerHp <= 0) {
    duel.winner = 'defender';
  } else if (duel.round >= duel.maxRounds) {
    duel.winner =
      duel.challengerHp > duel.defenderHp
        ? 'challenger'
        : duel.defenderHp > duel.challengerHp
          ? 'defender'
          : 'draw';
  } else {
    duel.round += 1;
  }

  return entry;
}

export function autoResolveDuel(s: GameState, duel: DuelState): DuelState {
  while (!duel.winner) {
    const stance: DuelStance = duel.challengerSpirit >= 100 ? 'special' : 'strike';
    stepDuel(s, duel, stance);
  }
  return duel;
}
