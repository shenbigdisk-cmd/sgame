import type { ItemDef, ItemSlot, SaveKind } from "../types";

const W = (
  id: string,
  name: string,
  value: number,
  weight: number,
  icon: string,
  desc: string,
  weapon: ItemDef["weapon"],
  extra: Partial<ItemDef> = {},
): ItemDef => ({ id, name, kind: "weapon", slot: "weapon", value, weight, icon, desc, weapon, ...extra });

const A = (
  id: string,
  name: string,
  slot: ItemSlot,
  kind: ItemDef["kind"],
  value: number,
  weight: number,
  icon: string,
  desc: string,
  armor: ItemDef["armor"],
  extra: Partial<ItemDef> = {},
): ItemDef => ({ id, name, kind, slot, value, weight, icon, desc, armor, ...extra });

const MISC = (
  id: string,
  name: string,
  slot: ItemSlot,
  value: number,
  weight: number,
  icon: string,
  desc: string,
  extra: Partial<ItemDef> = {},
): ItemDef => ({ id, name, kind: extra.kind ?? (slot as ItemDef["kind"]), slot, value, weight, icon, desc, ...extra });

/* ------------------------------------------------------------------ weapons */
export const WEAPONS: ItemDef[] = [
  W("dagger", "Dagger", 2, 1, "dagger", "A short blade balanced for throwing. Fast, quiet, and every rogue's first friend.", {
    kind: "melee", dmgSM: "1d4", dmgL: "1d3", speed: 2, cls: "dagger", hands: 1, range: 2, rate: 2, dmgType: "piercing",
  }, { rarity: "common" }),
  W("short_sword", "Short Sword", 10, 3, "shortsword", "A practical blade, quick enough for tight corridors.", {
    kind: "melee", dmgSM: "1d6", dmgL: "1d8", speed: 3, cls: "small sword", hands: 1, dmgType: "slashing",
  }),
  W("long_sword", "Long Sword", 15, 4, "longsword", "The knight's answer to everything. Reliable, and pleasing in the hand.", {
    kind: "melee", dmgSM: "1d8", dmgL: "1d12", speed: 5, cls: "large sword", hands: 1, dmgType: "slashing",
  }),
  W("bastard_sword", "Bastard Sword", 25, 7, "bastardsword", "Long enough to be a two-hander, balanced enough to use with a shield.", {
    kind: "melee", dmgSM: "1d8", dmgL: "1d12", speed: 6, cls: "two-handed sword", hands: 2, dmgType: "slashing",
  }),
  W("great_sword", "Two-Handed Sword", 50, 15, "greatsword", "A length of steel the height of a man. Heavy, slow, and final.", {
    kind: "melee", dmgSM: "1d10", dmgL: "3d6", speed: 10, cls: "two-handed sword", hands: 2, dmgType: "slashing",
  }, { twoHanded: true, rarity: "uncommon" }),
  W("katana", "Katana", 60, 6, "katana", "A curved blade from the far side of the world. Draws like a whisper.", {
    kind: "melee", dmgSM: "1d10", dmgL: "1d12", speed: 4, cls: "katana", hands: 1, dmgType: "slashing",
  }, { rarity: "uncommon" }),
  W("battle_axe", "Battle Axe", 20, 7, "battleaxe", "A bearded axe with a haft long enough to keep teeth at bay.", {
    kind: "melee", dmgSM: "1d8", dmgL: "1d8", speed: 7, cls: "axe", hands: 1, dmgType: "slashing",
  }),
  W("great_axe", "Great Axe", 45, 14, "greataxe", "A woodcutter's tool made for a war that never ends.", {
    kind: "melee", dmgSM: "1d10", dmgL: "2d8", speed: 9, cls: "axe", hands: 2, dmgType: "slashing",
  }, { twoHanded: true }),
  W("mace", "Footman's Mace", 12, 6, "mace", "Blunt, heavy, and blessed by every temple that can afford one.", {
    kind: "melee", dmgSM: "1d6+1", dmgL: "1d6", speed: 7, cls: "mace", hands: 1, dmgType: "crushing",
  }),
  W("warhammer", "Warhammer", 18, 6, "warhammer", "Crushes plate, bones, and the occasional skeleton.", {
    kind: "melee", dmgSM: "1d4+1", dmgL: "1d4", speed: 4, cls: "hammer", hands: 1, dmgType: "crushing",
  }),
  W("morningstar", "Morningstar", 25, 8, "morningstar", "A spiked ball on a chain. Cruel, effective, and heavy.", {
    kind: "melee", dmgSM: "2d4", dmgL: "1d6+1", speed: 8, cls: "flail", hands: 1, dmgType: "crushing",
  }),
  W("quarterstaff", "Quarterstaff", 2, 4, "staff", "Six feet of good oak. Cheap, quick, and never out of place.", {
    kind: "melee", dmgSM: "1d6", dmgL: "1d6", speed: 4, cls: "staff", hands: 2, dmgType: "crushing",
  }, { twoHanded: true }),
  W("club", "Club", 1, 3, "club", "A stick. Better than nothing, barely.", {
    kind: "melee", dmgSM: "1d6", dmgL: "1d3", speed: 4, cls: "club", hands: 1, dmgType: "crushing",
  }),
  W("spear", "Spear", 8, 5, "spear", "The oldest hunt, made portable. Reach is its own kind of armour.", {
    kind: "melee", dmgSM: "1d6", dmgL: "1d8", speed: 6, cls: "spear", hands: 2, dmgType: "piercing",
  }, { twoHanded: true }),
  W("halberd", "Halberd", 35, 12, "halberd", "Axe, hook and spike on a pole. Guardsmen love it; raiders fear it.", {
    kind: "melee", dmgSM: "1d10", dmgL: "2d6", speed: 11, cls: "polearm", hands: 2, dmgType: "slashing",
  }, { twoHanded: true, rarity: "uncommon" }),
  W("short_bow", "Short Bow", 12, 2, "shortbow", "Light enough to fire on the move. A hunter's bow.", {
    kind: "ranged", dmgSM: "1d6", dmgL: "1d6", speed: 5, cls: "bow", hands: 2, range: 12, rate: 2, dmgType: "missile",
  }, { twoHanded: true, rarity: "common" }),
  W("long_bow", "Long Bow", 40, 3, "longbow", "The bow of the marcher lords. Pulls hard, hits harder.", {
    kind: "ranged", dmgSM: "1d6", dmgL: "1d6", speed: 6, cls: "bow", hands: 2, range: 15, rate: 2, dmgType: "missile",
  }, { twoHanded: true }),
  W("crossbow", "Light Crossbow", 35, 9, "crossbow", "Slow to span, easy to aim. A crossbowman's first shot is often his only one.", {
    kind: "ranged", dmgSM: "1d4", dmgL: "1d4", speed: 9, cls: "crossbow", hands: 2, range: 14, rate: 1, dmgType: "missile",
  }, { twoHanded: true }),
  W("sling", "Sling", 1, 1, "sling", "A leather cup and a stone. The shepherd's equaliser.", {
    kind: "ranged", dmgSM: "1d4", dmgL: "1d4", speed: 6, cls: "sling", hands: 1, range: 10, rate: 1, dmgType: "missile",
  }),
  W("darts", "Darts (5)", 1, 1, "dart", "Five feathered darts. Cheap, fast, and surprisingly rude.", {
    kind: "thrown", dmgSM: "1d3", dmgL: "1d2", speed: 2, cls: "dart", hands: 1, range: 6, rate: 3, dmgType: "piercing",
  }),
  // Magic weapons, salted throughout the campaign.
  W("blade_salt", "Saltbitten Long Sword +1", 900, 4, "magic_sword", "Its edge weeps brine. Against the undead it drinks deep.", {
    kind: "melee", dmgSM: "1d8", dmgL: "1d12", speed: 4, cls: "large sword", hands: 1, dmgType: "slashing",
  }, { magic: 1, rarity: "rare", lore: 40 }),
  W("hollow_brand", "The Hollow Brand +2", 2400, 5, "magic_sword", "Forged from a gate-hinge. It remembers every hand that held it.", {
    kind: "melee", dmgSM: "1d8+1", dmgL: "1d12+1", speed: 4, cls: "large sword", hands: 1, dmgType: "slashing",
  }, { magic: 2, rarity: "rare", lore: 60 }),
  W("widow_maker", "Widowmaker +2", 3000, 12, "greataxe", "The haft is wrapped in the hair of a hundred widows. Or so the story goes.", {
    kind: "melee", dmgSM: "1d10", dmgL: "2d8+1", speed: 8, cls: "axe", hands: 2, dmgType: "slashing",
  }, { magic: 2, twoHanded: true, rarity: "rare", lore: 65 }),
  W("mace_of_judgement", "Mace of Judgement +1", 1500, 6, "mace", "A temple relic. The faithful feel its weight even when they cannot see it.", {
    kind: "melee", dmgSM: "1d6+2", dmgL: "1d6+1", speed: 6, cls: "mace", hands: 1, dmgType: "crushing",
  }, { magic: 1, rarity: "rare", lore: 45 }),
  W("tidecaller_staff", "Tidecaller's Staff +1", 1800, 5, "magic_staff", "Driftwood from a drowned world, still dripping.", {
    kind: "melee", dmgSM: "1d6+1", dmgL: "1d6", speed: 4, cls: "staff", hands: 2, dmgType: "crushing",
  }, { magic: 1, twoHanded: true, rarity: "rare", lore: 50, grants: ["magicResist"] }),
  W("hunters_gift", "Hunter's Gift +1", 1200, 3, "magic_bow", "The string hums with the memory of every arrow it has loosed.", {
    kind: "ranged", dmgSM: "1d6+1", dmgL: "1d6", speed: 5, cls: "bow", hands: 2, range: 16, rate: 2, dmgType: "missile",
  }, { magic: 1, twoHanded: true, rarity: "rare", lore: 45 }),
];

