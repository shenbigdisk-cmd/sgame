import { z } from 'zod';

export const LocalizedNameSchema = z.object({
  zh: z.string().min(1),
  en: z.string().min(1),
});

export const CityTerrainSchema = z.enum(['plain', 'mountain', 'water', 'desert', 'pass']);
export const RoadTerrainSchema = z.enum(['road', 'mountain', 'river', 'pass']);
export const AffinitySchema = z.enum(['plain', 'water', 'mountain', 'desert']);
export const WeaponClassSchema = z.enum(['sword', 'blade', 'spear', 'none']);
export const ArmorClassSchema = z.enum(['light', 'heavy']);

export const CityFacilitiesSchema = z.object({
  shop: z.boolean(),
  school: z.boolean(),
  hospital: z.boolean(),
  weaponShop: z.boolean(),
  weaponTier: z.number().int().min(0).max(2),
});

export const CityDefSchema = z.object({
  id: z.number().int().min(0),
  key: z.string().min(1),
  name: LocalizedNameSchema,
  pos: z.object({ x: z.number(), y: z.number() }),
  terrain: CityTerrainSchema,
  base: z.object({
    pop: z.number().int().positive(),
    land: z.number().int().min(0).max(999),
    industry: z.number().int().min(0).max(999),
    order: z.number().int().min(0).max(100),
    floodCtrl: z.number().int().min(0).max(99),
    gold: z.number().int().min(0).max(9999),
    rice: z.number().int().min(0).max(9999),
    treasure: z.number().int().min(0).max(99),
  }),
  facilities: CityFacilitiesSchema,
});

export const RoadDefSchema = z.object({
  a: z.number().int().min(0),
  b: z.number().int().min(0),
  terrain: RoadTerrainSchema,
});

export const GeneralDefSchema = z.object({
  id: z.number().int().min(0),
  key: z.string().min(1),
  name: LocalizedNameSchema,
  hp: z.number().int().min(1).max(100),
  war: z.number().int().min(1).max(100),
  int: z.number().int().min(1).max(100),
  virtue: z.number().int().min(1).max(100),
  terrain: AffinitySchema,
  appearYear: z.number().int(),
  appearCity: z.string().min(1),
  traits: z.array(z.string()),
});

export const ItemDefSchema = z.object({
  id: z.number().int().min(0),
  key: z.string().min(1),
  name: LocalizedNameSchema,
  kind: z.enum(['weapon', 'armor', 'horse', 'book']),
  class: WeaponClassSchema,
  /** 防具轻重：轻甲闪避刀，重甲御矛（剑巧破重甲）[推定] */
  armorClass: ArmorClassSchema.optional(),
  atk: z.number().int().min(0).optional(),
  def: z.number().int().min(0).optional(),
  /** 名马：战场移动力加成 [推定] */
  move: z.number().int().min(0).optional(),
  /** 兵书：开局战术值加成 [推定] */
  tactics: z.number().int().min(0).optional(),
  weight: z.number().int().min(0),
  price: z.number().int().min(0),
});

export const ScenarioFactionSchema = z.object({
  id: z.number().int().min(0),
  key: z.string().min(1),
  name: LocalizedNameSchema,
  color: z.number().int().min(0),
  rulerKey: z.string().min(1),
  capitalKey: z.string().min(1),
  isPlayer: z.boolean().optional(),
  personality: z.object({
    aggression: z.number().min(0).max(1),
    greed: z.number().min(0).max(1),
    honor: z.number().min(0).max(1),
    caution: z.number().min(0).max(1),
  }),
});

export const ScenarioCityInitSchema = z.object({
  cityKey: z.string().min(1),
  ownerKey: z.string().min(1).optional(),
});

export const ScenarioDefSchema = z.object({
  id: z.string().min(1),
  name: LocalizedNameSchema,
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  factions: z.array(ScenarioFactionSchema),
  cities: z.array(ScenarioCityInitSchema),
  initialLoyalty: z.record(z.string(), z.number().min(0).max(100)).optional(),
  /** 史实归属覆盖：武将 key → 势力 key（用于 208 年这类「出场城已易主」的剧本） */
  generalFaction: z.record(z.string(), z.string()).optional(),
});

export type CityDef = z.infer<typeof CityDefSchema>;
export type RoadDef = z.infer<typeof RoadDefSchema>;
export type GeneralDef = z.infer<typeof GeneralDefSchema>;
export type ItemDef = z.infer<typeof ItemDefSchema>;
export type ScenarioDef = z.infer<typeof ScenarioDefSchema>;
export type CityFacilities = z.infer<typeof CityFacilitiesSchema>;
