import { computed, signal } from '@preact/signals';
import { autoResolveFieldBattle } from '@core/battle/auto';
import {
  applyBattleOutcome,
  attackUnit,
  canMoveTo,
  castStratagem,
  createBattle,
  encircleSpot,
  endDay,
  moveUnit,
  setFormation,
  useTactic,
  type StratagemId,
  type TacticId,
} from '@core/battle/field';
import { autoResolveDuel, initDuel, resolveDuel, stepDuel } from '@core/battle/duel';
import type { DuelResolution } from '@core/battle/duel';
import {
  dispatch,
  type Command,
  type Forecast,
  forecastCommand,
  type Result,
} from '@core/commands';
import type { GameEvent } from '@core/events';
import { hexDist, hexNeighbors, type Hex } from '@core/hex';
import { runPlayerEndTurn, resumeEndTurn } from '@core/turn/pipeline';
import type {
  CityId,
  DuelMove,
  DuelState,
  FactionId,
  FieldBattle,
  Formation,
  GameState,
  GeneralId,
} from '@core/types';
import { createInitialState, loadStaticContent, START_SCENARIO } from '@content/load';
import { localName, setLocale, type Locale } from '@content/i18n';
import { buildLedger, ledgerIsQuiet, type Ledger } from './ledger';
import { saveToSlot } from './save';
import { playSfx, setSfxEnabled } from './sfx';
import { applySoundSwitch, isMusicEnabled, toggleMusic } from './music';

export type StaticContent = ReturnType<typeof loadStaticContent>;
export const staticContent = loadStaticContent();

export const game = signal<GameState>(createInitialState(START_SCENARIO, 18901));
export const selectedCityId = signal<CityId | null>(2 as CityId);
export const localeSignal = signal<Locale>('zh-Hans');
export const showRoads = signal(true);
/** 地图缩放，1 = 原始比例；范围 0.75~1.6 [推定] */
export const mapZoom = signal(1);
export function zoomMap(dir: number): void {
  mapZoom.value = Math.min(
    1.6,
    Math.max(0.75, Math.round((mapZoom.value + dir * 0.15) * 100) / 100),
  );
}
export const toastMessage = signal<string | null>(null);
export const toastKind = signal<'error' | 'info'>('info');
export const chronicle = signal<GameEvent[]>([]);
export const lastEvents = signal<GameEvent[]>([]);
/** 最近一次易手的城池（地图上高亮，玩家易错过 AI 的攻城） */
export const recentCapture = signal<CityId | null>(null);
export const activeBattle = signal<FieldBattle | null>(null);
/** 单挑：多了 hit 字段，供 UI 播「谁被打了多少」的抖动/飘字表现 */
export const activeDuel = signal<{
  state: DuelState;
  returnToBattle: boolean;
  hit?: { side: 'attacker' | 'defender'; amount: number; seq: number };
} | null>(null);
let duelHitSeq = 0;
export const selectedBattleUnitId = signal<number | null>(null);
export const battleLog = signal<string[]>([]);
/** 战场表现层特效：{kind, q, r, seq}，UI 消费后按 seq 去重播放 */
export const battleFx = signal<{
  kind: 'hit' | 'strat' | 'miss' | 'heal';
  q: number;
  r: number;
  /** 本次伤害/治疗量；纯控制或未命中为 0（不显示数字） */
  amount: number;
  seq: number;
} | null>(null);
let fxSeq = 0;
function pushBattleFx(
  kind: 'hit' | 'strat' | 'miss' | 'heal',
  q: number,
  r: number,
  amount = 0,
): void {
  fxSeq += 1;
  battleFx.value = { kind, q, r, amount, seq: fxSeq };
}
/** 月末结算单（结束本月后弹出的「岁入/岁出」清单），玩家关掉前一直留着 */
export const monthlyLedger = signal<Ledger | null>(null);
export const showHelp = signal(true);
export const showSaveModal = signal(false);
export const showNewGame = signal(false);
export const showChronicle = signal(false);
export const showRank = signal(false);
export const selectedDetailId = signal<GeneralId | null>(null);
export const sfxOn = signal(true);
export function toggleSfx(): void {
  sfxOn.value = !sfxOn.value;
  applySoundSwitch(sfxOn.value);
  if (sfxOn.value) playSfx('click');
}

