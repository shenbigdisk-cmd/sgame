import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CombatDecalPool, ShellCasingPool } from './combatFX';
import { BiomeWeatherVolume } from './saltlineVisuals';

describe('Saltline combat FX pools & biome weather', () => {
  it('stamps oriented combat decals onto both ground and vertical wall normals', () => {
    const scene = new THREE.Scene();
    const decals = new CombatDecalPool(scene, 16);
    expect(decals.mesh.visible).toBe(false);

    decals.stamp(new THREE.Vector3(10, 0, 5), new THREE.Vector3(0, 1, 0), 'blast', 2.4);
    expect(decals.mesh.visible).toBe(true);

    // Stamp onto a vertical wall facing -Z
    decals.stamp(new THREE.Vector3(4, 3, -8), new THREE.Vector3(0, 0, -1), 'metal', 0.5);
    const pos = decals.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    // Slot 1 starts at vertex 4; all 4 corners should lie close to z = -8.04
    for (let v = 4; v < 8; v++) {
      expect(pos.getZ(v)).toBeCloseTo(-8.04, 2);
    }

    decals.clear();
    expect(decals.mesh.visible).toBe(false);
    decals.dispose(scene);
  });

  it('simulates 3D brass casing gravity, bounces off terrain, and triggers bounce clink', () => {
    const scene = new THREE.Scene();
    const shells = new ShellCasingPool(scene, 8);
    const onBounce = vi.fn();

    shells.eject(new THREE.Vector3(0, 2.0, 0), new THREE.Vector3(3, 1.5, 0), 1.0);
    expect(shells.mesh.visible).toBe(true);

    for (let i = 0; i < 40; i++) {
      shells.update(0.05, () => 0, onBounce);
    }
    expect(onBounce).toHaveBeenCalledTimes(1);

    // After lifetime expires (> 5.5s), pool deactivates cleanly
    for (let i = 0; i < 100; i++) {
      shells.update(0.05, () => 0, onBounce);
    }
    expect(shells.mesh.visible).toBe(false);
    shells.dispose(scene);
  });

  it('creates and updates BiomeWeatherVolume across rain, snow, and ash modes', () => {
    const scene = new THREE.Scene();
    const sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
    const sunCol = new THREE.Color(0xffdfa8);
    const ambCol = new THREE.Color(0x8899aa);

    for (const mode of ['rain', 'snow', 'ash'] as const) {
      const weather = new BiomeWeatherVolume(scene, mode, 64, sunDir, sunCol, ambCol);
      expect(weather.mode).toBe(mode);
      weather.update(1.25, new THREE.Vector3(12, 3, -9));
      weather.destroy(scene);
    }
  });
});
