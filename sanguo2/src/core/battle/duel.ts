import { RULES, WEAPON_HIT, clamp } from '../rules';
import { nextRandom, rngInt } from '../rng';
import { generalLevel, generalWar } from '../selectors';
import type { DuelMove, DuelState, GameState, General, GeneralId } from '../types';
import type { ItemDef } from '@content/schemas';

/**
 * 单挑 [V]：
 * - 牵制：必中但伤害小
 * - 攻击：命中率一般、伤害一般
 * - 舍身一击：命中率低、伤害大，失手反而自损
 * 武器分剑/刀/矛，互相命中修正；重量降低命中与回避。
 */
export const DUEL_MOVES: Record<DuelMove, { name: string; desc: string }> = {
  probe: { name: '牵制', desc: '必中，伤害小' },
  attack: { name: '攻击', desc: '命中一般，伤害一般' },
  reckless: { name: '舍身一击', desc: '命中低，伤害大，失手自损' },
  tactic: { name: '战术', desc: '停战/劝降' },
  flee: { name: '撤退', desc: '可能损失体力' },
};

function itemOf(items: ItemDef[], id: number | undefined): ItemDef | undefined {
  return id === undefined ? undefined : items[id];
}

export function initDuel(
  s: GameState,
  attackerId: GeneralId,
  defenderId: GeneralId,
): DuelState {
  const a = s.generals[attackerId]!;
  const d = s.generals[defenderId]!;
  return {
    attackerId,
    defenderId,
    attackerHp: a.hp,
    attackerMax: a.hp,
    defenderHp: d.hp,
    defenderMax: d.hp,
    round: 1,
    log: [`${a.key} 与 ${d.key} 阵前单挑`],
  };
}

function weaponClass(g: General, items: ItemDef[]): string {
  const w = itemOf(items, g.weaponId);
  return w?.class ?? 'sword';
}

function weight(g: General, items: ItemDef[]): number {
  const w = itemOf(items, g.weaponId);
  const a = itemOf(items, g.armorId);
  return (w?.weight ?? 2) + (a?.weight ?? 1);
}

export interface DuelHitInput {
  attacker: General;
  defender: General;
  move: DuelMove;
  items: ItemDef[];
}

/** 命中率（0~1） */
export function duelHitChance({ attacker, defender, move, items }: DuelHitInput): number {
  if (move === 'probe') return 0.98;
  const ac = weaponClass(attacker, items);
  const dc = weaponClass(defender, items);
  const table = WEAPON_HIT[ac] ?? WEAPON_HIT['sword']!;
  const base = (table[dc] ?? 60) / 100;
  const heavy = weight(attacker, items) > 14 ? -0.08 : 0;
  if (move === 'reckless') return clamp(base + 0.25 - 0.28 + heavy, 0.12, 0.6);
  return clamp(base + 0.06 + heavy, 0.2, 0.92);
}

export interface DuelStepResult {
  text: string;
  damageToDefender: number;
  damageToAttacker: number;
  selfDamage: number;
  winner?: 'attacker' | 'defender' | 'draw';
}

function damageRoll(s: GameState, a: General, d: General, move: DuelMove, items: ItemDef[]): number {
  const war = generalWar(a);
  const ewar = generalWar(d);
  const atk = itemOf(items, a.weaponId)?.atk ?? 0;
  const def = itemOf(items, d.armorId)?.def ?? 0;
  const base = move === 'probe' ? 1 : move === 'reckless' ? 3.2 : 2;
  const raw = (war * 0.24 + atk * 0.5) * base * (0.8 + nextRandom(s) * 0.4);
  const mitigated = raw * clamp(1 - def / 40 + (war - ewar) / 300, 0.25, 1.5);
  return Math.max(1, Math.round(mitigated));
}

function aiMoveChoice(s: GameState, ai: General, foe: General, aiHp: number, foeHp: number): DuelMove {
  const war = generalWar(ai);
  const fwar = generalWar(foe);
  const desperate = aiHp < ai.hp * 0.35;
  if (war < fwar - 12 && aiHp < ai.hp * 0.5) return nextRandom(s) < 0.5 ? 'reckless' : 'probe';
  if (desperate) return nextRandom(s) < 0.4 ? 'reckless' : 'attack';
  if (foeHp < foe.hp * 0.3) return nextRandom(s) < 0.6 ? 'attack' : 'reckless';
  const roll = nextRandom(s);
  if (roll < 0.4) return 'attack';
  if (roll < 0.75) return 'probe';
  return 'reckless';
}