export const musicOn = signal(false);
export function toggleBgMusic(): void {
  if (!sfxOn.value) {
    sfxOn.value = true;
    setSfxEnabled(true);
  }
  musicOn.value = toggleMusic();
  void isMusicEnabled;
}

export function closeGeneralDetail(): void {
  selectedDetailId.value = null;
}

export const showAdvisor = signal(false);
/** 月初军师进言：待确认的邀约（原版每月初会问「要听军师进言吗」） */
export const advisorInvite = signal(false);
/** 玩家本月已拒绝过进言，本月不再骚扰 */
let advisorDismissedTurn = -1;
export const selectedGeneralId = signal<GeneralId | null>(null);
export const selectedTargetId = signal<GeneralId | null>(null);
export const undoDepth = signal(0);

const undoStack: GameState[] = [];

export const selectedCity = computed(() => {
  const id = selectedCityId.value;
  return id === null ? null : (game.value.cities[id] ?? null);
});

export const playerFaction = computed(
  () => game.value.factions.find((f) => f.isPlayer) ?? game.value.factions[0],
);

export function selectCity(id: CityId | null): void {
  selectedCityId.value = id;
  selectedGeneralId.value = null;
  selectedTargetId.value = null;
}

export function toggleLocale(): void {
  const next: Locale = localeSignal.value === 'zh-Hans' ? 'en' : 'zh-Hans';
  setLocale(next);
  localeSignal.value = next;
}

export function showToast(msg: string, kind: 'error' | 'info' = 'error'): void {
  playSfx(kind === 'error' ? 'error' : 'click');
  toastKind.value = kind;
  toastMessage.value = msg;
  const captured = msg;
  setTimeout(() => {
    if (toastMessage.value === captured) toastMessage.value = null;
  }, 3600);
}

export function nameOfCity(id: number): string {
  const def = staticContent.cities[id];
  return def ? localName(def.name) : `城${id}`;
}

export function nameOfGeneral(id: number): string {
  const def = staticContent.generals[id];
  return def ? localName(def.name) : `将${id}`;
}

/** 把事件写进战报，并记录最近易手的城池（导出便于测试） */
export function pushChronicle(events: GameEvent[], state: GameState): void {
  chronicle.value = [...events.slice().reverse(), ...chronicle.value].slice(0, 120);
  lastEvents.value = events;
  const captured = events.find((e) => e.type === 'cityCaptured');
  if (captured && captured.type === 'cityCaptured') recentCapture.value = captured.cityId;
  void state;
}

/* ------------------------------------------------------------------ 命令 */

export function previewCommand(cmd: Command): Forecast {
  return forecastCommand(game.value, cmd);
}

