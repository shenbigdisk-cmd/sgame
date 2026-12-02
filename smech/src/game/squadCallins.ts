/**
 * Raven Squad call-ins.
 *
 * The squad has dossiers, portraits and radio chatter through the whole
 * campaign and, until now, no mechanical presence at all — you could not tell
 * Havoc from a wallpaper. These are the three things they actually do for you
 * in a fight, charged by the fight itself: every kill banks command charge,
 * and each call-in spends it.
 *
 * Pure data and arithmetic live here so the engine, the HUD and the tests all
 * read one definition.
 */

export type CallinId = 'havoc_barrage' | 'ghost_overwatch' | 'doc_repair';

export interface CallinDef {
  id: CallinId;
  /** Who answers the radio. */
  callsign: string;
  /** Full name for the HUD tooltip line. */
  name: string;
  /** Keyboard code, without the "Key" prefix, for display. */
  key: string;
  /** Command charge required. */
  cost: number;
  /** One line, player-facing. */
  desc: string;
  color: string;
}

/** Command meter ceiling. */
export const SQUAD_METER_MAX = 100;
/** Charge banked per hostile killed. */
export const CHARGE_PER_KILL = 8;
/** Charge banked for putting down a boss. */
export const CHARGE_PER_BOSS_KILL = 20;

export const CALLINS: Record<CallinId, CallinDef> = {
  havoc_barrage: {
    id: 'havoc_barrage',
    callsign: 'HAVOC',
    name: 'Sgt. Voss — walking barrage',
    key: 'G',
    cost: 50,
    desc: 'Havoc walks a barrage onto the ground ahead of you.',
    color: '#ef4444',
  },
  ghost_overwatch: {
    id: 'ghost_overwatch',
    callsign: 'GHOST',
    name: 'Ghost — overwatch',
    key: 'H',
    cost: 35,
    desc: 'Ghost takes the weakest hostile off the board and lights up the sector.',
    color: '#38bdf8',
  },
  doc_repair: {
    id: 'doc_repair',
    callsign: 'DOC',
    name: 'Doc — field repair',
    key: 'J',
    cost: 40,
    desc: 'Doc patches the hull and dumps a shield cell into the bus.',
    color: '#10b981',
  },
};

/** Stable order for the HUD. */
export const CALLIN_ORDER: CallinId[] = ['havoc_barrage', 'ghost_overwatch', 'doc_repair'];

export interface SquadHudCall {
  id: CallinId;
  callsign: string;
  name: string;
  key: string;
  cost: number;
  desc: string;
  color: string;
  ready: boolean;
}

export interface SquadHud {
  charge: number;
  max: number;
  calls: SquadHudCall[];
}

/** Bank charge, clamped to the meter. Junk resolves to the current value. */
export function addSquadCharge(charge: number, amount: number): number {
  const base = Number.isFinite(charge) ? Math.max(0, charge) : 0;
  if (!Number.isFinite(amount)) return Math.min(SQUAD_METER_MAX, base);
  return Math.min(SQUAD_METER_MAX, base + amount);
}

/** Charge a single kill is worth. */
export function chargeForKill(boss: boolean): number {
  return boss ? CHARGE_PER_BOSS_KILL : CHARGE_PER_KILL;
}

export function callinDef(id: CallinId): CallinDef | undefined {
  return CALLINS[id];
}

export function canCallCallin(charge: number, id: CallinId): boolean {
  const def = CALLINS[id];
  if (!def) return false;
  return (Number.isFinite(charge) ? charge : 0) >= def.cost;
}

/** Spend a call-in's cost. Returns the charge unchanged when it is not ready. */
export function spendSquadCharge(charge: number, id: CallinId): number {
  if (!canCallCallin(charge, id)) return Number.isFinite(charge) ? charge : 0;
  return Math.max(0, charge - CALLINS[id].cost);
}

/** What the HUD draws. */
export function squadHudModel(charge: number): SquadHud {
  const current = Math.min(SQUAD_METER_MAX, Math.max(0, Number.isFinite(charge) ? charge : 0));
  return {
    charge: current,
    max: SQUAD_METER_MAX,
    calls: CALLIN_ORDER.map((id) => {
      const def = CALLINS[id];
      return {
        id,
        callsign: def.callsign,
        name: def.name,
        key: def.key,
        cost: def.cost,
        desc: def.desc,
        color: def.color,
        ready: current >= def.cost,
      };
    }),
  };
}
