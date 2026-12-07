/**
 * 原版式「逐行报结果」：把一次指令产生的事件翻成短句，
 * UI 按行依次吐出（打字机节奏），而不是只在底部闪一行提示。
 * 纯函数，便于单测；只做文案，不碰规则。
 */
import type { GameEvent } from '@core/events';
import { localName } from '@content/i18n';
import { staticContent } from '@client/store';

function cityName(id: number): string {
  const d = staticContent.cities[id];
  return d ? localName(d.name) : `城${id}`;
}

function genName(id: number): string {
  const d = staticContent.generals[id];
  return d ? localName(d.name) : `将${id}`;
}

function itemName(id: number): string {
  const d = staticContent.items[id];
  return d ? localName(d.name) : `宝${id}`;
}

/** 单条事件 → 一句中文（无可读内容时返回空串） */
export function narrateEvent(ev: GameEvent): string {
  switch (ev.type) {
    case 'turnStarted':
      return `${ev.year}年 ${ev.month}月`;
    case 'taskDone':
      return `${genName(ev.generalId)}在${cityName(ev.cityId)}：${ev.text}`;
    case 'economy':
      return `${cityName(ev.cityId)}${ev.kind === 'gold' ? '收金' : '收米'} ${ev.gold ?? ev.rice}`;
    case 'disaster': {
      const kind = ev.kind === 'flood' ? '水灾' : ev.kind === 'drought' ? '旱灾' : '民变';
      return `${cityName(ev.cityId)}发生${kind}：土地 -${ev.landLoss} 粮 -${ev.riceLoss}`;
    }
    case 'search': {
      if (ev.found === 'general') return `${cityName(ev.cityId)}：寻得${genName(ev.targetId ?? 0)}`;
      if (ev.found === 'gold') return `${cityName(ev.cityId)}：得金 ${ev.amount}`;
      if (ev.found === 'rice') return `${cityName(ev.cityId)}：得米 ${ev.amount}`;
      if (ev.found === 'treasure') return `${cityName(ev.cityId)}：得宝物`;
      if (ev.found === 'item') return `${cityName(ev.cityId)}：得${itemName(ev.itemId ?? 0)}`;
      return `${cityName(ev.cityId)}：一无所获`;
    }
    case 'recruit':
      return ev.success ? `${genName(ev.targetId)} 归顺` : `${genName(ev.targetId)} 婉拒`;
    case 'defect':
      return `${genName(ev.generalId)} 倒戈`;
    case 'march':
      return `${cityName(ev.fromCityId)} → ${cityName(ev.toCityId)} 出兵`;
    case 'battleStarted':
      return `${cityName(ev.cityId)} 攻防战开始`;
    case 'battleResolved':
      return `${cityName(ev.cityId)} 之战：${ev.attackerWon ? '攻方胜' : '守方胜'}（攻损 ${ev.attackerLosses} / 守损 ${ev.defenderLosses}）`;
    case 'duel': {
      const how = { kill: '斩', capture: '擒', yield: '降', flee: '走' }[ev.result];
      return `单挑：${genName(ev.winnerId)} ${how} ${genName(ev.loserId)}`;
    }
    case 'cityCaptured':
      return `${cityName(ev.cityId)} 易主`;
    case 'cityLost':
      return `${cityName(ev.cityId)} 失守`;
    case 'alliance':
      return '缔结同盟';
    case 'allianceEnded':
      return '同盟到期';
    case 'factionEliminated':
      return '一方势力覆灭';
    case 'appeared':
      return `${genName(ev.generalId)} 现身${cityName(ev.cityId)}`;
    case 'died':
      return `${genName(ev.generalId)} 病逝${ev.heirId !== undefined ? `，${genName(ev.heirId)}继位` : ''}`;
    case 'gameEnded':
      return ev.reason === 'unified' ? '天下统一' : '势力覆灭';
    case 'note':
      return ev.key;
    default:
      return '';
  }
}

/** 最近事件 → 底部消息窗用的短句（最多 3 行，去空） */
export function narratorLines(events: GameEvent[], max = 3): string[] {
  return events
    .slice(-max)
    .map(narrateEvent)
    .filter((l) => l.length > 0);
}

/**
 * 一次指令的完整结果行：事件逐条成行，最多 `max` 条，
 * 超出时最后一行提示「还有 N 条」。
 */
export function buildNarration(events: GameEvent[], max = 5): string[] {
  const lines = events.map(narrateEvent).filter((l) => l.length > 0);
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 1), `…另有 ${lines.length - (max - 1)} 条`];
}