export function issueCommand(cmd: Command): Result {
  const prev = game.value;
  const next = structuredClone(prev);
  const { events, result } = dispatch(next, cmd);
  if (!result.ok) {
    showToast(result.reason);
    return result;
  }

  if (cmd.type === 'endTurn') {
    const ev: GameEvent[] = [...events];
    const res = runPlayerEndTurn(next, ev);
    const ledger = buildLedger(prev, next, ev);
    if (!res.battle) undoStack.length = 0;
    game.value = next;
    pushChronicle(ev, next);
    if (res.battle) enterBattleFromFlag(next);
    else {
      void saveToSlot('autosave', next);
      // 没进战斗才弹结算单：进了战场先打完，别拿清单挡视线
      monthlyLedger.value = ledgerIsQuiet(ledger) ? null : ledger;
    }
    undoDepth.value = undoStack.length;
    selectedGeneralId.value = null;
    selectedTargetId.value = null;
    // 新月开始且没进战斗：军师主动进言（每回合最多问一次，玩家可拒绝）
    if (!res.battle && next.phase === 'orders' && advisorDismissedTurn !== next.turnSerial) {
      advisorInvite.value = true;
    }
    return result;
  }

  undoStack.push(prev);
  undoDepth.value = undoStack.length;
  game.value = next;
  playSfx(
    cmd.type === 'sellTreasure' || cmd.type === 'sellRice' || cmd.type === 'grantTreasure'
      ? 'coin'
      : 'ok',
  );
  pushChronicle(events, next);
  if (events.length > 0) showToast(summarize(events[0]!, next), 'info');
  selectedGeneralId.value = null;
  return result;
}

/** 接受军师进言 */
export function acceptAdvisor(): void {
  advisorInvite.value = false;
  showAdvisor.value = true;
}

/** 拒绝本月进言，本回合不再询问 */
export function dismissAdvisor(): void {
  advisorInvite.value = false;
  advisorDismissedTurn = game.value.turnSerial;
}

export function undoLastCommand(): void {
  const prev = undoStack.pop();
  if (!prev) return;
  undoDepth.value = undoStack.length;
  game.value = prev;
  playSfx('click');
  showToast('已撤销上一条指令', 'info');
}

function summarize(ev: GameEvent, s: GameState): string {
  switch (ev.type) {
    case 'taskDone':
      return `${nameOfGeneral(ev.generalId)}：${ev.text}`;
    case 'search': {
      if (ev.found === 'general') return `发现 ${nameOfGeneral(ev.targetId ?? 0)}！`;
      if (ev.found === 'gold') return `发现金 ${ev.amount}`;
      if (ev.found === 'rice') return `发现米 ${ev.amount}`;
      if (ev.found === 'treasure') return '发现宝物';
      if (ev.found === 'item')
        return `获得 ${staticContent.items[ev.itemId ?? 0]?.name.zh ?? '宝物'}！`;
      return '搜索无所获';
    }
    case 'recruit':
      return ev.success
        ? `${nameOfGeneral(ev.targetId)} 归顺`
        : `${nameOfGeneral(ev.targetId)} 拒绝`;
    case 'defect':
      return `${nameOfGeneral(ev.generalId)} 倒戈`;
    case 'march':
      return `${nameOfCity(ev.fromCityId)} → ${nameOfCity(ev.toCityId)} 出兵`;
    case 'cityCaptured':
      return `${nameOfCity(ev.cityId)} 被攻占！`;
    case 'economy':
      return ev.kind === 'gold'
        ? `${nameOfCity(ev.cityId)} 收金 ${ev.gold}`
        : `${nameOfCity(ev.cityId)} 收米 ${ev.rice}`;
    case 'disaster':
      return `${nameOfCity(ev.cityId)} ${ev.kind === 'flood' ? '水灾' : ev.kind === 'drought' ? '旱灾' : '民变'}！`;
    case 'appeared':
      return `${nameOfGeneral(ev.generalId)} 现身 ${nameOfCity(ev.cityId)}`;
    case 'died':
      return `${nameOfGeneral(ev.generalId)} 病逝${ev.heirId !== undefined ? `，${nameOfGeneral(ev.heirId)} 继位` : ''}`;
    case 'battleResolved':
      return `${nameOfCity(ev.cityId)} 之战结束`;
    case 'alliance':
      return '同盟成立';
    case 'allianceEnded':
      return '同盟到期解除';
    case 'gameEnded':
      return ev.reason === 'unified' ? '天下统一！' : '势力覆灭';
    case 'turnStarted':
      return `${ev.year}年${ev.month}月`;
    default:
      return s.date.year + '年';
  }
}

/* ------------------------------------------------------------------ 战斗 */

