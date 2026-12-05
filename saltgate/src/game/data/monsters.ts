/**
 * Monster Manual for the Salt Coast.
 *
 * Each entry is close to a classic 2e stat block: hit dice, AC, THAC0, damage,
 * movement, morale, XP value, special abilities. `spawn` turns a block into a
 * live Creature with rolled hit points.
 */
import { createCreature, seedProficiencies } from "../character";
import type { AbilityScores, Alignment, Creature, DamageType, EnemyAiProfile, RaceId } from "../types";
import { addItem, equip } from "../character";
import { Dice } from "../dice";

export interface MonsterAttack {
  name: string;
  dmg: string;
  type: DamageType;
  /** Tiles. */
  range?: number;
  /** Chance to inflict a special on a hit, percent. */
  special?: "poison" | "paralysis" | "disease" | "drain" | "burn";
}

export interface MonsterDef {
  id: string;
  name: string;
  /** Plural used for groups in the log. */
  plural: string;
  tags: string[];
  /** Hit dice, e.g. "2+1". */
  hd: string;
  ac: number;
  thac0: number;
  attacks: MonsterAttack[];
  move: number;
  xp: number;
  morale: number;
  size: "sm" | "lg";
  alignment: Alignment;
  /** Monster "level" for saving throws and spell resistance checks. */
  level: number;
  abilities: AbilityScores;
  ai: EnemyAiProfile;
  model: string;
  special?: string[];
  spells?: string[];
  boss?: boolean;
  loot?: string[];
  /** Optional equipment template: item ids equipped on spawn. */
  equipment?: string[];
  /** Resistances by damage type (fraction of damage removed). */
  resist?: Partial<Record<DamageType, number>>;
  /** HP of a typical specimen, used for the bestiary display. */
  hp?: string;
  blurb?: string;
}

const A = (str: number, dex: number, con: number, int = 8, wis = 8, cha = 8): AbilityScores => ({ str, dex, con, int, wis, cha });

