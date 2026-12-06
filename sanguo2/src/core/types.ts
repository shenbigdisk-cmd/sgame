export type Id<T extends string> = number & { readonly __brand: T };
export type CityId = Id<'city'>;
export type GeneralId = Id<'general'>;
export type FactionId = Id<'faction'>;
export type ArmyId = Id<'army'>;

export type TroopType = 'spear' | 'cav' | 'xbow' | 'archer' | 'siege' | 'navy';
export type Troops = Partial<Record<TroopType, number>>;

export interface Stats {
  lea: number;
  war: number;
  int: number;
  pol: number;
  cha: number;
}

export type GeneralStatus = 'free' | 'employed' | 'captured' | 'injured' | 'dead' | 'exiled';

export type GeneralLocation =
  | { kind: 'city'; cityId: CityId }
  | { kind: 'army'; armyId: ArmyId };

export type RelationKind = 'sworn' | 'family' | 'rival' | 'friend' | 'mentor' | 'spouse';

export interface GeneralRelation {
  with: GeneralId;
  kind: RelationKind;
  weight: number;
}

export interface GeneralTask {
  kind: string;
  cityId: CityId;
  monthsLeft: number;
  payload?: Record<string, number | string>;
}

export interface General {
  id: GeneralId;
  key: string;
  stats: Stats;
  loyalty: number;
  ambition: number;
  duty: number;
  affinity: number;
  birthYear: number;
  deathYear?: number;
  status: GeneralStatus;
  factionId?: FactionId;
  location: GeneralLocation;
  traits: string[];
  skills: string[];
  items: number[];
  task?: GeneralTask;
  relations: GeneralRelation[];
}

export type CityPolicy = 'develop' | 'balanced' | 'military' | 'hoard';

export interface CitySnapshot {
  ownerId?: FactionId;
  pop: number;
  defense: number;
  totalTroops: number;
}

export interface City {
  id: CityId;
  key: string;
  ownerId?: FactionId;
  pop: number;
  agriculture: number;
  commerce: number;
  order: number;
  defense: number;
  loyalty: number;
  gold: number;
  food: number;
  troops: Troops;
  training: number;
  morale: number;
  weapons: { horse: number; xbow: number; siege: number };
  facilities: { kind: string; level: number; monthsLeft?: number }[];
  policy: CityPolicy;
  ordersUsedThisTurn: number;
  intel: Record<number, { turn: number; snap: CitySnapshot }>;
}

export interface Treaty {
  kind: 'ceasefire' | 'alliance' | 'vassal';
  monthsLeft: number;
}

export interface Faction {
  id: FactionId;
  key: string;
  rulerId: GeneralId;
  capitalId: CityId;
  color: number;
  relations: Record<number, { rapport: number; treaty?: Treaty }>;
  personality: {
    aggression: number;
    greed: number;
    honor: number;
    caution: number;
    ambition: number;
  };
  taxRate: number;
  alive: boolean;
  isPlayer: boolean;
}

export interface Army {
  id: ArmyId;
  factionId: FactionId;
  commanderId: GeneralId;
  deputyIds: GeneralId[];
  fromCityId: CityId;
  toCityId: CityId;
  progress: number;
  troops: Troops;
  supplies: number;
  morale: number;
}

export interface PendingBattle {
  id: number;
  attackerArmyId: ArmyId;
  defenderCityId: CityId;
  isSiege: boolean;
}

export type TurnPhase = 'orders' | 'resolving' | 'awaiting_battle' | 'awaiting_duel';

export interface LogEntry {
  turn: number;
  key: string;
  params?: Record<string, string | number>;
}

export interface GameState {
  schema: number;
  seed: number;
  rngState: number;
  date: { year: number; month: number };
  scenarioId: string;
  turnPhase: TurnPhase;
  cities: City[];
  generals: General[];
  factions: Faction[];
  armies: Army[];
  pendingBattles: PendingBattle[];
  flags: Record<string, number | boolean>;
  log: LogEntry[];
  turnSerial: number;
}
