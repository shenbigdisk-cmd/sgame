import { effect, signal } from '@preact/signals';
import { generalWar, cityGenerals, factionCities, generalLevel, governorOf } from '@core/selectors';
import { RULES } from '@core/rules';
import { monthlyRiceUpkeep } from '@core/turn/economy';
import { getAdjacency } from '@core/graph';
import type { City, CityId, Faction, FactionId, General, GeneralId } from '@core/types';
import { localName } from '@content/i18n';
import { START_SCENARIO, createInitialState, listScenarios } from '@content/load';
import { getPortraitUrl } from '@render/portraits';
import {
  activeBattle,
  activeDuel,
  applyLoadedState,
  game,
  issueCommand,
  lastEvents,
  localeSignal,
  newGameDifficulty,
  playerFaction,
  playerMarch,
  previewCommand,
  selectedCity,
  selectedDetailId,
  selectedGeneralId,
  selectedTargetId,
  showAdvisor,
  advisorInvite,
  acceptAdvisor,
  dismissAdvisor,
  showChronicle,
  showHelp,
  showNewGame,
  showRank,
  showRoads,
  showSaveModal,
  showToast,
  toastKind,
  toastMessage,
  musicOn,
  sfxOn,
  toggleBgMusic,
  startNewGame,
  staticContent,
  toggleLocale,
  toggleSfx,
  undoDepth,
  undoLastCommand,
} from '@client/store';
import {
  deleteSaveSlot,
  exportSaveString,
  importSaveString,
  listSaves,
  loadFromSlot,
  saveToSlot,
  type SaveSummary,
} from '@client/save';
import { playSfx as playUiSfx } from '@client/sfx';
import { zoomMap } from '@client/store';
import { reasonText, zh } from './format';
import { narratorLines, buildNarration } from './narrate';
import { buildId } from '@client/version';
import { Spotlight, bindSpotlight } from './Spotlight';
import { enterBehaviour, nextIndex, stepStage } from './menuKeys';
import { BattleView } from './BattleView';
import { DuelView } from './DuelView';
import { LedgerView } from './LedgerView';
import { ChronicleView } from './ChronicleView';
import { HelpView } from './HelpView';
import { RankPanel } from './RankPanel';
import { GeneralDetail } from './GeneralDetail';

const group = signal<'govern' | 'army' | 'store' | 'town'>('govern');
/** FC 式两级菜单：先选武将，再选指令（选完回到 action 表单） */
const cmdStage = signal<'officer' | 'order'>('officer');
/** 高级表单（下拉版）开关：默认用 FC 菜单，需要时再展开 */
const cmdForm = signal(false);
/** 原版式「逐行报结果」：最近一次指令的结果行 + 已显示的条数（打字机节奏） */
const narration = signal<string[]>([]);
const narrationShown = signal(0);
/** FC 键盘光标：两级菜单里当前高亮的下标 */
const menuCursor = signal(0);
const selectedTargetCity = signal<CityId | null>(null);
const paramKind = signal<'land' | 'industry' | 'pop'>('land');
const paramItem = signal(2);
const paramFacility = signal<'shop' | 'school' | 'hospital' | 'weaponShop' | 'weaponUpgrade'>(
  'school',
);
const action = signal<string>('land');
const paramA = signal(100);
const paramB = signal(100);
const marchPicks = signal<GeneralId[]>([]);
const showSaves = signal<SaveSummary[]>([]);
/** 新游戏面板里当前选中的剧本 */
export const newGameScenario = signal<string>(START_SCENARIO);
/** 页面载入时尝试读取自动存档，成功则继续上次进度 */
export const autosaveLoaded = signal(false);
let autosaveTried = false;
export async function tryLoadAutosave(): Promise<boolean> {
  if (autosaveTried) return autosaveLoaded.value;
  autosaveTried = true;
  try {
    const loaded = await loadFromSlot('autosave');
    if (loaded && loaded.date && loaded.generals?.length) {
      applyLoadedState(loaded);
      autosaveLoaded.value = true;
      showToast(`继续上次进度：${loaded.date.year}年${loaded.date.month}月`, 'info');
      return true;
    }
  } catch {
    /* 自动存档损坏时静默跳过 */
  }
  return false;
}
const allianceTarget = signal<FactionId | null>(null);
const captiveAction = signal<'recruit' | 'release' | 'execute'>('recruit');

