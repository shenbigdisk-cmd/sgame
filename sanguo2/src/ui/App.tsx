import { computed, signal } from '@preact/signals';
import { getAdvisorSuggestions } from '@core/ai/utility';
import { forecastCommand, type Command } from '@core/commands';
import { getAdjacency } from '@core/graph';
import { cityGenerals, cityOrderCap, factionCities, sumTroops } from '@core/selectors';
import type { CityId, FactionId, GeneralId } from '@core/types';
import {
  deleteSaveSlot,
  exportSaveString,
  importSaveString,
  listSaves,
  loadFromSlot,
  saveToSlot,
  type SaveSummary,
} from '@client/save';
import { formatGameEvent } from '@client/formatEvent';
import {
  activeDuel,
  applyLoadedState,
  game,
  issueCommand,
  localeSignal,
  playDuelRound,
  recentEvents,
  selectedCity,
  selectedCityId,
  showAdvisorModal,
  showNewGameModal,
  showSaveModal,
  showToast,
  skipDuel,
  startDuel,
  startNewGame,
  staticContent,
  toastKind,
  toastMessage,
  toggleLocale,
  undoDepth,
  undoLastCommand,
} from '@client/store';
import { localName, t } from '@content/i18n';
import { getPortraitUrl } from '@render/portraits';
import { BattleOverlay } from './BattleOverlay';

const playerFaction = computed(
  () => game.value.factions.find((f) => f.isPlayer) ?? game.value.factions[0],
);

type CommandGroup = 'castle' | 'store' | 'army' | 'town';
const activeGroup = signal<CommandGroup>('castle');
const selectedGeneralId = signal<GeneralId | null>(null);
const activeActionKind = signal<
  'agri' | 'commerce' | 'defense' | 'pacify' | 'conscript' | 'train' | 'reward' | 'search' | 'march'
>('agri');
const marchTargetId = signal<CityId | null>(null);
const saveSlotsSignal = signal<SaveSummary[]>([]);

async function refreshSaves(): Promise<void> {
  saveSlotsSignal.value = await listSaves();
}

function selectGroup(group: CommandGroup): void {
  activeGroup.value = group;
  if (group === 'castle') activeActionKind.value = 'agri';
  else if (group === 'store') activeActionKind.value = 'reward';
  else if (group === 'army') activeActionKind.value = 'conscript';
  else activeActionKind.value = 'search';
}

