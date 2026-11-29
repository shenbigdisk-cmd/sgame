import type { PilotSkillId } from './campaign';

export type PilotSkillRanks = Partial<Record<PilotSkillId, number>>;

export interface PilotSkillModifiers {
  /** Extra critical hit chance so gunnery crits proc even in campaign sorties. */
  critChanceBonus: number;
  /** Multiplier applied on top of base 2x critical hit damage (+15% per rank). */
  critDamageMul: number;
  /** Multiplier for aim-assist reticle forgiveness. */
  assistMul: number;
  /** Seconds trimmed from active weapon cooldowns on every enemy kill. */
  killCooldownCut: number;
  /** Multiplier for player projectile flight speed. */
  projectileSpeedMul: number;
  /** Multiplier for structural breach damage. */
  breachMul: number;
  /** Multiplier for reverse movement speed. */
  reverseSpeedMul: number;
  /** Multiplier for hull turn rate. */
  turnRateMul: number;
  /** Damage reduction fraction (0..0.5) for explosive splash and ramming. */
  cushionReduction: number;
  /** Whether double-tap directional thruster burst is unlocked. */
  dashEnabled: boolean;
  /** Multiplier for weapon heat dissipation rate. */
  coolingMul: number;
  /** Heat level at which overheat clears (higher = shorter lockout). */
  overheatClearAt: number;
  /** Shield points restored on enemy kill or EMP shock. */
  siphonShield: number;
  /** Once-per-sortie survival at 1 HP with an EMP pulse. */
  emergencyBreaker: boolean;
  /** Extra radar detection range in metres. */
  radarRangeBonus: number;
  /** Extra enemy health-bar sight range in metres. */
  barRangeBonus: number;
  /** Extra capacity added to mounted Q/E ordnance racks. */
  extraRackCharges: number;
  /** Whether shield collapse calls in an automated nearby supply drop. */
  shieldCollapseResupply: boolean;
}

const rankOf = (skills: PilotSkillRanks | undefined, id: PilotSkillId, max: number) =>
  Math.max(0, Math.min(max, Math.floor(skills?.[id] ?? 0)));

/** Resolve all 12 campaign pilot skills into concrete combat modifiers. */
export function resolvePilotSkills(skills?: PilotSkillRanks): PilotSkillModifiers {
  const deadly = rankOf(skills, 'deadly_aim', 3);
  const overclock = rankOf(skills, 'overclock', 3);
  const kinetic = rankOf(skills, 'kinetic_slugs', 2);
  const anchor = rankOf(skills, 'anchor_stride', 3);
  const cushion = rankOf(skills, 'cushion_plating', 2);
  const dash = rankOf(skills, 'dash_vector', 1);
  const coolant = rankOf(skills, 'coolant_inject', 3);
  const siphon = rankOf(skills, 'siphon_grid', 2);
  const breaker = rankOf(skills, 'core_shielding', 1);
  const sensor = rankOf(skills, 'sensor_sweep', 3);
  const rearm = rankOf(skills, 'field_rearm', 2);
  const beacon = rankOf(skills, 'orbital_beacon', 1);

  return {
    critChanceBonus: deadly * 0.06,
    critDamageMul: 1 + deadly * 0.15,
    assistMul: 1 + deadly * 0.12,
    killCooldownCut: overclock * 0.6,
    projectileSpeedMul: 1 + kinetic * 0.25,
    breachMul: 1 + kinetic * 0.2,
    reverseSpeedMul: 1 + anchor * 0.2,
    turnRateMul: 1 + anchor * 0.15,
    cushionReduction: cushion * 0.25,
    dashEnabled: dash > 0,
    coolingMul: 1 + coolant * 0.2,
    overheatClearAt: Math.min(0.6, 0.15 + coolant * 0.14),
    siphonShield: siphon * 12,
    emergencyBreaker: breaker > 0,
    radarRangeBonus: sensor * 40,
    barRangeBonus: sensor * 45,
    extraRackCharges: rearm,
    shieldCollapseResupply: beacon > 0,
  };
}
