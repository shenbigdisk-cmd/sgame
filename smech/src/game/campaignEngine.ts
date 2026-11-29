import {
  computeMissionRank,
  type CampaignMission,
  type CampaignObjective,
  type MissionPerformance,
  type RadioTransmission,
  type TacticalSpawn,
} from './campaign';
import type { EnemyKind } from './types';

export interface CampaignEngineCallbacks {
  onTransmission?: (transmission: RadioTransmission) => void;
  onObjectiveUpdate?: (objective: CampaignObjective) => void;
  onBonusCompleted?: (objective: CampaignObjective) => void;
  onStageAdvance?: (stage: number, newSpawns: TacticalSpawn[]) => void;
  onMissionSuccess?: (performance: MissionPerformance) => void;
}

export class CampaignEngine {
  mission: CampaignMission;
  objectives: CampaignObjective[];
  currentStage = 1;
  firedTransmissions: Set<string> = new Set();
  callbacks: CampaignEngineCallbacks;
  extractionReady = false;
  missionCompleted = false;
  timeElapsed = 0;
  kills = 0;
  lastHullRatio = 1;
  private lowHullAlerted = false;

  constructor(mission: CampaignMission, callbacks: CampaignEngineCallbacks = {}) {
    this.mission = mission;
    this.objectives = mission.objectives.map((obj) => ({ ...obj }));
    this.callbacks = callbacks;

    // Check if initial stage includes extraction
    const currentObjs = this.objectives.filter((o) => o.stage === this.currentStage);
    if (currentObjs.some((o) => o.type === 'reach_extraction')) {
      this.extractionReady = true;
    }

    // Fire stage 1 transmissions
    this.checkTransmissionsForStage(1);
  }

  checkTransmissionsForStage(stage: number): void {
    for (const t of this.mission.transmissions) {
      if (t.stageTrigger === stage && !this.firedTransmissions.has(t.id)) {
        this.firedTransmissions.add(t.id);
        this.callbacks.onTransmission?.(t);
      }
    }
  }

  getSpawnsForStage(stage: number): TacticalSpawn[] {
    return this.mission.tacticalSpawns.filter((s) => s.stage === stage);
  }

  onEnemyKilled(kind: EnemyKind, _pos?: { x: number; z: number }, isBoss?: boolean): void {
    this.kills += 1;
    let changed = false;
    const activeStageObjs = this.objectives.filter(
      (o) => o.stage === this.currentStage && !o.completed,
    );

    for (const obj of activeStageObjs) {
      if (obj.type === 'neutralize_outpost' || obj.type === 'secure_fob') {
        // Campaign mode disables random arena waves, so every stage kill is
        // part of this tactical encounter. Don't drop credit when pursuers
        // chase the player away from their original spawn radius.
        if (obj.targetKind && obj.targetKind !== kind) {
          continue;
        }

        obj.currentCount += 1;
        if (obj.currentCount >= obj.targetCount) {
          obj.completed = true;
          if (obj.optional) this.notifyBonus(obj);
        }
        changed = true;
        this.callbacks.onObjectiveUpdate?.(obj);
        break; // Count each kill toward one active objective
      } else if (obj.type === 'eliminate_warlord') {
        if (isBoss || (obj.targetKind && obj.targetKind === kind) || !obj.targetKind) {
          obj.currentCount += 1;
          if (obj.currentCount >= obj.targetCount) {
            obj.completed = true;
            if (obj.optional) this.notifyBonus(obj);
          }
          changed = true;
          this.callbacks.onObjectiveUpdate?.(obj);
          break;
        }
      }
    }

    if (changed) {
      this.evaluateStageProgress();
    }
  }

  private notifyBonus(obj: CampaignObjective): void {
    this.callbacks.onBonusCompleted?.(obj);
    this.callbacks.onTransmission?.({
      id: `bonus_${obj.id}`,
      sender: 'Cpl. Park',
      callsign: 'GHOST',
      text: `Bonus secured: ${obj.title}. Command is crediting RAVEN squad with hazard pay.`,
    });
  }

  getPerformance(): MissionPerformance {
    const bonusObjs = this.objectives.filter((o) => o.optional);
    const bonusCompleted = bonusObjs.filter((o) => o.completed).length;
    const hullRemainingPct = Math.round(Math.max(0, Math.min(1, this.lastHullRatio)) * 100);
    const elapsedSec = Math.round(this.timeElapsed);
    return {
      elapsedSec,
      kills: this.kills,
      hullRemainingPct,
      bonusCompleted,
      bonusTotal: bonusObjs.length,
      rank: computeMissionRank({
        elapsedSec,
        hullRemainingPct,
        bonusCompleted,
        bonusTotal: bonusObjs.length,
      }),
    };
  }

