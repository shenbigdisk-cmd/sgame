import type { CityId, FactionId, GeneralId } from './types';

export type GameEvent =
  | { type: 'turnStarted'; year: number; month: number; turnSerial: number }
  | { type: 'taskDone'; cityId: CityId; generalId: GeneralId; kind: string; text: string }
  | { type: 'economy'; cityId: CityId; gold?: number; rice?: number; kind: 'gold' | 'rice' }
  | {
      type: 'disaster';
      cityId: CityId;
      kind: 'flood' | 'drought' | 'revolt';
      landLoss: number;
      riceLoss: number;
      troopLoss: number;
    }
  | {
      type: 'search';
      cityId: CityId;
      generalId: GeneralId;
      found: 'general' | 'gold' | 'rice' | 'treasure' | 'item' | 'nothing';
      targetId?: GeneralId;
      amount?: number;
      /** found === 'item' 时为所得名马/兵书的 item id */
      itemId?: number;
    }
  | { type: 'recruit'; cityId: CityId; generalId: GeneralId; targetId: GeneralId; success: boolean }
  | { type: 'defect'; generalId: GeneralId; fromFactionId?: FactionId; toFactionId: FactionId }
  | { type: 'march'; fromCityId: CityId; toCityId: CityId; factionId: FactionId }
  | {
      type: 'battleStarted';
      cityId: CityId;
      attackerFactionId: FactionId;
      defenderFactionId?: FactionId;
    }
  | {
      type: 'battleResolved';
      cityId: CityId;
      attackerFactionId: FactionId;
      defenderFactionId?: FactionId;
      attackerWon: boolean;
      attackerLosses: number;
      defenderLosses: number;
      capturedGenerals: number;
    }
  | {
      type: 'duel';
      winnerId: GeneralId;
      loserId: GeneralId;
      result: 'kill' | 'capture' | 'yield' | 'flee';
    }
  | { type: 'cityCaptured'; cityId: CityId; factionId: FactionId }
  | { type: 'cityLost'; cityId: CityId; factionId?: FactionId }
  | { type: 'alliance'; a: FactionId; b: FactionId; months: number }
  | { type: 'allianceEnded'; a: FactionId; b: FactionId }
  | { type: 'factionEliminated'; factionId: FactionId }
  | { type: 'gameEnded'; winnerFactionId?: FactionId; reason: 'unified' | 'eliminated' }
  | { type: 'appeared'; generalId: GeneralId; cityId: CityId }
  | { type: 'died'; generalId: GeneralId; factionId?: FactionId; heirId?: GeneralId }
  | { type: 'note'; key: string; params?: Record<string, string | number> };