export const MONSTERS: MonsterDef[] = [
  {
    id: "salt_rat",
    name: "Salt Rat",
    plural: "salt rats",
    tags: ["animal", "vermin"],
    hd: "1/2",
    ac: 7,
    thac0: 20,
    attacks: [{ name: "bite", dmg: "1d3", type: "piercing", special: "disease" }],
    move: 12,
    xp: 15,
    morale: 8,
    size: "sm",
    alignment: "true neutral",
    level: 1,
    abilities: A(5, 13, 6, 2),
    ai: { kind: "melee", aggression: 0.45, preferredRange: 0 },
    model: "rat",
    hp: "1",
    blurb: "Big as a dog and twice as mean, drawn to the salt-wagons from the deep dunes.",
  },
  {
    id: "kobold",
    name: "Kobold",
    plural: "kobolds",
    tags: ["humanoid", "reptilian"],
    hd: "1/2",
    ac: 7,
    thac0: 20,
    attacks: [{ name: "spear", dmg: "1d6", type: "piercing" }],
    move: 6,
    xp: 15,
    morale: 7,
    size: "sm",
    alignment: "lawful evil",
    level: 1,
    abilities: A(8, 12, 8, 7),
    ai: { kind: "skirmisher", aggression: 0.5, preferredRange: 1.5 },
    model: "kobold",
    blurb: "Yapping tunnel-dwellers that fight in packs and run when the pack breaks.",
  },
  {
    id: "gnoll",
    name: "Gnoll",
    plural: "gnolls",
    tags: ["humanoid"],
    hd: "2",
    ac: 5,
    thac0: 19,
    attacks: [{ name: "battle axe", dmg: "1d8", type: "slashing" }],
    move: 9,
    xp: 65,
    morale: 12,
    size: "lg",
    alignment: "chaotic evil",
    level: 2,
    abilities: A(15, 10, 13, 6),
    ai: { kind: "melee", aggression: 0.85, preferredRange: 0 },
    model: "gnoll",
    equipment: ["battle_axe", "hide_armor", "helm_leather"],
    blurb: "Hyena-headed raiders of the salt road. They carry axes made for splitting doors, and use them on people.",
  },
  {
    id: "bandit",
    name: "Bandit",
    plural: "bandits",
    tags: ["humanoid", "human"],
    hd: "1",
    ac: 7,
    thac0: 20,
    attacks: [{ name: "short sword", dmg: "1d6", type: "slashing" }],
    move: 12,
    xp: 35,
    morale: 11,
    size: "sm",
    alignment: "chaotic neutral",
    level: 1,
    abilities: A(12, 12, 11, 9, 9, 9),
    ai: { kind: "melee", aggression: 0.7, preferredRange: 0 },
    model: "bandit",
    equipment: ["short_sword", "leather_armor", "helm_leather"],
    loot: ["potion_heal"],
    blurb: "Deserters and farmhands with sharp things. Dangerous in numbers, talkative when alone.",
  },
  {
    id: "bandit_archer",
    name: "Bandit Archer",
    plural: "bandit archers",
    tags: ["humanoid", "human"],
    hd: "1",
    ac: 8,
    thac0: 20,
    attacks: [{ name: "short bow", dmg: "1d6", type: "missile", range: 12 }],
    move: 12,
    xp: 50,
    morale: 10,
    size: "sm",
    alignment: "chaotic neutral",
    level: 1,
    abilities: A(11, 15, 10, 9, 9, 9),
    ai: { kind: "ranged", aggression: 0.6, preferredRange: 8 },
    model: "archer",
    equipment: ["short_bow", "leather_armor"],
    blurb: "Keeps to the high ground with a quiver and a grudge.",
  },
  {
    id: "hobgoblin",
    name: "Hobgoblin",
    plural: "hobgoblins",
    tags: ["humanoid", "goblinoid"],
    hd: "1+1",
    ac: 5,
    thac0: 19,
    attacks: [{ name: "long sword", dmg: "1d8", type: "slashing" }],
    move: 9,
    xp: 35,
    morale: 13,
    size: "sm",
    alignment: "lawful evil",
    level: 1,
    abilities: A(13, 11, 12, 8),
    ai: { kind: "melee", aggression: 0.8, preferredRange: 0 },
    model: "hobgoblin",
    equipment: ["long_sword", "studded_leather", "small_shield"],
    blurb: "Disciplined, armoured, and fond of shield walls. The soldier of the goblin courts.",
  },
  {
    id: "skeleton",
    name: "Skeleton",
    plural: "skeletons",
    tags: ["undead"],
    hd: "1",
    ac: 7,
    thac0: 19,
    attacks: [{ name: "rusty sword", dmg: "1d6", type: "slashing" }],
    move: 12,
    xp: 65,
    morale: 20,
    size: "sm",
    alignment: "neutral evil",
    level: 1,
    abilities: A(10, 10, 10, 2),
    ai: { kind: "melee", aggression: 1, preferredRange: 0 },
    model: "skeleton",
    resist: { piercing: 0.5, slashing: 0.25 },
    special: ["immune to sleep, charm and hold", "takes half damage from piercing"],
    blurb: "Bones bound by old salt and older spite. They do not tire, flinch, or negotiate.",
  },
  {
    id: "zombie",
    name: "Zombie",
    plural: "zombies",
    tags: ["undead"],
    hd: "2",
    ac: 8,
    thac0: 19,
    attacks: [{ name: "slam", dmg: "1d8", type: "crushing" }],
    move: 6,
    xp: 65,
    morale: 20,
    size: "sm",
    alignment: "neutral evil",
    level: 2,
    abilities: A(14, 5, 14, 1),
    ai: { kind: "melee", aggression: 1, preferredRange: 0 },
    model: "zombie",
    special: ["always attack last in a round", "immune to sleep, charm and hold"],
    resist: { piercing: 0.5, slashing: 0.3 },
    blurb: "The drowned walk. Slow, patient, and very hard to put down twice.",
  },
  {
    id: "ghoul",
    name: "Ghoul",
    plural: "ghouls",
    tags: ["undead"],
    hd: "2",
    ac: 6,
    thac0: 19,
    attacks: [
      { name: "claw", dmg: "1d3", type: "slashing", special: "paralysis" },
      { name: "claw", dmg: "1d3", type: "slashing", special: "paralysis" },
      { name: "bite", dmg: "1d6", type: "piercing" },
    ],
    move: 9,
    xp: 175,
    morale: 16,
    size: "sm",
    alignment: "chaotic evil",
    level: 2,
    abilities: A(13, 16, 14, 5),
    ai: { kind: "skirmisher", aggression: 0.95, preferredRange: 0 },
    model: "ghoul",
    special: ["claws paralyse elves only on a failed save +2", "immune to sleep, charm and hold"],
    blurb: "Salt-cured and hungry. A ghoul's claws leave you standing very still while it eats.",
  },
  {
    id: "brine_wraith",
    name: "Brine Wraith",
    plural: "brine wraiths",
    tags: ["undead"],
    hd: "4+3",
    ac: 4,
    thac0: 15,
    attacks: [{ name: "chill touch", dmg: "1d6", type: "cold", special: "drain" }],
    move: 12,
    xp: 650,
    morale: 18,
    size: "sm",
    alignment: "neutral evil",
    level: 5,
    abilities: A(10, 14, 10, 12, 13, 10),
    ai: { kind: "caster", aggression: 0.8, preferredRange: 3, spells: ["holdPerson", "mirrorImage"] },
    model: "wraith",
    spells: ["holdPerson"],
    special: ["half damage from non-magical weapons", "immune to sleep, charm, hold and cold"],
    resist: { slashing: 0.5, piercing: 0.5, cold: 1 },
    blurb: "A drowned priest's grudge, wearing fog for a robe. Its touch pulls the warmth out of a room.",
  },
  {
    id: "ogre",
    name: "Ogre",
    plural: "ogres",
    tags: ["giant"],
    hd: "4+1",
    ac: 5,
    thac0: 15,
    attacks: [{ name: "club", dmg: "1d10", type: "crushing" }],
    move: 9,
    xp: 270,
    morale: 14,
    size: "lg",
    alignment: "chaotic evil",
    level: 4,
    abilities: A(18, 8, 16, 5),
    ai: { kind: "brute", aggression: 0.9, preferredRange: 0 },
    model: "ogre",
    blurb: "Ten feet of bad temper and a tree limb. The club is the smart one.",
  },
  {
    id: "giant_spider",
    name: "Giant Spider",
    plural: "giant spiders",
    tags: ["vermin"],
    hd: "4+4",
    ac: 4,
    thac0: 15,
    attacks: [{ name: "bite", dmg: "1d8", type: "piercing", special: "poison" }],
    move: 12,
    xp: 420,
    morale: 12,
    size: "lg",
    alignment: "neutral evil",
    level: 4,
    abilities: A(14, 18, 12, 2),
    ai: { kind: "skirmisher", aggression: 0.9, preferredRange: 0 },
    model: "spider",
    special: ["poison: save vs paralysis or take 2d6 per round"],
    blurb: "It spins in the rafters of drowned houses and descends on a thread when you look away.",
  },
  {
    id: "shadow",
    name: "Shadow",
    plural: "shadows",
    tags: ["undead"],
    hd: "3+3",
    ac: 7,
    thac0: 16,
    attacks: [{ name: "chill grasp", dmg: "1d4", type: "cold", special: "drain" }],
    move: 12,
    xp: 420,
    morale: 20,
    size: "sm",
    alignment: "chaotic evil",
    level: 4,
    abilities: A(6, 14, 10, 8),
    ai: { kind: "skirmisher", aggression: 1, preferredRange: 0 },
    model: "shadow",
    special: ["takes half damage from non-magical weapons", "drain reduces the target's strength"],
    resist: { slashing: 0.5, piercing: 0.5 },
    blurb: "Not a creature so much as a hole in the lamplight. It moves when you are not looking at the floor.",
  },
  {
    id: "salt_troll",
    name: "Salt Troll",
    plural: "salt trolls",
    tags: ["giant", "regenerating"],
    hd: "6+6",
    ac: 4,
    thac0: 13,
    attacks: [
      { name: "claw", dmg: "1d6", type: "slashing" },
      { name: "claw", dmg: "1d6", type: "slashing" },
      { name: "bite", dmg: "1d10", type: "piercing" },
    ],
    move: 12,
    xp: 1400,
    morale: 17,
    size: "lg",
    alignment: "chaotic evil",
    level: 7,
    abilities: A(20, 12, 20, 6),
    ai: { kind: "brute", aggression: 1, preferredRange: 0 },
    model: "troll",
    special: ["regenerates 2 hit points per round unless wounded by fire or acid"],
    blurb: "Wet, grey, and grinning. The sea keeps giving it back.",
  },
  {
    id: "gargoyle",
    name: "Gargoyle",
    plural: "gargoyles",
    tags: ["construct"],
    hd: "4+4",
    ac: 5,
    thac0: 15,
    attacks: [
      { name: "claw", dmg: "1d4", type: "slashing" },
      { name: "claw", dmg: "1d4", type: "slashing" },
      { name: "bite", dmg: "1d6", type: "piercing" },
    ],
    move: 9,
    xp: 975,
    morale: 18,
    size: "sm",
    alignment: "chaotic evil",
    level: 5,
    abilities: A(16, 12, 15, 6),
    ai: { kind: "melee", aggression: 0.9, preferredRange: 0 },
    model: "gargoyle",
    special: ["surprises on 1-4 in 6 by posing as masonry", "requires +1 or better weapons to hit"],
    resist: { slashing: 0.4, piercing: 0.4 },
    blurb: "It has been the same statue for forty years. It has been waiting for you specifically.",
  },
  {
    id: "cultist",
    name: "Salt Cultist",
    plural: "cultists",
    tags: ["humanoid", "human"],
    hd: "2",
    ac: 8,
    thac0: 20,
    attacks: [{ name: "dagger", dmg: "1d4", type: "piercing" }],
    move: 12,
    xp: 120,
    morale: 12,
    size: "sm",
    alignment: "neutral evil",
    level: 3,
    abilities: A(10, 12, 11, 13, 16, 10),
    ai: { kind: "caster", aggression: 0.5, preferredRange: 5, spells: ["holdPerson", "burningHands"] },
    model: "cultist",
    spells: ["holdPerson", "burningHands"],
    equipment: ["dagger", "robe", "holy_symbol"],
    loot: ["scroll_identify"],
    blurb: "They pray to the thing under the harbour. Their prayers are answered, which is the worst part.",
  },
  {
    id: "blackguard",
    name: "Blackguard",
    plural: "blackguards",
    tags: ["humanoid", "human"],
    hd: "7",
    ac: 1,
    thac0: 13,
    attacks: [{ name: "cursed blade", dmg: "1d8+3", type: "slashing" }],
    move: 12,
    xp: 1400,
    morale: 18,
    size: "sm",
    alignment: "neutral evil",
    level: 7,
    abilities: A(17, 13, 15, 11, 12, 14),
    ai: { kind: "melee", aggression: 0.95, preferredRange: 0 },
    model: "blackguard",
    equipment: ["long_sword", "plate_mail", "large_shield", "helm_full"],
    spells: ["protectionFromEvil"],
    special: ["evil aura: -1 to party attack rolls within 3 tiles"],
    blurb: "A knight who kept the oaths and lost the god. The sword still answers when he shouts.",
  },
  {
    id: "skeleton_captain",
    name: "Bone Captain",
    plural: "bone captains",
    tags: ["undead"],
    hd: "6",
    ac: 3,
    thac0: 14,
    attacks: [{ name: "great sword", dmg: "1d10+2", type: "slashing" }],
    move: 12,
    xp: 975,
    morale: 20,
    size: "sm",
    alignment: "lawful evil",
    level: 6,
    abilities: A(17, 12, 16, 10),
    ai: { kind: "melee", aggression: 1, preferredRange: 0 },
    model: "skeleton_captain",
    equipment: ["great_sword", "banded_mail", "helm_full"],
    special: ["immune to sleep, charm and hold", "resistant to piercing weapons"],
    resist: { piercing: 0.6, slashing: 0.3 },
    blurb: "The first watch-captain of Saltgate, still at his post. He salutes before he swings.",
  },
  {
    id: "tide_priest",
    name: "Tide Priest",
    plural: "tide priests",
    tags: ["humanoid", "human"],
    hd: "5",
    ac: 6,
    thac0: 16,
    attacks: [{ name: "mace", dmg: "1d6+1", type: "crushing" }],
    move: 9,
    xp: 650,
    morale: 14,
    size: "sm",
    alignment: "neutral evil",
    level: 5,
    abilities: A(11, 10, 12, 14, 17, 13),
    ai: { kind: "caster", aggression: 0.6, preferredRange: 6, spells: ["cureLightWounds", "holdPerson", "command"] },
    model: "priest",
    spells: ["holdPerson", "command", "cureLightWounds"],
    equipment: ["mace", "chain_mail", "medium_shield"],
    blurb: "Robed in brine-stiffened silk. Heals its flock, then holds yours still for the knife.",
  },
  {
    id: "warlock_hollow",
    name: "The Hollow Warden",
    plural: "the Hollow Warden",
    tags: ["undead", "boss"],
    hd: "8+4",
    ac: 2,
    thac0: 13,
    attacks: [
      { name: "gate-blade", dmg: "1d10+4", type: "slashing" },
      { name: "chill touch", dmg: "1d6", type: "cold", special: "drain" },
    ],
    move: 12,
    xp: 5000,
    morale: 20,
    size: "lg",
    alignment: "neutral evil",
    level: 9,
    abilities: A(19, 15, 18, 18, 18, 16),
    ai: { kind: "caster", aggression: 0.85, preferredRange: 3, spells: ["stoneskin", "holdPerson", "mirrorImage"] },
    model: "warden",
    spells: ["stoneskin", "holdPerson", "mirrorImage"],
    special: ["immune to non-magical weapons", "casts Stoneskin at the start of combat", "regenerates while standing on salt"],
    resist: { slashing: 0.5, piercing: 0.5, cold: 1 },
    blurb: "The thing the Hollow Gate was built to keep out, wearing the gatekeeper's armour. It has been waiting a long time to be let in.",
  },
];

