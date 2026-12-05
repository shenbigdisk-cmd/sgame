import type { SaveKind } from "./rules";
export type { SaveKind };

export type ClassId = "fighter" | "cleric" | "thief" | "mage" | "paladin" | "ranger" | "bard" | "druid";
export type ClassGroup = "warrior" | "priest" | "rogue" | "mage";
export type RaceId = "human" | "elf" | "halfElf" | "dwarf" | "halfling" | "gnome";
export type Alignment =
  | "lawful good"
  | "neutral good"
  | "chaotic good"
  | "lawful neutral"
  | "true neutral"
  | "chaotic neutral"
  | "lawful evil"
  | "neutral evil"
  | "chaotic evil";

export type DamageType = "slashing" | "piercing" | "crushing" | "missile" | "magic" | "fire" | "cold" | "acid" | "poison" | "electricity";

export interface AbilityScores {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export type AbilityKey = keyof AbilityScores;

export interface SavingThrows extends Record<SaveKind, number> {}

export type ItemSlot = "weapon" | "shield" | "armor" | "helmet" | "gauntlets" | "boots" | "cloak" | "ring" | "amulet" | "belt" | "quick";

export type ItemKind = "weapon" | "armor" | "shield" | "helmet" | "gauntlets" | "boots" | "cloak" | "ring" | "amulet" | "belt" | "potion" | "scroll" | "wand" | "misc" | "gold";

export type WeaponClass = "large sword" | "small sword" | "axe" | "blunt" | "polearm" | "bow" | "crossbow" | "dagger" | "sling" | "staff" | "flail" | "spear" | "dart" | "hammer" | "mace" | "club" | "katana" | "two-handed sword";

export interface WeaponProfile {
  kind: "melee" | "ranged" | "thrown";
  /** Damage dice against small/medium targets. */
  dmgSM: string;
  /** Damage dice against large targets. */
  dmgL: string;
  /** 2e speed factor. */
  speed: number;
  /** Weapon class for proficiency. */
  cls: WeaponClass;
  /** Number of hands. */
  hands: 1 | 2;
  /** Range in tiles (ranged/thrown only). */
  range?: number;
  /** Rate of fire per round for ranged weapons. */
  rate?: number;
  /** Damage type delivered on a hit. */
  dmgType: DamageType;
}

export interface ArmorProfile {
  /** Base AC, descending. */
  base: number;
  /** AC adjustments keyed by incoming damage type (negative = better). */
  vs?: Partial<Record<DamageType, number>>;
  /** Max DEX bonus allowed. */
  maxDex?: number;
  /** Arcane spell failure is not simulated, but heavy armour blocks thief skills. */
  stealthPenalty?: number;
  /** Strength requirement. */
  minStr?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  slot: ItemSlot;
  /** Base gold value. */
  value: number;
  /** Encumbrance in pounds. */
  weight: number;
  icon: string;
  desc: string;
  weapon?: WeaponProfile;
  armor?: ArmorProfile;
  /** Magical bonus applied to to-hit / damage or AC. */
  magic?: number;
  /** Bonus to saving throws. */
  saveBonus?: number;
  /** Bonus to area-effect saving throws (BG style 'AoE' bonus). */
  aoeBonus?: number;
  /** Ability bonuses while worn. */
  abilityBonus?: Partial<AbilityScores>;
  /** Extra effects while equipped (effect ids applied to the wearer). */
  grants?: string[];
  /** Potion / scroll effect id. */
  useSpell?: string;
  charges?: number;
  stackable?: boolean;
  /** Lore requirement to identify. */
  lore?: number;
  /** Usable only by these classes (empty = anyone). */
  classes?: ClassId[];
  /** Two-handed weapons block shields. */
  twoHanded?: boolean;
  /** Item rarity, for shop stocking. */
  rarity?: "common" | "uncommon" | "rare";
}

export interface InventoryItem {
  uid: string;
  defId: string;
  qty: number;
  identified: boolean;
  charges?: number;
}

export type EffectId =
  | "bless"
  | "prayer"
  | "haste"
  | "slow"
  | "sleep"
  | "hold"
  | "stun"
  | "shield"
  | "mirrorImage"
  | "stoneskin"
  | "blur"
  | "poison"
  | "disease"
  | "silence"
  | "blind"
  | "fear"
  | "charm"
  | "confusion"
  | "entangle"
  | "protectionFromEvil"
  | "strength"
  | "regeneration"
  | "fireResist"
  | "armorOfFaith"
  | "barkskin"
  | "invisibility"
  | "sanctuary"
  | "backstab"
  | "fatigue"
  | "magicResist"
  | "shieldOfFaith"
  | "heroism";

export interface ActiveEffect {
  id: EffectId;
  /** Seconds remaining; Infinity for permanent items. */
  remaining: number;
  /** Caster level, for scaling. */
  level: number;
  /** Source creature id, for attribution in the log. */
  source?: string;
  /** Stacking counter for things like mirror image. */
  stacks?: number;
}

export interface SpellSlots {
  /** Slots per spell level, index 0 = level 1. */
  max: number[];
  used: number[];
}

export interface Creature {
  id: string;
  name: string;
  /** Short title used on the portrait plate, e.g. "Cleric of the Salt". */
  title?: string;
  /** Portrait key. */
  portrait: string;
  /** Token art key (which procedural model to draw). */
  model: string;
  team: "party" | "enemy" | "neutral";
  race: RaceId;
  cls: ClassId;
  level: number;
  xp: number;
  abilities: AbilityScores;
  alignment: Alignment;
  hp: number;
  hpMax: number;
  ac: number;
  thac0: number;
  saves: SavingThrows;
  /** Position in world units (1 unit = 1 tile). */
  x: number;
  y: number;
  /** Facing in radians. */
  facing: number;
  /** Radius in tiles for collision. */
  radius: number;
  /** Size category, which picks which weapon damage column applies. */
  size?: "sm" | "lg";
  /** XP awarded for defeating this creature. */
  xpValue?: number;
  /** Morale, 2e style (2-20). Broken creatures flee. */
  morale?: number;
  /** Damage resistances as multipliers (0.5 = half damage, 1 = immune). */
  resist?: Partial<Record<DamageType, number>>;
  /** Salt trolls (and their kin) knit themselves back together. */
  regenerates?: boolean;
  /** Natural attacks for monsters (claws, bites, gate-blades) — one per round each. */
  monsterAttacks?: Array<{ name: string; dmg: string; type: DamageType; range?: number; special?: string }>;
  speed: number;
  /** Current destination, if moving. */
  dest?: { x: number; y: number };
  /** Path waypoints in world units. */
  path?: Array<{ x: number; y: number }>;
  /** Current action the creature is performing. */
  action?: CreatureAction;
  effects: ActiveEffect[];
  proficiencies: Record<string, number>;
  /** Equipped items by slot (item uids into inventory). */
  equipment: Partial<Record<ItemSlot, string>>;
  inventory: InventoryItem[];
  gold: number;
  /** Known spells (spell def ids). */
  known: string[];
  /** Memorised spells for today, by spell level. */
  memorised: string[][];
  slots: SpellSlots;
  /** Thief skills, percent. */
  skills?: Record<string, number>;
  /** Whether the creature has acted this round (AI bookkeeping). */
  nextAttackAt: number;
  /** Next spell cast allowed at (game seconds). */
  nextCastAt: number;
  ai?: EnemyAiProfile;
  /** Dialogue id this creature speaks with. */
  dialogue?: string;
  /** Loot table / fixed inventory ids. */
  loot?: string[];
  /** Corpses remain as scenery. */
  dead?: boolean;
  /** If true the creature is removed from the map when dead. */
  vanishOnDeath?: boolean;
  /** Non-combat scripted NPC behaviour. */
  script?: string;
  /** Kill/quest tag. */
  tag?: string;
  /** Rounds of spell casting left (prevents double casting). */
  casting?: { spell: string; remaining: number; target?: string };
  /** Frame-time accumulators. */
  flash?: number;
  hidden?: boolean;
  /** For party members: whether they are currently selected. */
  selected?: boolean;
  /** Order queue for party movement. */
  queuedPath?: Array<{ x: number; y: number }>;
}

export interface EnemyAiProfile {
  kind: "melee" | "ranged" | "caster" | "brute" | "skirmisher";
  aggression: number;
  /** Preferred distance in tiles. */
  preferredRange: number;
  /** Spell ids the creature can cast. */
  spells?: string[];
  /** Special ability used on a cooldown. */
  special?: string;
}

export type CreatureAction =
  | { type: "move" }
  | { type: "attack"; targetId: string }
  | { type: "cast"; spell: string; targetId?: string; tx?: number; ty?: number }
  | { type: "talk"; dialogue: string }
  | { type: "use"; itemUid: string; targetId?: string }
  | { type: "pickup"; groundId: string }
  | { type: "picklock"; objectId: string }
  | { type: "wait" };

export interface GroundItem {
  id: string;
  x: number;
  y: number;
  items: InventoryItem[];
  gold?: number;
}

export interface GameMapObject {
  id: string;
  kind: "door" | "chest" | "container" | "lever" | "trap" | "stairs" | "decor";
  x: number;
  y: number;
  w?: number;
  h?: number;
  name: string;
  open?: boolean;
  locked?: number;
  trap?: { damage: string; save: SaveKind; disarmed?: boolean };
  contents?: string[];
  gold?: number;
  /** Where stairs lead. */
  to?: { map: string; x: number; y: number };
  /** Interaction flag. */
  used?: boolean;
  /** Visual variant. */
  variant?: string;
  /** Requires a flag before it works. */
  needsFlag?: string;
  /** Sets a flag when used. */
  setsFlag?: string;
  /** The map definition this object was built from. */
  def?: unknown;
}

export interface PartyMemberSnapshot {
  id: string;
  name: string;
  hp: number;
  hpMax: number;
  portrait: string;
  level: number;
  cls: ClassId;
  effects: EffectId[];
  dead: boolean;
}
