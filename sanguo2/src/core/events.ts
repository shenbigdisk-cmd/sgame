import type { ArmyId, CityId, FactionId, GeneralId } from './types';

export type GameEvent =
  | {
      type: 'turnStarted';
      year: number;
      month: number;
      turnSerial: number;
    }
  | {
      type: 'taskCompleted';
      cityId: CityId;
      generalId: GeneralId;
      kind: string;
      deltaText: string;
    }
  | {
      type: 'economyTick';
      cityId: CityId;
      goldDelta: number;
      foodDelta: number;
      starved: boolean;
    }
  | {
      type: 'armyMoved';
      armyId: ArmyId;
      fromCityId: CityId;
      toCityId: CityId;
      progress: number;
    }
  | {
      type: 'battleResolved';
      cityId: CityId;
      attackerFactionId: FactionId;
      defenderFactionId?: FactionId;
      attackerWon: boolean;
      attackerLosses: number;
      defenderLosses: number;
      captured: boolean;
    }
  | {
      type: 'officerRecruited';
      generalId: GeneralId;
      factionId: FactionId;
      cityId: CityId;
      success: boolean;
    }
  | {
      type: 'officerDefected';
      generalId: GeneralId;
      fromFactionId?: FactionId;
      toFactionId: FactionId;
    }
  | {
      type: 'factionEliminated';
      factionId: FactionId;
    }
  | {
      type: 'gameEnded';
      winnerFactionId?: FactionId;
      reason: 'unified' | 'player_eliminated';
    }
  | {
      type: 'log';
      key: string;
      params?: Record<string, string | number>;
    };