export function enterBattleFromFlag(s: GameState): void {
  const raw = s.flags.pendingAiMarch;
  if (typeof raw !== 'string') return;
  const order = JSON.parse(raw) as {
    from: number;
    to: number;
    factionId: number;
    generalIds: number[];
  };
  delete s.flags.pendingAiMarch;
  startBattle(s, order.to, order.from, order.factionId, order.generalIds, 5000);
}

export function playerMarch(
  fromId: CityId,
  toId: CityId,
  generalIds: GeneralId[],
  rice: number,
  gold: number,
): Result {
  const s = game.value;
  const city = s.cities[fromId]!;
  const cmd: Command = { type: 'march', fromId, toId, generalIds, rice, gold };
  const next = structuredClone(s);
  const { result, events } = dispatch(next, cmd);
  if (!result.ok) {
    showToast(result.reason);
    playSfx('error');
    return result;
  }
  playSfx('march');
  undoDepth.value = 0;
  game.value = next;
  pushChronicle(events, next);
  const factionId = city.ownerId!;
  startBattle(next, toId, fromId, factionId, generalIds, rice);
  return result;
}

function startBattle(
  s: GameState,
  cityId: number,
  fromCityId: number,
  factionId: number,
  generalIds: number[],
  rice: number,
): void {
  const cityDef = staticContent.cities[cityId];
  const battle = createBattle(
    s,
    cityId as CityId,
    fromCityId as CityId,
    factionId,
    generalIds as GeneralId[],
    rice,
    0,
  );
  // 玩家可指挥的一方
  const pf = s.factions.find((f) => f.isPlayer);
  const playerSide: 'attacker' | 'defender' = pf && factionId === pf.id ? 'attacker' : 'defender';
  battle.log = [`${cityDef ? localName(cityDef.name) : cityId} 之战：第 1 日`, ...battle.log];
  playSfx('march');
  s.phase = 'battle';
  activeBattle.value = battle;
  battleLog.value = battle.log.slice();
  const first = battle.units.find((u) => u.side === playerSide && u.troops > 0);
  selectedBattleUnitId.value = first?.id ?? null;
}

export const playerBattleSide = computed<'attacker' | 'defender'>(() => {
  const s = game.value;
  const b = activeBattle.value;
  const pf = s.factions.find((f) => f.isPlayer);
  if (!b || !pf) return 'attacker';
  return b.attackerFactionId === pf.id ? 'attacker' : 'defender';
});

export function battleClickHex(hex: Hex): void {
  const b = activeBattle.value;
  if (!b || b.outcome) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  const side = playerBattleSide.value;

  const clicked = next.units.find((u) => u.troops > 0 && u.q === hex.q && u.r === hex.r);
  const selected = next.units.find((u) => u.id === selectedBattleUnitId.value);
  if (clicked && clicked.side === side) {
    selectedBattleUnitId.value = clicked.id;
    return;
  }
  if (!selected || selected.side !== side || selected.troops <= 0) return;

  if (clicked && clicked.side !== side) {
    // 六边形距离；强弩生效时射程 2 格 [V]
    const dist = hexDist(selected, clicked);
    if (dist > (selected.buff.strongBow > 0 && selected.mix.archer >= 2 ? 2 : 1)) {
      showToast(next.log[0] ?? '距离太远，无法攻击', 'info');
      return;
    }
    if (selected.acted) {
      showToast('该部队本日已行动', 'info');
      return;
    }
    if (
      dist <= (selected.buff.strongBow > 0 && selected.mix.archer >= 2 ? 2 : 1) &&
      !selected.acted
    ) {
      const res = attackUnit(next, s, selected.id, clicked.id);
      pushBattleFx(res.damage > 0 ? 'hit' : 'miss', clicked.q, clicked.r, res.damage);
      battleLog.value = [res.text, ...battleLog.value].slice(0, 8);
      afterBattleAction(s, next);
    }
    return;
  }

  if (canMoveTo(next, selected, hex, s)) {
    moveUnit(next, selected.id, hex, s);
    game.value = s;
    activeBattle.value = next;
  }
}

