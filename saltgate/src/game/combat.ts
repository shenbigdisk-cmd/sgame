/**
 * Combat resolution: attacks, damage, saving throws and healing.
 *
 * Pure-ish functions that take a Dice instance so every blow is deterministic
 * under a fixed seed. The world simulation is responsible for timing.
 */
import {
  abilityMods,
  resolveAttack,
  type AttackRoll,
} from "./rules";
import { CLASSES } from "./data/classes";
import { ITEMS } from "./data/items";
import {
  acAgainst,
  activeEffect,
  attackBonuses,
  attackThac0,
  computeAc,
  hasEffect,
  savingThrow,
  weaponItem,
} from "./character";
import type { Creature, DamageType, SaveKind, WeaponProfile } from "./types";
import type { Dice } from "./dice";

export type CombatEventKind =
  | "attackRoll"
  | "damage"
  | "heal"
  | "death"
  | "save"
  | "effect"
  | "text"
  | "miss"
  | "backstab"
  | "crit";

export interface CombatEvent {
  kind: CombatEventKind;
  text: string;
  actorId?: string;
  targetId?: string;
  amount?: number;
  roll?: AttackRoll;
  /** Screen-space hint for a floating number, placed by the renderer. */
  float?: { targetId: string; value: number; style: "damage" | "heal" | "miss" | "crit" | "info" };
}

export interface AttackOutcome {
  /** Whether the attack connected at all (dice-wise). */
  hit: boolean;
  crit: boolean;
  fumble: boolean;
  damage: number;
  events: CombatEvent[];
}

/** Choose the damage column from weapon vs target size. */
export function damageNotation(weapon: WeaponProfile | undefined, targetSize: "sm" | "lg"): string {
  if (!weapon) return "1d2"; // fists
  return targetSize === "lg" ? weapon.dmgL : weapon.dmgSM;
}

/** Backstab multiplier for a thief/ranger striking from hiding. */
export function backstabMultiplier(c: Creature): number {
  const table = CLASSES[c.cls].backstab;
  if (!table) return 1;
  return table[Math.max(0, Math.min(table.length - 1, c.level - 1))] ?? 1;
}

export function isCaster(c: Creature): boolean {
  return !!CLASSES[c.cls].caster;
}

/**
 * Attack a single target one time. Assumes timing/readiness is handled by the
 * world; this only resolves the blow.
 */
export function attack(
  dice: Dice,
  attacker: Creature,
  target: Creature,
  opts: { ranged?: boolean; backstab?: boolean; thac0Mod?: number; acMod?: number; naturalIndex?: number } = {},
): AttackOutcome {
  const events: CombatEvent[] = [];
  const equipped = weaponItem(attacker);
  // a monster's own claws and bites take precedence over its equipment
  const claw = attacker.monsterAttacks?.[opts.naturalIndex ?? 0];
  const weapon = claw
    ? ({
        kind: (claw.range ?? 0) > 1 ? "ranged" : "melee",
        dmgSM: claw.dmg,
        dmgL: claw.dmg,
        speed: 5,
        cls: "club",
        hands: 1,
        dmgType: claw.type,
      } as WeaponProfile)
    : equipped?.def.weapon;
  const bonuses = attackBonuses(attacker, weapon);
  const thac0 = attackThac0(attacker, weapon) - (opts.thac0Mod ?? 0);
  const dmgType = weapon?.dmgType ?? "crushing";
  const ac = acAgainst(target, dmgType) + (opts.acMod ?? 0);

  const natural = dice.die(20);
  const flat = resolveAttack(natural, thac0, ac, bonuses.toHit);

  if (!flat.hit) {
    events.push({
      kind: "miss",
      text: `${attacker.name} misses ${target.name}${flat.fumble ? " — a stumble!" : ""}.`,
      actorId: attacker.id,
      targetId: target.id,
      roll: flat,
      float: { targetId: target.id, value: 0, style: "miss" },
    });
    return { hit: false, crit: false, fumble: flat.fumble, damage: 0, events };
  }

  const size = target.size ?? (target.radius > 0.5 ? "lg" : "sm");
  const notation = damageNotation(weapon, size);
  const dr = dice.roll(notation);
  let damage = dr.total + bonuses.dmg;
  let critText = "";
  if (flat.critical) {
    // 2e has no default crit; we use a campaign rule of double damage
    damage = Math.max(1, Math.floor(damage * 2));
    critText = " Critical hit!";
  }
  if (opts.backstab) {
    const mult = backstabMultiplier(attacker);
    if (mult > 1) {
      damage = Math.floor(damage * mult);
      critText = ` Backstab ×${mult}!`;
      events.push({
        kind: "backstab",
        text: `${attacker.name} drives a blade into ${target.name}'s back!`,
        actorId: attacker.id,
        targetId: target.id,
      });
    }
    // a backstab breaks stealth
    const inv = activeEffect(attacker, "invisibility");
    if (inv) inv.remaining = 0;
    attacker.effects = attacker.effects.filter((e) => e.id !== "invisibility");
  }
  damage = Math.max(1, damage);

  // creature resistances (wraiths shrug off steel, the drowned ignore cold).
  // Enchanted weapons partly ignore them, so a +1 blade still bites.
  const res = target.resist?.[dmgType];
  let resText = "";
  if (typeof res === "number" && res > 0) {
    const magic = equipped?.def.magic ?? 0;
    const effective = Math.max(0, res - magic * 0.15);
    const before = damage;
    damage = effective >= 1 ? 0 : Math.max(1, Math.floor(damage * effective));
    if (damage === 0) resText = " Nothing of it lands.";
    else if (damage < before) resText = magic > 0 ? " The enchantment finds a way through." : " It shrugs off the worst of it.";
  }

  events.push({
    kind: "attackRoll",
    text: `${attacker.name} hits ${target.name} (${flat.natural} vs AC ${ac}): ${damage} damage.${critText}${resText}`,
    actorId: attacker.id,
    targetId: target.id,
    roll: flat,
    amount: damage,
    float: { targetId: target.id, value: damage, style: flat.critical ? "crit" : "damage" },
  });
  if (damage === 0) return { hit: true, crit: flat.critical, fumble: false, damage: 0, events };

  // elemental resistance from effects
  if (dmgType === "fire" && hasEffect(target, "fireResist")) damage = Math.floor(damage / 2);
  if (dmgType === "magic" && hasEffect(target, "magicResist")) {
    if (dice.chance(30)) {
      events.push({ kind: "text", text: `${target.name} shrugs off the magic.`, targetId: target.id });
      return { hit: true, crit: flat.critical, fumble: false, damage: 0, events };
    }
  }

  target.hp = Math.max(0, target.hp - damage);
  target.flash = 0.25;
  const dead = target.hp <= 0;
  if (dead) {
    target.dead = true;
    events.push({
      kind: "death",
      text: `${target.name} collapses.`,
      actorId: attacker.id,
      targetId: target.id,
    });
  }
  return { hit: true, crit: flat.critical, fumble: false, damage, events };
}

