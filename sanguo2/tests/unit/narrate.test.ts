import { describe, expect, it } from 'vitest';
import { buildNarration, narrateEvent, narratorLines } from '@ui/narrate';
import type { GameEvent } from '@core/events';

const C = 0 as never;
const G = 0 as never;

const task = (text: string): GameEvent => ({ type: 'taskDone', cityId: C, generalId: G, kind: 'x', text });

describe('逐行报结果', () => {
  it('常见事件都能翻成一句话', () => {
    expect(narrateEvent({ type: 'turnStarted', year: 190, month: 3, turnSerial: 1 })).toContain('190');
    expect(narrateEvent(task('开发土地 +5'))).toContain('开发土地 +5');
    expect(narrateEvent({ type: 'economy', cityId: C, kind: 'gold', gold: 120 })).toContain('120');
    expect(
      narrateEvent({ type: 'search', cityId: C, generalId: G, found: 'item', itemId: 32 }),
    ).toContain('得');
    expect(
      narrateEvent({ type: 'disaster', cityId: C, kind: 'flood', landLoss: 3, riceLoss: 40, troopLoss: 0 }),
    ).toContain('水灾');
    expect(narrateEvent({ type: 'allianceEnded', a: 0 as never, b: 1 as never })).toBe('同盟到期');
  });

  it('消息窗只留最后 3 行且有内容的行', () => {
    const events: GameEvent[] = [
      task('一'),
      { type: 'note', key: '' },
      task('二'),
      task('三'),
      task('四'),
    ];
    const lines = narratorLines(events);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.at(-1)).toContain('四');
  });

  it('超过上限时末行提示剩余条数', () => {
    const events = Array.from({ length: 9 }, (_, i) => task(`第${i}条`));
    const lines = buildNarration(events, 5);
    expect(lines).toHaveLength(5);
    expect(lines[4]).toContain('另有 5 条');
    expect(buildNarration(events.slice(0, 2), 5)).toHaveLength(2);
    expect(buildNarration([])).toEqual([]);
  });
});
