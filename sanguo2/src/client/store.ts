import { computed, signal } from '@preact/signals';
import '@core/turn/pipeline';
import { autoResolveDuel, initDuel, stepDuel, type DuelStance, type DuelState } from '@core/battle/duel';
import { resolveQuickBattle } from '@core/battle/quick';
import {
  applyTacticalOutcome,
  attackTacticalUnit,
  canMoveTo,
  endTacticalDay,
  initTacticalBattle,
  moveTacticalUnit,
  type TacticalBattle,
} from '@core/battle/tactical';
import { dispatch, type Command, type Result } from '@core/commands';
import type { GameEvent } from '@core/events';
import { runScriptedEvents, type ScriptedEventDef } from '@core/events/dsl';
import { hexDist, type Hex } from '@core/hex';
import { resumeAfterBattles } from '@core/turn/pipeline';
import type { CityId, FactionId, GameState, GeneralId } from '@core/types';
import { createInitialState, loadStaticContent } from '@content/load';
import { localName, setLocale, type Locale } from '@content/i18n';
import eventsRaw from '../../content/base/events.json';
import { formatGameEvent } from './formatEvent';
import { formatCommandText } from './formatCommand';
import { saveToSlot } from './save';

export type StaticContent = ReturnType<typeof loadStaticContent>;
export const staticContent = loadStaticContent();
export const game = signal<GameState>(createInitialState('190-dongzhuo', 19001));
export const selectedCityId = signal<CityId | null>(2 as CityId);
export const showRoads = signal(true);
export const localeSignal = signal<Locale>('zh-Hans');
export const toastMessage = signal<string | null>(null);
export const toastKind = signal<'error' | 'info'>('info');
export const recentEvents = signal<GameEvent[]>([]);
export const lastEventBatch = signal<GameEvent[]>([]);
export const undoDepth = signal<number>(0);

export const showAdvisorModal = signal<boolean>(false);
export const showSaveModal = signal<boolean>(false);
export const showNewGameModal = signal<boolean>(false);
export const activeDuel = signal<DuelState | null>(null);
export const activeTacticalBattle = signal<TacticalBattle | null>(null);
export const selectedBattleUnitId = signal<number | null>(null);
export const battleLog = signal<string[]>([]);

const undoStack: GameState[] = [];

export const selectedCity = computed(() => {
  const id = selectedCityId.value;
  if (id === null) return null;
  return game.value.cities[id] ?? null;
});

export function selectCity(cityId: CityId | null): void {
  selectedCityId.value = cityId;
}

export function toggleLocale(): void {
  const next: Locale = localeSignal.value === 'zh-Hans' ? 'en' : 'zh-Hans';
  setLocale(next);
  localeSignal.value = next;
}

export function showToast(msg: string, kind: 'error' | 'info' = 'error'): void {
  toastKind.value = kind;
  toastMessage.value = msg;
  setTimeout(() => {
    if (toastMessage.value === msg) toastMessage.value = null;
  }, 3200);
}

function openNextPendingBattle(s: GameState): void {
  const pb = s.pendingBattles[0];
  if (!pb) {
    activeTacticalBattle.value = null;
    return;
  }
  const army = s.armies.find((a) => a.id === pb.attackerArmyId);
  const city = s.cities[pb.defenderCityId];
  if (!army || !city) {
    s.pendingBattles.shift();
    openNextPendingBattle(s);
    return;
  }
  const battle = initTacticalBattle(s, army, city);
  activeTacticalBattle.value = battle;
  const playerFaction = s.factions.find((f) => f.isPlayer);
  const playerSide = army.factionId === playerFaction?.id ? 'attacker' : 'defender';
  const firstUnit = battle.units.find((u) => u.side === playerSide && u.troops > 0);
  selectedBattleUnitId.value = firstUnit?.id ?? null;
  const cityDef = staticContent.cities[city.id];
  battleLog.value = [`${cityDef ? localName(cityDef.name) : city.key} 攻防战开始！`];
}

export function issueCommand(cmd: Command): Result {
  const prev = game.value;
  const next = structuredClone(prev);
  const { events, result } = dispatch(next, cmd);
  if (!result.ok) {
    showToast(formatCommandText(result.reason, localeSignal.value === 'zh-Hans'));
    return result;
  }

  if (cmd.type === 'endTurn') {
    if (next.turnPhase === 'awaiting_battle') {
      openNextPendingBattle(next);
    } else {
      runScriptedEvents(next, eventsRaw as ScriptedEventDef[], events);
      void saveToSlot('autosave', next);
    }
    undoStack.length = 0;
  } else {
    undoStack.push(prev);
  }
  undoDepth.value = undoStack.length;
  game.value = next;
  recentEvents.value = [...events.slice(-8).reverse(), ...recentEvents.value].slice(0, 20);
  lastEventBatch.value = events;
  if (cmd.type !== 'endTurn' && events.length > 0) {
    showToast(formatGameEvent(events[0]!, next, staticContent, localeSignal.value), 'info');
  }
  return result;
}

function finishCurrentBattleAndResume(nextState: GameState, ev: GameEvent[]): void {
  const battleEvt = ev.find((e) => e.type === 'battleResolved');
  if (battleEvt && battleEvt.type === 'battleResolved') {
    const cityDef = staticContent.cities[battleEvt.cityId];
    const cname = cityDef ? localName(cityDef.name) : `City ${battleEvt.cityId}`;
    showToast(
      battleEvt.attackerWon
        ? `攻克 ${cname}！`
        : `${cname} 防守成功！`,
    );
  }

  if (nextState.pendingBattles.length > 0) {
    openNextPendingBattle(nextState);
  } else {
    activeTacticalBattle.value = null;
    resumeAfterBattles(nextState, ev);
    runScriptedEvents(nextState, eventsRaw as ScriptedEventDef[], ev);
    void saveToSlot('autosave', nextState);
  }
  game.value = nextState;
  recentEvents.value = [...ev.slice(-8).reverse(), ...recentEvents.value].slice(0, 20);
}

