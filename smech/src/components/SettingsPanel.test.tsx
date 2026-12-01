import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import SettingsPanel from './SettingsPanel';
import { DEFAULT_SETTINGS } from '../game/settings';

describe('settings controls', () => {
  it('exposes weather off and all quality modes and reports changes', async () => {
    // @ts-expect-error React act environment flag
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    const root = createRoot(container);
    const onChange = vi.fn();
    await act(async () => root.render(<SettingsPanel settings={DEFAULT_SETTINGS} onChange={onChange} />));
    const toggle = container.querySelector<HTMLButtonElement>('[aria-label="Weather effects"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await act(async () => toggle.click());
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_SETTINGS, weather: true });
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Render quality"] button')];
    expect(buttons.map((button) => button.textContent)).toEqual(['AUTO', 'LOW', 'MEDIUM', 'HIGH']);
    await act(async () => buttons[2].click());
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_SETTINGS, quality: 'medium' });
    await act(async () => root.unmount());
  });
});