/* ------------------------------------------------------------------- armour */
export const ARMOR: ItemDef[] = [
  A("robe", "Scholar's Robe", "armor", "armor", 3, 3, "robe", "Wool dyed the colour of old ink. Offers the protection of a strong opinion.", {
    base: 10,
  }),
  A("leather_armor", "Leather Armour", "armor", "armor", 5, 15, "leather", "Boiled hide, stitched with sinew. Light and quiet.", {
    base: 8, vs: { slashing: 0, piercing: 1, crushing: 0 }, maxDex: 6, stealthPenalty: 0,
  }),
  A("studded_leather", "Studded Leather", "armor", "armor", 20, 20, "studded", "Leather reinforced with iron rivets. A rogue's compromise.", {
    base: 7, vs: { slashing: -1, piercing: 0, crushing: 0 }, maxDex: 5, stealthPenalty: 1,
  }),
  A("hide_armor", "Hide Armour", "armor", "armor", 15, 25, "hide", "Cured beast-hide, thicker at the shoulders.", {
    base: 6, vs: { slashing: 0, piercing: 0, crushing: -1 }, maxDex: 4, stealthPenalty: 2,
  }),
  A("chain_mail", "Chain Mail", "armor", "armor", 75, 40, "chain", "Thousands of interlocking rings. Heavy enough to hear coming.", {
    base: 5, vs: { slashing: -2, piercing: 0, crushing: 0 }, maxDex: 2, stealthPenalty: 4, minStr: 8,
  }),
  A("splint_mail", "Splint Mail", "armor", "armor", 100, 45, "splint", "Iron strips over mail. A blacksmith's apology for a shield.", {
    base: 4, vs: { slashing: -2, piercing: -1, crushing: 0 }, maxDex: 0, stealthPenalty: 5, minStr: 10,
  }),
  A("banded_mail", "Banded Mail", "armor", "armor", 150, 35, "banded", "Overlapping bands of tempered steel.", {
    base: 4, vs: { slashing: -3, piercing: 0, crushing: -1 }, maxDex: 2, stealthPenalty: 4, minStr: 10,
  }),
  A("plate_mail", "Full Plate", "armor", "armor", 600, 60, "plate", "A castle you can walk around in. The smith who made it signed the gorget.", {
    base: 3, vs: { slashing: -4, piercing: -2, crushing: -1 }, maxDex: 0, stealthPenalty: 8, minStr: 12,
  }, { rarity: "uncommon" }),
  A("plate_salt", "Salt-Plate of the Watch +1", "armor", "armor", 2000, 55, "magic_plate", "Watch-issue plate, blessed at the tide-house and never once rusted.", {
    base: 3, vs: { slashing: -5, piercing: -3, crushing: -2 }, maxDex: 0, stealthPenalty: 8, minStr: 10,
  }, { magic: 1, rarity: "rare", lore: 55, saveBonus: 1 }),
  A("shadow_leather", "Shadowweave Leather +2", "armor", "armor", 2200, 14, "magic_leather", "It does not make you invisible. It simply makes people forget to look.", {
    base: 8, vs: { slashing: -1, piercing: 0, crushing: 0 }, maxDex: 8, stealthPenalty: 0,
  }, { magic: 2, rarity: "rare", lore: 60 }),
];

