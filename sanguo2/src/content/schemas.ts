import { z } from 'zod';

export const LocalizedNameSchema = z.object({
  zh: z.string().min(1),
  ja: z.string().min(1).optional(),
  en: z.string().min(1),
});

export const CityTerrainSchema = z.enum(['plain', 'mountain', 'river', 'pass', 'coastal']);
export const RoadTerrainSchema = z.enum(['road', 'mountain', 'river', 'pass']);

export const CityDefSchema = z.object({
  id: z.number().int().min(0),
  key: z.string().min(1),
  name: LocalizedNameSchema,
  pos: z.object({ x: z.number(), y: z.number() }),
  terrain: CityTerrainSchema,
  region: z.string().min(1),
  base: z.object({
    pop: z.number().int().positive(),
    agriculture: z.number().min(0).max(100),
    commerce: z.number().min(0).max(100),
    defense: z.number().min(0).max(100),
  }),
});

export const RoadDefSchema = z.object({
  a: z.number().int().min(0),
  b: z.number().int().min(0),
  days: z.number().int().positive(),
  terrain: RoadTerrainSchema,
});

export const GeneralDefSchema = z.object({
  id: z.number().int().min(0),
  key: z.string().min(1),
  name: LocalizedNameSchema,
  birth: z.number().int(),
  death: z.number().int().optional(),
  stats: z.object({
    lea: z.number().int().min(1).max(100),
    war: z.number().int().min(1).max(100),
    int: z.number().int().min(1).max(100),
    pol: z.number().int().min(1).max(100),
    cha: z.number().int().min(1).max(100),
  }),
  ambition: z.number().int().min(0).max(100),
  duty: z.number().int().min(0).max(100),
  affinity: z.number().int().min(0).max(149),
  traits: z.array(z.string()),
  skills: z.array(z.string()),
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
    ambition: z.number().min(0).max(1),
  }),
});

export const ScenarioCityInitSchema = z.object({
  cityKey: z.string().min(1),
  ownerKey: z.string().min(1).optional(),
  gold: z.number().int().min(0),
  food: z.number().int().min(0),
  troops: z.object({
    spear: z.number().int().min(0).optional(),
    cav: z.number().int().min(0).optional(),
    xbow: z.number().int().min(0).optional(),
  }),
  order: z.number().min(0).max(100),
  loyalty: z.number().min(0).max(100),
});

export const ScenarioGeneralInitSchema = z.object({
  generalKey: z.string().min(1),
  cityKey: z.string().min(1),
  factionKey: z.string().min(1).optional(),
  loyalty: z.number().min(0).max(100),
});

export const ScenarioDefSchema = z.object({
  id: z.string().min(1),
  name: LocalizedNameSchema,
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  factions: z.array(ScenarioFactionSchema),
  cities: z.array(ScenarioCityInitSchema),
  generals: z.array(ScenarioGeneralInitSchema),
});

export type CityDef = z.infer<typeof CityDefSchema>;
export type RoadDef = z.infer<typeof RoadDefSchema>;
export type GeneralDef = z.infer<typeof GeneralDefSchema>;
export type ScenarioDef = z.infer<typeof ScenarioDefSchema>;
