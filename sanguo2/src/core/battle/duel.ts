import { RULES, WEAPON_HIT, clamp } from '../rules';
import { nextRandom, rngInt } from '../rng';
import { factionCities, generalLevel, generalWar } from '../selectors';
import { traitEffect } from '../traits';
import type { CityId, DuelMove, DuelState, GameState, General, GeneralId } from '../types';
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
  tactic: { name: '劝降', desc: '敌将体力低、我方智德高时可能心服' },
  flee: { name: '撤退', desc: '判负，可能损失体力' },
  truce: { name: '停战', desc: '双方罢兵，不分胜负' },
  surrender: { name: '投降', desc: '认输保命，全军士气受损' },
};

function itemOf(items: ItemDef[], id: number | undefined): ItemDef | undefined {
  return id === undefined ? undefined : items[id];
}

export function initDuel(s: GameState, attackerId: GeneralId, defenderId: GeneralId): DuelState {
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

/**
 * 防具相克 [推定]：剑巧破重甲（+）、矛沉破轻甲（+）、刀法势均被甲胄压制（−）。
 * 其余组合无修正，避免三种武器出现循环克制而失去直觉。
 */
export const ARMOR_EDGE: Record<string, Partial<Record<string, number>>> = {
  sword: { heavy: 0.08 },
  spear: { light: 0.08 },
  blade: { heavy: -0.08, light: -0.08 },
};

/** 单边修正幅度最大值，UI 提示与测试都用它 */
export const ARMOR_HIT_BONUS = 0.08;

export function armorClassOf(g: General, items: ItemDef[]): string | undefined {
  return itemOf(items, g.armorId)?.armorClass;
}

/** 防具相克对命中率的修正（0 表示无相克） */
export function armorEdge(attacker: General, defender: General, items: ItemDef[]): number {
  const ac = weaponClass(attacker, items);
  const dc = armorClassOf(defender, items);
  if (!dc) return 0;
  return ARMOR_EDGE[ac]?.[dc] ?? 0;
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
  const armor = armorEdge(attacker, defender, items);
  if (move === 'reckless') return clamp(base + 0.25 - 0.28 + heavy + armor, 0.12, 0.6);
  return clamp(base + 0.06 + heavy + armor, 0.2, 0.92);
}

/**
 * 投降者士气全失：全军攻击下降一日 [推定]，用于 store 里投降后的战场惩罚。
 */
export const SURRENDER_PENALTY = 0.85;

/**
 * 单挑胜者如何处置败将 [推定]：
 * - 武艺差距大且败将忠诚不高 → 擒获（成为胜方俘虏，可招降）
 * - 败将忠诚极高 → 死战被斩
 * - 其余 → 败将脱身（体力归零但逃回本阵）
 */
export function duelOutcome(
  winner: General,
  loser: General,
  move: DuelMove,
  flee = false,
): 'capture' | 'kill' | 'escape' {
  if (flee) return 'escape';
  const gap = generalWar(winner) - generalWar(loser);
  const captureOdds = clamp(
    0.35 + gap / 120 - loser.loyalty / 400 + (move === 'tactic' ? 0.15 : 0),
    0.05,
    0.9,
  );
  if (loser.loyalty >= 95 && captureOdds < 0.5) return 'kill';
  return captureOdds > 0.45 ? 'capture' : 'escape';
}

export interface DuelStepResult {
  text: string;
  damageToDefender: number;
  damageToAttacker: number;
  selfDamage: number;
  winner?: 'attacker' | 'defender' | 'draw';
}

function damageRoll(
  s: GameState,
  a: General,
  d: General,
  move: DuelMove,
  items: ItemDef[],
): number {
  const war = generalWar(a);
  const ewar = generalWar(d);
  const atk = itemOf(items, a.weaponId)?.atk ?? 0;
  const def = itemOf(items, d.armorId)?.def ?? 0;
  const base = (move === 'probe' ? 1 : move === 'reckless' ? 3.2 : 2) * traitEffect(a).duel;
  const raw = (war * 0.24 + atk * 0.5) * base * (0.8 + nextRandom(s) * 0.4);
  const mitigated = raw * clamp(1 - def / 40 + (war - ewar) / 300, 0.25, 1.5);
  return Math.max(1, Math.round(mitigated));
}

function aiMoveChoice(
  s: GameState,
  ai: General,
  foe: General,
  aiHp: number,
  foeHp: number,
): DuelMove {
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

  if (playerMove === 'truce') {
    duel.winner = 'draw';
    duel.log.unshift('双方罢兵，不分胜负');
    return {
      text: '停战',
      damageToDefender: 0,
      damageToAttacker: 0,
      selfDamage: 0,
      winner: 'draw',
    };
  }

  if (playerMove === 'surrender') {
    duel.winner = playerSide === 'attacker' ? 'defender' : 'attacker';
    duel.retreated = playerSide;
    duel.log.unshift(`${player.key} 弃械认输`);
    return {
      text: '投降',
      damageToDefender: 0,
      damageToAttacker: 0,
      selfDamage: 0,
      winner: duel.winner,
    };
  }

  if (playerMove === 'flee') {
    const loss = weight(player, items) > 12 ? rngInt(s, 2, 6) : rngInt(s, 0, 3);
    if (playerSide === 'attacker') duel.attackerHp = Math.max(0, duel.attackerHp - loss);
    else duel.defenderHp = Math.max(0, duel.defenderHp - loss);
    duel.log.unshift(`${player.key} 撤退，体力 -${loss}`);
    duel.winner = playerSide === 'attacker' ? 'defender' : 'attacker';
    duel.retreated = playerSide;
    return {
      text: '撤退',
      damageToDefender: 0,
      damageToAttacker: 0,
      selfDamage: loss,
      winner: duel.winner,
    };
  }

  const aiMove = aiMoveChoice(
    s,
    ai,
    player,
    playerSide === 'attacker' ? duel.defenderHp : duel.attackerHp,
    playerSide === 'attacker' ? duel.attackerHp : duel.defenderHp,
  );

  if (playerMove === 'tactic') {
    // 停战/劝降：体力越低、智德越高越容易
    const playerHp = playerSide === 'attacker' ? duel.attackerHp : duel.defenderHp;
    const aiHp = playerSide === 'attacker' ? duel.defenderHp : duel.attackerHp;
    const odds = clamp(
      0.05 + ((ai.hp - aiHp) / ai.hp) * 0.6 + (player.int - ai.int) / 400,
      0.02,
      0.85,
    );
    if (nextRandom(s) < odds) {
      duel.winner = playerSide;
      duel.surrender = ai.id;
      duel.log.unshift(`${ai.key} 心服，愿降！`);
      return {
        text: '劝降成功',
        damageToDefender: 0,
        damageToAttacker: 0,
        selfDamage: 0,
        winner: duel.winner,
      };
    }
    duel.log.unshift('劝降失败');
    void playerHp;
    return { text: '劝降失败', damageToDefender: 0, damageToAttacker: 0, selfDamage: 0 };
  }

  let dmgToAi = 0;
  let dmgToPlayer = 0;
  let selfDamage = 0;

  const playerHits =
    nextRandom(s) < duelHitChance({ attacker: player, defender: ai, move: playerMove, items });
  if (playerHits) {
    dmgToAi = damageRoll(s, player, ai, playerMove, items);
  } else if (playerMove === 'reckless') {
    selfDamage = Math.max(1, Math.round(player.hp * 0.08));
  }

  const aiHits =
    nextRandom(s) < duelHitChance({ attacker: ai, defender: player, move: aiMove, items });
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
  bits.push(
    `${player.key} ${DUEL_MOVES[playerMove].name}${playerHits ? ` 命中 -${dmgToAi}` : ' 落空'}`,
  );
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
      duel.attackerHp > duel.defenderHp
        ? 'attacker'
        : duel.defenderHp > duel.attackerHp
          ? 'defender'
          : 'draw';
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

export interface DuelResolution {
  winnerId: GeneralId;
  loserId: GeneralId;
  result: 'kill' | 'capture' | 'yield' | 'flee';
  /** 结果说明，可直接写进战报 */
  text: string;
}

/** 君主败亡后由同势力德行最高者继位；无将可继则势力消亡 */
function succeedRuler(s: GameState, dead: General): void {
  const fid = dead.factionId;
  if (fid === undefined) return;
  const faction = s.factions[fid];
  if (!faction || faction.rulerId !== dead.id) return;
  const heir = s.generals
    .filter((g) => g.status === 'active' && g.factionId === fid && g.id !== dead.id)
    .sort((a, b) => b.virtue - a.virtue)[0];
  if (heir) {
    faction.rulerId = heir.id;
    heir.loyalty = 100;
    return;
  }
  if (factionCities(s, fid).length === 0) faction.alive = false;
}

/**
 * 把单挑结果落到武将身上 [推定]：
 * - 心服（劝降成功）→ 败将归顺胜方
 * - 主动撤退 / 脱身 → 体力见底但保住性命，留在本军
 * - 擒获 → 成为胜方俘虏，战后可招降
 * - 死战 → 阵亡；若是君主则传位
 */
export function resolveDuel(
  s: GameState,
  duel: DuelState,
  captiveCityId?: CityId,
): DuelResolution | null {
  applyDuelToGenerals(s, duel);
  if (!duel.winner || duel.winner === 'draw') return null;
  const winnerId = duel.winner === 'attacker' ? duel.attackerId : duel.defenderId;
  const loserId = duel.winner === 'attacker' ? duel.defenderId : duel.attackerId;
  const winner = s.generals[winnerId]!;
  const loser = s.generals[loserId]!;
  const loserSide = duel.winner === 'attacker' ? 'defender' : 'attacker';

  if (duel.surrender === loserId) {
    loser.status = 'active';
    if (winner.factionId !== undefined) loser.factionId = winner.factionId;
    loser.loyalty = 55;
    loser.hp = Math.max(20, loser.hp);
    loser.usedThisMonth = true;
    if (winner.location) loser.location = { ...winner.location };
    return { winnerId, loserId, result: 'yield', text: `${loser.key} 归顺 ${winner.key}` };
  }

  if (duel.retreated === loserSide) {
    loser.hp = Math.max(1, loser.hp);
    return { winnerId, loserId, result: 'flee', text: `${loser.key} 败走，保住性命` };
  }

  const outcome = duelOutcome(winner, loser, 'attack');
  if (outcome === 'escape') {
    loser.hp = Math.max(1, loser.hp);
    return { winnerId, loserId, result: 'flee', text: `${loser.key} 负伤脱身` };
  }
  if (outcome === 'capture') {
    loser.status = 'captured';
    loser.hp = Math.max(1, loser.hp);
    const where = captiveCityId ?? winner.location.cityId;
    if (where !== undefined) loser.location = { kind: 'city', cityId: where };
    return { winnerId, loserId, result: 'capture', text: `${loser.key} 被 ${winner.key} 生擒` };
  }
  loser.status = 'dead';
  loser.hp = 0;
  succeedRuler(s, loser);
  return { winnerId, loserId, result: 'kill', text: `${loser.key} 阵前殒命` };
}

/** 单挑结束后把体力写回武将；败者存亡由战果决定，不在此处直接判定 */
export function applyDuelToGenerals(s: GameState, duel: DuelState, winnerId?: GeneralId): void {
  const a = s.generals[duel.attackerId]!;
  const d = s.generals[duel.defenderId]!;
  a.hp = Math.max(0, Math.min(a.hp, duel.attackerHp));
  d.hp = Math.max(0, Math.min(d.hp, duel.defenderHp));
  void winnerId;
  a.wounded = true;
  d.wounded = true;
  void generalLevel;
}