export const SHIELDS: ItemDef[] = [
  A("buckler", "Buckler", "shield", "shield", 5, 3, "buckler", "A small round shield for the forearm. Better than a belt buckle.", { base: 1 }),
  A("small_shield", "Small Shield", "shield", "shield", 5, 5, "shield_small", "Hide over wood, strapped tight.", { base: 1 }),
  A("medium_shield", "Medium Shield", "shield", "shield", 10, 9, "shield_med", "A round shield painted with a fading crest.", { base: 1 }),
  A("large_shield", "Large Shield", "shield", "shield", 20, 14, "shield_large", "A door with a grip. The last word in being hard to hit.", { base: 2 }),
  A("aegis_salt", "Aegis of the Salt Watch +1", "shield", "shield", 1600, 10, "magic_shield", "Each wave that breaks on it rings like a bell.", { base: 2 }, { magic: 1, rarity: "rare", lore: 50 }),
];

export const GEAR: ItemDef[] = [
  MISC("helm_iron", "Iron Helm", "helmet", 15, 5, "helm", "Dented, but the dent is on the outside.", { saveBonus: 0 }),
  MISC("helm_leather", "Leather Cap", "helmet", 4, 1, "cap", "Keeps the rain off. Mostly.", {}),
  MISC("helm_full", "Great Helm", "helmet", 40, 8, "greathelm", "A closed helm with a narrow slit. You will not see the blow coming, but it will not reach you.", {}),
  MISC("gauntlets", "Iron Gauntlets", "gauntlets", 10, 3, "gauntlet", "Knuckle-dusters with pretensions.", { slot: "gauntlets" }),
  MISC("boots", "Worn Boots", "boots", 3, 2, "boots", "Broken in by someone who walked a very long way.", { slot: "boots" }),
  MISC("cloak", "Traveller's Cloak", "cloak", 5, 2, "cloak", "Waxed wool against the salt wind.", { slot: "cloak" }),
  MISC("ring_prot", "Ring of Protection +1", "ring", 2000, 0, "ring", "A plain band. Wearing it feels like standing behind glass.", { saveBonus: 1, aoeBonus: 1, rarity: "rare", lore: 55 }),
  MISC("amulet_health", "Amulet of the Tide", "amulet", 1800, 0, "amulet", "A vial of saltwater that never empties. The wearer mends a little faster.", { grants: ["regeneration"], rarity: "rare", lore: 50 }),
  MISC("belt_strength", "Girdle of Stone", "belt", 1500, 2, "belt", "It remembers being a mountain.", { abilityBonus: { str: 1 }, rarity: "rare", lore: 45 }),
  MISC("holy_symbol", "Holy Symbol", "quick", 5, 1, "symbol", "The Salt Mother's open hand. Fools mistake it for a wave."),
  MISC("thieves_tools", "Thieves' Tools", "quick", 30, 1, "tools", "Picks, files, a mirror, and a length of candle-wire."),
  MISC("spellbook", "Spellbook", "quick", 50, 3, "book", "Half the pages are still blank. The other half are the reason you are alive."),
  MISC("lute", "Travelling Lute", "quick", 35, 4, "lute", "Three strings are gut, two are wire, and one is hope."),
  MISC("torch", "Torch", "quick", 1, 1, "torch", "Burns for an hour. Useful in places the sun forgot.", { stackable: true }),
  MISC("rope", "Rope (50 ft)", "quick", 1, 10, "rope", "Hemp, tarred. The answer to more problems than a sword.", { stackable: true }),
];

