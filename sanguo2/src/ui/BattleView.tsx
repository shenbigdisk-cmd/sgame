import {
  FIELD_SIZE,
  FORMATION_INFO,
  STRATAGEM_GROUP_LABEL,
  STRATAGEMS,
  TACTICS,
  groupStratagems,
  isoBounds,
  isoOffset,
  usableStratagems,
} from '@core/battle/field';
import { generalWar } from '@core/selectors';
import type { Formation } from '@core/types';
import { localName } from '@content/i18n';
import {
  activeBattle,
  battleAdvanceSelected,
  battleEncircleSelected,
  battleAttackNearest,
  battleFx,
  battleFallbackSelected,
  battleClickHex,
  battleAutoResolve,
  battleRetreat,
  battleWait,
  battleEndDay,
  battleLog,
  battleMoveSelected,
  battleSetFormation,
  battleUseStratagem,
  battleUseTactic,
  game,
  playerBattleSide,
  selectedBattleUnitId,
  staticContent,
} from '@client/store';
import { zh } from './format';
import { dominantBranch, getUnitSpriteUrl } from '@render/units';
import { castleShape, getCastleArtUrl } from '@render/battleArt';
import { TERRAIN_ORDER, terrainPainting } from '@render/terrain';
import { damageClass, damageText } from '@render/battleFx';

let keysBound = false;

/** 键盘操作：方向键移动、A 攻击最近、W 待机、E 结束本日、R 撤退（只在战场打开时生效） */
function bindBattleKeys(): void {
  if (keysBound || typeof window === 'undefined') return;
  keysBound = true;
  const onKey = (e: KeyboardEvent): void => {
    if (!activeBattle.value) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        e.preventDefault();
        const map: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        const [dq, dr] = map[e.key]!;
        battleMoveSelected(dq!, dr!);
        break;
      }
      case 'a':
      case 'A':
        battleAttackNearest();
        break;
      case 'w':
      case 'W':
        battleWait();
        break;
      case 'e':
      case 'E':
        battleEndDay();
        break;
      case 'r':
      case 'R':
        battleRetreat();
        break;
      default:
        break;
    }
  };
  window.addEventListener('keydown', onKey);
}

const TERRAIN_LABEL: Record<string, string> = {
  plain: '平地',
  forest: '森林',
  hill: '山地',
  water: '水',
  city: '城',
  road: '道路',
  desert: '沙地',
};

