import { describe, expect, it, vi } from 'vitest';
import { Game } from './engine';
import { DEFAULT_SETTINGS } from './settings';

describe('render quality budget', () => {
  it('synchronizes resolution and disables shadows at the lowest tier', () => {
    const harness = {
      quality: 2,
      softwareRenderer: false,
      settings: { ...DEFAULT_SETTINGS },
      renderer: { setPixelRatio: vi.fn(), shadowMap: { enabled: true } },
      onResize: vi.fn(),
    };
    const setQuality = (Game.prototype as unknown as { setRenderQuality: (tier: number) => void }).setRenderQuality;
    setQuality.call(harness, 1);
    expect(harness.renderer.setPixelRatio).toHaveBeenLastCalledWith(1);
    expect(harness.renderer.shadowMap.enabled).toBe(true);
    setQuality.call(harness, 0);
    expect(harness.renderer.shadowMap.enabled).toBe(false);
    expect(harness.onResize).toHaveBeenCalledTimes(2);
    harness.softwareRenderer = true;
    setQuality.call(harness, 0);
    expect(harness.renderer.setPixelRatio).toHaveBeenLastCalledWith(0.65);
  });

  it('only resets adaptive quality when the quality setting actually changes', () => {
    const setRenderQuality = vi.fn();
    const harness = {
      settings: { ...DEFAULT_SETTINGS }, softwareRenderer: false, quality: 1,
      camera: { fov: 70, updateProjectionMatrix: vi.fn() },
      audio: { setVolume: vi.fn(), setMusicVolume: vi.fn() },
      setRenderQuality, perfSamples: 5, perfSlow: 2, fovCurrent: 70,
    };
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, volume: 0.3 });
    expect(setRenderQuality).not.toHaveBeenCalled();
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, quality: 'low' });
    expect(setRenderQuality).toHaveBeenCalledWith(0);
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, quality: 'high' });
    expect(setRenderQuality).toHaveBeenLastCalledWith(2);
  });
});