export function App() {
  const locale = localeSignal.value;
  const isZh = locale === 'zh-Hans';
  const state = game.value;
  const city = selectedCity.value;
  const cityDef = city ? staticContent.cities[city.id] : undefined;
  const owner = city?.ownerId !== undefined ? state.factions[city.ownerId] : undefined;
  const ownerDef = owner
    ? staticContent.scenarios[state.scenarioId]?.factions[owner.id]
    : undefined;
  const generals = city ? cityGenerals(state, city.id) : [];

  const pf = playerFaction.value;
  const rulerGen = pf ? state.generals[pf.rulerId] : undefined;
  const rulerDef = rulerGen ? staticContent.generals[rulerGen.id] : undefined;
  const isPlayerCity = Boolean(city && pf && city.ownerId === pf.id);
  const pCities = pf ? factionCities(state, pf.id) : [];
  const totalGold = pCities.reduce((acc, c) => acc + c.gold, 0);
  const totalFood = pCities.reduce((acc, c) => acc + c.food, 0);
  const totalTroops = pCities.reduce((acc, c) => acc + sumTroops(c.troops), 0);

  const idleGenerals = generals.filter((g) => g.status === 'employed' && !g.task);
  const activeGen =
    idleGenerals.find((g) => g.id === selectedGeneralId.value) ?? idleGenerals[0] ?? null;

  const adjacentCities = city
    ? (getAdjacency()[city.id] ?? []).map((e) => state.cities[e.to]!).filter(Boolean)
    : [];
  const activeTarget =
    adjacentCities.find((c) => c.id === marchTargetId.value) ?? adjacentCities[0] ?? null;

  const previewCmd: Command | null = (() => {
    if (!city || !activeGen || !isPlayerCity) return null;
    const kind = activeActionKind.value;
    if (kind === 'conscript') {
      return {
        type: 'conscript',
        cityId: city.id,
        generalId: activeGen.id,
        amount: 500,
        troopType: 'spear',
      };
    }
    if (kind === 'train') return { type: 'train', cityId: city.id, generalId: activeGen.id };
    if (kind === 'reward') {
      return { type: 'reward', cityId: city.id, generalId: activeGen.id, gold: 100 };
    }
    if (kind === 'search') return { type: 'search', cityId: city.id, generalId: activeGen.id };
    if (kind === 'march') {
      if (!activeTarget) return null;
      const sendSpear = Math.floor((city.troops.spear ?? 0) * 0.6);
      const sendCav = Math.floor((city.troops.cav ?? 0) * 0.6);
      const sendXbow = Math.floor((city.troops.xbow ?? 0) * 0.6);
      return {
        type: 'march',
        fromId: city.id,
        toId: activeTarget.id,
        commanderId: activeGen.id,
        troops: { spear: sendSpear, cav: sendCav, xbow: sendXbow },
        supplies: Math.min(2000, Math.floor(city.food * 0.3)),
      };
    }
    return { type: 'develop', cityId: city.id, generalId: activeGen.id, kind };
  })();

  const forecast = previewCmd ? forecastCommand(state, previewCmd) : null;
  const advisorList = showAdvisorModal.value && pf ? getAdvisorSuggestions(state, pf.id, 3) : [];
  const duel = activeDuel.value;

  return (
    <div class="hud-root">
      <header class="top-bar">
        <div class="top-left">
          {rulerGen && rulerDef && (
            <div class="ruler-badge">
              <img class="pixel-img" src={getPortraitUrl(rulerGen.key)} alt={rulerGen.key} />
              <span class="title-badge">{localName(rulerDef.name)}</span>
            </div>
          )}
          <span class="stat-pill">
            {state.date.year}年 {state.date.month}月
          </span>
          <span class="stat-pill">
            {isZh ? '金' : 'Gold'} {totalGold.toLocaleString()}
          </span>
          <span class="stat-pill">
            {isZh ? '粮' : 'Food'} {totalFood.toLocaleString()}
          </span>
          <span class="stat-pill">
            {isZh ? '兵' : 'Troops'} {totalTroops.toLocaleString()}
          </span>
        </div>
        <div class="top-right">
          <button
            class="btn"
            onClick={() => {
              showAdvisorModal.value = !showAdvisorModal.value;
            }}
          >
            {isZh ? '军师' : 'Advisor'}
          </button>
          <button
            class="btn"
            onClick={() => {
              void refreshSaves();
              showSaveModal.value = true;
            }}
          >
            {isZh ? '存档' : 'Save'}
          </button>
          <button class="btn" onClick={() => (showNewGameModal.value = true)}>
            {isZh ? '新局' : 'New'}
          </button>
          <button class="btn" disabled={undoDepth.value === 0} onClick={() => undoLastCommand()}>
            {isZh ? `撤销(${undoDepth.value})` : `Undo(${undoDepth.value})`}
          </button>
          <button class="btn" onClick={toggleLocale}>
            {isZh ? 'EN' : '中'}
          </button>
          <button class="btn btn-primary" onClick={() => issueCommand({ type: 'endTurn' })}>
            {t('ui.endTurn')}
          </button>
        </div>
      </header>

      {toastMessage.value && (
        <div class={`toast ${toastKind.value === 'info' ? 'toast-info' : ''}`}>
          {toastMessage.value}
        </div>
      )}

      <BattleOverlay />

      {state.flags.gameOver && (
        <div class="modal-backdrop">
          <div class="modal-card fc-window">
            <h2>
              {state.flags.playerWon === true
                ? isZh
                  ? '一统天下！'
                  : 'Victory! China Unified!'
                : isZh
                  ? '势力覆灭'
                  : 'Defeat'}
            </h2>
            <p class="muted-note" style="margin: 8px 0 12px;">
              {state.date.year}年 {state.date.month}月 · {state.turnSerial}{' '}
              {isZh ? '回合' : 'turns'}
            </p>
            <button class="btn btn-primary" onClick={() => (showNewGameModal.value = true)}>
              {isZh ? '重新开始' : 'Play Again'}
            </button>
          </div>
        </div>
      )}

      {showAdvisorModal.value && (
        <div class="modal-backdrop" onClick={() => (showAdvisorModal.value = false)}>
          <div class="modal-card fc-window" onClick={(e) => e.stopPropagation()}>
            <div class="city-header">
              <h2>{isZh ? '军师建言 (Top 3)' : 'Advisor Suggestions'}</h2>
              <button class="close-btn" onClick={() => (showAdvisorModal.value = false)}>
                ×
              </button>
            </div>
            {advisorList.length === 0 ? (
              <p class="muted-note">{isZh ? '暂无可执行建议' : 'No actions available'}</p>
            ) : (
              <ul class="general-list">
                {advisorList.map((item, idx) => (
                  <li key={idx} class="advisor-item">
                    <div>
                      <strong>{item.summary}</strong>
                      <div class="forecast-why">{item.why.join(' · ')}</div>
                    </div>
                    <button class="btn btn-primary" onClick={() => issueCommand(item.cmd)}>
                      {isZh ? '采纳' : 'Apply'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {showNewGameModal.value && (
        <div class="modal-backdrop" onClick={() => (showNewGameModal.value = false)}>
          <div class="modal-card fc-window" onClick={(e) => e.stopPropagation()}>
            <div class="city-header">
              <h2>{isZh ? '选择君主 (190年 反董卓联军)' : 'Choose Ruler (190 AD)'}</h2>
              <button class="close-btn" onClick={() => (showNewGameModal.value = false)}>
                ×
              </button>
            </div>
            <div class="ruler-grid">
              {(staticContent.scenarios['190-dongzhuo']?.factions ?? []).map((f) => (
                <button
                  key={f.id}
                  class="btn"
                  style="display:flex;align-items:center;gap:6px;"
                  onClick={() => startNewGame(f.id as FactionId, Date.now() & 0xffff)}
                >
                  <img
                    class="pixel-img"
                    style="width:24px;height:24px;"
                    src={getPortraitUrl(f.rulerKey)}
                    alt={f.rulerKey}
                  />
                  {localName(f.name)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showSaveModal.value && (
        <div class="modal-backdrop" onClick={() => (showSaveModal.value = false)}>
          <div class="modal-card fc-window" onClick={(e) => e.stopPropagation()}>
            <div class="city-header">
              <h2>{isZh ? '存档管理' : 'Save / Load'}</h2>
              <button class="close-btn" onClick={() => (showSaveModal.value = false)}>
                ×
              </button>
            </div>
            <div class="ruler-grid" style="margin-bottom: 10px;">
              {['slot1', 'slot2', 'slot3'].map((slot) => (
                <button
                  key={slot}
                  class="btn btn-primary"
                  onClick={async () => {
                    await saveToSlot(slot, state);
                    await refreshSaves();
                    showToast(isZh ? `已保存至 ${slot}` : `Saved to ${slot}`);
                  }}
                >
                  {isZh ? `存至 ${slot}` : `Save ${slot}`}
                </button>
              ))}
            </div>
            <ul class="general-list" style="margin-bottom: 10px;">
              {saveSlotsSignal.value.map((s) => (
                <li key={s.slot} class="advisor-item">
                  <span>
                    <strong>{s.slot}</strong> · {s.year}年{s.month}月 ({s.cityCount}城)
                  </span>
                  <div style="display:flex;gap:6px;">
                    <button
                      class="btn"
                      onClick={async () => {
                        const loaded = await loadFromSlot(s.slot);
                        if (loaded) applyLoadedState(loaded);
                      }}
                    >
                      {isZh ? '读取' : 'Load'}
                    </button>
                    <button
                      class="btn"
                      onClick={async () => {
                        await deleteSaveSlot(s.slot);
                        await refreshSaves();
                      }}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div style="display:flex;gap:8px;">
              <button
                class="btn"
                onClick={() => {
                  const blob = new Blob([exportSaveString(state)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `sanguo-${state.date.year}-${state.date.month}.sgsave`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                {isZh ? '导出 .sgsave' : 'Export .sgsave'}
              </button>
              <label class="btn" style="cursor:pointer;">
                {isZh ? '导入 .sgsave' : 'Import .sgsave'}
                <input
                  type="file"
                  accept=".sgsave,.json"
                  style="display:none;"
                  onChange={async (e) => {
                    const file = e.currentTarget.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    applyLoadedState(importSaveString(text));
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {duel && (
        <div class="modal-backdrop">
          <div class="modal-card fc-window">
            <div class="city-header">
              <h2>{isZh ? '武将单挑 · 霸王之战' : 'Officer Duel'}</h2>
              <button class="close-btn" onClick={() => (activeDuel.value = null)}>
                ×
              </button>
            </div>
            <div class="duel-arena">
              <div class="duel-fighter">
                <img
                  class="pixel-img"
                  src={getPortraitUrl(state.generals[duel.challengerId]!.key)}
                  alt="challenger"
                />
                <strong>{localName(staticContent.generals[duel.challengerId]!.name)}</strong>
                <div class="hp-bar-outer">
                  <div
                    class="hp-bar-inner"
                    style={`width:${Math.round((duel.challengerHp / duel.challengerMaxHp) * 100)}%`}
                  />
                </div>
                <div class="hp-bar-outer" style="height:5px;">
                  <div class="spirit-bar-inner" style={`width:${duel.challengerSpirit}%`} />
                </div>
              </div>
              <div style="font-size:18px;font-weight:900;color:#ffd166;align-self:center;">VS</div>
              <div class="duel-fighter">
                <img
                  class="pixel-img"
                  src={getPortraitUrl(state.generals[duel.defenderId]!.key)}
                  alt="defender"
                />
                <strong>{localName(staticContent.generals[duel.defenderId]!.name)}</strong>
                <div class="hp-bar-outer">
                  <div
                    class="hp-bar-inner"
                    style={`width:${Math.round((duel.defenderHp / duel.defenderMaxHp) * 100)}%`}
                  />
                </div>
                <div class="hp-bar-outer" style="height:5px;">
                  <div class="spirit-bar-inner" style={`width:${duel.defenderSpirit}%`} />
                </div>
              </div>
            </div>
            {duel.winner ? (
              <div style="margin: 10px 0; text-align:center; font-size:15px; color:#ffd166;">
                <strong>
                  {duel.winner === 'challenger'
                    ? isZh
                      ? '我方大胜！'
                      : 'Victory!'
                    : duel.winner === 'defender'
                      ? isZh
                        ? '败北！'
                        : 'Defeated!'
                      : isZh
                        ? '平局'
                        : 'Draw'}
                </strong>
              </div>
            ) : (
              <div class="ruler-grid" style="margin: 8px 0;">
                <button class="btn btn-primary" onClick={() => playDuelRound('strike')}>
                  {isZh ? '猛攻' : 'Strike'}
                </button>
                <button class="btn" onClick={() => playDuelRound('guard')}>
                  {isZh ? '防御' : 'Guard'}
                </button>
                <button class="btn" onClick={() => playDuelRound('feint')}>
                  {isZh ? '虚招' : 'Feint'}
                </button>
                <button
                  class="btn btn-primary"
                  disabled={duel.challengerSpirit < 100}
                  onClick={() => playDuelRound('special')}
                >
                  {isZh ? '必杀' : 'Special'}
                </button>
                <button class="btn" onClick={() => skipDuel()}>
                  {isZh ? '跳过' : 'Skip'}
                </button>
              </div>
            )}
            <div class="forecast-box">
              {duel.log.slice(-3).map((l) => (
                <div key={l.round}>{l.note}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {city && cityDef && (
        <aside class="city-panel fc-window">
          <div class="city-header">
            <div>
              <h2>{localName(cityDef.name)}</h2>
              <span class="owner-tag">
                {ownerDef ? localName(ownerDef.name) : t('ui.neutral')}
              </span>
            </div>
            <button class="close-btn" onClick={() => (selectedCityId.value = null)}>
              ×
            </button>
          </div>

          <div class="stat-grid">
            <div class="stat-row">
              <span>{t('ui.pop')}</span>
              <strong>{city.pop.toLocaleString()}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.gold')}</span>
              <strong>{city.gold.toLocaleString()}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.food')}</span>
              <strong>{city.food.toLocaleString()}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.troops')}</span>
              <strong>{sumTroops(city.troops).toLocaleString()}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.agriculture')}</span>
              <strong>{city.agriculture}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.commerce')}</span>
              <strong>{city.commerce}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.defense')}</span>
              <strong>{city.defense}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.order')}</span>
              <strong>{city.order}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.loyalty')}</span>
              <strong>{city.loyalty}</strong>
            </div>
            <div class="stat-row">
              <span>{t('ui.orders')}</span>
              <strong>
                {city.ordersUsedThisTurn} / {cityOrderCap(city)}
              </strong>
            </div>
          </div>

          {isPlayerCity && (
            <div class="orders-section">
              <div class="fc-icon-bar">
                <button
                  class={`fc-icon-btn ${activeGroup.value === 'castle' ? 'active' : ''}`}
                  onClick={() => selectGroup('castle')}
                >
                  <span class="kanji">城</span>
                  <span class="sub">{isZh ? '内政' : 'Gov'}</span>
                </button>
                <button
                  class={`fc-icon-btn ${activeGroup.value === 'store' ? 'active' : ''}`}
                  onClick={() => selectGroup('store')}
                >
                  <span class="kanji">蔵</span>
                  <span class="sub">{isZh ? '赏赐' : 'Store'}</span>
                </button>
                <button
                  class={`fc-icon-btn ${activeGroup.value === 'army' ? 'active' : ''}`}
                  onClick={() => selectGroup('army')}
                >
                  <span class="kanji">軍</span>
                  <span class="sub">{isZh ? '军事' : 'Army'}</span>
                </button>
                <button
                  class={`fc-icon-btn ${activeGroup.value === 'town' ? 'active' : ''}`}
                  onClick={() => selectGroup('town')}
                >
                  <span class="kanji">街</span>
                  <span class="sub">{isZh ? '人事' : 'Town'}</span>
                </button>
              </div>

              {idleGenerals.length > 0 ? (
                <>
                  <div class="order-controls">
                    <select
                      class="select"
                      value={activeGen?.id ?? ''}
                      onChange={(e) => {
                        selectedGeneralId.value = Number(e.currentTarget.value) as GeneralId;
                      }}
                    >
                      {idleGenerals.map((g) => {
                        const gDef = staticContent.generals[g.id];
                        return (
                          <option key={g.id} value={g.id}>
                            {gDef ? localName(gDef.name) : g.key}
                          </option>
                        );
                      })}
                    </select>
                    <select
                      class="select"
                      value={activeActionKind.value}
                      onChange={(e) => {
                        activeActionKind.value = e.currentTarget
                          .value as typeof activeActionKind.value;
                      }}
                    >
                      {activeGroup.value === 'castle' && (
                        <>
                          <option value="agri">{isZh ? '开垦' : 'Cultivate'}</option>
                          <option value="commerce">{isZh ? '商业' : 'Market'}</option>
                          <option value="defense">{isZh ? '筑城' : 'Fortify'}</option>
                          <option value="pacify">{isZh ? '安民' : 'Pacify'}</option>
                        </>
                      )}
                      {activeGroup.value === 'store' && (
                        <option value="reward">{isZh ? '赏赐 100金' : 'Reward 100g'}</option>
                      )}
                      {activeGroup.value === 'army' && (
                        <>
                          <option value="conscript">{isZh ? '征兵 500' : 'Conscript 500'}</option>
                          <option value="train">{isZh ? '训练' : 'Train'}</option>
                          <option value="march">{isZh ? '出征' : 'March'}</option>
                        </>
                      )}
                      {activeGroup.value === 'town' && (
                        <option value="search">{isZh ? '探索' : 'Search'}</option>
                      )}
                    </select>
                  </div>

                  {activeActionKind.value === 'march' && (
                    <div style="margin-bottom:6px;">
                      <select
                        class="select full-width"
                        value={activeTarget?.id ?? ''}
                        onChange={(e) => {
                          marchTargetId.value = Number(e.currentTarget.value) as CityId;
                        }}
                      >
                        {adjacentCities.map((c) => {
                          const def = staticContent.cities[c.id];
                          return (
                            <option key={c.id} value={c.id}>
                              → {def ? localName(def.name) : c.key} ({sumTroops(c.troops)}兵)
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {forecast && (
                    <div class="forecast-box">
                      <div class="forecast-summary">{forecast.summary}</div>
                      <div class="forecast-why">{forecast.why.join(' · ')}</div>
                    </div>
                  )}
                  <div style="display:flex;gap:6px;">
                    <button
                      class="btn btn-primary full-width"
                      disabled={!previewCmd}
                      onClick={() => previewCmd && issueCommand(previewCmd)}
                    >
                      {isZh ? '下达指令' : 'Execute'}
                    </button>
                    {activeGen && activeGroup.value === 'town' && (
                      <button
                        class="btn"
                        onClick={() => startDuel(activeGen.id, 8 as GeneralId)}
                      >
                        {isZh ? '单挑' : 'Duel'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div class="muted-note">
                  {isZh ? '本月无空闲武将' : 'No idle generals this month'}
                </div>
              )}
            </div>
          )}

          <div class="generals-section">
            <h3>
              {t('ui.generals')} ({generals.length})
            </h3>
            <ul class="general-list">
              {generals.map((g) => {
                const gDef = staticContent.generals[g.id];
                return (
                  <li key={g.id} class="general-item">
                    <img class="pixel-img" src={getPortraitUrl(g.key)} alt={g.key} />
                    <div class="g-info">
                      <span class="g-name">
                        {gDef ? localName(gDef.name) : g.key}
                        {g.task ? ' ✓' : ''}
                      </span>
                      <span class="g-stats">
                        统{g.stats.lea} 武{g.stats.war} 智{g.stats.int} 政{g.stats.pol} 忠
                        {g.loyalty}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      )}

      <footer class="bottom-bar">
        <span>
          {recentEvents.value[0]
            ? formatGameEvent(recentEvents.value[0], state, staticContent, locale)
            : t('ui.hint')}
        </span>
      </footer>
    </div>
  );
}