export function App() {
  useNarration();
  useMenuKeys();
  bindSpotlight(() => lastEvents.value);
  const s = game.value;
  const city = selectedCity.value;
  const pf = playerFaction.value;
  const isZh = zh();
  void localeSignal.value;

  const cityDef = city ? staticContent.cities[city.id] : undefined;
  const owner = city?.ownerId !== undefined ? s.factions[city.ownerId] : undefined;
  const gens = city ? cityGenerals(s, city.id) : [];
  const myGens = gens.filter((g) => g.factionId === pf?.id);
  const idle = myGens.filter((g) => !g.usedThisMonth);
  const isMine = Boolean(city && pf && city.ownerId === pf.id);
  const gov = city ? governorOf(s, city.id) : undefined;

  const totalCities = pf ? factionCities(s, pf.id).length : 0;
  const totalGold = pf ? factionCities(s, pf.id).reduce((a, c) => a + c.gold, 0) : 0;
  const totalRice = pf ? factionCities(s, pf.id).reduce((a, c) => a + c.rice, 0) : 0;
  const totalTroops = pf
    ? factionCities(s, pf.id).reduce(
        (a, c) => a + cityGenerals(s, c.id).reduce((x, g) => x + g.troops, 0),
        0,
      )
    : 0;
  // 月净收支：4 月看收金、10 月看收米，其余月份只算驻军耗粮与民变损耗的预期
  const monthlyGoldIn = pf
    ? s.date.month === 4
      ? Math.round(
          factionCities(s, pf.id).reduce(
            (a, c) => a + c.industry * c.pop * RULES.goldPerIndustryPop,
            0,
          ),
        )
      : 0
    : 0;
  const monthlyRiceIn = pf
    ? s.date.month === 10
      ? Math.round(
          factionCities(s, pf.id).reduce((a, c) => a + c.land * c.pop * RULES.ricePerLandPop, 0),
        )
      : 0
    : 0;
  const monthlyRiceOut = pf
    ? factionCities(s, pf.id).reduce((a, c) => {
        const troops = cityGenerals(s, c.id).reduce((x, g) => x + g.troops, 0);
        return a + monthlyRiceUpkeep(troops);
      }, 0)
    : 0;

  const adj = city
    ? (getAdjacency()[city.id] ?? []).map((e) => s.cities[e.to]!).filter(Boolean)
    : [];
  // 已征服的城池同样可以「调派武将 / 输送物资」，因此单独准备一份本方城池列表
  const ownCities = pf ? factionCities(s, pf.id).filter((c) => c.id !== city?.id) : [];
  const transferAction = ['moveGeneral', 'stockpile'].includes(action.value);
  const transferTargets = transferAction ? ownCities : adj;
  const marchTarget =
    transferTargets.find((c) => c.id === selectedTargetCity.value) ??
    transferTargets.find((c) => c.ownerId !== pf?.id) ??
    transferTargets[0] ??
    null;
  const marchRice = Math.min(city?.rice ?? 0, Math.max(0, paramB.value));
  const activeGen =
    idle.find((g) => g.id === selectedGeneralId.value) ??
    (selectedGeneralId.value !== null
      ? myGens.find((g) => g.id === selectedGeneralId.value)
      : undefined) ??
    idle[0] ??
    myGens[0] ??
    null;
  const captives = gens.filter((g) => g.status === 'captured');
  const isForeignTarget = ['alienate', 'woo'].includes(action.value);
  const enemyNearby = isForeignTarget
    ? adj.flatMap((c) =>
        cityGenerals(s, c.id).filter((g) => g.factionId !== undefined && g.factionId !== pf?.id),
      )
    : [];
  const targetPool = isForeignTarget
    ? enemyNearby
    : action.value === 'captiveAction'
      ? captives
      : myGens.filter((g) => g.id !== activeGen?.id);
  const targetGen =
    targetPool.find((g) => g.id === selectedTargetId.value) ?? targetPool[0] ?? null;

  const picks = marchPicks.value.length > 0 ? marchPicks.value : activeGen ? [activeGen.id] : [];
  const cmd =
    isMine && city && activeGen
      ? buildCommand({
          action: action.value,
          city,
          activeGen,
          targetGen,
          pf: pf ?? null,
          marchTarget,
          marchPicks: picks,
          paramA: paramA.value,
          paramB: paramB.value,
          isZh,
        })
      : null;
  const forecast = cmd ? previewCommand(cmd) : null;
  const blockReason = (() => {
    if (!isMine) return null;
    if (!pf) return null;
    if (
      pf.commandBooksLeft <= 0 &&
      cmd &&
      cmd.type !== 'appointGovernor' &&
      cmd.type !== 'captiveAction'
    ) {
      return isZh ? '本月命令书已用尽' : 'No command books left';
    }
    if (!activeGen) return isZh ? '没有可行动的武将' : 'No officer available';
    if (needsTargetGen(action.value) && !targetGen) {
      if (action.value === 'captiveAction') return isZh ? '本城无俘虏' : 'No captives here';
      if (isForeignTarget) return isZh ? '邻近城池没有可争取的敌将' : 'No enemy officers nearby';
      return isZh ? '需要选择另一名武将' : 'Pick another officer';
    }
    return null;
  })();

  return (
    <div class="hud">
      <header class="topbar">
        <div class="topbar-left">
          {pf && (
            <span class="lord-chip">
              <img class="portrait" src={getPortraitUrl(pf.key)} alt="" />
              <span>{nameGen(pf.rulerId)}</span>
            </span>
          )}
          <span class="pill date">
            {s.date.year}年 {monthName(s.date.month)}
          </span>
          <span
            class="pill books"
            data-testid="books-pill"
            title={isZh ? '命令书：本月还能下达的指令数' : 'Command books left'}
          >
            {isZh ? '命令书' : 'Books'}
            <b>{pf?.commandBooksLeft ?? 0}</b>
            {/* 剩余命令书用金色小方块铺出来（原版顶栏的「命令书」格数） */}
            <span class="book-dots" aria-hidden="true">
              {Array.from({ length: Math.min(13, pf?.commandBooksLeft ?? 0) }).map(() => (
                <i class="on" />
              ))}
            </span>
          </span>
          <span class="pill">
            {isZh ? '金' : 'Gold'} {totalGold}
          </span>
          <span class="pill">
            {isZh ? '米' : 'Rice'} {totalRice}
          </span>
          <span class="pill">
            {isZh ? '城' : 'Cities'} {totalCities}
          </span>
          <span class="pill" title={isZh ? '本月预计收入 / 驻军耗粮' : 'Expected income / upkeep'}>
            {isZh ? '兵' : 'Troops'} {totalTroops}
          </span>
          <span class="pill income" data-testid="income">
            {isZh ? '本月' : 'Mo.'} 金+{monthlyGoldIn} 米+{monthlyRiceIn} 米-{monthlyRiceOut}
          </span>
        </div>
        <div class="topbar-right">
          <button class="btn small" onClick={() => (showRoads.value = !showRoads.value)}>
            {isZh ? (showRoads.value ? '藏道' : '显道') : 'Roads'}
          </button>
          <button class="btn small" data-testid="zoom-out" onClick={() => zoomMap(-1)}>
            {isZh ? '缩小' : '−'}
          </button>
          <button class="btn small" data-testid="zoom-in" onClick={() => zoomMap(1)}>
            {isZh ? '放大' : '+'}
          </button>
          <button class="btn small" onClick={() => (showHelp.value = true)}>
            {isZh ? '玩法' : 'Help'}
          </button>
          <button class="btn small" onClick={() => (showChronicle.value = true)}>
            {isZh ? '战报' : 'Log'}
          </button>
          <button class="btn small" onClick={() => (showRank.value = true)}>
            {isZh ? '势力' : 'Factions'}
          </button>
          <button class="btn small" onClick={() => (showAdvisor.value = !showAdvisor.value)}>
            {isZh ? '军师' : 'Advisor'}
          </button>
          <button
            class="btn small"
            onClick={async () => {
              showSaves.value = await listSaves();
              showSaveModal.value = true;
            }}
          >
            {isZh ? '存档' : 'Save'}
          </button>
          <button class="btn small" onClick={toggleSfx}>
            {sfxOn.value ? (isZh ? '音效开' : 'SFX on') : isZh ? '音效关' : 'SFX off'}
          </button>
          <button
            class="btn small"
            onClick={toggleBgMusic}
            title={isZh ? '五声音阶背景乐' : 'Pentatonic BGM'}
          >
            {musicOn.value ? (isZh ? '乐开' : 'BGM on') : isZh ? '乐关' : 'BGM off'}
          </button>
          <button class="btn small" onClick={() => (showNewGame.value = true)}>
            {isZh ? '新局' : 'New'}
          </button>
          <button class="btn small" disabled={undoDepth.value === 0} onClick={undoLastCommand}>
            {isZh ? '撤销' : 'Undo'}
          </button>
          <button class="btn small" onClick={toggleLocale}>
            {isZh ? 'EN' : '中'}
          </button>
          <button
            data-testid="end-month"
            class="btn primary"
            disabled={s.phase !== 'orders'}
            onClick={() => {
              playUiSfx('drum');
              issueCommand({ type: 'endTurn' });
            }}
          >
            {isZh ? '结束本月' : 'End Month'}
          </button>
        </div>
      </header>

      {toastMessage.value && (
        <div
          class={`toast ${toastKind.value === 'error' ? 'error' : 'info'}`}
          onClick={() => (toastMessage.value = null)}
        >
          {reasonText(toastMessage.value)}
        </div>
      )}

      {advisorInvite.value && (
        <div class="advisor-invite" data-testid="advisor-invite">
          <span class="ai-icon">军师</span>
          <span class="ai-text">
            {isZh ? '主公，可要听在下一言？' : 'My lord, shall I advise?'}
          </span>
          <button class="btn small primary" data-testid="advisor-yes" onClick={acceptAdvisor}>
            {isZh ? '听取' : 'Listen'}
          </button>
          <button class="btn small" data-testid="advisor-no" onClick={dismissAdvisor}>
            {isZh ? '免了' : 'Skip'}
          </button>
        </div>
      )}

      <main class="stage">
        {city && (
          <aside class="side-panel">
            <div class="city-head">
              <img
                class="portrait lord"
                data-testid="city-lord-portrait"
                src={getPortraitUrl(gov?.key ?? pf?.key ?? 'caocao')}
                alt=""
              />
              <div class="city-head-main">
                <h2>{cityDef ? localName(cityDef.name) : city.key}</h2>
                <span
                  class="owner"
                  style={{
                    color: owner ? `#${owner.color.toString(16).padStart(6, '0')}` : '#9aa',
                  }}
                >
                  {owner ? nameFaction(owner.id) : isZh ? '空城' : 'Empty'}
                </span>
              </div>
              <span class="governor">
                {isZh ? '太守' : 'Gov'}: {gov ? nameGen(gov.id) : '—'}
              </span>
            </div>

            <div class="stat-grid">
              <Stat label={isZh ? '统治度' : 'Order'} value={city.order} max={100} />
              <Stat label={isZh ? '人口' : 'Pop'} value={city.pop} max={RULES.maxPop} plain />
              <Stat label={isZh ? '土地' : 'Land'} value={city.land} max={RULES.maxLand} />
              <Stat
                label={isZh ? '产业' : 'Industry'}
                value={city.industry}
                max={RULES.maxIndustry}
              />
              <Stat
                label={isZh ? '防灾' : 'Flood'}
                value={city.floodCtrl}
                max={RULES.maxFloodCtrl}
              />
              <Stat label={isZh ? '金' : 'Gold'} value={city.gold} max={RULES.maxGold} plain />
              <Stat label={isZh ? '米' : 'Rice'} value={city.rice} max={RULES.maxRice} plain />
              <Stat
                label={isZh ? '宝' : 'Treasure'}
                value={city.treasure}
                max={RULES.maxTreasure}
                plain
              />
            </div>

            <div class="facilities">
              <span class="mini-label">{isZh ? '设施' : 'Facilities'}:</span>
              {facilityList(city, isZh).map(([on, label]) => (
                <span class={`chip facility ${on ? 'on' : ''}`}>{label}</span>
              ))}
            </div>

            {!isMine && pf && city.intel[pf.id] && (
              <div class="intel" data-testid="city-intel">
                <span class="mini-label">
                  {isZh
                    ? `情报（${Math.max(0, s.turnSerial - city.intel[pf.id]!.turn)} 月前）`
                    : `Intel (${Math.max(0, s.turnSerial - city.intel[pf.id]!.turn)} mo ago)`}
                </span>
                <span>兵 {city.intel[pf.id]!.troops}</span>
                <span>将 {city.intel[pf.id]!.generals}</span>
                <span>米 {city.intel[pf.id]!.rice}</span>
                <span>金 {city.intel[pf.id]!.gold}</span>
              </div>
            )}

            {isMine ? (
              <div class="commands">
                <div class="cmd-window">
                  <span class="cmd-window-title">{isZh ? '命令' : 'Command'}</span>
                  <div class="tabs">
                    {(
                      [
                        ['govern', isZh ? '内政' : 'Govern'],
                        ['army', isZh ? '军事' : 'Army'],
                        ['store', isZh ? '仓库' : 'Store'],
                        ['town', isZh ? '设施' : 'Town'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        data-testid="cmd-group"
                        data-group={key}
                        class={`tab ${group.value === key ? 'active' : ''}`}
                        onClick={() => {
                          group.value = key;
                          action.value = defaultAction(key);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {idle.length === 0 ? (
                  <p class="muted">
                    {isZh
                      ? '本月已无可行动武将（无命令书或武将已行动）'
                      : 'No officers available this month'}
                  </p>
                ) : (
                  <>
                    {/* FC 式两级菜单：选武将 → 选指令；表单仍可一键展开做精细调整 */}
                    <div class="cmd-window cmd-stage-window" data-testid="cmd-stage">
                      <div class="cmd-stage-tabs">
                        <button
                          class={`cmd-stage-tab ${cmdStage.value === 'officer' ? 'on' : ''}`}
                          onClick={() => (cmdStage.value = 'officer')}
                        >
                          1 {isZh ? '武将' : 'Officer'}
                        </button>
                        <button
                          class={`cmd-stage-tab ${cmdStage.value === 'order' ? 'on' : ''}`}
                          onClick={() => (cmdStage.value = 'order')}
                        >
                          2 {isZh ? '指令' : 'Order'}
                        </button>
                        <span class="cmd-stage-picked">
                          {activeGen ? nameGen(activeGen.id) : isZh ? '未选' : '—'}
                        </span>
                      </div>

                      {cmdStage.value === 'officer' ? (
                        <div class="cmd-menu" data-testid="officer-menu">
                          {myGens.map((g, i) => (
                            <button
                              class={`cmd-item ${g.usedThisMonth ? 'done' : ''} ${activeGen?.id === g.id ? 'on' : ''} ${menuCursor.value === i ? 'cursor' : ''}`}
                              title={`${nameGen(g.id)} 智${g.int} 德${g.virtue} 兵${g.troops}`}
                              onClick={() => {
                                playUiSfx('cursor');
                                selectedGeneralId.value = g.id;
                                cmdStage.value = 'order';
                              }}
                            >
                              <span class="cmd-item-name">{nameGen(g.id)}</span>
                              <span class="cmd-item-meta">
                                智{g.int} 武{generalWar(g)} 德{g.virtue}
                              </span>
                              <span class="cmd-item-meta">
                                {g.troops}兵 忠{Math.round(g.loyalty)}
                              </span>
                              {g.usedThisMonth && <span class="cmd-item-done">已动</span>}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div class="cmd-menu" data-testid="order-menu">
                          {ordersFor(group.value).map(([key, label], i) => (
                            <button
                              class={`cmd-item ${action.value === key ? 'on' : ''} ${menuCursor.value === i ? 'cursor' : ''}`}
                              data-order={key}
                              onClick={() => {
                                playUiSfx('confirm');
                                action.value = key;
                                cmdForm.value = false;
                                marchPicks.value = activeGen ? [activeGen.id] : [];
                                if (key === 'march') paramB.value = Math.min(city?.rice ?? 0, 1500);
                                if (key === 'stockpile') {
                                  paramA.value = Math.min(city?.gold ?? 0, 300);
                                  paramB.value = Math.min(city?.rice ?? 0, 300);
                                }
                              }}
                            >
                              <span class="cmd-item-name">
                                <span class="key-no">{i + 1}</span>
                                {label}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div class="row cmd-form-toggle">
                      <button
                        class="btn small"
                        data-testid="toggle-cmd-form"
                        onClick={() => (cmdForm.value = !cmdForm.value)}
                      >
                        {isZh
                          ? cmdForm.value
                            ? '收起表单'
                            : '展开表单（下拉精细调整）'
                          : cmdForm.value
                            ? 'Hide form'
                            : 'Show form'}
                      </button>
                    </div>

                    <div class={`cmd-form ${cmdForm.value ? 'open' : ''}`}>
                      <div class="row">
                        <label class="lbl">{isZh ? '执行武将' : 'Officer'}</label>
                        <select
                          data-testid="officer"
                          class="select"
                          value={activeGen?.id ?? ''}
                          onChange={(e) =>
                            (selectedGeneralId.value = Number(e.currentTarget.value) as GeneralId)
                          }
                        >
                          {myGens.map((g) => (
                            <option key={g.id} value={g.id} disabled={g.usedThisMonth}>
                              {nameGen(g.id)} 智{g.int} 德{g.virtue} 兵{g.troops}
                              {g.usedThisMonth ? (isZh ? '（已动）' : ' ✓') : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div class="row">
                        <label class="lbl">{isZh ? '指令' : 'Order'}</label>
                        <select
                          data-testid="action"
                          class="select"
                          value={action.value}
                          onChange={(e) => {
                            const next = e.currentTarget.value;
                            action.value = next;
                            marchPicks.value = activeGen ? [activeGen.id] : [];
                            if (next === 'march') paramB.value = Math.min(city?.rice ?? 0, 1500);
                            if (next === 'stockpile') {
                              paramA.value = Math.min(city?.gold ?? 0, 300);
                              paramB.value = Math.min(city?.rice ?? 0, 300);
                            }
                          }}
                        >
                          {actionsFor(group.value, isZh)}
                        </select>
                      </div>
                    </div>

                    {needsTargetGen(action.value) && (
                      <div class="row">
                        <label class="lbl">{isZh ? '对象武将' : 'Target'}</label>
                        <select
                          data-testid="target-gen"
                          class="select"
                          value={targetGen?.id ?? ''}
                          onChange={(e) =>
                            (selectedTargetId.value = Number(e.currentTarget.value) as GeneralId)
                          }
                        >
                          {targetPool.map((g) => (
                            <option key={g.id} value={g.id}>
                              {nameGen(g.id)} ·{' '}
                              {g.factionId === pf?.id
                                ? isZh
                                  ? '我方'
                                  : 'mine'
                                : g.factionId === undefined
                                  ? isZh
                                    ? '在野'
                                    : 'free'
                                  : nameFaction(g.factionId)}{' '}
                              忠{Math.round(g.loyalty)} 智{g.int} 德{g.virtue}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {['march', 'moveGeneral', 'stockpile'].includes(action.value) && (
                      <>
                        <div class="row">
                          <label class="lbl">{isZh ? '目标城' : 'Target city'}</label>
                          <select
                            data-testid="target-city"
                            class="select"
                            value={marchTarget?.id ?? ''}
                            onChange={(e) =>
                              (selectedTargetCity.value = Number(e.currentTarget.value) as CityId)
                            }
                          >
                            {transferTargets.map((c) => (
                              <option key={c.id} value={c.id}>
                                {staticContent.cities[c.id]
                                  ? localName(staticContent.cities[c.id]!.name)
                                  : c.key}{' '}
                                ·{' '}
                                {c.ownerId === undefined
                                  ? isZh
                                    ? '空城'
                                    : 'empty'
                                  : c.ownerId === pf?.id
                                    ? isZh
                                      ? '我方'
                                      : 'mine'
                                    : nameFaction(c.ownerId)}{' '}
                                · {cityGenerals(s, c.id).reduce((a, g) => a + g.troops, 0)}兵
                              </option>
                            ))}
                          </select>
                        </div>
                        {!transferAction && marchTarget && (
                          <div class="row">
                            <label class="lbl">
                              {isZh ? `随军米 ${marchRice}` : `Rice ${marchRice}`}
                            </label>
                            <input
                              type="range"
                              min="0"
                              max={Math.max(100, Math.min(city?.rice ?? 100, 2000))}
                              step="100"
                              value={marchRice}
                              onInput={(e) => (paramB.value = Number(e.currentTarget.value))}
                            />
                          </div>
                        )}
                        <div class="row wrap">
                          <label class="lbl">{isZh ? '出征武将' : 'March with'}</label>
                          <div class="chips">
                            {myGens.map((g) => (
                              <button
                                class={`chip ${(marchPicks.value.length > 0 ? marchPicks.value : [activeGen?.id]).includes(g.id) ? 'on' : ''}`}
                                onClick={() => {
                                  const cur = marchPicks.value;
                                  marchPicks.value = cur.includes(g.id)
                                    ? cur.filter((x) => x !== g.id)
                                    : [...cur, g.id];
                                }}
                              >
                                {nameGen(g.id)} {g.troops}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    {action.value === 'develop' && (
                      <div class="row">
                        <label class="lbl">{isZh ? '开发项目' : 'Field'}</label>
                        <select
                          class="select"
                          value={paramKind.value}
                          onChange={(e) =>
                            (paramKind.value = e.currentTarget.value as 'land' | 'industry' | 'pop')
                          }
                        >
                          <option value="land">{isZh ? '土地' : 'Land'}</option>
                          <option value="industry">{isZh ? '产业' : 'Industry'}</option>
                          <option value="pop">{isZh ? '人口' : 'Pop'}</option>
                        </select>
                      </div>
                    )}

                    {action.value === 'conscript' && (
                      <div class="row">
                        <label class="lbl">
                          {isZh ? `征兵 ${paramA.value}` : `Recruit ${paramA.value}`}
                        </label>
                        <input
                          type="range"
                          min="100"
                          max="1000"
                          step="100"
                          value={paramA.value}
                          onInput={(e) => (paramA.value = Number(e.currentTarget.value))}
                        />
                      </div>
                    )}

                    {(action.value === 'rewardGeneral' || action.value === 'appease') && (
                      <>
                        <div class="row">
                          <label class="lbl">
                            {isZh ? `金 ${paramA.value}` : `Gold ${paramA.value}`}
                          </label>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="10"
                            value={paramA.value}
                            onInput={(e) => (paramA.value = Number(e.currentTarget.value))}
                          />
                        </div>
                        {action.value === 'appease' && (
                          <div class="row">
                            <label class="lbl">
                              {isZh ? `米 ${paramB.value}` : `Rice ${paramB.value}`}
                            </label>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              step="10"
                              value={paramB.value}
                              onInput={(e) => (paramB.value = Number(e.currentTarget.value))}
                            />
                          </div>
                        )}
                      </>
                    )}

                    {action.value === 'stockpile' && (
                      <>
                        <div class="row">
                          <label class="lbl">
                            {isZh ? `金 ${paramA.value}` : `Gold ${paramA.value}`}
                          </label>
                          <input
                            type="range"
                            min="0"
                            max={Math.max(100, Math.min(city.gold, 1000))}
                            step="50"
                            value={Math.min(paramA.value, city.gold)}
                            onInput={(e) => (paramA.value = Number(e.currentTarget.value))}
                          />
                        </div>
                        <div class="row">
                          <label class="lbl">
                            {isZh ? `米 ${paramB.value}` : `Rice ${paramB.value}`}
                          </label>
                          <input
                            type="range"
                            min="0"
                            max={Math.max(100, Math.min(city.rice, 1000))}
                            step="50"
                            value={Math.min(paramB.value, city.rice)}
                            onInput={(e) => (paramB.value = Number(e.currentTarget.value))}
                          />
                        </div>
                      </>
                    )}

                    {(action.value === 'buyRice' || action.value === 'sellRice') && (
                      <div class="row">
                        <label class="lbl">
                          {isZh ? `米 ${paramA.value}` : `Rice ${paramA.value}`}
                        </label>
                        <input
                          type="range"
                          min="100"
                          max="2000"
                          step="100"
                          value={paramA.value}
                          onInput={(e) => (paramA.value = Number(e.currentTarget.value))}
                        />
                      </div>
                    )}

                    {action.value === 'sellTreasure' && (
                      <div class="row">
                        <label class="lbl">
                          {isZh ? `宝 ${paramA.value}` : `Treasure ${paramA.value}`}
                        </label>
                        <input
                          type="range"
                          min="0"
                          max={Math.max(1, city.treasure)}
                          step="1"
                          value={Math.min(paramA.value, city.treasure)}
                          onInput={(e) => (paramA.value = Number(e.currentTarget.value))}
                        />
                      </div>
                    )}

                    {action.value === 'buyWeapon' && (
                      <div class="row">
                        <label class="lbl">{isZh ? '装备' : 'Equipment'}</label>
                        <select
                          class="select"
                          data-testid="item-select"
                          value={paramItem.value}
                          onChange={(e) => (paramItem.value = Number(e.currentTarget.value))}
                        >
                          {staticContent.items
                            .filter(
                              (it) =>
                                it.price > 0 &&
                                (it.atk ?? it.def ?? 0) <= tierMax(city.facilities.weaponTier),
                            )
                            .map((it) => (
                              <option key={it.id} value={it.id}>
                                {localName(it.name)} ·{' '}
                                {it.kind === 'weapon' ? `攻+${it.atk}` : `防+${it.def}`} ·{' '}
                                {it.price}金
                                {activeGen && it.price > city.gold
                                  ? isZh
                                    ? '（金不足）'
                                    : ' (no gold)'
                                  : ''}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    {action.value === 'buildFacility' && (
                      <div class="row">
                        <label class="lbl">{isZh ? '设施' : 'Facility'}</label>
                        <select
                          class="select"
                          data-testid="facility-select"
                          value={paramFacility.value}
                          onChange={(e) =>
                            (paramFacility.value = e.currentTarget
                              .value as typeof paramFacility.value)
                          }
                        >
                          {(
                            [
                              ['shop', isZh ? '商店 300金' : 'Shop'],
                              ['school', isZh ? '学校 500金' : 'School'],
                              ['hospital', isZh ? '医院 400金' : 'Hospital'],
                              ['weaponShop', isZh ? '武库 600金' : 'Armory'],
                              [
                                'weaponUpgrade',
                                isZh
                                  ? `武库升级（当前 ${city.facilities.weaponTier} 级）`
                                  : 'Upgrade armory',
                              ],
                            ] as const
                          ).map(([v, label]) => (
                            <option value={v}>{label}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {action.value === 'alliance' && (
                      <div class="row">
                        <label class="lbl">
                          {isZh ? `礼金 ${paramA.value}` : `Gift ${paramA.value}`}
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="1000"
                          step="100"
                          value={paramA.value}
                          onInput={(e) => (paramA.value = Number(e.currentTarget.value))}
                        />
                      </div>
                    )}

                    {action.value === 'alliance' && (
                      <div class="row">
                        <label class="lbl">{isZh ? '同盟对象' : 'Ally'}</label>
                        <select
                          class="select"
                          value={allianceTarget.value ?? ''}
                          onChange={(e) =>
                            (allianceTarget.value =
                              e.currentTarget.value === ''
                                ? null
                                : (Number(e.currentTarget.value) as FactionId))
                          }
                        >
                          <option value="">—</option>
                          {s.factions
                            .filter((f) => f.alive && f.id !== pf?.id)
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {nameFaction(f.id)} · {factionCities(s, f.id).length}城
                              </option>
                            ))}
                        </select>
                      </div>
                    )}

                    {action.value === 'captiveAction' && (
                      <div class="chips">
                        {(['recruit', 'release', 'execute'] as const).map((a) => (
                          <button
                            class={`chip ${captiveAction.value === a ? 'on' : ''}`}
                            onClick={() => (captiveAction.value = a)}
                          >
                            {a === 'recruit'
                              ? isZh
                                ? '招降'
                                : 'Recruit'
                              : a === 'release'
                                ? isZh
                                  ? '释放'
                                  : 'Release'
                                : isZh
                                  ? '处斩'
                                  : 'Execute'}
                          </button>
                        ))}
                      </div>
                    )}

                    {blockReason && <p class="muted">{blockReason}</p>}
                    {forecast && (
                      <div class="forecast">
                        <div class="fc-summary">{forecast.summary}</div>
                        {forecast.why.length > 0 && (
                          <div class="fc-why">{forecast.why.join(' · ')}</div>
                        )}
                        <div class="fc-cost">
                          {isZh ? `消耗命令书 ${forecast.cost}` : `Cost ${forecast.cost} book`}
                        </div>
                      </div>
                    )}
                    <button
                      data-testid="execute"
                      class="btn primary wide"
                      disabled={!cmd || Boolean(blockReason)}
                      onClick={() => {
                        if (!cmd) return;
                        if (cmd.type === 'march') {
                          if (marchPicks.value.length === 0 && activeGen)
                            marchPicks.value = [activeGen.id];
                          const picks =
                            marchPicks.value.length > 0 ? marchPicks.value : [activeGen!.id];
                          playerMarch(cmd.fromId, cmd.toId, picks, cmd.rice, cmd.gold);
                        } else {
                          issueCommand(cmd);
                        }
                      }}
                    >
                      {isZh ? '下达命令' : 'Execute'}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div class="neutral-note">
                {isZh ? '非己方城池，只能查看。可派兵出征占领。' : 'Not your city — view only.'}
              </div>
            )}

            <div class="officers">
              <h3>
                {isZh ? '武将' : 'Officers'} ({gens.length}/10)
              </h3>
              <ul>
                {gens.map((g) => (
                  <li
                    key={g.id}
                    class={`clickable ${g.factionId === pf?.id ? 'mine' : g.status === 'free' ? 'free' : g.status === 'captured' ? 'cap' : ''}`}
                    onClick={() => (selectedDetailId.value = g.id)}
                  >
                    <img class="portrait small" src={getPortraitUrl(g.key)} alt="" />
                    <span class="gname">
                      {nameGen(g.id)}
                      {g.wounded ? ' ✚' : ''}
                    </span>
                    <span class="gstat">
                      体{g.hp} 武{generalWar(g)} 智{g.int} 德{g.virtue}
                    </span>
                    <span class="glv">Lv{generalLevel(g)}</span>
                    <span class="gtroop">{g.troops}兵</span>
                    <span class="gloy">忠{Math.round(g.loyalty)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}

        {activeBattle.value && <BattleView />}
        {activeDuel.value && <DuelView />}
        {!activeBattle.value && !activeDuel.value && <LedgerView />}
        {showChronicle.value && <ChronicleView />}
        {showHelp.value && <HelpView />}
        {showAdvisor.value && <AdvisorPanel />}
        {showSaveModal.value && <SavePanel />}
        {showRank.value && <RankPanel />}
        {selectedDetailId.value !== null && <GeneralDetail />}
        {showNewGame.value && <NewGamePanel />}
        <Spotlight />
        {s.flags.gameOver && <GameOverPanel />}
      </main>

      <footer class="bottombar" data-testid="message-window">
        <span class="build-tag" title={isZh ? '当前运行的版本' : 'Running build'}>
          v {buildId()}
        </span>
        {narration.value.length > 0 && (
          <div class="narration" data-testid="narration">
            {narration.value.slice(0, narrationShown.value).map((line, i) => (
              <span class={`msg-line narr-${i === narration.value.length - 1 ? 'last' : 'old'}`}>
                {line}
              </span>
            ))}
          </div>
        )}
        {(() => {
          const lines = narratorLines(lastEvents.value);
          if (lines.length === 0)
            return (
              <span>
                {isZh ? '点击地图上的城池开始；选择武将后下达指令。' : 'Select a city to begin.'}
              </span>
            );
          return lines.map((line) => <span class="msg-line">{line}</span>);
        })()}
      </footer>
    </div>
  );
}

function facilityList(city: City, isZh: boolean): Array<[boolean, string]> {
  return [
    [city.facilities.shop, isZh ? '商店' : 'Shop'],
    [city.facilities.school, isZh ? '学校' : 'School'],
    [city.facilities.hospital, isZh ? '医院' : 'Hospital'],
    [
      city.facilities.weaponShop,
      `${isZh ? '武库' : 'Armory'}${city.facilities.weaponTier > 0 ? ` ${city.facilities.weaponTier}` : ''}`,
    ],
  ];
}

function defaultAction(g: string): string {
  return g === 'govern'
    ? 'develop'
    : g === 'army'
      ? 'conscript'
      : g === 'store'
        ? 'rewardGeneral'
        : 'search';
}

/** 某个分页下的指令（key, 中文名/英文名），FC 菜单按此顺序编号 */
function ordersFor(g: string): Array<[string, string]> {
  const labels: Record<string, string> = {
    develop: '开发',
    floodControl: '防灾',
    search: '搜索',
    moveGeneral: '调派',
    alliance: '同盟',
    alienate: '离间',
    woo: '劝降',
    conscript: '征兵',
    march: '出征',
    scout: '侦察',
    appointGovernor: '任命太守',
    captiveAction: '处置俘虏',
    rewardGeneral: '赏赐武将',
    grantTreasure: '赏赐宝物',
    seizeGear: '没收装备',
    appease: '安抚百姓',
    stockpile: '输送金米',
    study: '读书',
    heal: '疗伤',
    buyWeapon: '买装备',
    sellTreasure: '卖宝',
    buyRice: '买米',
    sellRice: '卖米',
    buildFacility: '建造设施',
  };
  const byGroup: Record<string, string[]> = {
    govern: ['develop', 'floodControl', 'search', 'moveGeneral', 'alliance', 'alienate', 'woo'],
    army: ['conscript', 'march', 'scout', 'appointGovernor', 'captiveAction'],
    store: ['rewardGeneral', 'grantTreasure', 'seizeGear', 'appease', 'stockpile'],
    town: ['study', 'heal', 'buyWeapon', 'sellTreasure', 'buyRice', 'sellRice', 'buildFacility'],
  };
  return (byGroup[g] ?? []).map((k) => [k, labels[k] ?? k]);
}

function needsTargetGen(a: string): boolean {
  return [
    'rewardGeneral',
    'grantTreasure',
    'seizeGear',
    'study',
    'heal',
    'buyWeapon',
    'alienate',
    'woo',
    'appointGovernor',
    'captiveAction',
  ].includes(a);
}

function tierMax(tier: number): number {
  return tier >= 2 ? 20 : tier === 1 ? 13 : 7;
}

function actionsFor(g: string, isZh: boolean) {
  const opts: Array<[string, string, string]> = [
    ['develop', 'develop', isZh ? '开发（土地/产业/人口）' : 'Develop'],
    ['floodControl', 'floodControl', isZh ? '防灾' : 'Flood control'],
    ['search', 'search', isZh ? '搜索（寻访人才/金米宝）' : 'Search'],
    ['moveGeneral', 'moveGeneral', isZh ? '调派武将' : 'Move officer'],
    ['alliance', 'alliance', isZh ? '同盟' : 'Alliance'],
    ['alienate', 'alienate', isZh ? '离间' : 'Alienate'],
    ['woo', 'woo', isZh ? '劝降' : 'Woo'],
    ['conscript', 'conscript', isZh ? '征兵' : 'Conscript'],
    ['march', 'march', isZh ? '出征' : 'March'],
    ['scout', 'scout', isZh ? '侦察' : 'Scout'],
    ['appointGovernor', 'appointGovernor', isZh ? '任命太守（不耗书）' : 'Appoint governor'],
    ['captiveAction', 'captiveAction', isZh ? '处置俘虏（不耗书）' : 'Handle captive'],
    ['rewardGeneral', 'rewardGeneral', isZh ? '赏赐武将' : 'Reward officer'],
    ['grantTreasure', 'grantTreasure', isZh ? '赏赐宝物' : 'Grant treasure'],
    ['seizeGear', 'seizeGear', isZh ? '没收装备' : 'Seize gear'],
    ['appease', 'appease', isZh ? '安抚百姓' : 'Pacify people'],
    ['stockpile', 'stockpile', isZh ? '输送金米宝' : 'Transport'],
    ['study', 'study', isZh ? '读书（智+）' : 'Study'],
    ['heal', 'heal', isZh ? '疗伤' : 'Heal'],
    ['buyWeapon', 'buyWeapon', isZh ? '买装备' : 'Buy gear'],
    ['sellTreasure', 'sellTreasure', isZh ? '卖宝' : 'Sell treasure'],
    ['buyRice', 'buyRice', isZh ? '买米' : 'Buy rice'],
    ['sellRice', 'sellRice', isZh ? '卖米' : 'Sell rice'],
    ['buildFacility', 'buildFacility', isZh ? '建造设施' : 'Build facility'],
  ];
  const byGroup: Record<string, string[]> = {
    govern: ['develop', 'floodControl', 'search', 'moveGeneral', 'alliance', 'alienate', 'woo'],
    army: ['conscript', 'march', 'scout', 'appointGovernor', 'captiveAction'],
    store: ['rewardGeneral', 'grantTreasure', 'seizeGear', 'appease', 'stockpile'],
    town: ['study', 'heal', 'buyWeapon', 'sellTreasure', 'buyRice', 'sellRice', 'buildFacility'],
  };
  return (
    <>
      {(byGroup[g] ?? []).map((key) => {
        const o = opts.find((x) => x[0] === key)!;
        return <option value={o[1]}>{o[2]}</option>;
      })}
    </>
  );
}

function buildCommand(ctx: {
  action: string;
  city: City | null;
  activeGen: General | null;
  targetGen: General | null;
  pf: Faction | null;
  marchTarget: City | null;
  marchPicks: GeneralId[];
  paramA: number;
  paramB: number;
  isZh: boolean;
}) {
  const { action, city, activeGen, targetGen, marchTarget, marchPicks, paramA, paramB } = ctx;
  if (!city || !activeGen) return null;
  const cityId = city.id as CityId;
  const generalId = activeGen.id;
  switch (action) {
    case 'develop':
      return { type: 'develop' as const, cityId, generalId, kind: paramKind.value };
    case 'floodControl':
      return { type: 'floodControl' as const, cityId, generalId };
    case 'search':
      return { type: 'search' as const, cityId, generalId };
    case 'moveGeneral':
      if (!marchTarget) return null;
      return { type: 'moveGeneral' as const, fromId: cityId, toId: marchTarget.id, generalId };
    case 'conscript':
      return { type: 'conscript' as const, cityId, generalId, amount: paramA };
    case 'scout':
      if (!marchTarget) return null;
      return { type: 'scout' as const, cityId, generalId, targetCityId: marchTarget.id };
    case 'appointGovernor':
      if (!targetGen) return null;
      return { type: 'appointGovernor' as const, cityId, generalId, governorId: targetGen.id };
    case 'rewardGeneral':
      if (!targetGen) return null;
      return {
        type: 'rewardGeneral' as const,
        cityId,
        generalId,
        targetId: targetGen.id,
        gold: paramA,
      };
    case 'grantTreasure':
      if (!targetGen) return null;
      return { type: 'grantTreasure' as const, cityId, generalId, targetId: targetGen.id };
    case 'seizeGear':
      if (!targetGen) return null;
      return { type: 'seizeGear' as const, cityId, generalId, targetId: targetGen.id };
    case 'appease':
      return { type: 'appease' as const, cityId, generalId, gold: paramA, rice: paramB };
    case 'stockpile':
      if (!marchTarget) return null;
      return {
        type: 'stockpile' as const,
        fromId: cityId,
        toId: marchTarget.id,
        generalId,
        gold: Math.min(city.gold, Math.max(0, paramA)),
        rice: Math.min(city.rice, Math.max(0, paramB)),
        treasure: 0,
      };
    case 'alliance':
      if (allianceTarget.value === null) return null;
      return {
        type: 'alliance' as const,
        cityId,
        generalId,
        targetFactionId: allianceTarget.value,
        giftGold: Math.min(paramA, city.gold),
      };
    case 'captiveAction':
      if (!targetGen) return null;
      return {
        type: 'captiveAction' as const,
        cityId,
        generalId,
        targetId: targetGen.id,
        action: captiveAction.value,
      };
    case 'alienate':
      if (!targetGen) return null;
      return { type: 'alienate' as const, cityId, generalId, targetGeneralId: targetGen.id };
    case 'woo':
      if (!targetGen) return null;
      return { type: 'woo' as const, cityId, generalId, targetGeneralId: targetGen.id };
    case 'study':
      if (!targetGen) return null;
      return { type: 'study' as const, cityId, generalId, targetId: targetGen.id };
    case 'heal':
      if (!targetGen) return null;
      return { type: 'heal' as const, cityId, generalId, targetId: targetGen.id };
    case 'buyWeapon':
      if (!targetGen) return null;
      return {
        type: 'buyWeapon' as const,
        cityId,
        generalId,
        targetId: targetGen.id,
        itemId: paramItem.value,
      };
    case 'buildFacility':
      return {
        type: 'buildFacility' as const,
        cityId,
        generalId,
        facility: paramFacility.value,
      };
    case 'sellTreasure':
      return {
        type: 'sellTreasure' as const,
        cityId,
        generalId,
        amount: Math.min(paramA, city.treasure),
      };
    case 'buyRice':
      return { type: 'buyRice' as const, cityId, generalId, rice: paramA };
    case 'sellRice':
      return { type: 'sellRice' as const, cityId, generalId, rice: paramA };
    case 'march':
      if (!marchTarget) return null;
      return {
        type: 'march' as const,
        fromId: cityId,
        toId: marchTarget.id,
        generalIds: marchPicks,
        rice: Math.min(city.rice, Math.max(0, paramB)),
        gold: 0,
      };
    default:
      return null;
  }
}

function monthName(m: number): string {
  const names = [
    '正月',
    '二月',
    '三月',
    '四月',
    '五月',
    '六月',
    '七月',
    '八月',
    '九月',
    '十月',
    '十一月',
    '十二月',
  ];
  return names[m - 1] ?? `${m}月`;
}

function nameCity(id: number): string {
  const def = staticContent.cities[id];
  return def ? localName(def.name) : `城${id}`;
}

function nameGen(id: number): string {
  const def = staticContent.generals[id];
  return def ? localName(def.name) : `将${id}`;
}

function nameFaction(id: number): string {
  const s = game.value;
  const f = s.factions[id];
  const def = f ? staticContent.scenarios[s.scenarioId]?.factions[f.id] : undefined;
  return def ? localName(def.name) : (f?.key ?? '');
}

/** FC 式键盘导航：↑↓ 移光标、Enter 确认、Esc 退回上一级（只在无战场 / 无弹窗时生效） */
function useMenuKeys(): void {
  if (menuKeysBound || typeof window === 'undefined') return;
  menuKeysBound = true;
  const onKey = (e: KeyboardEvent): void => {
    if (activeBattle.value || activeDuel.value) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (t?.classList?.contains('cmd-form')) return;
    const isOfficer = cmdStage.value === 'officer';
    const items: HTMLElement[] = isOfficer
      ? ([...document.querySelectorAll('[data-testid="officer-menu"] .cmd-item')].filter(
          (el) => !el.classList.contains('done'),
        ) as HTMLElement[])
      : ([...document.querySelectorAll('[data-testid="order-menu"] .cmd-item')] as HTMLElement[]);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (items.length === 0) return;
      e.preventDefault();
      menuCursor.value = nextIndex(menuCursor.value, items.length, e.key === 'ArrowDown' ? 1 : -1);
      playUiSfx('cursor');
      return;
    }
    if (e.key === 'Enter') {
      if (items.length === 0) return;
      const el = items[Math.min(menuCursor.value, items.length - 1)]!;
      e.preventDefault();
      if (enterBehaviour(cmdStage.value) === 'to-orders') {
        playUiSfx('cursor');
        el.click();
      } else {
        playUiSfx('confirm');
        el.click();
      }
      menuCursor.value = 0;
      return;
    }
    if (e.key === 'Escape') {
      playUiSfx('cancel');
      cmdStage.value = stepStage(cmdStage.value);
      menuCursor.value = 0;
      return;
    }
    // 指令页 ←/→ 切换四个分页（内政 / 军事 / 仓库 / 设施），切完把光标收回第一项
    if (!isOfficer && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const tabs = [...document.querySelectorAll('[data-testid="cmd-group"]')] as HTMLElement[];
      if (tabs.length === 0) return;
      e.preventDefault();
      const cur = tabs.findIndex((t) => t.classList.contains('active'));
      const next = tabs[nextIndex(cur < 0 ? 0 : cur, tabs.length, e.key === 'ArrowRight' ? 1 : -1)];
      if (next) {
        playUiSfx('cursor');
        next.click();
        menuCursor.value = 0;
      }
    }
  };
  window.addEventListener('keydown', onKey);
}

let menuKeysBound = false;

/** 订阅最近一批事件，按 90ms 的节奏逐行吐字（原版「报告结果」感） */
function useNarration(): void {
  if (narrateBound || typeof window === 'undefined') return;
  narrateBound = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  effect(() => {
    const lines = buildNarration(lastEvents.value);
    if (timer) clearTimeout(timer);
    if (lines.length === 0) {
      narration.value = [];
      narrationShown.value = 0;
      return;
    }
    narration.value = lines;
    narrationShown.value = 0;
    const step = () => {
      if (narrationShown.value < lines.length) {
        narrationShown.value += 1;
        playUiSfx('type');
        timer = setTimeout(step, 90);
      } else {
        timer = setTimeout(() => {
          narration.value = [];
          narrationShown.value = 0;
        }, 2600);
      }
    };
    timer = setTimeout(step, 60);
  });
}

let narrateBound = false;

function Stat(props: { label: string; value: number; max: number; plain?: boolean }) {
  const pct = props.max > 0 ? Math.min(100, Math.round((props.value / props.max) * 100)) : 0;
  return (
    <div class="stat">
      <span class="stat-label">{props.label}</span>
      <span class="stat-value">
        {props.value}
        {props.plain ? '' : ` / ${props.max}`}
      </span>
      {!props.plain && (
        <div class="bar">
          <div style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

function AdvisorPanel() {
  const s = game.value;
  const pf = playerFaction.value;
  const isZh = zh();
  const tips: string[] = [];
  if (pf) {
    const cities = factionCities(s, pf.id);
    for (const c of cities) {
      const gens = cityGenerals(s, c.id).filter((g) => g.factionId === pf.id);
      const troops = gens.reduce((a, g) => a + g.troops, 0);
      const free = s.generals.filter((g) => g.status === 'free' && g.location.cityId === c.id);
      if (c.order < 50) tips.push(`${nameCity(c.id)}：统治度仅 ${c.order}，易生民变，宜安抚百姓。`);
      if (c.floodCtrl < 60 && [4, 5, 7, 8].includes(s.date.month))
        tips.push(`${nameCity(c.id)}：防灾 ${c.floodCtrl} 偏低，灾害将至。`);
      if (troops < 1500) tips.push(`${nameCity(c.id)}：守军仅 ${troops}，宜征兵。`);
      if (free.length > 0) tips.push(`${nameCity(c.id)}：有在野武将，宜搜索。`);
      if (gens.some((g) => g.troops < 600 && c.gold > 200))
        tips.push(`${nameCity(c.id)}：部分武将兵不满，可征兵。`);
      if (c.rice < 300) tips.push(`${nameCity(c.id)}：米不足 ${c.rice}，出征会断粮，宜买米。`);
      if (c.gold > 2500) tips.push(`${nameCity(c.id)}：金积压 ${c.gold}，可征兵/买装备/输送前线。`);
      if (c.facilities.hospital && gens.some((g) => g.wounded))
        tips.push(`${nameCity(c.id)}：有负伤武将，宜去医院疗伤。`);
      if (c.facilities.school && gens.some((g) => g.int < 60 && c.gold >= 30))
        tips.push(`${nameCity(c.id)}：有学校，可让智略低的武将读书。`);
      if (c.facilities.weaponShop && gens.some((g) => g.weaponId === undefined && c.gold > 200))
        tips.push(`${nameCity(c.id)}：有武库，可给空手武将买兵器。`);
      if (c.treasure > 0 && gens.some((g) => g.loyalty < 70 && g.id !== pf.rulerId))
        tips.push(`${nameCity(c.id)}：城中有宝 ${c.treasure}，可赏赐以收人心。`);
      const captives = s.generals.filter(
        (g) => g.status === 'captured' && g.location.cityId === c.id,
      );
      if (captives.length > 0)
        tips.push(
          `${nameCity(c.id)}：关押 ${captives.length} 名俘虏（${captives
            .slice(0, 3)
            .map((g) => nameGen(g.id))
            .join('、')}），可招降或处置。`,
        );
    }
    // 敌军压境：邻城有强敌
    const border = cities.filter((c) =>
      (getAdjacency()[c.id] ?? []).some((e) => {
        const n = s.cities[e.to];
        return (
          n &&
          n.ownerId !== undefined &&
          n.ownerId !== pf.id &&
          n.ownerId !== undefined &&
          s.factions[n.ownerId]?.alive
        );
      }),
    );
    // 邻接空城：不费一兵即可进驻
    const emptyNext = cities.some((c) =>
      (getAdjacency()[c.id] ?? []).some((e) => s.cities[e.to]?.ownerId === undefined),
    );
    if (emptyNext) tips.push('邻境有无人空城，可派兵直接占领（不耗战争）。');
    for (const c of border) {
      const mine = cityGenerals(s, c.id)
        .filter((g) => g.factionId === pf.id)
        .reduce((a, g) => a + g.troops, 0);
      const foes = (getAdjacency()[c.id] ?? [])
        .map((e) => s.cities[e.to])
        .filter((n) => n && n.ownerId !== undefined && n.ownerId !== pf.id)
        .reduce((a, n) => a + cityGenerals(s, n!.id).reduce((x, g) => x + g.troops, 0), 0);
      if (foes > mine * 1.5 && mine > 0)
        tips.push(`${nameCity(c.id)}：邻境敌军 ${foes} 倍于守军 ${mine}，宜增援或结盟。`);
    }
    if (pf.commandBooksLeft >= 8)
      tips.push(isZh ? '本月命令书充足，可多线经营或出奇兵。' : 'Plenty of books this month.');
    const idleGens = s.generals.filter(
      (g) => g.factionId === pf.id && g.status === 'active' && !g.usedThisMonth,
    );
    if (idleGens.length === 0)
      tips.push(isZh ? '本月武将已全部行动。' : 'All officers have acted.');
    if (tips.length === 0)
      tips.push(isZh ? '内政平稳，可考虑扩张。' : 'All quiet. Consider expanding.');
  }
  return (
    <div class="modal-backdrop" onClick={() => (showAdvisor.value = false)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{isZh ? '军师建言' : 'Advisor'}</h2>
          <button class="x" onClick={() => (showAdvisor.value = false)}>
            ×
          </button>
        </header>
        <ul class="tips">
          {tips.slice(0, 16).map((t) => (
            <li>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SavePanel() {
  const s = game.value;
  const isZh = zh();
  return (
    <div class="modal-backdrop" onClick={() => (showSaveModal.value = false)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{isZh ? '存档' : 'Save / Load'}</h2>
          <button class="x" onClick={() => (showSaveModal.value = false)}>
            ×
          </button>
        </header>
        <div class="row">
          {['slot1', 'slot2', 'slot3'].map((slot) => (
            <button
              class="btn"
              onClick={async () => {
                await saveToSlot(slot, s);
                showSaves.value = await listSaves();
                showToast(`已存至 ${slot}`, 'info');
              }}
            >
              {isZh ? `存入 ${slot}` : `Save ${slot}`}
            </button>
          ))}
        </div>
        <ul class="saves">
          {showSaves.value.map((sv) => (
            <li>
              <span>
                {sv.slot} · {sv.year}年{sv.month}月 · {sv.cityCount}城
              </span>
              <div>
                <button
                  class="btn small"
                  onClick={async () => {
                    const l = await loadFromSlot(sv.slot);
                    if (l) {
                      applyLoadedState(l);
                      showSaveModal.value = false;
                    }
                  }}
                >
                  {isZh ? '读取' : 'Load'}
                </button>
                <button
                  class="btn small"
                  onClick={async () => {
                    await deleteSaveSlot(sv.slot);
                    showSaves.value = await listSaves();
                  }}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div class="row">
          <button
            class="btn"
            onClick={() => {
              const blob = new Blob([exportSaveString(s)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `sanguo-${s.date.year}-${s.date.month}.sgsave`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            {isZh ? '导出' : 'Export'}
          </button>
          <label class="btn">
            {isZh ? '导入' : 'Import'}
            <input
              type="file"
              accept=".sgsave,.json"
              style="display:none"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                if (!f) return;
                try {
                  applyLoadedState(importSaveString(await f.text()));
                  showSaveModal.value = false;
                } catch {
                  showToast(isZh ? '存档无效' : 'Invalid save');
                }
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}

function NewGamePanel() {
  const s = game.value;
  const isZh = zh();
  void s;
  const scenarios = listScenarios();
  const scenario = staticContent.scenarios[newGameScenario.value] ?? scenarios[0] ?? undefined;
  // 用预览状态统计各势力规模，避免把「当前进度」的数字套到别的剧本上
  const preview = scenario
    ? createInitialState(scenario.id, 18901, undefined, newGameDifficulty.value)
    : null;
  return (
    <div class="modal-backdrop" onClick={() => (showNewGame.value = false)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>
            {isZh ? '选择剧本与君主' : 'Scenario & Lord'} · {scenario?.year ?? ''}
          </h2>
          <button class="x" onClick={() => (showNewGame.value = false)}>
            ×
          </button>
        </header>
        <div class="row">
          <label class="lbl">{isZh ? '剧本' : 'Scenario'}</label>
          <div class="chips">
            {scenarios.map((sc) => (
              <button
                data-testid={`scenario-${sc.id}`}
                class={`chip ${newGameScenario.value === sc.id ? 'on' : ''}`}
                onClick={() => (newGameScenario.value = sc.id)}
              >
                {localName(sc.name)}
              </button>
            ))}
          </div>
        </div>
        <div class="row">
          <label class="lbl">{isZh ? '难度' : 'Difficulty'}</label>
          <div class="chips">
            {[
              [0, isZh ? '简单（宽限 12 月）' : 'Easy'],
              [1, isZh ? '普通（宽限 6 月）' : 'Normal'],
              [2, isZh ? '困难（立即交战）' : 'Hard'],
            ].map(([lv, label]) => (
              <button
                class={`chip ${newGameDifficulty.value === lv ? 'on' : ''}`}
                onClick={() => {
                  newGameDifficulty.value = Number(lv);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div class="lord-grid">
          {(scenario?.factions ?? []).map((f) => {
            const ruler = staticContent.generals.find((g) => g.key === f.rulerKey);
            const gens =
              preview?.generals.filter((g) => g.status === 'active' && g.factionId === f.id) ?? [];
            const cities = preview?.cities.filter((c) => c.ownerId === f.id).length ?? 0;
            return (
              <button
                class="lord-card"
                data-testid={`lord-${f.id}`}
                onClick={() => startNewGame(f.id as FactionId, undefined, scenario?.id)}
                style={{ borderColor: `#${f.color.toString(16).padStart(6, '0')}` }}
              >
                <img src={getPortraitUrl(f.rulerKey)} alt="" />
                <div class="lord-card-main">
                  <b>{localName(f.name)}</b>
                  <div class="muted">
                    {ruler ? `德${ruler.virtue} 智${ruler.int} 武${ruler.war}` : ''}
                  </div>
                  <div class="muted">
                    {isZh ? '城' : 'cities'} {cities} · {isZh ? '将' : 'officers'} {gens.length}
                  </div>
                  <div class="lord-card-bar">
                    <div style={{ width: `${Math.min(100, cities * 10)}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GameOverPanel() {
  const s = game.value;
  const isZh = zh();
  const pf = s.factions.find((f) => f.isPlayer);
  const cities = pf ? factionCities(s, pf.id).length : 0;
  const gens = pf
    ? s.generals.filter((g) => g.factionId === pf.id && g.status === 'active').length
    : 0;
  const troops = pf
    ? s.generals.filter((g) => g.factionId === pf.id).reduce((a, g) => a + g.troops, 0)
    : 0;
  const scenarioYear = staticContent.scenarios[s.scenarioId]?.year ?? RULES.startYear;
  const months = (s.date.year - scenarioYear) * 12 + s.date.month;
  const others = s.factions.filter((f) => f.alive && !f.isPlayer);
  // 战功簿：城最多 / 兵最多 / 歼敌最多（按经验近似）/ 最长寿的势力
  const mostCities = s.factions
    .filter((f) => f.alive)
    .slice()
    .sort((a, b) => factionCities(s, b.id).length - factionCities(s, a.id).length)[0];
  const mostTroops = s.factions
    .filter((f) => f.alive)
    .map((f) => ({
      f,
      troops: s.generals
        .filter((g) => g.factionId === f.id && g.status === 'active')
        .reduce((a, g) => a + g.troops, 0),
    }))
    .sort((a, b) => b.troops - a.troops)[0];
  const veteran = s.generals
    .filter((g) => g.status === 'active')
    .slice()
    .sort((a, b) => b.exp - a.exp)[0];
  return (
    <div class="modal-backdrop">
      <div class="modal game-over">
        <h2>
          {s.flags.playerWon
            ? isZh
              ? '天下统一！'
              : 'Unification!'
            : isZh
              ? '势力覆灭'
              : 'Defeated'}
        </h2>
        <p class="muted">
          {s.date.year}年 {monthName(s.date.month)} ·{' '}
          {isZh ? `在位 ${months} 月` : `${months} months`}
        </p>
        <ul class="go-stats">
          <li>
            {isZh ? '城池' : 'Cities'} <b>{cities}</b> / 30
          </li>
          <li>
            {isZh ? '武将' : 'Officers'} <b>{gens}</b>
          </li>
          <li>
            {isZh ? '总兵力' : 'Troops'} <b>{troops}</b>
          </li>
          <li>
            {isZh ? '残余势力' : 'Rivals'} <b>{others.length}</b>
          </li>
        </ul>
        <h3 class="go-sub">{isZh ? '战功簿' : 'Honours'}</h3>
        <ul class="go-stats" data-testid="go-honours">
          <li>
            {isZh ? '最大势力' : 'Biggest'}{' '}
            <b>
              {mostCities
                ? `${nameFaction(mostCities.id)}（${factionCities(s, mostCities.id).length} 城）`
                : '—'}
            </b>
          </li>
          <li>
            {isZh ? '最强兵力' : 'Strongest'}{' '}
            <b>{mostTroops ? `${nameFaction(mostTroops.f.id)}（${mostTroops.troops} 兵）` : '—'}</b>
          </li>
          <li>
            {isZh ? '百战之将' : 'Veteran'}{' '}
            <b>{veteran ? `${nameGen(veteran.id)}（经 ${veteran.exp}）` : '—'}</b>
          </li>
        </ul>
        {!s.flags.playerWon && others.length > 0 && (
          <p class="muted">
            {isZh
              ? `天下归于 ${nameFaction(others.slice().sort((a, b) => factionCities(s, b.id).length - factionCities(s, a.id).length)[0]!.id)}。`
              : `${others[0]!.key} rules China.`}
          </p>
        )}
        <button class="btn primary" onClick={() => (showNewGame.value = true)}>
          {isZh ? '重开' : 'Restart'}
        </button>
      </div>
    </div>
  );
}
