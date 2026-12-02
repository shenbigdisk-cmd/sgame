import { PILOT_SKILLS, type MissionThreat, type PilotSkillId } from './campaign';

/** Ranks earned in the campaign skill tree; a missing entry means rank 0. */
export type PilotSkillRanks = Partial<Record<PilotSkillId, number>>;

/**
 * What the earned pilot skills do to the simulation.
 *
 * The skill tree used to be a display: twelve abilities with concrete promises,
 * a level-up bar, and nothing in the engine that read a single rank. These are
 * the actual numbers, derived from the descriptions in `PILOT_SKILLS` so the
 * war-room text and the fight agree. Everything is multiplicative around 1, so a
 * fresh pilot (all ranks 0) gets exactly the old behaviour.
 */
export interface PilotEffects {
  /** deadly_aim: extra critical damage multiplier (2x becomes 2x * this). */
  critMul: number;
  /** overclock: seconds shaved off every weapon cooldown on a kill. */
  cooldownCut: number;
  /** kinetic_slugs: player projectile flight speed multiplier. */
  projectileSpeed: number;
  /** anchor_stride: reverse drive speed multiplier. */
  reverseMul: number;
  /** anchor_stride: chassis turn rate multiplier. */
  turnMul: number;
  /** cushion_plating: incoming damage multiplier (< 1 soaks). */
  damageTakenMul: number;
  /** coolant_inject: weapon heat dissipation multiplier. */
  heatDissipation: number;
  /** siphon_grid: shield points restored per kill. */
  shieldOnKill: number;
  /** sensor_sweep: extra metres of radar detection. */
  radarBonus: number;
  /** field_rearm: extra cartridges per special rack. */
  rackBonus: number;
  /** core_shielding: survive one fatal blow per sortie with an EMP pulse. */
  breaker: boolean;
  /** dash_vector: double-tapping movement fires an emergency burst. */
  dash: boolean;
  /** orbital_beacon: a guaranteed resupply lands when the shield collapses. */
  resupply: boolean;
}

export const NEUTRAL_PILOT_EFFECTS: PilotEffects = {
  critMul: 1,
  cooldownCut: 0,
  projectileSpeed: 1,
  reverseMul: 1,
  turnMul: 1,
  damageTakenMul: 1,
  heatDissipation: 1,
  shieldOnKill: 0,
  radarBonus: 0,
  rackBonus: 0,
  breaker: false,
  dash: false,
  resupply: false,
};

function rankOf(ranks: PilotSkillRanks | undefined, id: PilotSkillId): number {
  const raw = ranks?.[id] ?? 0;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(PILOT_SKILLS[id].maxRank, Math.floor(raw)));
}

/** Resolve the skill ranks for a pilot into the numbers the engine applies. */
export function pilotEffects(ranks?: PilotSkillRanks): PilotEffects {
  if (!ranks) return NEUTRAL_PILOT_EFFECTS;
  const aim = rankOf(ranks, 'deadly_aim');
  const overclock = rankOf(ranks, 'overclock');
  const slugs = rankOf(ranks, 'kinetic_slugs');
  const stride = rankOf(ranks, 'anchor_stride');
  const cushion = rankOf(ranks, 'cushion_plating');
  const coolant = rankOf(ranks, 'coolant_inject');
  const siphon = rankOf(ranks, 'siphon_grid');
  const sensor = rankOf(ranks, 'sensor_sweep');
  const rearm = rankOf(ranks, 'field_rearm');
  const breaker = rankOf(ranks, 'core_shielding');
  const dash = rankOf(ranks, 'dash_vector');
  const beacon = rankOf(ranks, 'orbital_beacon');

  const effects: PilotEffects = {
    // +15% critical damage per rank
    critMul: 1 + 0.15 * aim,
    // 0.6s off cooldowns per rank
    cooldownCut: 0.6 * overclock,
    // +25% projectile speed per rank
    projectileSpeed: 1 + 0.25 * slugs,
    // +20% reverse, +15% turn per rank
    reverseMul: 1 + 0.2 * stride,
    turnMul: 1 + 0.15 * stride,
    // 25% less collision/ram/splash at max rank (2)
    damageTakenMul: 1 - 0.125 * cushion,
    // +20% heat dissipation at max rank (3)
    heatDissipation: 1 + (0.2 / 3) * coolant,
    // 12 shield per kill per rank
    shieldOnKill: 12 * siphon,
    // +40 m radar per rank
    radarBonus: 40 * sensor,
    // +1 cartridge per special rack per rank
    rackBonus: rearm,
    breaker: breaker > 0,
    dash: dash > 0,
    resupply: beacon > 0,
  };

  const neutral =
    effects.critMul === NEUTRAL_PILOT_EFFECTS.critMul &&
    effects.cooldownCut === NEUTRAL_PILOT_EFFECTS.cooldownCut &&
    effects.projectileSpeed === NEUTRAL_PILOT_EFFECTS.projectileSpeed &&
    effects.reverseMul === NEUTRAL_PILOT_EFFECTS.reverseMul &&
    effects.turnMul === NEUTRAL_PILOT_EFFECTS.turnMul &&
    effects.damageTakenMul === NEUTRAL_PILOT_EFFECTS.damageTakenMul &&
    effects.heatDissipation === NEUTRAL_PILOT_EFFECTS.heatDissipation &&
    effects.shieldOnKill === NEUTRAL_PILOT_EFFECTS.shieldOnKill &&
    effects.radarBonus === NEUTRAL_PILOT_EFFECTS.radarBonus &&
    effects.rackBonus === NEUTRAL_PILOT_EFFECTS.rackBonus &&
    effects.breaker === NEUTRAL_PILOT_EFFECTS.breaker &&
    effects.dash === NEUTRAL_PILOT_EFFECTS.dash &&
    effects.resupply === NEUTRAL_PILOT_EFFECTS.resupply;
  return neutral ? NEUTRAL_PILOT_EFFECTS : effects;
}

/** Total ranks spent, for the war-room header. */
export function spentSkillPoints(ranks: PilotSkillRanks | undefined): number {
  if (!ranks) return 0;
  let spent = 0;
  for (const id of Object.keys(PILOT_SKILLS) as PilotSkillId[]) spent += rankOf(ranks, id);
  return spent;
}

/**
 * How hard a mission's opposition hits and how much it takes.
 *
 * The war room labels every operation TACTICAL, SEVERE or CRITICAL, and that
 * label used to be decoration: campaign mode disables the wave loop that scales
 * hostiles, so every mission fielded 1.0x enemies. This is the curve.
 */
export const THREAT_SCALE: Record<MissionThreat, number> = {
  TACTICAL: 1,
  SEVERE: 1.15,
  CRITICAL: 1.3,
};

export function threatScale(threat: MissionThreat | undefined): number {
  return threat ? THREAT_SCALE[threat] ?? 1 : 1;
}
