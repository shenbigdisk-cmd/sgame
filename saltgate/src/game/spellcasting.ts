/**
 * Spell resolution: validation, saving throws, damage/buff application and
 * the persistent effects that hang off creatures.
 */
import { applyDamage, heal, type CombatEvent } from "./combat";
import { hasEffect, savingThrow } from "./character";
import { SPELLS_BY_ID, type SpellDef } from "./data/spells";
import { CLASSES } from "./data/classes";
import type { Creature, EffectId } from "./types";
import type { Dice } from "./dice";

export interface CastContext {
  dice: Dice;
  caster: Creature;
  targets: Creature[];
  /** Centre of the effect (for areas). */
  tx: number;
  ty: number;
  /** All creatures on the map, needed for ally/area selection. */
  all: Creature[];
}

export interface CastResult {
  ok: boolean;
  reason?: string;
  events: CombatEvent[];
  /** Visual hint for the renderer. */
  fx?: { kind: string; x: number; y: number; radius: number; color: string; duration: number };
  /** Creature ids to spawn (animate dead). */
  spawn?: string[];
  /** Effects removed by dispel magic. */
  dispelled?: string[];
}

const schoolColor: Record<string, string> = {
  evocation: "#ff7a3c",
  invocation: "#ffb14a",
  alteration: "#9fe0c8",
  conjuration: "#c9a6ff",
  enchantment: "#ff9ad1",
  enchantmentx: "#ff9ad1",
  abjuration: "#8fd7ff",
  illusion: "#9ab6ff",
  necromancy: "#9fe04a",
  divination: "#e8d7a0",
};

export function spellLevelSlotsAvailable(c: Creature, level: number): number {
  const idx = level - 1;
  if (idx < 0 || idx >= c.slots.max.length) return 0;
  return c.slots.max[idx] - c.slots.used[idx];
}

/** Can this creature cast this spell right now? */
export function canCast(c: Creature, spellId: string): { ok: boolean; reason?: string } {
  const spell = SPELLS_BY_ID[spellId];
  if (!spell) return { ok: false, reason: "Unknown spell." };
  if (c.dead) return { ok: false, reason: "The dead cast no spells." };
  if (!CLASSES[c.cls].caster) return { ok: false, reason: `${c.name} cannot cast spells.` };
  if (hasEffect(c, "silence") && spell.verbal) return { ok: false, reason: `${c.name} is silenced.` };
  const mem = c.memorised[spell.level - 1] ?? [];
  if (!mem.includes(spellId)) return { ok: false, reason: `No ${spell.name} memorised.` };
  if (spellLevelSlotsAvailable(c, spell.level) <= 0) return { ok: false, reason: `No level ${spell.level} slots left.` };
  return { ok: true };
}

/** Consume a memorised copy and one slot. */
export function consumeSpell(c: Creature, spellId: string): void {
  const spell = SPELLS_BY_ID[spellId];
  if (!spell) return;
  const mem = c.memorised[spell.level - 1] ?? [];
  const idx = mem.indexOf(spellId);
  if (idx >= 0) mem.splice(idx, 1);
  c.slots.used[spell.level - 1] = Math.min(c.slots.max[spell.level - 1], (c.slots.used[spell.level - 1] ?? 0) + 1);
}

function damageDice(spell: SpellDef, level: number): string {
  if (spell.id === "fireball" || spell.id === "lightningBolt") return `${Math.min(10, level)}d6`;
  if (spell.id === "magicMissile") return `${Math.floor((level + 1) / 2)}d4+${Math.floor((level + 1) / 2)}`;
  if (spell.id === "burningHands") return `1d3+${Math.min(6, 2 * level)}`;
  if (spell.id === "cloudkill") return "1d10";
  return spell.damage ?? "1d6";
}