export const MONSTERS_BY_ID: Record<string, MonsterDef> = Object.fromEntries(MONSTERS.map((m) => [m.id, m]));

/** Parse hit dice ("2+1") into count, sides, bonus. */
export function parseHd(hd: string): { count: number; sides: number; bonus: number } {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(hd.trim());
  if (!m) return { count: 1, sides: 8, bonus: 0 };
  return { count: Number(m[1]), sides: 8, bonus: m[2] ? Number(m[2]) : 0 };
}

export function rollMonsterHp(def: MonsterDef, dice: Dice): number {
  if (def.hd.startsWith("1/2")) return Math.max(1, dice.die(4));
  if (def.hd.startsWith("1/4")) return 1;
  const { count, bonus } = parseHd(def.hd);
  let hp = bonus;
  for (let i = 0; i < count; i++) hp += dice.die(8);
  return Math.max(1, hp);
}

export interface SpawnOptions {
  team?: Creature["team"];
  name?: string;
  elite?: boolean;
  id?: string;
  levelOverride?: number;
}

/** Build a live Creature from a stat block. */
export function spawnMonster(def: MonsterDef, x: number, y: number, dice: Dice, opts: SpawnOptions = {}): Creature {
  const cls = def.tags.includes("undead") ? "fighter" : def.ai.kind === "caster" ? "cleric" : "fighter";
  const elite = opts.elite ?? false;
  const c = createCreature({
    id: opts.id,
    name: opts.name ?? def.name,
    cls,
    race: (def.tags.includes("human") ? "human" : def.tags.includes("goblinoid") || def.tags.includes("reptilian") ? "gnome" : "human") as RaceId,
    abilities: { ...def.abilities },
    alignment: def.alignment,
    level: Math.max(1, Math.min(12, def.level)),
    team: opts.team ?? "enemy",
    x,
    y,
    equipment: def.equipment ?? [],
    model: def.model,
    portrait: def.model,
  });
  // creature stats come from the block, not the class tables
  const hp = Math.round(rollMonsterHp(def, dice) * (elite ? 1.6 : 1));
  c.hpMax = hp;
  c.hp = hp;
  c.ac = def.ac;
  c.thac0 = def.thac0;
  c.speed = def.move * 0.19;
  c.radius = def.size === "lg" ? 0.46 : 0.34;
  c.size = def.size;
  c.morale = def.morale;
  c.xpValue = Math.round(def.xp * (elite ? 1.5 : 1));
  c.ai = { ...def.ai };
  c.level = opts.levelOverride ?? def.level;
  c.tag = def.id;
  if (def.spells) c.known = [...def.spells];
  if (def.loot) for (const id of def.loot) addItem(c, id, 1, false);
  // basic damage profile is carried through the AI profile for monster attacks
  c.monsterAttacks = def.attacks.map((a) => ({ ...a }));
  if (def.resist) c.resist = { ...def.resist };
  if (def.tags.includes("regenerating")) c.regenerates = true;
  seedProficiencies(c);
  if (def.equipment) {
    for (const id of def.equipment) {
      const inv = c.inventory.find((i) => i.defId === id);
      if (inv) equip(c, inv.uid);
    }
  }
  return c;
}