export function battleMoveSelected(dq: number, dr: number): void {
  const b = activeBattle.value;
  const sel = b?.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!b || !sel) return;
  battleClickHex({ q: sel.q + dq, r: sel.r + dr });
}

export function battleAttackNearest(): void {
  const b = activeBattle.value;
  if (!b) return;
  const sel = b.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!sel) return;
  const enemy = b.units
    .filter((u) => u.side !== sel.side && u.troops > 0)
    .sort((a, c) => hexDist(sel, a) - hexDist(sel, c))[0];
  if (enemy) battleClickHex({ q: enemy.q, r: enemy.r });
}

/** 前进：向最近敌军推进一格 [V] 原版战场命令 */
export function battleAdvanceSelected(): void {
  const b = activeBattle.value;
  if (!b) return;
  const sel = b.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!sel) return;
  const foe = b.units
    .filter((u) => u.side !== sel.side && u.troops > 0)
    .sort((a, c) => hexDist(sel, a) - hexDist(sel, c))[0];
  if (!foe) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  const u = next.units.find((x) => x.id === sel.id)!;
  const options = hexNeighbors(u)
    .filter((h) => canMoveTo(next, u, h, s))
    .sort((a, c) => hexDist(a, foe) - hexDist(c, foe));
  const spot = options[0];
  if (!spot) {
    showToast('无法前进', 'info');
    return;
  }
  moveUnit(next, u.id, spot, s);
  game.value = s;
  activeBattle.value = next;
}

/**
 * 包围：绕到最近敌军旁边，优先补上「还没人占的贴身格」，
 * 让包围加成（每个贴身友军 +8%）尽快吃满 [V] 原版战场命令
 */
export function battleEncircleSelected(): void {
  const b = activeBattle.value;
  if (!b) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  const u = next.units.find((x) => x.id === selectedBattleUnitId.value);
  if (!u) return;
  const spot = encircleSpot(next, u, s);
  if (!spot) {
    showToast('无法包围', 'info');
    return;
  }
  moveUnit(next, u.id, spot, s);
  game.value = s;
  activeBattle.value = next;
}

/** 后退：远离最近敌军一格 [V] */
export function battleFallbackSelected(): void {
  const b = activeBattle.value;
  if (!b) return;
  const sel = b.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!sel) return;
  const foe = b.units
    .filter((u) => u.side !== sel.side && u.troops > 0)
    .sort((a, c) => hexDist(sel, a) - hexDist(sel, c))[0];
  if (!foe) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  const u = next.units.find((x) => x.id === sel.id)!;
  const options = hexNeighbors(u)
    .filter((h) => canMoveTo(next, u, h, s))
    .sort((a, c) => hexDist(c, foe) - hexDist(a, foe));
  const spot = options[0];
  if (!spot) {
    showToast('无法后退', 'info');
    return;
  }
  moveUnit(next, u.id, spot, s);
  game.value = s;
  activeBattle.value = next;
}

export function battleUseTactic(tactic: TacticId): void {
  const b = activeBattle.value;
  if (!b) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  const sel = next.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!sel) return;
  const target = next.units.find((u) => u.side !== sel.side && u.troops > 0);
  const res = useTactic(next, s, sel.id, tactic, target?.id);
  battleLog.value = [res.text, ...battleLog.value].slice(0, 8);
  if (res.duel) {
    startDuelInBattle(s, next, res.duel.attackerId, res.duel.defenderId);
    return;
  }
  afterBattleAction(s, next);
}