/** Resolve a cast. Assumes the caster has already paid the spell slot. */
export function resolveCast(ctx: CastContext): CastResult {
  const { caster, targets, dice } = ctx;
  const spell = SPELLS_BY_ID[caster.casting?.spell ?? ""] ?? SPELLS_BY_ID["magicMissile"];
  const events: CombatEvent[] = [];
  const level = caster.level;
  const color = schoolColor[spell.school] ?? "#b49bff";
  const fx = { kind: spell.id, x: ctx.tx, y: ctx.ty, radius: spell.radius ?? 1.5, color, duration: 0.9 };

  events.push({ kind: "text", text: `${caster.name} casts ${spell.name}.`, actorId: caster.id });

  // --- utility spells
  if (spell.id === "cureLightWounds" || spell.id === "cureSeriousWounds" || spell.id === "cureCriticalWounds") {
    const amount = dice.roll(damageDice(spell, level)).total;
    const target = targets[0] ?? caster;
    events.push(...heal(target, amount, caster.id));
    return { ok: true, events, fx: { ...fx, kind: "heal", color: "#8fe3a0", x: target.x, y: target.y } };
  }
  if (spell.id === "dispelMagic") {
    const dispelled: string[] = [];
    for (const t of targets) {
      const alive: typeof t.effects = [];
      for (const eff of t.effects) {
        const d20 = dice.die(20);
        const success = d20 + level * 0.5 >= 11 + eff.level * 0.5;
        if (success) {
          dispelled.push(`${t.name}:${eff.id}`);
          events.push({ kind: "text", text: `${t.name}'s ${eff.id} is dispelled.`, targetId: t.id });
        } else alive.push(eff);
      }
      t.effects = alive;
    }
    return { ok: true, events, fx, dispelled };
  }
  if (spell.id === "animateDead") {
    return { ok: true, events, spawn: ["skeleton_servant"], fx: { ...fx, kind: "animate", color: "#9fe04a" } };
  }

  // --- buffs and debuffs
  if (spell.buff) {
    const isHostile = ["sleep", "hold", "silence", "slow", "entangle", "stun", "blind", "fear", "charm", "confusion"].includes(spell.buff);
    for (const t of targets) {
      if (isHostile && spell.save) {
        const { need, bonus } = savingThrow(t, spell.save);
        const natural = dice.die(20);
        const saved = natural + bonus >= need || natural === 20;
        events.push({
          kind: "save",
          text: `${t.name} ${saved ? "resists" : "is caught by"} ${spell.name} (${natural}+${bonus} vs ${need}).`,
          targetId: t.id,
          roll: { natural, adjusted: natural + bonus, needed: need, hit: saved, critical: false, fumble: false },
        });
        if (saved) continue;
      }
      const duration = spell.duration ?? 20;
      addEffect(t, spell.buff, duration, level, caster.id, spell.id === "mirrorImage" ? 4 : undefined);
      events.push({ kind: "effect", text: `${t.name} is affected by ${spell.name}.`, targetId: t.id });
    }
    return { ok: true, events, fx };
  }

  // --- damage spells
  if (spell.damage || spell.id === "magicMissile") {
    const notation = damageDice(spell, level);
    for (const t of targets) {
      const roll = dice.roll(notation);
      let amount = roll.total;
      if (spell.id === "cloudkill" && t.level < 6 && !t.dead) {
        // cloudkill slays weak creatures outright on a failed save
        const { need, bonus } = savingThrow(t, "spell");
        const natural = dice.die(20);
        if (natural + bonus < need) {
          events.push({ kind: "death", text: `${t.name} chokes and dies in the cloud.`, targetId: t.id });
          t.hp = 0;
          t.dead = true;
          continue;
        }
      }
      events.push(
        ...applyDamage(dice, t, amount, (spell.damageType ?? "magic") as never, {
          source: caster.id,
          save: spell.save ? { kind: spell.save, forHalf: spell.saveEffect === "half", forNone: spell.saveEffect === "none" } : undefined,
          text: `${t.name} is struck by ${spell.name} for ${amount}.`,
        }),
      );
    }
    return { ok: true, events, fx };
  }

  return { ok: true, events, fx };
}

export function addEffect(target: Creature, id: EffectId, duration: number, level: number, source?: string, stacks?: number): void {
  const existing = target.effects.find((e) => e.id === id);
  if (existing) {
    existing.remaining = Math.max(existing.remaining, duration);
    existing.level = Math.max(existing.level, level);
    if (stacks) existing.stacks = stacks;
    return;
  }
  target.effects.push({ id, remaining: duration, level, source, stacks });
}

export function removeEffect(target: Creature, id: EffectId): void {
  target.effects = target.effects.filter((e) => e.id !== id);
}

/** Tick durations; returns ids of effects that expired this frame. */
export function tickEffects(c: Creature, dt: number): EffectId[] {
  const expired: EffectId[] = [];
  for (const e of c.effects) {
    if (!Number.isFinite(e.remaining)) continue;
    e.remaining -= dt;
    if (e.remaining <= 0) expired.push(e.id);
  }
  if (expired.length) c.effects = c.effects.filter((e) => e.remaining > 0);
  return expired;
}

/** Rest: refill HP and spell slots. */
export function restParty(party: Creature[]): CombatEvent[] {
  const events: CombatEvent[] = [];
  for (const c of party) {
    if (c.dead) continue;
    c.hp = c.hpMax;
    c.slots.used = c.slots.max.map(() => 0);
    c.effects = [];
    events.push({ kind: "heal", text: `${c.name} rests and recovers.`, targetId: c.id });
  }
  return events;
}

/** Refill the memorised list from known spells. */
export function memoriseAll(c: Creature): void {
  c.memorised = c.slots.max.map((count, idx) => {
    const level = idx + 1;
    const options = c.known.filter((id) => SPELLS_BY_ID[id]?.level === level);
    const chosen: string[] = [];
    for (let i = 0; i < count; i++) {
      if (!options.length) break;
      chosen.push(options[i % options.length]);
    }
    return chosen;
  });
}

/** The "spellbook" UI shows this. */
export function knownByLevel(c: Creature): Array<{ level: number; spells: SpellDef[] }> {
  const out: Array<{ level: number; spells: SpellDef[] }> = [];
  for (let l = 1; l <= 5; l++) {
    const spells = c.known.map((id) => SPELLS_BY_ID[id]).filter((s) => s && s.level === l);
    if (spells.length && (c.slots.max[l - 1] ?? 0) > 0) out.push({ level: l, spells });
  }
  return out;
}

export function memorisedOf(c: Creature, level: number): string[] {
  const counts = new Map<string, number>();
  for (const id of c.memorised[level - 1] ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()].flatMap(([id, n]) => Array(n).fill(id));
}

export function memorizeSpell(c: Creature, spellId: string): boolean {
  const spell = SPELLS_BY_ID[spellId];
  if (!spell) return false;
  const slots = c.slots.max[spell.level - 1] ?? 0;
  const mem = c.memorised[spell.level - 1] ?? (c.memorised[spell.level - 1] = []);
  const maxMem = slots - (c.slots.used[spell.level - 1] ?? 0);
  if (mem.length >= maxMem) return false;
  mem.push(spellId);
  return true;
}

export function unmemorizeSpell(c: Creature, spellId: string): boolean {
  const spell = SPELLS_BY_ID[spellId];
  if (!spell) return false;
  const mem = c.memorised[spell.level - 1] ?? [];
  const idx = mem.lastIndexOf(spellId);
  if (idx < 0) return false;
  mem.splice(idx, 1);
  return true;
}