export const POTIONS: ItemDef[] = [
  MISC("potion_heal", "Potion of Healing", "quick", 50, 0.5, "potion_red", "Tastes of iron and mint. Mends 1d8+2 wounds.", { useSpell: "cureLightWounds", stackable: true }),
  MISC("potion_heal_major", "Potion of Greater Healing", "quick", 200, 0.5, "potion_gold", "Thick and warm. Restores 3d8+6 wounds.", { useSpell: "cureSeriousWounds", stackable: true, rarity: "uncommon" }),
  MISC("potion_strength", "Potion of Hill Giant Strength", "quick", 400, 0.5, "potion_orange", "Your hands ache. Everything else seems lighter.", { useSpell: "potionStrength", stackable: true, rarity: "uncommon" }),
  MISC("potion_haste", "Potion of Speed", "quick", 450, 0.5, "potion_blue", "The world slows to a crawl. Your heart does not.", { useSpell: "haste", stackable: true, rarity: "rare" }),
  MISC("potion_fire_resist", "Potion of Fire Resistance", "quick", 350, 0.5, "potion_orange", "Your skin smells faintly of toasted wood.", { useSpell: "fireResist", stackable: true }),
  MISC("antidote", "Antidote", "quick", 40, 0.5, "potion_green", "Bitter as a priest's joke. Neutralises poison.", { useSpell: "neutralizePoison", stackable: true }),
  MISC("scroll_identify", "Scroll of Identify", "quick", 100, 0.2, "scroll", "Read aloud, it names what you already hold.", { useSpell: "identify", stackable: true }),
  MISC("scroll_magic_missile", "Scroll of Magic Missile", "quick", 120, 0.2, "scroll", "Three unerring darts. No material components, no excuses.", { useSpell: "magicMissile", stackable: true }),
  MISC("wand_fire", "Wand of Fire", "quick", 1200, 1, "wand", "Six charges of scorching heat. Hold it away from the beard.", { useSpell: "burningHands", charges: 6, rarity: "rare" }),
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [...WEAPONS, ...ARMOR, ...SHIELDS, ...GEAR, ...POTIONS].map((i) => [i.id, i]),
);

export const SHOP_STOCK = [
  "dagger", "short_sword", "long_sword", "battle_axe", "mace", "warhammer", "quarterstaff", "club", "spear",
  "short_bow", "long_bow", "crossbow", "sling", "darts",
  "leather_armor", "studded_leather", "hide_armor", "chain_mail", "splint_mail", "banded_mail",
  "buckler", "small_shield", "medium_shield", "large_shield",
  "helm_iron", "gauntlets", "boots", "cloak",
  "potion_heal", "antidote", "torch", "rope",
];

export const CURE_SPELL_IDS = new Set(["cureLightWounds", "cureSeriousWounds"]);

export function itemDef(id: string): ItemDef | undefined {
  return ITEMS[id];
}

export const SAVE_LABEL_FOR_ITEM: Partial<Record<string, SaveKind>> = {};

