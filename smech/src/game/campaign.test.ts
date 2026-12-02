import { beforeEach, describe, expect, it } from 'vitest';
import {
  CAMPAIGN_MISSIONS,
  CAMPAIGN_STORY,
  PILOT_SKILLS,
  SQUAD,
  addCampaignXp,
  completeCampaignMission,
  createFreshCampaign,
  CAMPAIGN_STORAGE_KEY,
  deployHullFraction,
  isMissionUnlocked,
  loadCampaign,
  missionAct,
  missionIsBreached,
  missionRewardCredits,
  missionSetbacks,
  optionalBonusAvailable,
  optionalBonusCredits,
  recordCampaignFailure,
  redeployHullMul,
  salvageCreditsMul,
  saveCampaign,
  unlockPilotSkill,
  xpForLevel,
} from './campaign';

describe('Campaign data and state persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('creates a fresh campaign with default values', () => {
    const campaign = createFreshCampaign('Valkyrie', 'GHOST-7');
    expect(campaign.pilotName).toBe('Valkyrie');
    expect(campaign.callsign).toBe('GHOST-7');
    expect(campaign.level).toBe(1);
    expect(campaign.skillPoints).toBe(1);
    expect(campaign.completedMissionIds).toHaveLength(0);
    expect(campaign.activeMissionId).toBe(CAMPAIGN_MISSIONS[0].id);
    expect(campaign.factions.allied_command).toBe(30);
  });

  it('round-trips campaign state through localStorage', () => {
    const fresh = createFreshCampaign('Striker', 'VIPER-3');
    saveCampaign(fresh);
    const loaded = loadCampaign();
    expect(loaded.pilotName).toBe('Striker');
    expect(loaded.callsign).toBe('VIPER-3');
  });

  it('handles XP gain and level ups properly', () => {
    const fresh = createFreshCampaign();
    expect(fresh.level).toBe(1);
    expect(xpForLevel(1)).toBe(500);

    // Gain 600 XP -> Level 2 with 100 XP remaining and +1 skill point
    const updated = addCampaignXp(fresh, 600);
    expect(updated.level).toBe(2);
    expect(updated.xp).toBe(100);
    expect(updated.skillPoints).toBe(2);
  });

  it('unlocks pilot skills and deducts skill points', () => {
    let state = createFreshCampaign();
    state.skillPoints = 3;

    const res1 = unlockPilotSkill(state, 'deadly_aim');
    expect(res1.success).toBe(true);
    expect(res1.state.skills.deadly_aim).toBe(1);
    expect(res1.state.skillPoints).toBe(2);

    state = res1.state;
    // Try to unlock skill with cost 3 when having 2 points
    const res2 = unlockPilotSkill(state, 'dash_vector');
    expect(res2.success).toBe(false);
    expect(res2.reason).toBe('not_enough_points');
  });

  it('respects skill max rank limits', () => {
    let state = createFreshCampaign();
    state.skillPoints = 10;
    const maxRank = PILOT_SKILLS.deadly_aim.maxRank;

    for (let i = 0; i < maxRank; i++) {
      const res = unlockPilotSkill(state, 'deadly_aim');
      expect(res.success).toBe(true);
      state = res.state;
    }

    // Try exceeding max rank
    const overRes = unlockPilotSkill(state, 'deadly_aim');
    expect(overRes.success).toBe(false);
    expect(overRes.reason).toBe('already_max_rank');
  });

  it('completes campaign mission, updates factions and unlocks next mission', () => {
    const state = createFreshCampaign();
    const mission = CAMPAIGN_MISSIONS[0];
    const salvageItem = mission.salvagePool[0];

    const completedState = completeCampaignMission(state, mission.id, salvageItem);
    expect(completedState.completedMissionIds).toContain(mission.id);
    expect(completedState.activeMissionId).toBe(CAMPAIGN_MISSIONS[1].id);
    expect(completedState.factions.allied_command).toBe(state.factions.allied_command + 25);
    expect(completedState.salvageInventory).toContainEqual(salvageItem);
  });

  it('unlocks missions sequentially', () => {
    const state = createFreshCampaign();
    expect(isMissionUnlocked(state, CAMPAIGN_MISSIONS[0].id)).toBe(true);
    expect(isMissionUnlocked(state, CAMPAIGN_MISSIONS[1].id)).toBe(false);
    expect(isMissionUnlocked(state, CAMPAIGN_MISSIONS[5].id)).toBe(false);

    const afterFirst = completeCampaignMission(state, CAMPAIGN_MISSIONS[0].id);
    expect(isMissionUnlocked(afterFirst, CAMPAIGN_MISSIONS[1].id)).toBe(true);
    expect(isMissionUnlocked(afterFirst, CAMPAIGN_MISSIONS[2].id)).toBe(false);
  });

  it('ships six missions across three acts with a full squad', () => {
    expect(CAMPAIGN_MISSIONS).toHaveLength(6);
    expect(CAMPAIGN_STORY.acts).toHaveLength(3);
    expect(SQUAD).toHaveLength(4);
    expect(SQUAD[0].callsign).toBe('RAVEN-1');
    for (const mission of CAMPAIGN_MISSIONS) {
      expect(missionAct(mission)).toBeGreaterThanOrEqual(1);
      expect(missionAct(mission)).toBeLessThanOrEqual(3);
      expect(mission.briefingTranscript.length).toBeGreaterThanOrEqual(3);
      expect(mission.debriefTranscript!.length).toBeGreaterThanOrEqual(3);
      expect(mission.transmissions.length).toBeGreaterThanOrEqual(4);
      expect(mission.salvagePool.length).toBeGreaterThanOrEqual(3);
      // Every mission ends with an extraction stage
      const lastStage = Math.max(...mission.objectives.map((o) => o.stage));
      expect(mission.objectives.some((o) => o.stage === lastStage && o.type === 'reach_extraction')).toBe(true);
      // At most one kill-count objective per stage (engine credits one per kill)
      for (let stage = 1; stage <= lastStage; stage++) {
        const killObjs = mission.objectives.filter(
          (o) => o.stage === stage && (o.type === 'neutralize_outpost' || o.type === 'secure_fob'),
        );
        expect(killObjs.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps every kill objective within reach of its spawns', () => {
    for (const mission of CAMPAIGN_MISSIONS) {
      for (const obj of mission.objectives) {
        if (obj.type !== 'neutralize_outpost' && obj.type !== 'secure_fob') continue;
        const spawns = mission.tacticalSpawns.filter((s) => s.stage === obj.stage);
        expect(spawns.length).toBeGreaterThanOrEqual(obj.targetCount);
        for (const spawn of spawns) {
          const dist = Math.hypot(spawn.pos[0] - obj.pos[0], spawn.pos[1] - obj.pos[1]);
          expect(dist).toBeLessThanOrEqual((obj.radius ?? 35) + 35);
        }
      }
    }
  });
});

describe('Committed losses', () => {
  const mission = CAMPAIGN_MISSIONS[0];

  beforeEach(() => {
    localStorage.clear();
  });

  it('starts every operation at full hull and full salvage', () => {
    const state = createFreshCampaign();
    expect(state.setbacks).toEqual({});
    expect(missionSetbacks(state, mission.id)).toBe(0);
    expect(redeployHullMul(state, mission.id)).toBe(1);
    expect(salvageCreditsMul(state, mission.id)).toBe(1);
    expect(missionRewardCredits(state, mission)).toBe(mission.rewards.credits);
    expect(missionIsBreached(state, mission.id)).toBe(false);
  });

  it('a lost sortie costs hull, salvage and Command standing', () => {
    const state = recordCampaignFailure(createFreshCampaign(), mission.id);
    expect(missionSetbacks(state, mission.id)).toBe(1);
    expect(redeployHullMul(state, mission.id)).toBeCloseTo(0.85, 6);
    expect(salvageCreditsMul(state, mission.id)).toBeCloseTo(0.8, 6);
    expect(missionRewardCredits(state, mission)).toBe(Math.round(mission.rewards.credits * 0.8));
    expect(state.factions.allied_command).toBe(25);
    expect(state.factions.syndicate_black).toBe(5);
    expect(missionIsBreached(state, mission.id)).toBe(false);
  });

  it('hull penalties stop at two steps while salvage keeps sliding to a floor', () => {
    let state = createFreshCampaign();
    for (let i = 0; i < 5; i++) state = recordCampaignFailure(state, mission.id);
    expect(missionSetbacks(state, mission.id)).toBe(5);
    expect(redeployHullMul(state, mission.id)).toBeCloseTo(0.7, 6);
    expect(salvageCreditsMul(state, mission.id)).toBeCloseTo(0.5, 6);
    expect(missionRewardCredits(state, mission)).toBe(Math.round(mission.rewards.credits * 0.5));
    expect(missionIsBreached(state, mission.id)).toBe(true);
  });

  it('only the failed operation is affected', () => {
    const other = CAMPAIGN_MISSIONS[1];
    const state = recordCampaignFailure(createFreshCampaign(), mission.id);
    expect(missionSetbacks(state, other.id)).toBe(0);
    expect(redeployHullMul(state, other.id)).toBe(1);
    expect(missionRewardCredits(state, other)).toBe(other.rewards.credits);
  });

  it('ignores unknown operation ids and never drops Command below zero', () => {
    const state = createFreshCampaign();
    expect(recordCampaignFailure(state, 'op-does-not-exist')).toBe(state);

    let drained = { ...state, factions: { ...state.factions, allied_command: 3 } };
    drained = recordCampaignFailure(drained, mission.id);
    expect(drained.factions.allied_command).toBe(0);
  });

  it('survives a save/load round trip', () => {
    const state = recordCampaignFailure(createFreshCampaign(), mission.id);
    saveCampaign(state);
    const loaded = loadCampaign();
    expect(missionSetbacks(loaded, mission.id)).toBe(1);
    expect(redeployHullMul(loaded, mission.id)).toBeCloseTo(0.85, 6);
  });

  it('migrates a v3 save without losing progress', () => {
    const legacy = {
      ...createFreshCampaign('Kestrel', 'RAVEN-2'),
      version: 3,
      completedMissionIds: [CAMPAIGN_MISSIONS[0].id],
      skillPoints: 4,
      skills: { deadly_aim: 3 },
      setbacks: undefined,
    };
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(legacy));
    const loaded = loadCampaign();
    expect(loaded.pilotName).toBe('Kestrel');
    expect(loaded.completedMissionIds).toEqual([CAMPAIGN_MISSIONS[0].id]);
    expect(loaded.skills.deadly_aim).toBe(3);
    expect(loaded.skillPoints).toBe(4);
    expect(loaded.setbacks).toEqual({});
  });

  it('rejects junk setback payloads instead of trusting them', () => {
    const junk = {
      ...createFreshCampaign(),
      setbacks: { [mission.id]: 'lots', __proto__x: 2, other: -4, huge: 1e9 },
    };
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(junk));
    const loaded = loadCampaign();
    expect(missionSetbacks(loaded, mission.id)).toBe(0);
    expect(missionSetbacks(loaded, 'huge')).toBe(99);
  });
});

