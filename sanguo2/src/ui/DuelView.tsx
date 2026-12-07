import { generalWar } from '@core/selectors';
import { DUEL_MOVES } from '@core/battle/duel';
import { localName } from '@content/i18n';
import { activeDuel, closeDuel, duelAuto, duelMove, game, staticContent } from '@client/store';
import { getPortraitUrl } from '@render/portraits';
import { damageText } from '@render/battleFx';
import { zh } from './format';

export function DuelView() {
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
