import type { ClassId, EffectId } from "../types";
import type { SaveKind } from "../rules";

export type SpellTargeting = "self" | "single" | "ally" | "area" | "projectile" | "ray" | "special";

export interface SpellDef {
  id: string;
  name: string;
  /** Spell level 1..5. */
  level: number;
  school: "alteration" | "conjuration" | "divination" | "enchantment" | "evocation" | "illusion" | "necromancy" | "abjuration" | "invocation";
  classes: Array<ClassId | "druid" | "paladin" | "ranger">;
  /** Casting time in game seconds. A 2e round is 6s / 10 segments. */
  castTime: number;
  /** Range in tiles. */
  range: number;
  /** Radius in tiles for area spells. */
  radius?: number;
  /** Duration in seconds; 0 = instant. */
  duration?: number;
  save?: SaveKind;
  saveEffect?: "half" | "none" | "negate";
  targeting: SpellTargeting;
  description: string;
  /** Icons are a glyph + palette key. */
  glyph: string;
  /** Applied as a persistent effect when the spell is a buff. */
  buff?: EffectId;
  /** Damage dice, if the spell deals damage. */
  damage?: string;
  /** Damage type. */
  damageType?: "fire" | "cold" | "acid" | "electricity" | "magic" | "poison";
  /** Requires a free hand / verbal component (silenced casters cannot cast). */
  verbal?: boolean;
}

const C = (s: SpellDef) => ({ verbal: true, ...s });

