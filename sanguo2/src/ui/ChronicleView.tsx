import { localName } from '@content/i18n';
import { chronicle, game, showChronicle, staticContent } from '@client/store';
import type { GameEvent } from '@core/events';
import { zh } from './format';

export function ChronicleView() {
  const isZh = zh();
  const s = game.value;
  const city = (id: number) => {
    const d = staticContent.cities[id];
    return d ? localName(d.name) : `城${id}`;
  };
  const gen = (id: number) => {
    const d = staticContent.generals[id];
    return d ? localName(d.name) : `将${id}`;
  };
  const line = (ev: GameEvent): string => {
    switch (ev.type) {
      case 'turnStarted':
        return `${ev.year}年${ev.month}月`;
      case 'taskDone':
        return `${gen(ev.generalId)}在${city(ev.cityId)}：${ev.text}`;
      case 'economy':
        return `${city(ev.cityId)}${ev.kind === 'gold' ? '收金' : '收米'} ${ev.gold ?? ev.rice}`;
      case 'disaster':
        return `${city(ev.cityId)}发生${ev.kind === 'flood' ? '水灾' : ev.kind === 'drought' ? '旱灾' : '民变'}，损兵 ${ev.troopLoss}`;
      case 'search':
        return ev.found === 'general'
          ? `${city(ev.cityId)}发现${gen(ev.targetId ?? 0)}`
          : `${city(ev.cityId)}搜索：${ev.found === 'nothing' ? '无所得' : `${ev.found}+${ev.amount ?? ''}`}`;
      case 'recruit':
        return ev.success ? `${gen(ev.targetId)}归顺` : `${gen(ev.targetId)}拒绝招揽`;
      case 'defect':
        return `${gen(ev.generalId)}倒戈`;
      case 'march':
        return `${city(ev.fromCityId)}→${city(ev.toCityId)}出兵`;
      case 'battleResolved':
        return `${city(ev.cityId)}之战：${ev.attackerWon ? '攻方胜' : '守方胜'}，攻损${ev.attackerLosses}/守损${ev.defenderLosses}`;
      case 'cityCaptured':
        return `${city(ev.cityId)}被攻占`;
      case 'appeared':
        return `${gen(ev.generalId)}现身${city(ev.cityId)}`;
      case 'died':
        return `${gen(ev.generalId)}病逝${ev.heirId !== undefined ? `，${gen(ev.heirId)}继位` : ''}`;
      case 'alliance':
        return `同盟成立`;
      case 'allianceEnded':
        return `同盟到期解除`;
      case 'factionEliminated':
        return `势力覆灭`;
      case 'gameEnded':
        return ev.reason === 'unified' ? '天下统一' : '势力覆灭';
      case 'duel': {
        const how = { kill: '斩将', capture: '生擒', yield: '归降', flee: '败走' }[ev.result];
        return `单挑：${gen(ev.winnerId)} 胜 ${gen(ev.loserId)}（${how}）`;
      }
      default:
        return '';
    }
  };
  return (
    <div class="modal-backdrop" onClick={() => (showChronicle.value = false)}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{isZh ? '战报' : 'Chronicle'}</h2>
          <button class="x" onClick={() => (showChronicle.value = false)}>
            ×
          </button>
        </header>
        {chronicle.value.length === 0 ? (
          <p class="muted">{isZh ? '尚无记录。' : 'Nothing yet.'}</p>
        ) : (
          <ul class="chronicle">
            {chronicle.value.map((ev, i) => (
              <li key={i}>
                <span>{line(ev)}</span>
              </li>
            ))}
          </ul>
        )}
        <p class="muted">
          {s.date.year}年{s.date.month}月 · 第{s.turnSerial}回合
        </p>
      </div>
    </div>
  );
}