/* ------------------------------------------------------------------- NPCs */

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  cls: Creature["cls"];
  race: Creature["race"];
  level: number;
  abilities: AbilityScores;
  alignment: Alignment;
  model: string;
  dialogue?: string;
  equipment?: string[];
  blurb: string;
  /** Scripted idle behaviour. */
  script?: string;
}

export const NPCS: NpcDef[] = [
  {
    id: "marla", name: "Marla of the Ladle", title: "Innkeeper, The Drowned Lamp", cls: "fighter", race: "human", level: 2,
    abilities: A(13, 11, 14, 10, 13, 14), alignment: "neutral good", model: "innkeeper", dialogue: "marla",
    equipment: ["club", "leather_armor"],
    blurb: "Keeps the only dry bed in Saltgate and the only honest prices.",
  },
  {
    id: "brother_oswin", name: "Brother Oswin", title: "Priest of the Salt Mother", cls: "cleric", race: "human", level: 5,
    abilities: A(11, 9, 13, 12, 17, 13), alignment: "lawful good", model: "priest_good", dialogue: "oswin",
    equipment: ["mace", "chain_mail", "medium_shield", "holy_symbol"],
    blurb: "He has buried every soul in Saltgate for thirty years, and is running out of room.",
  },
  {
    id: "garrick", name: "Garrick", title: "Ferryman", cls: "thief", race: "halfElf", level: 3,
    abilities: A(11, 15, 12, 12, 11, 13), alignment: "chaotic neutral", model: "ferryman", dialogue: "garrick",
    equipment: ["dagger", "leather_armor"],
    blurb: "Knows every channel in the marsh and the price of each one.",
  },
  {
    id: "hollen", name: "Watch-Captain Hollen", title: "Captain of the Salt Watch", cls: "fighter", race: "human", level: 6,
    abilities: A(17, 12, 15, 11, 12, 14), alignment: "lawful neutral", model: "guard_captain", dialogue: "hollen",
    equipment: ["long_sword", "banded_mail", "large_shield", "helm_iron"],
    blurb: "Two hundred men under his command, forty of them still alive.",
  },
  {
    id: "wick", name: "Wick", title: "Trap-finder", cls: "thief", race: "gnome", level: 4,
    abilities: A(8, 17, 12, 15, 10, 11), alignment: "chaotic good", model: "rogue_gnome", dialogue: "wick",
    equipment: ["short_sword", "studded_leather", "thieves_tools"],
    blurb: "Talks to locks. Says they answer.",
  },
  {
    id: "thessaly", name: "Thessaly Vane", title: "Wandering Sword", cls: "ranger", race: "elf", level: 4,
    abilities: A(15, 17, 13, 12, 14, 11), alignment: "neutral good", model: "ranger_elf", dialogue: "thessaly",
    equipment: ["long_bow", "short_sword", "leather_armor"],
    blurb: "Came down from the pine coast to find out what the gulls were screaming about.",
  },
  {
    id: "merchant", name: "Old Cass", title: "Provisioner", cls: "thief", race: "halfling", level: 2,
    abilities: A(9, 14, 11, 13, 12, 12), alignment: "true neutral", model: "merchant", dialogue: "cass",
    equipment: ["dagger"],
    blurb: "Sells rope by the foot and rumours by the pound.",
  },
];