export function stepDuel(
  s: GameState,
  duel: DuelState,
  playerMove: DuelMove,
  items: ItemDef[],
  playerSide: 'attacker' | 'defender' = 'attacker',
): DuelStepResult {
  const a = s.generals[duel.attackerId]!;
  const d = s.generals[duel.defenderId]!;
  const player = playerSide === 'attacker' ? a : d;
  const ai = playerSide === 'attacker' ? d : a;

  if (playerMove === 'flee') {
    const loss = weight(player, items) > 12 ? rngInt(s, 2, 6) : rngInt(s, 0, 3);
    if (playerSide === 'attacker') duel.attackerHp = Math.max(0, duel.attackerHp - loss);
    else duel.defenderHp = Math.max(0, duel.defenderHp - loss);
    duel.log.unshift(`${player.key} 撤退，体力 -${loss}`);
    duel.winner = playerSide === 'attacker' ? 'defender' : 'attacker';
    return { text: '撤退', damageToDefender: 0, damageToAttacker: 0, selfDamage: loss, winner: duel.winner };
  }

  const aiMove = aiMoveChoice(s, ai, player, playerSide === 'attacker' ? duel.defenderHp : duel.attackerHp, playerSide === 'attacker' ? duel.attackerHp : duel.defenderHp);

  if (playerMove === 'tactic') {
    // 停战/劝降：体力越低、智德越高越容易
    const playerHp = playerSide === 'attacker' ? duel.attackerHp : duel.defenderHp;
    const aiHp = playerSide === 'attacker' ? duel.defenderHp : duel.attackerHp;
    const odds = clamp(0.05 + (ai.hp - aiHp) / ai.hp * 0.6 + (player.int - ai.int) / 400, 0.02, 0.85);
    if (nextRandom(s) < odds) {
      duel.winner = playerSide;
      duel.log.unshift(`${ai.key} 心服，愿降！`);
      return { text: '劝降成功', damageToDefender: 0, damageToAttacker: 0, selfDamage: 0, winner: duel.winner };
    }
    duel.log.unshift('劝降失败');
    void playerHp;
    return { text: '劝降失败', damageToDefender: 0, damageToAttacker: 0, selfDamage: 0 };
  }

  let dmgToAi = 0;
  let dmgToPlayer = 0;
  let selfDamage = 0;

  const playerHits = nextRandom(s) < duelHitChance({ attacker: player, defender: ai, move: playerMove, items });
  if (playerHits) {
    dmgToAi = damageRoll(s, player, ai, playerMove, items);
  } else if (playerMove === 'reckless') {
    selfDamage = Math.max(1, Math.round(player.hp * 0.08));
  }

  const aiHits = nextRandom(s) < duelHitChance({ attacker: ai, defender: player, move: aiMove, items });
  if (aiHits) {
    dmgToPlayer = damageRoll(s, ai, player, aiMove, items);
  } else if (aiMove === 'reckless') {
    selfDamage += Math.max(1, Math.round(ai.hp * 0.05));
  }

  const applyPlayer = (n: number) => {
    if (playerSide === 'attacker') duel.attackerHp = Math.max(0, duel.attackerHp - n);
    else duel.defenderHp = Math.max(0, duel.defenderHp - n);
  };
  const applyAi = (n: number) => {
    if (playerSide === 'attacker') duel.defenderHp = Math.max(0, duel.defenderHp - n);
    else duel.attackerHp = Math.max(0, duel.attackerHp - n);
  };
  applyAi(dmgToAi);
  applyPlayer(dmgToPlayer + selfDamage);

  const bits: string[] = [];
  bits.push(`${player.key} ${DUEL_MOVES[playerMove].name}${playerHits ? ` 命中 -${dmgToAi}` : ' 落空'}`);
  bits.push(`${ai.key} ${DUEL_MOVES[aiMove].name}${aiHits ? ` 命中 -${dmgToPlayer}` : ' 落空'}`);
  if (selfDamage > 0) bits.push(`失手自损 ${selfDamage}`);
  duel.log.unshift(bits.join('；'));
  duel.log = duel.log.slice(0, 8);

  duel.round += 1;
  if (duel.attackerHp <= 0 && duel.defenderHp <= 0) duel.winner = 'draw';
  else if (duel.defenderHp <= 0) duel.winner = 'attacker';
  else if (duel.attackerHp <= 0) duel.winner = 'defender';
  else if (duel.round > RULES.duelMaxRounds) {
    duel.winner =
      duel.attackerHp > duel.defenderHp ? 'attacker' : duel.defenderHp > duel.attackerHp ? 'defender' : 'draw';
  }

  return {
    text: bits.join('；'),
    damageToDefender: playerSide === 'attacker' ? dmgToAi : dmgToPlayer,
    damageToAttacker: playerSide === 'attacker' ? dmgToPlayer : dmgToAi,
    selfDamage,
    ...(duel.winner ? { winner: duel.winner } : {}),
  };
}

export function autoResolveDuel(
  s: GameState,
  duel: DuelState,
  items: ItemDef[],
  playerSide: 'attacker' | 'defender' = 'attacker',
): DuelState {
  let guard = 0;
  while (!duel.winner && guard < 60) {
    stepDuel(s, duel, 'attack', items, playerSide);
    guard += 1;
  }
  return duel;
}

/** 单挑结束后把体力写回武将 */
export function applyDuelToGenerals(s: GameState, duel: DuelState): void {
  const a = s.generals[duel.attackerId]!;
  const d = s.generals[duel.defenderId]!;
  a.hp = Math.max(0, Math.min(a.hp, duel.attackerHp));
  d.hp = Math.max(0, Math.min(d.hp, duel.defenderHp));
  if (a.hp <= 0) a.status = 'dead';
  if (d.hp <= 0) d.status = 'dead';
  a.wounded = true;
  d.wounded = true;
  void generalLevel;
}
