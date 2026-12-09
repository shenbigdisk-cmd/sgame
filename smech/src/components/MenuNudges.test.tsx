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

describe('post-training menu nudges', () => {
  it('points a new pilot at the campaign and the forge once training is done', async () => {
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
          onOpenCampaign={vi.fn()}
        />,
      ),
    );
    const nudges = [...container.querySelectorAll('.op-nudge')].map((n) => n.querySelector('b')?.textContent);
    expect(nudges).toEqual(['THE CAMPAIGN', 'THE FORGE']);
    await act(async () => root.unmount());
  });

  it('stays quiet while the guided sortie is still pending', async () => {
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
          onOpenCampaign={vi.fn()}
          onboardPending
        />,
      ),
    );
    expect(container.querySelector('.op-nudge')).toBeNull();
    await act(async () => root.unmount());
  });

  it('retires a hint once the player has used that feature', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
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
          onOpenCampaign={vi.fn()}
          nudgeCampaign
          nudgeForge
        />,
      ),
    );
    expect([...container.querySelectorAll('.op-nudge')]).toEqual([]);
  });

  it('keeps the hint for the feature the player has not touched yet', async () => {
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
          onOpenCampaign={vi.fn()}
          nudgeCampaign
        />,
      ),
    );
    const nudges = [...container.querySelectorAll('.op-nudge')].map((n) => n.querySelector('b')?.textContent);
    expect(nudges).toEqual(['THE FORGE']);
    await act(async () => root.unmount());
  });
});
