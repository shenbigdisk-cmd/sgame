/**
 * The first-run coaching card in the cockpit.
 *
 * The card is the only place the game explains its own controls, so it is
 * worth pinning that it renders the tip it is given, disappears when there is
 * none, and never blocks play (it must stay click-through).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import HUD from './HUD';
import { DEFAULT_SETTINGS } from '../game/settings';
import { TIPS } from '../game/onboarding';
import type { HudState } from '../game/types';
import { makeHud } from './hudFixture';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let container: HTMLDivElement;
let root: Root;

const render = (tip: (typeof TIPS)[keyof typeof TIPS] | null) => {
  const hud: HudState = makeHud();
  act(() => {
    root.render(<HUD hud={hud} vehicle="warden" settings={{ ...DEFAULT_SETTINGS, perfReadout: 'off' }} tip={tip} />);
  });
};

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('cockpit coaching card', () => {
  it('renders the headline, body and key hint', () => {
    render(TIPS.move);
    const card = container.querySelector('.cp-tip');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain('MOVE');
    expect(card?.textContent).toContain('WASD');
    expect(card?.textContent).toContain('WASD drives');
  });

  it('says nothing when there is no tip', () => {
    render(null);
    expect(container.querySelector('.cp-tip')).toBeNull();
  });

  it('is an aside that cannot swallow a click on the cockpit', () => {
    render(TIPS.ordnance);
    const card = container.querySelector('.cp-tip') as HTMLElement;
    // the CSS keeps the overlay click-through; the card must not opt back in
    expect(card.tagName).toBe('ASIDE');
    expect(card.getAttribute('role')).toBe('note');
    expect(card.className).not.toContain('is-interactive');
  });
});