export function battleUseStratagem(strat: StratagemId): void {
  const b = activeBattle.value;
  if (!b) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  const sel = next.units.find((u) => u.id === selectedBattleUnitId.value);
  if (!sel) return;
  const target = next.units.find((u) => u.side !== sel.side && u.troops > 0);
  if (!target) return;
  // 计策伤害 = 目标兵力在施计前后的差值（含友军误伤以外的各种写法都能算到）
  const before = target.troops;
  const res = castStratagem(next, s, sel.id, strat, target.id);
  const after = next.units.find((u) => u.id === target.id)?.troops ?? before;
  pushBattleFx(res.ok ? 'strat' : 'miss', target.q, target.r, Math.max(0, before - after));
  battleLog.value = [res.text, ...battleLog.value].slice(0, 8);
  afterBattleAction(s, next);
}

export function battleSetFormation(formation: Formation): void {
  const b = activeBattle.value;
  if (!b) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  setFormation(next, playerBattleSide.value, formation);
  game.value = s;
  activeBattle.value = next;
}

/** 待机：该部队本日不再行动，自动切到下一支可用部队 */
export function battleWait(): void {
  const b = activeBattle.value;
  if (!b) return;
  const next = structuredClone(b);
  const sel = next.units.find((u) => u.id === selectedBattleUnitId.value);
  if (sel) {
    sel.moved = true;
    sel.acted = true;
  }
  selectNextBattleUnit(next, sel?.id);
  activeBattle.value = next;
}

/** 挑下一支还能行动的部队（已行动的不选），没有则回落到当前部队 */
function selectNextBattleUnit(b: FieldBattle, currentId?: number): void {
  const side = playerBattleSide.value;
  const nextUnit = b.units.find(
    (u) => u.side === side && u.troops > 0 && !u.acted && u.id !== currentId,
  );
  selectedBattleUnitId.value = nextUnit?.id ?? currentId ?? null;
}

/** 撤退：攻方退兵，战斗判守方胜 */
export function battleRetreat(): void {
  const b = activeBattle.value;
  if (!b || b.outcome) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  // 玩家攻方 → 攻方撤；玩家守方 → 守方弃城，攻方接管 [推定]
  const side = playerBattleSide.value;
  if (side === 'attacker') {
    for (const u of next.units) {
      if (u.side === 'attacker') u.troops = 0;
    }
    next.log.unshift('攻方鸣金收兵，撤离战场');
    next.outcome = 'defender';
  } else {
    for (const u of next.units) {
      if (u.side === 'defender') u.troops = 0;
    }
    next.log.unshift('守军弃城突围，城门失守');
    next.outcome = 'attacker';
  }
  battleLog.value = next.log.slice(0, 8);
  afterBattleAction(s, next);
}

export function battleEndDay(): void {
  const b = activeBattle.value;
  if (!b || b.outcome) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  endDay(next, s, playerBattleSide.value);
  battleLog.value = [`第 ${next.day} 日`, ...next.log].slice(0, 8);
  // AI 邀战：对手是玩家就进交互单挑，否则用自动单挑分出胜负
  if (next.pendingDuel) {
    const pend = next.pendingDuel;
    delete next.pendingDuel;
    const playerSide = playerBattleSide.value;
    const defSide = next.units.find((u) => u.generalId === pend.defenderId)?.side;
    if (defSide === playerSide) {
      startDuelInBattle(s, next, pend.attackerId, pend.defenderId);
      battleLog.value = [
        `敌将 ${nameOfGeneral(pend.attackerId)} 前来挑战！`,
        ...battleLog.value,
      ].slice(0, 8);
      return;
    }
    const duel = autoResolveDuel(
      s,
      initDuel(s, pend.attackerId, pend.defenderId),
      staticContent.items,
      playerSide,
    );
    const res = resolveDuel(s, duel, next.cityId);
    if (res) {
      battleLog.value = [res.text, ...battleLog.value].slice(0, 8);
      const lu = next.units.find((u) => u.generalId === res.loserId);
      if (lu) {
        lu.troops = Math.round(lu.troops * 0.5);
        lu.hp = Math.max(0, lu.hp - 3);
      }
    }
  }
  // 新的一天先选中尚可行动的部队，省去玩家手动点选
  if (!next.outcome) selectNextBattleUnit(next);
  afterBattleAction(s, next);
}

