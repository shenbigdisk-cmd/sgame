import { describe, expect, it } from 'vitest';
import { resolvePilotSkills } from './pilotSkills';

describe('resolvePilotSkills', () => {
  it('returns neutral baseline modifiers when no skills are unlocked', () => {
    const mods = resolvePilotSkills();
    expect(mods.critChanceBonus).toBe(0);
    expect(mods.critDamageMul).toBe(1);
    expect(mods.assistMul).toBe(1);
    expect(mods.killCooldownCut).toBe(0);
    expect(mods.projectileSpeedMul).toBe(1);
    expect(mods.breachMul).toBe(1);
    expect(mods.reverseSpeedMul).toBe(1);
    expect(mods.turnRateMul).toBe(1);
    expect(mods.cushionReduction).toBe(0);
    expect(mods.dashEnabled).toBe(false);
    expect(mods.coolingMul).toBe(1);
    expect(mods.overheatClearAt).toBeCloseTo(0.15);
    expect(mods.siphonShield).toBe(0);
    expect(mods.emergencyBreaker).toBe(false);
    expect(mods.radarRangeBonus).toBe(0);
    expect(mods.extraRackCharges).toBe(0);
    expect(mods.shieldCollapseResupply).toBe(false);
  });

  it('scales every skill accurately and clamps ranks to their caps', () => {
    const mods = resolvePilotSkills({
      deadly_aim: 5,
      overclock: 3,
      kinetic_slugs: 2,
      anchor_stride: 3,
      cushion_plating: 2,
      dash_vector: 1,
      coolant_inject: 3,
      siphon_grid: 2,
      core_shielding: 1,
      sensor_sweep: 3,
      field_rearm: 2,
      orbital_beacon: 1,
    });
    expect(mods.critChanceBonus).toBeCloseTo(0.18);
    expect(mods.critDamageMul).toBeCloseTo(1.45);
    expect(mods.killCooldownCut).toBeCloseTo(1.8);
    expect(mods.projectileSpeedMul).toBeCloseTo(1.5);
    expect(mods.breachMul).toBeCloseTo(1.4);
    expect(mods.reverseSpeedMul).toBeCloseTo(1.6);
    expect(mods.turnRateMul).toBeCloseTo(1.45);
    expect(mods.cushionReduction).toBeCloseTo(0.5);
    expect(mods.dashEnabled).toBe(true);
    expect(mods.coolingMul).toBeCloseTo(1.6);
    expect(mods.overheatClearAt).toBeCloseTo(0.57);
    expect(mods.siphonShield).toBe(24);
    expect(mods.emergencyBreaker).toBe(true);
    expect(mods.radarRangeBonus).toBe(120);
    expect(mods.extraRackCharges).toBe(2);
    expect(mods.shieldCollapseResupply).toBe(true);
  });
});
