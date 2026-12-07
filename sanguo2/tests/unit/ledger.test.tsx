// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { render } from 'preact';
import { buildLedger, ledgerIsQuiet, type Ledger } from '@client/ledger';
import { game, monthlyLedger, startNewGame } from '@client/store';
import { LedgerView } from '@ui/LedgerView';
import type { FactionId } from '@core/types';
import type { GameEvent } from '@core/events';

/** 造一份纯数据，避免依赖月度结算的随机性 */
function quiet(over: Partial<Ledger> = {}): Ledger {
  return {
    year: 200,
    month: 3,
    goldIn: 0,
    riceIn: 0,
    riceOut: 0,
    troopDelta: 0,
    cityDelta: 0,
    worldTroopDelta: 0,
    highlights: [],
    ...over,
  };
}

describe('月末结算单', () => {
  it('收金 / 收米 / 耗粮 / 兵力与城池变化都能算出来', () => {
    startNewGame(0 as FactionId, 9101);
    const before = structuredClone(game.value);
    const after = structuredClone(game.value);
    const pid = after.factions.find((f) => f.isPlayer)!.id;

    const events: GameEvent[] = [
      { type: 'economy', cityId: 0 as never, gold: 300, kind: 'gold' },
      { type: 'economy', cityId: 1 as never, gold: 200, kind: 'gold' },
      { type: 'economy', cityId: 0 as never, rice: 400, kind: 'rice' },
    ];
    after.cities[0]!.rice += 250; // 收 400 米只涨 250 → 耗粮 150
    after.generals.find((g) => g.factionId === pid)!.troops += 500;
    after.cities.find((c) => c.ownerId === pid)!.ownerId = undefined;

    const l = buildLedger(before, after, events);
    expect(l.goldIn).toBe(500);
    expect(l.riceIn).toBe(400);
    expect(l.riceOut).toBe(150);
    expect(l.troopDelta).toBe(500);
    expect(l.cityDelta).toBe(-1);
    expect(l.year).toBe(after.date.year);
    expect(l.month).toBe(after.date.month);
    expect(ledgerIsQuiet(l)).toBe(false);
  });

  it('无事发生的月份判定为安静', () => {
    expect(ledgerIsQuiet(quiet())).toBe(true);
    expect(ledgerIsQuiet(quiet({ highlights: ['某城陷落'] }))).toBe(false);
    expect(ledgerIsQuiet(quiet({ troopDelta: -30 }))).toBe(false);
  });

  it('结算单渲染：收支配色、摘要、确认按钮可关闭', () => {
    startNewGame(0 as FactionId, 9102);
    monthlyLedger.value = quiet({
      goldIn: 320,
      riceIn: 480,
      riceOut: 90,
      troopDelta: -120,
      cityDelta: 1,
      worldTroopDelta: -400,
      highlights: ['张飞 击伤 守军 300 兵'],
    });
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    render(<LedgerView />, host);

    const card = host.querySelector('[data-testid="ledger"]')!;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('月末结算');
    expect(card.textContent).toContain('+320');
    expect(card.textContent).toContain('-90');
    expect(card.textContent).toContain('+1');
    // 我方折兵用红字
    const bad = [...card.querySelectorAll('.ledger-row.bad .ledger-v')].map((n) => n.textContent);
    expect(bad).toContain('-120');
    // 摘要
    expect(card.querySelector('.ledger-notes')!.textContent).toContain('击伤');
    // 确认关闭
    (host.querySelector('[data-testid="ledger-ok"]') as HTMLElement).click();
    expect(monthlyLedger.value).toBeNull();
    render(<LedgerView />, host);
    expect(host.querySelector('[data-testid="ledger"]')).toBeNull();
  });
});