  onInstallationDestroyed(idOrName: string, pos?: { x: number; z: number }): void {
    let changed = false;
    const activeStageObjs = this.objectives.filter(
      (o) => o.stage === this.currentStage && !o.completed && o.type === 'demolish_installation',
    );

    for (const obj of activeStageObjs) {
      const nameMatch =
        obj.installationName &&
        (obj.installationName.toLowerCase().includes(idOrName.toLowerCase()) ||
          idOrName.toLowerCase().includes(obj.installationName.toLowerCase()));

      let posMatch = false;
      if (pos && obj.pos) {
        const dist = Math.hypot(pos.x - obj.pos[0], pos.z - obj.pos[1]);
        if (dist < 40) posMatch = true;
      }

      if (nameMatch || posMatch || activeStageObjs.length === 1) {
        obj.currentCount += 1;
        if (obj.currentCount >= obj.targetCount) {
          obj.completed = true;
          if (obj.optional) this.notifyBonus(obj);
        }
        changed = true;
        this.callbacks.onObjectiveUpdate?.(obj);
        break;
      }
    }

    if (changed) {
      this.evaluateStageProgress();
    }
  }

  update(dt: number, playerX: number, playerZ: number, playerHpRatio: number): void {
    this.timeElapsed += dt;
    this.lastHullRatio = playerHpRatio;

    if (this.missionCompleted) return;

    // One-shot tactical squad callout when hull dips below 35%
    if (!this.lowHullAlerted && playerHpRatio > 0 && playerHpRatio < 0.35) {
      this.lowHullAlerted = true;
      this.callbacks.onTransmission?.({
        id: 't_squad_low_hull',
        sender: 'WO. Okafor',
        callsign: 'DOC',
        text: 'Raven, your armor is critical! Break line of sight and grab field repair pods!',
      });
    }

    // Check active zone infiltrate / hold / extraction objectives
    const activeStageObjs = this.objectives.filter(
      (o) => o.stage === this.currentStage && !o.completed,
    );

    for (const obj of activeStageObjs) {
      if (obj.type === 'infiltrate_zone' && obj.pos) {
        const dx = playerX - obj.pos[0];
        const dz = playerZ - obj.pos[1];
        const dist = Math.hypot(dx, dz);
        const radius = obj.radius || 30;
        if (dist <= radius) {
          obj.completed = true;
          obj.currentCount = 1;
          if (obj.optional) this.notifyBonus(obj);
          this.callbacks.onObjectiveUpdate?.(obj);
          this.evaluateStageProgress();
          if (!obj.optional) return;
        }
      } else if (obj.type === 'hold_zone' && obj.pos) {
        // Defense stage: the timer only runs while the player holds the ring.
        // Leaving pauses the hold (it never resets) — MW-style forgiveness.
        const dx = playerX - obj.pos[0];
        const dz = playerZ - obj.pos[1];
        const dist = Math.hypot(dx, dz);
        const radius = obj.radius || 35;
        if (dist <= radius) {
          const before = Math.floor(obj.currentCount);
          obj.currentCount += dt;
          const after = Math.floor(obj.currentCount);
          if (after !== before) {
            this.callbacks.onObjectiveUpdate?.(obj);
          }
          if (obj.currentCount >= obj.targetCount) {
            obj.currentCount = obj.targetCount;
            obj.completed = true;
            if (obj.optional) this.notifyBonus(obj);
            this.callbacks.onObjectiveUpdate?.(obj);
            this.evaluateStageProgress();
            return;
          }
        }
      } else if (obj.type === 'reach_extraction' && this.extractionReady) {
        const targetX = obj.pos ? obj.pos[0] : this.mission.extractionZone.x;
        const targetZ = obj.pos ? obj.pos[1] : this.mission.extractionZone.z;
        const radius = obj.radius || this.mission.extractionZone.radius || 35;
        const dx = playerX - targetX;
        const dz = playerZ - targetZ;
        const dist = Math.hypot(dx, dz);

        if (dist <= radius) {
          obj.completed = true;
          obj.currentCount = 1;
          this.missionCompleted = true;
          this.callbacks.onObjectiveUpdate?.(obj);
          this.callbacks.onMissionSuccess?.(this.getPerformance());
          return;
        }
      }
    }
  }

  evaluateStageProgress(): void {
    // Optional objectives are bonus intel/salvage — they never block advance.
    const stageObjs = this.objectives.filter(
      (o) => o.stage === this.currentStage && !o.optional,
    );
    const allStageDone = stageObjs.length > 0 && stageObjs.every((o) => o.completed);

    if (allStageDone) {
      const nextStage = this.currentStage + 1;
      const nextStageObjs = this.objectives.filter((o) => o.stage === nextStage);

      if (nextStageObjs.length > 0) {
        // Advance to next stage
        this.currentStage = nextStage;
        const newSpawns = this.getSpawnsForStage(nextStage);
        this.callbacks.onStageAdvance?.(nextStage, newSpawns);

        // Check if next stage opens extraction
        if (nextStageObjs.some((o) => o.type === 'reach_extraction')) {
          this.extractionReady = true;
        }

        // Fire transmissions for this stage
        this.checkTransmissionsForStage(nextStage);
      } else {
        // No further stages
        if (!this.missionCompleted) {
          this.missionCompleted = true;
          this.callbacks.onMissionSuccess?.(this.getPerformance());
        }
      }
    }
  }
}