export function clickBattleHex(hex: Hex): void {
  const battle = activeTacticalBattle.value;
  if (!battle || battle.outcome) return;

  const s = structuredClone(game.value);
  const b = structuredClone(battle);
  const playerFaction = s.factions.find((f) => f.isPlayer);
  const army = s.armies.find((a) => a.id === b.armyId);
  const playerSide = army && playerFaction && army.factionId === playerFaction.id ? 'attacker' : 'defender';

  const clickedUnit = b.units.find((u) => u.troops > 0 && u.hex.q === hex.q && u.hex.r === hex.r);
  if (clickedUnit && clickedUnit.side === playerSide) {
    selectedBattleUnitId.value = clickedUnit.id;
    return;
  }

  const sel = b.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!sel || sel.side !== playerSide || sel.troops <= 0) return;

  if (clickedUnit && clickedUnit.side !== playerSide) {
    if (!sel.acted && hexDist(sel.hex, clickedUnit.hex) <= 1) {
      const dmg = attackTacticalUnit(s, b, sel.id, clickedUnit.id);
      const tName = staticContent.generals[clickedUnit.generalId]?.name;
      battleLog.value = [
        `第${b.day}日：造成 ${dmg} 伤害 (${tName ? localName(tName) : '守军'})`,
        ...battleLog.value,
      ].slice(0, 6);
      if (b.outcome) {
        const ev: GameEvent[] = [];
        applyTacticalOutcome(s, b, ev);
        finishCurrentBattleAndResume(s, ev);
        return;
      }
      game.value = s;
      activeTacticalBattle.value = b;
    }
    return;
  }

  if (!sel.moved && canMoveTo(b, sel, hex)) {
    moveTacticalUnit(b, sel.id, hex);
    activeTacticalBattle.value = b;
  }
}

export function endBattleTurnDay(): void {
  const battle = activeTacticalBattle.value;
  if (!battle || battle.outcome) return;
  const s = structuredClone(game.value);
  const b = structuredClone(battle);
  const playerFaction = s.factions.find((f) => f.isPlayer);
  const army = s.armies.find((a) => a.id === b.armyId);
  const playerSide = army && playerFaction && army.factionId === playerFaction.id ? 'attacker' : 'defender';

  endTacticalDay(s, b, playerSide);
  battleLog.value = [`进入第 ${b.day} 日`, ...battleLog.value].slice(0, 6);
  if (b.outcome) {
    const ev: GameEvent[] = [];
    applyTacticalOutcome(s, b, ev);
    finishCurrentBattleAndResume(s, ev);
    return;
  }
  game.value = s;
  activeTacticalBattle.value = b;
}

export function quickResolveActiveBattle(): void {
  const battle = activeTacticalBattle.value;
  if (!battle) return;
  const s = structuredClone(game.value);
  const armyIdx = s.armies.findIndex((a) => a.id === battle.armyId);
  const army = armyIdx >= 0 ? s.armies[armyIdx] : undefined;
  const city = s.cities[battle.cityId];
  const ev: GameEvent[] = [];
  if (army && city) {
    resolveQuickBattle(s, army, city, ev);
    s.armies.splice(armyIdx, 1);
  }
  s.pendingBattles = s.pendingBattles.filter((pb) => pb.attackerArmyId !== battle.armyId);
  finishCurrentBattleAndResume(s, ev);
}

export function undoLastCommand(): boolean {
  const prev = undoStack.pop();
  if (!prev) return false;
  undoDepth.value = undoStack.length;
  game.value = prev;
  return true;
}

export function startNewGame(rulerFactionId: FactionId, seed = 19001): void {
  undoStack.length = 0;
  undoDepth.value = 0;
  recentEvents.value = [];
  activeTacticalBattle.value = null;
  const next = createInitialState('190-dongzhuo', seed);
  for (const f of next.factions) {
    f.isPlayer = f.id === rulerFactionId;
  }
  const pf = next.factions[rulerFactionId];
  selectedCityId.value = pf ? pf.capitalId : (0 as CityId);
  game.value = next;
  showNewGameModal.value = false;
}

export function applyLoadedState(loaded: GameState): void {
  undoStack.length = 0;
  undoDepth.value = 0;
  recentEvents.value = [];
  activeTacticalBattle.value = null;
  const pf = loaded.factions.find((f) => f.isPlayer);
  selectedCityId.value = pf ? pf.capitalId : (0 as CityId);
  game.value = loaded;
  showSaveModal.value = false;
  if (loaded.turnPhase === 'awaiting_battle' && loaded.pendingBattles.length > 0) {
    openNextPendingBattle(loaded);
  }
}

export function startDuel(challengerId: GeneralId, defenderId: GeneralId): void {
  activeDuel.value = initDuel(game.value, challengerId, defenderId);
}

export function playDuelRound(stance: DuelStance): void {
  const d = activeDuel.value;
  if (!d || d.winner) return;
  const nextState = structuredClone(game.value);
  const nextDuel = structuredClone(d);
  stepDuel(nextState, nextDuel, stance);
  game.value = nextState;
  activeDuel.value = nextDuel;
}

export function skipDuel(): void {
  const d = activeDuel.value;
  if (!d || d.winner) return;
  const nextState = structuredClone(game.value);
  const nextDuel = structuredClone(d);
  autoResolveDuel(nextState, nextDuel);
  game.value = nextState;
  activeDuel.value = nextDuel;
}
