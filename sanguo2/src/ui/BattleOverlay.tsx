import { canMoveTo } from '@core/battle/tactical';
import { hexDist, hexToPixel, type Hex } from '@core/hex';
import {
  activeTacticalBattle,
  battleLog,
  clickBattleHex,
  endBattleTurnDay,
  game,
  localeSignal,
  quickResolveActiveBattle,
  selectedBattleUnitId,
  startDuel,
  staticContent,
} from '@client/store';
import { localName } from '@content/i18n';
import { getPortraitUrl } from '@render/portraits';

const HEX_SIZE = 26;
const OFFSET_X = 48;
const OFFSET_Y = 44;

export function BattleOverlay() {
  const battle = activeTacticalBattle.value;
  if (!battle) return null;

  const isZh = localeSignal.value === 'zh-Hans';
  const state = game.value;
  const cityDef = staticContent.cities[battle.cityId];
  const selUnit = battle.units.find((u) => u.id === selectedBattleUnitId.value) ?? null;

  const hexes: Hex[] = [];
  for (let r = 0; r < battle.height; r++) {
    for (let q = 0; q < battle.width; q++) {
      hexes.push({ q, r });
    }
  }

  const atkCmd = battle.units.find((u) => u.side === 'attacker' && u.troops > 0);
  const defCmd = battle.units.find((u) => u.side === 'defender' && u.troops > 0);

  return (
    <div class="modal-backdrop">
      <div class="modal-card fc-window" style="width: min(740px, 96vw);">
        <div class="city-header">
          <div>
            <h2>
              {cityDef ? localName(cityDef.name) : ''} · {isZh ? `野战攻城 (第${battle.day}日)` : `Battle (Day ${battle.day})`}
            </h2>
            <span class="owner-tag">
              {isZh ? '点击蓝方部队 → 点击高亮格移动 → 点击相邻敌军攻击' : 'Click unit -> highlighted hex to move -> adjacent enemy to attack'}
            </span>
          </div>
          <div style="display:flex;gap:6px;">
            {atkCmd && defCmd && (
              <button
                class="btn"
                onClick={() => startDuel(atkCmd.generalId, defCmd.generalId)}
              >
                {isZh ? '武将单挑' : 'Duel'}
              </button>
            )}
            <button class="btn" onClick={() => quickResolveActiveBattle()}>
              {isZh ? '委任速战' : 'Quick Resolve'}
            </button>
            <button class="btn btn-primary" onClick={() => endBattleTurnDay()}>
              {isZh ? '结束本日' : 'End Day'}
            </button>
          </div>
        </div>

        <div class="battle-grid-wrap">
          <svg
            viewBox="0 0 600 340"
            class="battle-svg"
          >
            {hexes.map((h) => {
              const p = hexToPixel(h, HEX_SIZE);
              const cx = OFFSET_X + p.x - h.r * 10;
              const cy = OFFSET_Y + p.y;
              const pts = Array.from({ length: 6 }, (_, i) => {
                const ang = (Math.PI / 180) * (60 * i - 30);
                return `${(cx + HEX_SIZE * 0.95 * Math.cos(ang)).toFixed(1)},${(cy + HEX_SIZE * 0.95 * Math.sin(ang)).toFixed(1)}`;
              }).join(' ');

              const unit = battle.units.find(
                (u) => u.troops > 0 && u.hex.q === h.q && u.hex.r === h.r,
              );
              const isMoveTarget = Boolean(selUnit && !selUnit.moved && canMoveTo(battle, selUnit, h));
              const isAttackTarget = Boolean(
                selUnit &&
                  !selUnit.acted &&
                  unit &&
                  unit.side !== selUnit.side &&
                  hexDist(selUnit.hex, h) <= 1,
              );
              const isSelected = Boolean(selUnit && unit && unit.id === selUnit.id);

              const fill = isAttackTarget
                ? '#7d2020'
                : isMoveTarget
                  ? '#2d5a42'
                  : h.q >= 7
                    ? '#4d483c'
                    : (h.q + h.r) % 5 === 0
                      ? '#2f5926'
                      : '#3f6e32';

              return (
                <g
                  key={`${h.q},${h.r}`}
                  style="cursor:pointer;"
                  onClick={() => clickBattleHex(h)}
                >
                  <polygon
                    points={pts}
                    fill={fill}
                    stroke={isSelected ? '#ffd166' : '#1b2b18'}
                    stroke-width={isSelected ? 2.5 : 1}
                  />
                  {unit && (
                    <>
                      <circle
                        cx={cx}
                        cy={cy - 2}
                        r={12}
                        fill={unit.side === 'attacker' ? '#2b59c3' : '#c43535'}
                        stroke="#ffffff"
                        stroke-width={1.5}
                      />
                      <text
                        x={cx}
                        y={cy + 2}
                        text-anchor="middle"
                        fill="#ffffff"
                        font-size="9"
                        font-weight="bold"
                      >
                        {staticContent.generals[unit.generalId]?.name.zh.slice(0, 1) ?? '兵'}
                      </text>
                      <text
                        x={cx}
                        y={cy + 18}
                        text-anchor="middle"
                        fill="#ffe48f"
                        font-size="8"
                        font-weight="bold"
                      >
                        {unit.troops}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div style="display:flex;justify-content:space-between;gap:10px;margin-top:8px;">
          <div class="forecast-box" style="flex:1;margin:0;">
            {battleLog.value.slice(0, 3).map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          {selUnit && (
            <div class="general-item" style="min-width:190px;">
              <img
                class="pixel-img"
                src={getPortraitUrl(state.generals[selUnit.generalId]?.key ?? 'caocao')}
                alt="unit"
              />
              <div class="g-info">
                <span class="g-name">
                  {staticContent.generals[selUnit.generalId]
                    ? localName(staticContent.generals[selUnit.generalId]!.name)
                    : '部队'}
                </span>
                <span class="g-stats">
                  兵 {selUnit.troops} · 士气 {selUnit.morale}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
