import type { GameEvent } from '@core/events';
import type { GameState } from '@core/types';
import { localName, type Locale } from '@content/i18n';
import type { StaticContent } from './store';

export function formatGameEvent(
  ev: GameEvent,
  state: GameState,
  content: StaticContent,
  locale: Locale,
): string {
  const isZh = locale === 'zh-Hans';
  const cityName = (id: number) => {
    const def = content.cities[id];
    return def ? localName(def.name) : `City ${id}`;
  };
  const genName = (id: number) => {
    const def = content.generals[id];
    return def ? localName(def.name) : `Gen ${id}`;
  };

  switch (ev.type) {
    case 'taskCompleted': {
      const kindMap: Record<string, string> = isZh
        ? {
            agri: '开垦',
            commerce: '商业',
            defense: '筑城',
            pacify: '安民',
            conscript: '征兵',
            train: '训练',
            reward: '赏赐',
            search: '探索',
          }
        : {
            agri: 'Cultivate',
            commerce: 'Market',
            defense: 'Fortify',
            pacify: 'Pacify',
            conscript: 'Conscript',
            train: 'Train',
            reward: 'Reward',
            search: 'Search',
          };
      const k = kindMap[ev.kind] ?? ev.kind;
      return isZh
        ? `${genName(ev.generalId)} 在 ${cityName(ev.cityId)} ${k}：${ev.deltaText}`
        : `${genName(ev.generalId)} ${k} in ${cityName(ev.cityId)}: ${ev.deltaText}`;
    }
    case 'armyMoved':
      return isZh
        ? `大军自 ${cityName(ev.fromCityId)} 向 ${cityName(ev.toCityId)} 行军 (${Math.round(ev.progress * 100)}%)`
        : `Army marching ${cityName(ev.fromCityId)} -> ${cityName(ev.toCityId)} (${Math.round(ev.progress * 100)}%)`;
    case 'battleResolved':
      return isZh
        ? `${cityName(ev.cityId)} 之战：${ev.attackerWon ? '攻方获胜' : '守军击退敌军'} (攻损 ${ev.attackerLosses} / 守损 ${ev.defenderLosses})`
        : `Battle of ${cityName(ev.cityId)}: ${ev.attackerWon ? 'Attacker Won' : 'Defender Held'} (Losses ${ev.attackerLosses}/${ev.defenderLosses})`;
    case 'officerRecruited':
      return isZh
        ? `${cityName(ev.cityId)} ${ev.success ? '成功登用' : '未能登用'} ${genName(ev.generalId)}`
        : `${ev.success ? 'Recruited' : 'Failed to recruit'} ${genName(ev.generalId)} in ${cityName(ev.cityId)}`;
    case 'officerDefected':
      return isZh
        ? `${genName(ev.generalId)} 叛变投奔新主！`
        : `${genName(ev.generalId)} defected!`;
    case 'turnStarted':
      return isZh
        ? `进入 ${ev.year}年 ${ev.month}月`
        : `Started ${ev.year}-${ev.month}`;
    case 'factionEliminated': {
      const f = state.factions[ev.factionId];
      const fDef = f ? content.scenarios[state.scenarioId]?.factions[f.id] : undefined;
      const fn = fDef ? localName(fDef.name) : `Faction ${ev.factionId}`;
      return isZh ? `${fn} 势力覆灭！` : `${fn} eliminated!`;
    }
    case 'gameEnded':
      return ev.reason === 'unified'
        ? isZh
          ? '天下归心，一统江山！'
          : 'China Unified!'
        : isZh
          ? '势力覆灭，败局已定。'
          : 'Faction defeated.';
    case 'economyTick':
      return isZh
        ? `${cityName(ev.cityId)} 月度结算：金 ${ev.goldDelta >= 0 ? '+' : ''}${ev.goldDelta}`
        : `${cityName(ev.cityId)} economy: Gold ${ev.goldDelta >= 0 ? '+' : ''}${ev.goldDelta}`;
    case 'log':
      return ev.key;
  }
}
