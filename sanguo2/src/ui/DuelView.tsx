import { generalWar } from '@core/selectors';
import { DUEL_MOVES } from '@core/battle/duel';
import { localName } from '@content/i18n';
import { activeDuel, closeDuel, duelAuto, duelMove, game, staticContent } from '@client/store';
import { playSfx as playUiSfx } from '@client/sfx';
import { getPortraitUrl } from '@render/portraits';
import { damageText } from '@render/battleFx';
import { zh } from './format';

let duelKeysBound = false;

/**
 * 单挑键盘操作（第二十五批）：指令窗里每个按钮都带「key-no」小号码，
 * 玩家直接按 1~7 出手，A 自动，打完 Enter 返回（原版也是纯手速操作）。
 */
function bindDuelKeys(): void {
  if (duelKeysBound || typeof window === 'undefined') return;
  duelKeysBound = true;
  const moves = Object.keys(DUEL_MOVES) as Array<keyof typeof DUEL_MOVES>;
  window.addEventListener('keydown', (e) => {
    const holder = activeDuel.value;
    if (!holder) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (holder.state.winner) {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        playUiSfx('ok');
        closeDuel();
      }
      return;
    }
    if (e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      playUiSfx('click');
      duelAuto();
      return;
    }
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= moves.length) {
      e.preventDefault();
      playUiSfx('click');
      duelMove(moves[n - 1]!);
    }
  });
}

export function DuelView() {
  bindDuelKeys();
  const holder = activeDuel.value;
  if (!holder) return null;
  const d = holder.state;
  const s = game.value;
  const isZh = zh();
  const a = s.generals[d.attackerId];
  const b = s.generals[d.defenderId];
  const aDef = staticContent.generals[d.attackerId];
  const bDef = staticContent.generals[d.defenderId];
  const hit = holder.hit;

  return (
    <div class="modal-backdrop duel-backdrop">
      <div class="duel">
        <div class="duel-top">
          <div class={hit?.side === 'attacker' ? 'duelist hurt' : 'duelist'}>
            <img src={getPortraitUrl(aDef?.key ?? '')} alt="" />
            {hit?.side === 'attacker' && (
              <span key={hit.seq} class="duel-dmg" data-testid="duel-dmg-a">
                {damageText('hit', hit.amount)}
              </span>
            )}
            <div class="name">{aDef ? localName(aDef.name) : 'A'}</div>
            <div class="hpbar">
              <div style={{ width: `${(d.attackerHp / d.attackerMax) * 100}%` }} />
            </div>
            <div class="muted">
              {isZh ? '体力' : 'HP'} {Math.round(d.attackerHp)}/{d.attackerMax} · 武{generalWar(a!)}
            </div>
          </div>
          <div class="vs">
            <div>{isZh ? `第 ${d.round} 回合` : `Round ${d.round}`}</div>
            <div class="vs-word">VS</div>
          </div>
          <div class={hit?.side === 'defender' ? 'duelist hurt' : 'duelist'}>
            <img src={getPortraitUrl(bDef?.key ?? '')} alt="" />
            {hit?.side === 'defender' && (
              <span key={hit.seq} class="duel-dmg" data-testid="duel-dmg-b">
                {damageText('hit', hit.amount)}
              </span>
            )}
            <div class="name">{bDef ? localName(bDef.name) : 'B'}</div>
            <div class="hpbar">
              <div class="foe" style={{ width: `${(d.defenderHp / d.defenderMax) * 100}%` }} />
            </div>
            <div class="muted">
              {isZh ? '体力' : 'HP'} {Math.round(d.defenderHp)}/{d.defenderMax} · 武{generalWar(b!)}
            </div>
          </div>
        </div>

        <ul class="duel-log" data-testid="duel-log">
          {d.log.slice(0, 6).map((l) => (
            <li>{l}</li>
          ))}
        </ul>

        <div class="cmd-window duel-cmd">
          <span class="cmd-window-title">{isZh ? '指令' : 'Command'}</span>
          {d.winner ? (
            <div class="duel-actions">
              <b>
                {d.winner === 'draw'
                  ? isZh
                    ? '不分胜负'
                    : 'Draw'
                  : d.winner === 'attacker'
                    ? `${aDef ? localName(aDef.name) : 'A'} 胜`
                    : `${bDef ? localName(bDef.name) : 'B'} 胜`}
              </b>
              <button class="btn primary" onClick={closeDuel}>
                {isZh ? '返回战场' : 'Return'}
              </button>
            </div>
          ) : (
            <div class="duel-actions">
              {(Object.keys(DUEL_MOVES) as Array<keyof typeof DUEL_MOVES>).map((m, i) => (
                <button
                  class="btn duel-move"
                  title={DUEL_MOVES[m].desc}
                  onClick={() => duelMove(m)}
                >
                  <span class="key-no">{i + 1}</span>
                  {DUEL_MOVES[m].name}
                </button>
              ))}
              <button class="btn primary" onClick={duelAuto}>
                {isZh ? '自动' : 'Auto'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