export function battleAutoResolve(): void {
  const b = activeBattle.value;
  if (!b) return;
  const s = structuredClone(game.value);
  const next = structuredClone(b);
  autoResolveFieldBattle(s, next, []);
  afterBattleAction(s, next);
}

function afterBattleAction(s: GameState, b: FieldBattle): void {
  if (b.outcome) {
    game.value = s;
    activeBattle.value = b;
    finishBattle(s, b);
    return;
  }
  game.value = s;
  activeBattle.value = b;
  battleLog.value = b.log.slice(0, 8);
}

function finishBattle(s: GameState, b: FieldBattle): void {
  const ev: GameEvent[] = [];
  // 先算出玩家阵营：清空 activeBattle 后 computed 会退化成「攻方」
  const playerSide = playerBattleSide.value;
  const summary = applyBattleOutcome(s, b, ev);
  activeBattle.value = null;
  activeDuel.value = null;
  selectedBattleUnitId.value = null;
  s.phase = 'orders';
  playSfx(summary.attackerWon ? 'capture' : 'defeat');
  // 只有玩家打赢/守住才算「好消息」，避免误用绿色提示
  const playerWon = summary.attackerWon === (playerSide === 'attacker');
  showToast(
    summary.attackerWon ? `${nameOfCity(b.cityId)} 陷落！` : `${nameOfCity(b.cityId)} 守住了`,
    playerWon ? 'info' : 'error',
  );
  // 若是 AI 进攻玩家，通过 resumeEndTurn 继续结算
  if (typeof s.flags.aiResumeFrom === 'number') {
    const resumeEv: GameEvent[] = [];
    resumeEndTurn(s, resumeEv);
    ev.push(...resumeEv);
  }
  game.value = s;
  pushChronicle(ev, s);
}

/* ------------------------------------------------------------------ 单挑 */

export function startDuelDirect(attackerId: GeneralId, defenderId: GeneralId): void {
  if (!activeBattle.value) return;
  activeDuel.value = { state: initDuel(game.value, attackerId, defenderId), returnToBattle: true };
}

export function startDuelInBattle(
  s: GameState,
  b: FieldBattle,
  attackerId: GeneralId,
  defenderId: GeneralId,
): void {
  const duel = initDuel(s, attackerId, defenderId);
  activeDuel.value = { state: duel, returnToBattle: true };
  activeBattle.value = b;
  game.value = s;
}

/** 单挑结果落到战场与势力身上：败者部队溃散，战果写进战报与提示 */
function settleDuel(s: GameState, d: DuelState): DuelResolution | null {
  const b = activeBattle.value;
  if (d.winner === 'draw') {
    // 停战：不分胜负，双方收兵回阵，部队与武将都不受损
    showToast('双方罢兵，不分胜负', 'info');
    playSfx('ok');
    pushChronicle(
      [{ type: 'duel', winnerId: d.attackerId, loserId: d.defenderId, result: 'flee' }],
      s,
    );
    return null;
  }
  const res = resolveDuel(s, d, b?.cityId);
  if (!res) return null;
  if (b) {
    const nb = structuredClone(b);
    const lu = nb.units.find((u) => u.generalId === res.loserId);
    if (lu) {
      if (
        res.result === 'flee' &&
        d.retreated === (res.loserId === d.attackerId ? 'attacker' : 'defender')
      ) {
        // 撤退/投降：部队未溃散，但兵力受损
        lu.troops = Math.round(lu.troops * 0.7);
      } else {
        lu.troops = 0;
        lu.hp = 0;
      }
    }
    activeBattle.value = nb;
  }
  const ev: GameEvent[] = [
    { type: 'duel', winnerId: res.winnerId, loserId: res.loserId, result: res.result },
  ];
  pushChronicle(ev, s);
  showToast(res.text, 'info');
  playSfx(res.result === 'kill' ? 'defeat' : 'hit');
  return res;
}