export const NPCS_BY_ID: Record<string, NpcDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));

export function spawnNpc(def: NpcDef, x: number, y: number, dice: Dice): Creature {
  const c = createCreature({
    name: def.name,
    title: def.title,
    cls: def.cls,
    race: def.race,
    abilities: { ...def.abilities },
    alignment: def.alignment,
    level: def.level,
    team: "neutral",
    x,
    y,
    equipment: def.equipment ?? [],
    model: def.model,
    portrait: def.model,
  });
  c.dialogue = def.dialogue;
  c.hp = c.hpMax;
  c.xpValue = 0;
  c.morale = 14;
  c.tag = def.id;
  if (def.script) c.script = def.script;
  seedProficiencies(c);
  void dice;
  return c;
}

/** Loot tables per monster tag, used by the encounter builder. */
export const LOOT_TABLES: Record<string, Array<{ id: string; chance: number }>> = {
  humanoid: [
    { id: "potion_heal", chance: 12 },
    { id: "dagger", chance: 20 },
    { id: "leather_armor", chance: 8 },
    { id: "gold:2d10", chance: 60 },
  ],
  undead: [{ id: "gold:1d8", chance: 35 }],
  giant: [{ id: "gold:3d20", chance: 70 }, { id: "potion_heal_major", chance: 15 }],
  boss: [{ id: "hollow_brand", chance: 100 }, { id: "plate_salt", chance: 100 }, { id: "gold:5d100", chance: 100 }],
};

export function isMonsterId(id: string): boolean {
  return !!MONSTERS_BY_ID[id];
}