export const SPELLS: SpellDef[] = [
  /* ------------------------------------------------------------- cleric 1 */
  C({
    id: "cureLightWounds", name: "Cure Light Wounds", level: 1, school: "necromancy", classes: ["cleric", "druid", "paladin", "ranger"],
    castTime: 1.2, range: 1, targeting: "ally", glyph: "cross", description: "Heals 1d8+2 hit points by laying on hands.",
    damage: "1d8+2", damageType: "magic",
  }),
  C({
    id: "bless", name: "Bless", level: 1, school: "conjuration", classes: ["cleric", "paladin"],
    castTime: 1.8, range: 6, radius: 5, duration: 30, targeting: "self", glyph: "sun",
    description: "+1 to attack rolls and saving throws for the party within the radius.", buff: "bless",
  }),
  C({
    id: "command", name: "Command", level: 1, school: "enchantment", classes: ["cleric"],
    castTime: 1.0, range: 6, duration: 2.5, save: "spell", saveEffect: "negate", targeting: "single", glyph: "voice",
    description: "One word of divine authority stuns a single creature for a few seconds.", buff: "stun",
  }),
  C({
    id: "protectionFromEvil", name: "Protection from Evil", level: 1, school: "abjuration", classes: ["cleric", "paladin", "mage"],
    castTime: 1.6, range: 1, duration: 40, targeting: "self", glyph: "ward",
    description: "-2 AC and +2 to saving throws against evil creatures.", buff: "protectionFromEvil",
  }),
  C({
    id: "magicMissile", name: "Magic Missile", level: 1, school: "invocation", classes: ["mage", "bard"],
    castTime: 1.0, range: 14, targeting: "single", glyph: "dart", description: "Unerring bolts of force. One missile, plus one every two levels.",
    damage: "1d4+1", damageType: "magic",
  }),
  C({
    id: "sleep", name: "Sleep", level: 1, school: "enchantment", classes: ["mage", "bard"],
    castTime: 1.2, range: 12, radius: 4, duration: 20, save: "spell", saveEffect: "negate", targeting: "area", glyph: "moon",
    description: "Creatures of 4+1 HD or less fall into magical slumber.", buff: "sleep",
  }),
  C({
    id: "shield", name: "Shield", level: 1, school: "abjuration", classes: ["mage", "bard"],
    castTime: 0.8, range: 0, duration: 40, targeting: "self", glyph: "shield", description: "AC 4 against missiles and 2 better overall. Blocks Magic Missile.",
    buff: "shield",
  }),
  C({
    id: "burningHands", name: "Burning Hands", level: 1, school: "alteration", classes: ["mage", "bard"],
    castTime: 0.8, range: 2, radius: 2, targeting: "area", glyph: "flame", description: "A fan of flame from the caster's palms. 1d3+2 per level to a cap.",
    damage: "1d3", damageType: "fire", save: "breath", saveEffect: "half",
  }),
  C({
    id: "entangle", name: "Entangle", level: 1, school: "alteration", classes: ["druid", "ranger"],
    castTime: 1.6, range: 12, radius: 4, duration: 20, save: "spell", saveEffect: "negate", targeting: "area", glyph: "vine",
    description: "Grasses and roots grasp at creatures in the area, holding them fast.", buff: "entangle",
  }),
  /* ------------------------------------------------------------- cleric 2 */
  C({
    id: "holdPerson", name: "Hold Person", level: 2, school: "enchantment", classes: ["cleric", "mage", "druid"],
    castTime: 1.8, range: 10, radius: 3, duration: 12, save: "spell", saveEffect: "negate", targeting: "area", glyph: "chains",
    description: "Paralyses up to three humanoid creatures.", buff: "hold",
  }),
  C({
    id: "silence", name: "Silence, 15' Radius", level: 2, school: "alteration", classes: ["cleric", "bard"],
    castTime: 1.6, range: 10, radius: 3, duration: 25, save: "spell", saveEffect: "negate", targeting: "area", glyph: "hush",
    description: "No sound, and no spells with a verbal component, may be cast within the area.", buff: "silence",
  }),
  C({
    id: "spiritualHammer", name: "Spiritual Hammer", level: 2, school: "invocation", classes: ["cleric"],
    castTime: 1.8, range: 8, duration: 30, targeting: "single", glyph: "hammer", description: "A spectral warhammer strikes as if thrown by the caster.",
    damage: "2d4+1", damageType: "magic",
  }),
  C({
    id: "mirrorImage", name: "Mirror Image", level: 2, school: "illusion", classes: ["mage", "bard"],
    castTime: 1.0, range: 0, duration: 40, targeting: "self", glyph: "mirror", description: "Illusory duplicates confuse attackers. Each blow may strike a figment.",
    buff: "mirrorImage",
  }),
  C({
    id: "blur", name: "Blur", level: 2, school: "illusion", classes: ["mage", "bard"],
    castTime: 1.0, range: 0, duration: 30, targeting: "self", glyph: "blur", description: "Your outline smears. Attackers suffer a penalty to hit.", buff: "blur",
  }),
  C({
    id: "acidArrow", name: "Melf's Acid Arrow", level: 2, school: "conjuration", classes: ["mage", "bard"],
    castTime: 1.2, range: 16, targeting: "single", glyph: "acid", description: "A bolt of acid burns on impact and again a moment later.",
    damage: "2d4", damageType: "acid",
  }),
  C({
    id: "barkskin", name: "Barkskin", level: 2, school: "alteration", classes: ["druid", "ranger"],
    castTime: 1.6, range: 1, duration: 40, targeting: "ally", glyph: "bark", description: "Skin hardens like old oak, improving AC by 2.", buff: "barkskin",
  }),
  C({
    id: "cureSeriousWounds", name: "Cure Serious Wounds", level: 3, school: "necromancy", classes: ["cleric", "druid", "paladin", "ranger"],
    castTime: 1.8, range: 1, targeting: "ally", glyph: "cross", description: "Heals 3d8+6 hit points.", damage: "3d8+6", damageType: "magic",
  }),
  /* ------------------------------------------------------------- cleric 3 */
  C({
    id: "prayer", name: "Prayer", level: 3, school: "conjuration", classes: ["cleric"],
    castTime: 2.0, range: 0, radius: 6, duration: 30, targeting: "self", glyph: "sun", description: "Allies gain +1 to hit and saves; enemies suffer -1.",
    buff: "prayer",
  }),
  C({
    id: "animateDead", name: "Animate Dead", level: 3, school: "necromancy", classes: ["cleric"],
    castTime: 3.0, range: 4, duration: 60, targeting: "special", glyph: "skull", description: "Raises a skeletal warrior to fight for you. It does not last forever.",
  }),
  C({
    id: "dispelMagic", name: "Dispel Magic", level: 3, school: "abjuration", classes: ["cleric", "mage", "bard", "druid"],
    castTime: 2.0, range: 12, radius: 4, targeting: "area", glyph: "rune", description: "Strips magical effects from creatures in the area.",
  }),
  C({
    id: "fireball", name: "Fireball", level: 3, school: "invocation", classes: ["mage"],
    castTime: 2.0, range: 16, radius: 4, targeting: "area", glyph: "fireball", description: "A bead of flame that blooms into a roaring sphere. 1d6 per level, capped at 10d6.",
    damage: "1d6", damageType: "fire", save: "spell", saveEffect: "half",
  }),
  C({
    id: "haste", name: "Haste", level: 3, school: "alteration", classes: ["mage", "bard"],
    castTime: 1.8, range: 6, radius: 4, duration: 20, targeting: "area", glyph: "hourglass", description: "Allies move and attack at double speed.", buff: "haste",
  }),
  C({
    id: "slow", name: "Slow", level: 3, school: "alteration", classes: ["mage", "bard"],
    castTime: 1.8, range: 12, radius: 4, duration: 20, save: "spell", saveEffect: "negate", targeting: "area", glyph: "hourglass", description: "Enemies are dragged down to half speed.",
    buff: "slow",
  }),
  C({
    id: "lightningBolt", name: "Lightning Bolt", level: 3, school: "invocation", classes: ["mage"],
    castTime: 1.8, range: 20, targeting: "ray", glyph: "bolt", description: "A spear of lightning 1d6 per level, capped at 10d6.",
    damage: "1d6", damageType: "electricity", save: "spell", saveEffect: "half",
  }),
  /* ------------------------------------------------------------- cleric 4-5 */
  C({
    id: "cureCriticalWounds", name: "Cure Critical Wounds", level: 4, school: "necromancy", classes: ["cleric", "druid"],
    castTime: 2.0, range: 1, targeting: "ally", glyph: "cross", description: "Heals 3d8+8 hit points and closes the worst of the wounds.",
    damage: "3d8+8", damageType: "magic",
  }),
  C({
    id: "freedom", name: "Free Action", level: 4, school: "abjuration", classes: ["cleric", "ranger"],
    castTime: 1.8, range: 1, duration: 40, targeting: "ally", glyph: "ward", description: "The target cannot be held, slowed or entangled.", buff: "magicResist",
  }),
  C({
    id: "stoneskin", name: "Stoneskin", level: 4, school: "alteration", classes: ["mage"],
    castTime: 2.2, range: 1, duration: 60, targeting: "ally", glyph: "stone", description: "Skin like granite absorbs the next several blows.", buff: "stoneskin",
  }),
  C({
    id: "iceStorm", name: "Ice Storm", level: 4, school: "invocation", classes: ["mage"],
    castTime: 2.0, range: 14, radius: 4, targeting: "area", glyph: "ice", description: "Hail and sleet hammer the area. 2d10 crushing, no save.", damage: "2d10", damageType: "cold",
  }),
  C({
    id: "flameStrike", name: "Flame Strike", level: 5, school: "invocation", classes: ["cleric"],
    castTime: 2.4, range: 12, radius: 2, targeting: "area", glyph: "flame", description: "A pillar of holy fire. 6d8 damage, save for half.",
    damage: "6d8", damageType: "fire", save: "spell", saveEffect: "half",
  }),
  C({
    id: "cloudkill", name: "Cloudkill", level: 5, school: "conjuration", classes: ["mage"],
    castTime: 2.4, range: 14, radius: 4, duration: 10, save: "spell", saveEffect: "negate", targeting: "area", glyph: "cloud",
    description: "A creeping cloud of poison. Creatures of less than 6 HD die outright.", damage: "1d10", damageType: "poison",
  }),
];