describe('Deployment hull fraction', () => {
  it('passes real fractions through and clamps the rest', () => {
    expect(deployHullFraction(1)).toBe(1);
    expect(deployHullFraction(0.85)).toBeCloseTo(0.85, 6);
    expect(deployHullFraction(0.3)).toBeCloseTo(0.3, 6);
    expect(deployHullFraction(0.1)).toBe(0.2);
    expect(deployHullFraction(2)).toBe(1);
    expect(deployHullFraction(undefined)).toBe(1);
    expect(deployHullFraction(Number.NaN)).toBe(1);
    expect(deployHullFraction('0.5')).toBe(1);
  });
});

describe('Bonus objectives', () => {
  it('every operation offers exactly one optional objective with a payout', () => {
    for (const mission of CAMPAIGN_MISSIONS) {
      const optional = mission.objectives.filter((o) => o.optional);
      expect(optional, mission.id).toHaveLength(1);
      expect(optional[0].bonusCredits ?? 0).toBeGreaterThan(0);
    }
  });

  it('bonus objectives sit on a real stage and never hijack main-objective credit', () => {
    const consuming = new Set(['neutralize_outpost', 'secure_fob', 'eliminate_warlord', 'demolish_installation']);
    for (const mission of CAMPAIGN_MISSIONS) {
      const stages = new Set(mission.objectives.map((o) => o.stage));
      for (const optional of mission.objectives.filter((o) => o.optional)) {
        expect(stages.has(optional.stage), mission.id).toBe(true);
        // The engine credits each kill/demolition to one objective, so an
        // optional objective of the same consuming type on the same stage
        // could steal or starve the main objective.
        const clashes = mission.objectives.filter(
          (o) => !o.optional && o.stage === optional.stage && o.type === optional.type && consuming.has(o.type),
        );
        expect(clashes, `${mission.id}/${optional.id}`).toHaveLength(0);
      }
    }
  });

  it('hold_zone objectives count seconds, so targetCount must match holdSeconds', () => {
    // campaignEngine credits a hold_zone one point per second held; holdSeconds
    // is display metadata. If the two drift the ring clears instantly.
    for (const mission of CAMPAIGN_MISSIONS) {
      for (const obj of mission.objectives.filter((o) => o.type === 'hold_zone')) {
        expect(obj.targetCount, `${mission.id}/${obj.id}`).toBe(obj.holdSeconds ?? obj.targetCount);
        expect(obj.targetCount).toBeGreaterThan(1);
      }
    }
  });

  it('pays only for optional objectives that were actually cleared', () => {
    const template = CAMPAIGN_MISSIONS[0].objectives;
    const cleared = template.map((o) => (o.optional ? { ...o, completed: true } : o));
    expect(optionalBonusAvailable(template)).toBeGreaterThan(0);
    expect(optionalBonusCredits(template)).toBe(0);
    expect(optionalBonusCredits(cleared)).toBe(optionalBonusAvailable(template));
  });
});