export function BattleView() {
  bindBattleKeys();
  const b = activeBattle.value;
  if (!b) return null;
  const s = game.value;
  const isZh = zh();
  const side = playerBattleSide.value;
  const myUnits = b.units.filter((u) => u.side === side && u.troops > 0);
  const sel = b.units.find((u) => u.id === selectedBattleUnitId.value) ?? myUnits[0];
  const foe = b.units.filter((u) => u.side !== side && u.troops > 0);
  const cityDef = staticContent.cities[b.cityId];
  const selGen = sel ? s.generals[sel.generalId] : undefined;
  const strats = sel ? usableStratagems(b, s, sel.id) : [];
  const stratGroups = groupStratagems(strats);
  const fx = battleFx.value;
  // 天数进度：`maxDays` 为 0 时按满格处理，避免除零
  const dayPct = b.maxDays > 0 ? Math.min(100, Math.round((b.day / b.maxDays) * 100)) : 100;
  // 兵力对比条：我方占比（0~100），双方都没兵时按 50 处理
  const myShare = (() => {
    const mineN = myUnits.reduce((a, u) => a + u.troops, 0);
    const foeN = foe.reduce((a, u) => a + u.troops, 0);
    const all = mineN + foeN;
    return all === 0 ? 50 : Math.round((mineN / all) * 100);
  })();

  const castle = castleShape(b.terrain, {
    moat: cityDef?.terrain === 'water',
  });
  const defenderFactionId = b.defenderFactionId;
  const castleColor =
    defenderFactionId !== undefined ? (s.factions[defenderFactionId]?.color ?? 0x8d8779) : 0x8d8779;

  return (
    <div class="battle-overlay">
      <header class="battle-head">
        <div class="battle-title">
          {cityDef ? localName(cityDef.name) : b.cityId} · 第 {b.day} / {b.maxDays} 日
        </div>
        {/* 天数进度条：30 日不下则退兵，玩家要能看出「还能打几天」 */}
        <span class="day-gauge" title={`第 ${b.day} / ${b.maxDays} 日`}>
          <span style={`width:${dayPct}%`} />
        </span>
        <div class="battle-weather">
          {s.weather === 'rain' ? '雨' : s.weather === 'storm' ? '暴雨' : '晴'}
        </div>
        <div class="battle-side">
          {isZh ? '我军' : 'Mine'} {myUnits.reduce((a, u) => a + u.troops, 0)} 兵 ·{' '}
          {isZh ? '敌军' : 'Foe'} {foe.reduce((a, u) => a + u.troops, 0)} 兵 · 粮 {b.attackerRice}
        </div>
        <span class="troop-ratio" title={isZh ? '我军 / 敌军 兵力对比' : 'Troop balance'}>
          <span class="tr-mine" style={`width:${myShare}%`} />
          <span class="tr-foe" style={`width:${100 - myShare}%`} />
        </span>
        <button class="btn small" onClick={battleAutoResolve}>
          {isZh ? '自动作战' : 'Auto'}
        </button>
      </header>

      <div class="battle-grid-wrap">
        {castle && (
          <img
            class="castle-art"
            data-testid="castle-art"
            src={getCastleArtUrl(castleColor, castle)}
            alt=""
            style={`height:${40 * 1.6}px`}
          />
        )}
        <div
          class="battle-grid iso"
          data-testid="battle-grid"
          style={`width:${isoBounds(FIELD_SIZE.w, FIELD_SIZE.h).w}px;height:${isoBounds(FIELD_SIZE.w, FIELD_SIZE.h).h}px`}
        >
          {b.terrain.map((row, r) =>
            row.map((t, q) => {
              const unit = b.units.find((u) => u.troops > 0 && u.q === q && u.r === r);
              const isSel = unit && unit.id === sel?.id;
              const isFoe = unit && unit.side !== side;
              const gen = unit ? s.generals[unit.generalId] : undefined;
              return (
                <div
                  class={`cell iso t-${t} ${isSel ? 'sel' : ''} ${isFoe ? 'foe' : ''} ${unit && !isFoe ? 'mine' : ''} ${unit && unit.side === side && unit.acted ? 'spent' : ''}`}
                  data-q={q}
                  data-r={r}
                  data-terrain={t}
                  style={(() => {
                    const o = isoOffset(q, r);
                    const paint = terrainPainting(t);
                    return `left:${o.x}px;top:${o.y}px;background-image:${paint.image};background-size:${paint.size}`;
                  })()}
                  onClick={() => {
                    // 点谁打谁：距离与「本日已行动」由 store 里的 battleClickHex 校验
                    if (unit && unit.side === side) selectedBattleUnitId.value = unit.id;
                    else battleClickHex({ q, r });
                  }}
                  title={`${TERRAIN_LABEL[t] ?? t} (${q},${r})${
                    unit ? `｜${gen ? shortName(gen.key) : '军'} ${unit.troops}兵 体${unit.hp}` : ''
                  }${unit && unit.side === side && unit.acted ? '｜本日已行动' : ''}`}
                >
                  {fx && fx.q === q && fx.r === r && (
                    <>
                      <span
                        key={fx.seq}
                        class={`fx fx-${fx.kind}`}
                        style="position:absolute;inset:0;pointer-events:none"
                      />
                      {damageText(fx.kind, fx.amount) !== '' && (
                        <span
                          key={`n${fx.seq}`}
                          class={`fx-num ${damageClass(fx.kind)}`}
                          data-testid="fx-num"
                        >
                          {damageText(fx.kind, fx.amount)}
                        </span>
                      )}
                    </>
                  )}
                  {unit && (
                    <>
                      <span class={`u-hp ${unit.hp <= 30 ? 'low' : ''}`} title={`体力 ${unit.hp}`}>
                        <span style={`width:${Math.max(0, Math.min(100, unit.hp))}%`} />
                      </span>
                      <img
                        class="u-sprite"
                        src={getUnitSpriteUrl(
                          dominantBranch(unit.mix),
                          unit.factionId !== undefined
                            ? (s.factions[unit.factionId]?.color ?? 0x888888)
                            : 0x888888,
                        )}
                        alt=""
                      />
                      <span class="u-name">{gen ? shortName(gen.key) : '军'}</span>
                      <span class="u-troop">{unit.troops}</span>
                      {unit.commander && <span class="u-star">★</span>}
                    </>
                  )}
                </div>
              );
            }),
          )}
        </div>
      </div>

      <div class="terrain-legend" data-testid="terrain-legend">
        {TERRAIN_ORDER.map((t) => {
          const paint = terrainPainting(t);
          return (
            <span class={`legend-item t-${t}`} data-terrain={t} title={paint.label}>
              <i
                class="legend-swatch"
                style={`background-image:${paint.image};background-size:${paint.size}`}
              />
              {paint.label}
            </span>
          );
        })}
      </div>

      <ul class="battle-log" data-testid="battle-log">
        {battleLog.value.slice(0, 5).map((l) => (
          <li>{l}</li>
        ))}
      </ul>

      <div class="battle-controls">
        {sel && selGen ? (
          <>
            <div class="unit-card">
              <b>
                {localName(staticContent.generals[sel.generalId]?.name ?? { zh: '兵', en: 'Unit' })}
              </b>
              <span>
                兵 {sel.troops}/{sel.startTroops}
              </span>
              <span>体 {sel.hp}</span>
              <span>
                武 {generalWar(selGen)} 智 {selGen.int}
              </span>
              <span>战术值 {sel.tacticPoints}</span>
              <span>{FORMATION_INFO[sel.formation].name}</span>
              <span class="mix">
                步{sel.mix.inf} 弓{sel.mix.archer} 骑{sel.mix.cav}
              </span>
              {sel.stunned > 0 && <span class="warn">受缚 {sel.stunned}</span>}
              {sel.buff.strongBow > 0 && <span class="buff">强弩 {sel.buff.strongBow}</span>}
              {sel.buff.fireArrow > 0 && <span class="buff">火矢 {sel.buff.fireArrow}</span>}
              {sel.buff.moraleUp > 0 && <span class="buff">士气 {sel.buff.moraleUp}</span>}
              {sel.ambush && <span class="buff">伏兵</span>}
            </div>
            <div class="btn-row">
              <button class="btn" onClick={() => battleMoveSelected(-1, 0)}>
                ←
              </button>
              <button class="btn" onClick={() => battleMoveSelected(1, 0)}>
                →
              </button>
              <button class="btn" onClick={() => battleMoveSelected(0, -1)}>
                ↑
              </button>
              <button class="btn" onClick={() => battleMoveSelected(0, 1)}>
                ↓
              </button>
              <button
                class="btn"
                onClick={battleEncircleSelected}
                title={isZh ? '绕到敌军侧翼，补满贴身格' : 'Encircle'}
              >
                {isZh ? '包围' : 'Encircle'}
              </button>
              <button
                class="btn"
                onClick={battleAdvanceSelected}
                title={isZh ? '向敌推进一格' : 'Advance'}
              >
                {isZh ? '前进' : 'Advance'}
              </button>
              <button
                class="btn"
                onClick={battleFallbackSelected}
                title={isZh ? '远离敌军一格' : 'Fall back'}
              >
                {isZh ? '后退' : 'Fall back'}
              </button>
              <button class="btn primary" onClick={battleAttackNearest}>
                {isZh ? '攻击最近敌军' : 'Attack'}
              </button>
              <button class="btn" onClick={battleWait}>
                {isZh ? '待机' : 'Wait'}
              </button>
              <button class="btn" onClick={battleEndDay}>
                {isZh ? '结束本日' : 'End day'}
              </button>
              {side === 'attacker' ? (
                <button class="btn" onClick={battleRetreat}>
                  {isZh ? '撤退' : 'Retreat'}
                </button>
              ) : (
                <button class="btn danger" onClick={battleRetreat}>
                  {isZh ? '弃城' : 'Abandon'}
                </button>
              )}
            </div>
            <div class="btn-row wrap">
              <span class="mini-label">{isZh ? '阵法' : 'Formation'}:</span>
              {(Object.keys(FORMATION_INFO) as Formation[]).map((f) => (
                <button
                  class={`chip ${sel.formation === f ? 'on' : ''}`}
                  title={FORMATION_INFO[f].effect}
                  onClick={() => battleSetFormation(f)}
                >
                  {FORMATION_INFO[f].name}
                </button>
              ))}
            </div>
            <div class="btn-row wrap">
              <span class="mini-label">{isZh ? '战术' : 'Tactics'}:</span>
              {Object.entries(TACTICS).map(([id, info]) => (
                <button
                  class="chip"
                  disabled={
                    sel.tacticPoints < info.cost ||
                    (info.requiresInt ? selGen.int < info.requiresInt : false)
                  }
                  title={info.desc}
                  onClick={() => battleUseTactic(id as never)}
                >
                  {info.name} ({info.cost})
                </button>
              ))}
            </div>
            {stratGroups.length > 0 && (
              <div class="btn-row wrap" data-testid="battle-stratagems">
                <span class="mini-label">{isZh ? '计策' : 'Schemes'}:</span>
                {stratGroups.map(({ group, ids }) => (
                  <span class="strat-group" data-group={group}>
                    <span class="strat-group-label">
                      {isZh ? STRATAGEM_GROUP_LABEL[group].zh : STRATAGEM_GROUP_LABEL[group].en}
                    </span>
                    {ids.map((id) => (
                      <button
                        class="chip"
                        title={STRATAGEMS[id].desc}
                        onClick={() => battleUseStratagem(id)}
                      >
                        {STRATAGEMS[id].name}
                      </button>
                    ))}
                  </span>
                ))}
              </div>
            )}
          </>
        ) : (
          <div class="muted">{isZh ? '我军已无可用部队' : 'No units left'}</div>
        )}
      </div>
    </div>
  );
}

function shortName(key: string): string {
  const def = staticContent.generals.find((g) => g.key === key);
  if (!def) return key.slice(0, 2);
  const zhName = localName(def.name);
  return zhName.length > 2 ? zhName.slice(0, 2) : zhName;
}
