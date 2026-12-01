import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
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
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, quality: 'medium' });
    expect(setRenderQuality).toHaveBeenLastCalledWith(1);
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, quality: 'high' });
    expect(setRenderQuality).toHaveBeenLastCalledWith(2);
  });
  it('enables and removes live sector weather and clears lightning', () => {
    const sky = { update: vi.fn() };
    const harness = {
      settings: { ...DEFAULT_SETTINGS }, scene: new THREE.Scene(), layout: { theme: { name: 'NIGHT' } },
      camera: { fov: 70, updateProjectionMatrix: vi.fn() },
      audio: { setVolume: vi.fn(), setMusicVolume: vi.fn() }, saltlineSky: sky,
      hemiLight: { intensity: 3 }, baseHemiIntensity: 1,
      ambientLight: { intensity: 3 }, baseAmbientIntensity: 0.5,
      sun: { intensity: 3 }, baseSunIntensity: 2, agxPass: { uniforms: { uFlash: { value: 1 } } },
      weather: undefined as { destroy: (scene: THREE.Scene) => void } | undefined,
    };
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, weather: true });
    expect(harness.weather).toBeDefined();
    expect(harness.scene.children.length).toBeGreaterThan(0);
    Game.prototype.applySettings.call(harness as unknown as Game, { ...DEFAULT_SETTINGS, weather: false });
    expect(harness.weather).toBeUndefined();
    expect(harness.scene.children).toHaveLength(0);
    expect(sky.update).toHaveBeenCalledWith(0, false);
    expect(harness.hemiLight.intensity).toBe(1);
    expect(harness.agxPass.uniforms.uFlash.value).toBe(0);
  });
});
