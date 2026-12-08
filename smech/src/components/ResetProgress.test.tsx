import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import Menu from './Menu';
import { DEFAULT_GARAGE } from '../game/garage';
import { DEFAULT_SETTINGS } from '../game/settings';

beforeAll(() => {
  // @ts-expect-error React act environment flag
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

describe('reset all progress', () => {
  it('needs a confirmation and can be backed out of', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onResetProgress = vi.fn();
    await act(async () =>
      root.render(
        <Menu
          garage={DEFAULT_GARAGE}
          onGarage={vi.fn()}
          onStart={vi.fn()}
          settings={DEFAULT_SETTINGS}
          onSettings={vi.fn()}
          records={[]}
          onResetProgress={onResetProgress}
        />,
      ),
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.op-bar [aria-label="Settings"]')!.click(),
    );

    const trigger = container.querySelector<HTMLButtonElement>('.settings-wipe-btn');
    expect(trigger?.textContent).toBe('RESET ALL PROGRESS');

    // The first click must never destroy anything — it only asks.
    await act(async () => trigger!.click());
    expect(onResetProgress).not.toHaveBeenCalled();
    expect(container.querySelector('.op-confirm')?.textContent).toContain('RESET ALL PROGRESS?');

    await act(async () =>
      container.querySelector<HTMLButtonElement>('.op-confirm-cancel')!.click(),
    );
    expect(onResetProgress).not.toHaveBeenCalled();
    expect(container.querySelector('.op-confirm')).toBeNull();

    // Choose it again and go through with it.
    await act(async () => container.querySelector<HTMLButtonElement>('.settings-wipe-btn')!.click());
    await act(async () => container.querySelector<HTMLButtonElement>('.op-confirm-go')!.click());
    expect(onResetProgress).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.op-confirm')).toBeNull();

    await act(async () => root.unmount());
    container.remove();
  });

  // The pause overlay has no reset: wiping the save mid-sortie would be a
  // trap, so the control only exists where the handler is supplied.
  it('hides the control where no reset handler is supplied', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () =>
      root.render(
        <Menu
          garage={DEFAULT_GARAGE}
          onGarage={vi.fn()}
          onStart={vi.fn()}
          settings={DEFAULT_SETTINGS}
          onSettings={vi.fn()}
          records={[]}
        />,
      ),
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.op-bar [aria-label="Settings"]')!.click(),
    );
    expect(container.querySelector('.settings-wipe-btn')).toBeNull();
    await act(async () => root.unmount());
  });
});
