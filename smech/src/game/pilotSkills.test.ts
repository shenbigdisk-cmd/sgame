import { describe, expect, it } from 'vitest';
import { PILOT_SKILLS, type PilotSkillId } from './campaign';
import { pilotEffects, spentSkillPoints } from './pilotSkills';

describe('pilot skill effects', () => {
  it('leaves a fresh pilot exactly as the game was', () => {
    const none = pilotEffects(undefined);
    const empty = pilotEffects({});
    for (const effects of [none, empty]) {
      expect(effects).toEqual({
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
      });
    }
  });

  it('turns every rank into the number the war room promises', () => {
    expect(pilotEffects({ deadly_aim: 3 }).critMul).toBeCloseTo(1.45, 6); // +15% per rank
    expect(pilotEffects({ overclock: 2 }).cooldownCut).toBeCloseTo(1.2, 6); // 0.6s per rank
    expect(pilotEffects({ kinetic_slugs: 2 }).projectileSpeed).toBeCloseTo(1.5, 6); // +25% per rank
    const stride = pilotEffects({ anchor_stride: 3 });
    expect(stride.reverseMul).toBeCloseTo(1.6, 6);
    expect(stride.turnMul).toBeCloseTo(1.45, 6);
    expect(pilotEffects({ cushion_plating: 2 }).damageTakenMul).toBeCloseTo(0.75, 6); // 25% at max
    expect(pilotEffects({ coolant_inject: 3 }).heatDissipation).toBeCloseTo(1.2, 6); // +20% at max
    expect(pilotEffects({ siphon_grid: 2 }).shieldOnKill).toBeCloseTo(24, 6); // 12 per rank
    expect(pilotEffects({ sensor_sweep: 3 }).radarBonus).toBeCloseTo(120, 6); // +40m per rank
    expect(pilotEffects({ field_rearm: 2 }).rackBonus).toBeCloseTo(2, 6); // +1 cartridge per rank
    expect(pilotEffects({ core_shielding: 1 }).breaker).toBe(true);
    expect(pilotEffects({ dash_vector: 1 }).dash).toBe(true);
    expect(pilotEffects({ orbital_beacon: 1 }).resupply).toBe(true);
  });

  it('clamps ranks to what the tree actually sells, and ignores junk', () => {
    const maxed = pilotEffects({ deadly_aim: 99, siphon_grid: 7, sensor_sweep: -3, field_rearm: Number.NaN });
    expect(maxed.critMul).toBeCloseTo(1 + 0.15 * PILOT_SKILLS.deadly_aim.maxRank, 6);
    expect(maxed.shieldOnKill).toBeCloseTo(12 * PILOT_SKILLS.siphon_grid.maxRank, 6);
    expect(maxed.radarBonus).toBe(0);
    expect(maxed.rackBonus).toBe(0);
  });

  it('counts the points invested, for the war-room header', () => {
    expect(spentSkillPoints(undefined)).toBe(0);
    expect(spentSkillPoints({ deadly_aim: 2, overclock: 1 })).toBe(3);
    expect(spentSkillPoints({ sensor_sweep: 99 })).toBe(PILOT_SKILLS.sensor_sweep.maxRank);
  });

  it('covers every skill the tree sells, so none is a display-only entry', () => {
    const covered: PilotSkillId[] = [
      'deadly_aim', 'overclock', 'kinetic_slugs', 'anchor_stride', 'cushion_plating',
      'dash_vector', 'coolant_inject', 'siphon_grid', 'core_shielding',
      'sensor_sweep', 'field_rearm', 'orbital_beacon',
    ];
    expect(covered.sort()).toEqual((Object.keys(PILOT_SKILLS) as PilotSkillId[]).sort());
  });
});
