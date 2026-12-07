import { effect, signal } from '@preact/signals';
import { localName } from '@content/i18n';
import { staticContent } from '@client/store';
import type { GeneralId } from '@core/types';
import { getPortraitUrl } from '@render/portraits';
import { zh } from './format';
import { playSfx } from '@client/sfx';

export type SpotlightKind = 'found' | 'join' | 'capture' | 'duel-win';

interface SpotlightState {
  kind: SpotlightKind;
  generalId: GeneralId;
  /** 附带一句说明（城名 / 战果） */
  note: string;
  seq: number;
}

/** 人物特写状态：探索得贤才、招揽归顺、生擒敌将时弹出 */
export const spotlight = signal<SpotlightState | null>(null);

/** 可由 store / 事件驱动调用；2.2 秒后自动收起 [推定] 原版的特写演出时长 */
export function showSpotlight(kind: SpotlightKind, generalId: GeneralId, note: string): void {
  const seq = (spotlight.value?.seq ?? 0) + 1;
  spotlight.value = { kind, generalId, note, seq };
  playSfx('spotlight');
  if (typeof window === 'undefined') return;
  const captured = seq;
  setTimeout(() => {
    if (spotlight.value?.seq === captured) spotlight.value = null;
  }, 2200);
}

const KIND_LABEL: Record<SpotlightKind, [string, string]> = {
  found: ['得贤才', 'Talent found'],
  join: ['归顺', 'Joined'],
  capture: ['生擒', 'Captured'],
  'duel-win': ['胜', 'Victory'],
};

export function Spotlight() {
  const st = spotlight.value;
  if (!st) return null;
  const def = staticContent.generals[st.generalId];
  if (!def) return null;
  const isZh = zh();
  return (
    <div
      class={`spotlight spot-${st.kind}`}
      data-testid="spotlight"
      onClick={() => (spotlight.value = null)}
    >
      <img src={getPortraitUrl(def.key)} alt="" />
      <div class="spot-text">
        <div class="spot-kind">{isZh ? KIND_LABEL[st.kind][0] : KIND_LABEL[st.kind][1]}</div>
        <div class="spot-name">{localName(def.name)}</div>
        <div class="spot-note">{st.note}</div>
      </div>
    </div>
  );
}

/** 把「发现武将」的事件接到特写上（只绑一次） */
let bound = false;
export function bindSpotlight(events: () => import('@core/events').GameEvent[]): void {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  effect(() => {
    for (const ev of events()) {
      if (ev.type === 'search' && ev.found === 'general' && ev.targetId !== undefined) {
        showSpotlight('found', ev.targetId, '在野之才');
      } else if (ev.type === 'recruit' && ev.success) {
        showSpotlight('join', ev.targetId, '愿效犬马之劳');
      } else if (ev.type === 'duel' && ev.result === 'capture') {
        showSpotlight('capture', ev.loserId, '束手就擒');
      }
    }
  });
}
