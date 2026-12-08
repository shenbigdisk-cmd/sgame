import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import UpgradeScreen from './UpgradeScreen';
import { makeHud } from './hudFixture';

beforeAll(() => {
  // @ts-expect-error React act environment flag
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

describe('draft screen payout', () => {
  it('shows what the stage just paid, not only the running total', async () => {
    const hud = makeHud({
      wave: 4,
      score: 12_345,
      offer: [
        { id: 'u1', name: 'TWIN FEED', desc: 'Faster reload.', tag: 'WEAPON', rarity: 'common', icon: 'reload' },
        { id: 'u2', name: 'PLATING', desc: 'More hull.', tag: 'ARMOR', rarity: 'rare', icon: 'armor' },
      ] as never,
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () =>
      root.render(<UpgradeScreen hud={hud} accent="#8fdbe1" onPick={vi.fn()} />),
    );
    const payout = container.querySelector('.victory-payout');
    // 4 * 250 — the same clear bonus the engine banks
    expect(payout?.textContent).toBe('+1,000 THIS STAGE');
    expect(container.querySelector('.victory-score')?.textContent).toContain('12,345');
    await act(async () => root.unmount());
  });
});