export function duelMove(move: DuelMove): void {
  const holder = activeDuel.value;
  if (!holder || holder.state.winner) return;
  const s = structuredClone(game.value);
  const d = structuredClone(holder.state);
  const before = { a: d.attackerHp, b: d.defenderHp };
  stepDuel(s, d, move, staticContent.items, playerBattleSide.value);
  if (d.winner) settleDuel(s, d);
  game.value = s;
  activeDuel.value = { state: d, returnToBattle: holder.returnToBattle, ...duelHit(before, d) };
}

export function duelAuto(): void {
  const holder = activeDuel.value;
  if (!holder) return;
  const s = structuredClone(game.value);
  const d = structuredClone(holder.state);
  autoResolveDuel(s, d, staticContent.items, playerBattleSide.value);
  if (d.winner) settleDuel(s, d);
  game.value = s;
  activeDuel.value = { state: d, returnToBattle: holder.returnToBattle };
}

/** 这一回合谁挨了多少（只有一方掉血时才算「被击中」，双方互换则不算） */
function duelHit(
  before: { a: number; b: number },
  d: DuelState,
): { hit?: { side: 'attacker' | 'defender'; amount: number; seq: number } } {
  const lostA = Math.max(0, before.a - d.attackerHp);
  const lostB = Math.max(0, before.b - d.defenderHp);
  if (lostB > 0 && lostA === 0) {
    duelHitSeq += 1;
    return { hit: { side: 'defender', amount: Math.round(lostB), seq: duelHitSeq } };
  }
  if (lostA > 0 && lostB === 0) {
    duelHitSeq += 1;
    return { hit: { side: 'attacker', amount: Math.round(lostA), seq: duelHitSeq } };
  }
  return {};
}

export function closeDuel(): void {
  activeDuel.value = null;
  const b = activeBattle.value;
  if (!b) return;
  if (b.outcome) {
    const s = structuredClone(game.value);
    finishBattle(s, b);
    return;
  }
  // 单挑落败方部队已溃散，重新判定胜负
  const next = structuredClone(b);
  if (!next.outcome) {
    const atkAlive = next.units.some((u) => u.side === 'attacker' && u.troops > 0);
    const defAlive = next.units.some((u) => u.side === 'defender' && u.troops > 0);
    if (!atkAlive) next.outcome = 'defender';
    else if (!defAlive) next.outcome = 'attacker';
  }
  if (next.outcome) {
    const s = structuredClone(game.value);
    finishBattle(s, next);
  } else {
    activeBattle.value = next;
  }
}

/* ------------------------------------------------------------------ 新游戏 / 存档 */

export const newGameDifficulty = signal(1);

export function startNewGame(
  factionId: FactionId,
  seed = Math.floor(Math.random() * 1e6),
  scenarioId = START_SCENARIO,
): void {
  undoStack.length = 0;
  undoDepth.value = 0;
  chronicle.value = [];
  activeBattle.value = null;
  activeDuel.value = null;
  const next = createInitialState(scenarioId, seed, factionId, newGameDifficulty.value);
  const pf = next.factions[factionId];
  selectCity(pf ? pf.capitalId : (0 as CityId));
  game.value = next;
  showNewGame.value = false;
}

export function applyLoadedState(loaded: GameState): void {
  undoStack.length = 0;
  undoDepth.value = 0;
  chronicle.value = [];
  activeBattle.value = null;
  activeDuel.value = null;
  const pf = loaded.factions.find((f) => f.isPlayer);
  selectCity(pf ? pf.capitalId : (0 as CityId));
  game.value = loaded;
  showSaveModal.value = false;
}