export const SPELLS_BY_ID: Record<string, SpellDef> = Object.fromEntries(SPELLS.map((s) => [s.id, s]));

export function spellsForClass(cls: ClassId, _level: number): SpellDef[] {
  return SPELLS.filter((s) => s.classes.includes(cls) && s.level <= maxLevelForClass(cls));
}

function maxLevelForClass(cls: ClassId): number {
  if (cls === "mage" || cls === "cleric" || cls === "druid") return 5;
  if (cls === "bard") return 4;
  if (cls === "paladin" || cls === "ranger") return 3;
  return 0;
}

/** The handful of spells every caster of a class starts knowing. */
export const STARTING_SPELLS: Partial<Record<ClassId, string[]>> = {
  mage: ["magicMissile", "shield", "sleep", "burningHands", "mirrorImage", "blur", "acidArrow"],
  bard: ["magicMissile", "shield", "sleep", "mirrorImage", "blur"],
  cleric: ["cureLightWounds", "bless", "command", "protectionFromEvil", "holdPerson", "spiritualHammer"],
  druid: ["cureLightWounds", "entangle", "barkskin", "holdPerson"],
  paladin: ["cureLightWounds", "bless"],
  ranger: ["cureLightWounds", "entangle"],
};

export function spellGlyphColor(spell: SpellDef): string {
  switch (spell.damageType) {
    case "fire": return "#ff7a3c";
    case "cold": return "#8fd7ff";
    case "acid": return "#9fe04a";
    case "electricity": return "#ffe14a";
    case "poison": return "#b7e24a";
    default: return "#b49bff";
  }
}