/** Direct damage with a damage type (spells, traps, falling). */
export function applyDamage(
  dice: Dice,
  target: Creature,
  amount: number,
  dmgType: DamageType,
  opts: { source?: string; save?: { kind: SaveKind; forHalf?: boolean; forNone?: boolean }; text?: string } = {},
): CombatEvent[] {
  const events: CombatEvent[] = [];
  let dmg = amount;
  const res = target.resist?.[dmgType];
  if (typeof res === "number" && res > 0) dmg = res >= 1 ? 0 : Math.floor(dmg * res);
  if (dmgType === "fire" && hasEffect(target, "fireResist")) dmg = Math.floor(dmg / 2);
  if (opts.save) {
    const { need, bonus } = savingThrow(target, opts.save.kind);
    const natural = dice.die(20);
    const saved = natural + bonus >= need || natural === 20;
    events.push({
      kind: "save",
      text: `${target.name} ${saved ? "saves" : "fails"} vs ${opts.save.kind} (${natural}+${bonus} vs ${need}).`,
      targetId: target.id,
      roll: { natural, adjusted: natural + bonus, needed: need, hit: saved, critical: false, fumble: false },
    });
    if (saved) {
      if (opts.save.forNone) dmg = 0;
      else if (opts.save.forHalf) dmg = Math.floor(dmg / 2);
    }
  }
  if (dmg > 0) {
    target.hp = Math.max(0, target.hp - dmg);
    target.flash = 0.3;
    events.push({
      kind: "damage",
      text: opts.text ?? `${target.name} takes ${dmg} ${dmgType} damage.`,
      actorId: opts.source,
      targetId: target.id,
      amount: dmg,
      float: { targetId: target.id, value: dmg, style: "damage" },
    });
    if (target.hp <= 0 && !target.dead) {
      target.dead = true;
      events.push({ kind: "death", text: `${target.name} falls.`, targetId: target.id });
    }
  }
  return events;
}

export function heal(target: Creature, amount: number, source?: string): CombatEvent[] {
  const before = target.hp;
  target.hp = Math.min(target.hpMax, target.hp + amount);
  const healed = target.hp - before;
  if (healed <= 0) return [];
  return [
    {
      kind: "heal",
      text: `${target.name} is healed for ${healed}.`,
      targetId: target.id,
      actorId: source,
      amount: healed,
      float: { targetId: target.id, value: healed, style: "heal" },
    },
  ];
}

/** Simple 2e reaction check, used by dialogue choices. */
export function reactionCheck(dice: Dice, c: Creature, mod = 0): number {
  const cha = abilityMods(c.abilities).reaction;
  return dice.die(20) + cha + mod;
}

/** Effective AC shown in the HUD, with all situational effects folded in. */
export function effectiveAc(c: Creature): number {
  return computeAc(c).total;
}

export function weaponMagicBonus(c: Creature): number {
  return weaponItem(c)?.def.magic ?? 0;
}

export function itemName(defId: string): string {
  return ITEMS[defId]?.name ?? defId;
}
