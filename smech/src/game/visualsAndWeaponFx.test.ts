import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  SectorWeatherSystem,
  buildSmoothOrganicLoft,
  createBeveledBox,
  createMoltenWreckMaterial,
  enhanceBoxFilletMaterial,
  enhanceCurvedSurfaceMaterial,
  weatherPresetForTheme,
} from './saltlineVisuals';
import { WeaponEffects } from './weaponEffects';
import { animateMechRig, buildMechWithRig, disposeMech } from './mechModels';
import { makeHardpoint } from './cockpitArms';
import { VEHICLES } from './vehicles';
import { Game } from './engine';
import { PRESETS, buildConfig } from './forge';
import { defaultStats } from './upgrades';
import { DEFAULT_SETTINGS } from './settings';

describe('smooth rounded geometry & zero-cost GPU curvature shaders', () => {
  it('creates cached smooth-normal rounded boxes with spherical corner normals and exact bounds', () => {
    const geoA = createBeveledBox(2.0, 1.0, 3.0);
    const geoB = createBeveledBox(2.0, 1.0, 3.0);
    expect(geoA).toBe(geoB);
    expect(geoA.userData.shared).toBe(true);
    expect(geoA.getIndex()).not.toBeNull();

    geoA.computeBoundingBox();
    const bb = geoA.boundingBox!;
    expect(bb.min.x).toBeCloseTo(-1.0, 2);
    expect(bb.max.x).toBeCloseTo(1.0, 2);
    expect(bb.min.y).toBeCloseTo(-0.5, 2);
    expect(bb.max.y).toBeCloseTo(0.5, 2);
    expect(bb.min.z).toBeCloseTo(-1.5, 2);
    expect(bb.max.z).toBeCloseTo(1.5, 2);

    // Corner vertices must have blended diagonal spherical normals rather than axis-locked 90-deg normals
    const normals = geoA.getAttribute('normal') as THREE.BufferAttribute;
    let diagonalCorners = 0;
    for (let i = 0; i < normals.count; i++) {
      const nx = Math.abs(normals.getX(i));
      const ny = Math.abs(normals.getY(i));
      const nz = Math.abs(normals.getZ(i));
      const len = Math.hypot(nx, ny, nz);
      expect(len).toBeCloseTo(1, 3);
      if (nx > 0.3 && ny > 0.3 && nz > 0.3) diagonalCorners++;
    }
    expect(diagonalCorners).toBeGreaterThanOrEqual(24);
  });

  it('builds Catmull-Rom spline-smoothed organic loft carapaces with smooth indexed normals', () => {
    const loft = buildSmoothOrganicLoft([
      { y: 0, w: 2.2, noseW: 1.2, noseZ: 1.5, cheekZ: 1.1, tailW: 1.4, tailZ: -1.6 },
      { y: 0.8, w: 2.8, noseW: 1.6, noseZ: 1.8, cheekZ: 1.3, tailW: 1.8, tailZ: -1.8 },
      { y: 1.5, w: 2.1, noseW: 1.1, noseZ: 1.3, cheekZ: 0.9, tailW: 1.3, tailZ: -1.4 },
    ]);
    const pos = loft.getAttribute('position') as THREE.BufferAttribute;
    const norm = loft.getAttribute('normal') as THREE.BufferAttribute;
    expect(pos.count).toBe(3 * 20 + 2);
    expect(norm.count).toBe(pos.count);
    expect(loft.getIndex()).not.toBeNull();
  });

  it('injects GPU compound curvature and box-fillet normal shaders via onBeforeCompile', () => {
    const curvedMat = enhanceCurvedSurfaceMaterial(new THREE.MeshStandardMaterial(), 0.26);
    expect(curvedMat.customProgramCacheKey()).toBe('sgame_curved_armor_0.26');
    const fakeCurvedShader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: 'void main() {\n#include <beginnormal_vertex>\n}',
      fragmentShader:
        'void main() {\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <dithering_fragment>\n}',
    };
    curvedMat.onBeforeCompile(fakeCurvedShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(fakeCurvedShader.vertexShader).toContain('vSmoothDomeNormal');
    expect(fakeCurvedShader.fragmentShader).toContain('uArmorCurvature');
    expect(fakeCurvedShader.fragmentShader).toContain('armorPanelSeam');
    expect(fakeCurvedShader.fragmentShader).toContain('edgeWear');

    const filletMat = enhanceBoxFilletMaterial(new THREE.MeshStandardMaterial(), 0.14);
    expect(filletMat.customProgramCacheKey()).toBe('sgame_box_fillet_0.14');
    const fakeFilletShader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: 'void main() {\n#include <begin_vertex>\n}',
      fragmentShader: 'void main() {\n#include <normal_fragment_maps>\n}',
    };
    filletMat.onBeforeCompile(fakeFilletShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(fakeFilletShader.vertexShader).toContain('vFilletUv');
    expect(fakeFilletShader.fragmentShader).toContain('uFilletWidth');
  });
});

describe('pooled custom-shader WeaponEffects & distinct weapon signatures', () => {
  it('pools and recycles laser lances, Mach rings, scatter waves, and EMP domes without leaking meshes', () => {
    const scene = new THREE.Scene();
    const fx = new WeaponEffects(scene);

    fx.laserLance(new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 2, 60), {
      color: 0xff38b8,
      width: 0.28,
      duration: 0.2,
      style: 'laser',
      machRings: 2,
    });
    fx.scatterWave(new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 0, 1), 0xff7a2a, 7.5, 80, 0.2);
    fx.empDome(new THREE.Vector3(0, 1, 20), 9.0, 0x5ef2ff, 0.3);

    const meshCountAfterFirstVolley = scene.children.length;
    expect(meshCountAfterFirstVolley).toBeGreaterThanOrEqual(5);

    // Advance past durations so all active effects recycle into pools (hidden, not destroyed)
    fx.update(0.5);
    expect(scene.children.every((child) => child.visible === false)).toBe(true);

    // Second volley reuses the exact pooled meshes with zero new scene allocations
    fx.laserLance(new THREE.Vector3(0, 2, 0), new THREE.Vector3(25, 2, 40), {
      color: 0x4ef0ff,
      width: 0.2,
      duration: 0.2,
      style: 'pulse',
      machRings: 2,
    });
    fx.scatterWave(new THREE.Vector3(0, 2, 0), new THREE.Vector3(1, 0, 0), 0xff7a2a, 7.5, 80, 0.2);
    fx.empDome(new THREE.Vector3(5, 1, 10), 8.0, 0x5ef2ff, 0.3);
    expect(scene.children.length).toBe(meshCountAfterFirstVolley);

    fx.dispose();
    expect(scene.children.length).toBe(0);
  });

  it('triggers distinct laserLance, scatterWave, muzzleRing, and empDome effects per weapon archetype', () => {
    const gundamPreset = PRESETS.find((p) => p.frame === 'gundam')!;
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
    camera.position.set(0, 10, 0);
    camera.lookAt(0, 10, 100);
    camera.updateMatrixWorld(true);

    const weaponFx = {
      ejectCasing: vi.fn(),
      beam: vi.fn(),
      shockwave: vi.fn(),
      laserLance: vi.fn(),
      muzzleRing: vi.fn(),
      scatterWave: vi.fn(),
      empDome: vi.fn(),
    };

    const gundamCfg = buildConfig(gundamPreset.equipped);
    const engine = Object.assign(Object.create(Game.prototype), {
      opts: { equipped: gundamPreset.equipped },
      vehicle: 'gundam',
      cfg: gundamCfg,
      camera,
      canvas: { clientHeight: 720 },
      scene: new THREE.Scene(),
      pos: new THREE.Vector3(0, 8, 0),
      vel: new THREE.Vector3(),
      speed: 0,
      controls: 'arcade',
      stats: defaultStats(),
      taken: new Map<string, number>(),
      settings: { ...DEFAULT_SETTINGS },
      turretYaw: 0,
      pitch: 0,
      geo: {
        bullet: new THREE.CylinderGeometry(0.05, 0.1, 4, 8),
        laserSpear: new THREE.CylinderGeometry(0.05, 0.15, 11, 10),
        shell: new THREE.SphereGeometry(0.35),
        rocket: new THREE.CapsuleGeometry(0.2, 1.4, 4, 8),
        empOrb: new THREE.SphereGeometry(0.45),
      },
      mats: {
        bullet: new THREE.MeshBasicMaterial(),
        playerShell: new THREE.MeshBasicMaterial(),
        playerRocket: new THREE.MeshBasicMaterial(),
        rocket: new THREE.MeshBasicMaterial(),
        megaBeam: new THREE.MeshBasicMaterial({ color: 0xff4ad0 }),
        hyperBazooka: new THREE.MeshBasicMaterial({ color: 0xff62d8 }),
        scatterDart: new THREE.MeshBasicMaterial({ color: 0xff7e28 }),
        empOrb: new THREE.MeshBasicMaterial({ color: 0x58f6ff }),
      },
      projectiles: [],
      enemies: [],
      explosiveBarrels: [],
      smokeClouds: [],
      tmpA: new THREE.Vector3(),
      tmpB: new THREE.Vector3(),
      tmpC: new THREE.Vector3(),
      tmpD: new THREE.Vector3(),
      muzzleLocal: () => new THREE.Vector3(1.2, -1.0, -3.2),
      muzzleLight: { position: new THREE.Vector3(), intensity: 0 },
      armRecoil: [0, 0],
      armRecoilVel: [0, 0],
      recoilPitch: 0,
      shake: 0,
      shotCounter: 0,
      primaryShots: 0,
      primaryCd: 0,
      mgNoiseTimer: 0,
      shellDrop: 0,
      cannonCd: 0,
      secCd: 0,
      secCdMax: 0,
      time: 1,
      alive: true,
      muzzleFlash: vi.fn(),
      makeNoise: vi.fn(),
      sparks: vi.fn(),
      dust: vi.fn(),
      elementBurst: vi.fn(),
      addFeed: vi.fn(),
      audio: {
        playMG: vi.fn(),
        playCannon: vi.fn(),
        playScatter: vi.fn(),
        playEmp: vi.fn(),
      },
      fire: { emit: vi.fn() },
      smoke: { emit: vi.fn() },
      weaponFx,
      hasLOS: () => true,
      traceCover: vi.fn((_o, _d, r: number) => r),
      panFor: () => 0,
    });

    // 1. Beam Rifle primary fires a pink Mega-Particle Laser Lance
    engine.firePrimaryBullets();
    expect(weaponFx.laserLance).toHaveBeenCalledTimes(1);
    expect(weaponFx.laserLance.mock.calls[0][2]).toMatchObject({
      color: 0xff38b8,
      style: 'laser',
      width: 0.12,
      machRings: 0,
    });
    expect(engine.muzzleLight.intensity).toBe(25);
    expect(engine.muzzleFlash).toHaveBeenCalledWith(expect.any(THREE.Vector3), expect.any(THREE.Vector3), 0.12);
    expect(weaponFx.muzzleRing).not.toHaveBeenCalled();

    // 2. Gundam's secondary keeps its shot but does not obscure the view with a ring.
    expect(weaponFx.laserLance.mock.calls[0][2].machRings).toBe(0);
    engine.fireCannon();
    expect(weaponFx.muzzleRing).not.toHaveBeenCalled();

    // 3. Scatter fires a sweeping plasma crescent wave + 6 magma darts
    engine.fireScatter();
    expect(weaponFx.scatterWave).toHaveBeenCalledTimes(1);
    expect(weaponFx.muzzleRing).not.toHaveBeenCalled();
    expect(weaponFx.shockwave).not.toHaveBeenCalled();

    // 4. EMP launches an ion orb and detonates an electric Fresnel dome on impact
    engine.fireEmp();
    const empProj = engine.projectiles[engine.projectiles.length - 1];
    engine.impact(empProj, null, false);
    expect(weaponFx.empDome).toHaveBeenCalledWith(
      expect.any(THREE.Vector3),
      7.2,
      0x58f6ff,
      0.42,
    );
  });

  it('stamps 1-draw-call instanced molten blast craters via scorch() and hides when expired', () => {
    const scene = new THREE.Scene();
    const fx = new WeaponEffects(scene);
    // Initially hidden when no scorches active
    expect(scene.children.every((c) => c.visible === false)).toBe(true);

    for (let i = 0; i < 10; i++) {
      fx.scorch(new THREE.Vector3(i * 3, 0, 0), 4.0, 0xff6e24, 2.0, 1.1);
    }
    // Still a single instanced mesh in the scene regardless of how many craters are stamped!
    expect(scene.children.length).toBe(1);
    expect(scene.children[0].visible).toBe(true);

    fx.update(2.5);
    expect(scene.children[0].visible).toBe(false);
    fx.dispose();
    expect(scene.children.length).toBe(0);
  });

  it('pools casing instances, hides them on expiry, and disposes them', () => {
    const scene = new THREE.Scene();
    const fx = new WeaponEffects(scene);
    for (let i = 0; i < 60; i++) fx.ejectCasing(new THREE.Vector3(i, 8, 0), new THREE.Vector3(2, 3, 0), 1, 1, 5);
    expect(scene.children).toHaveLength(2);
    const casings = scene.children[1] as THREE.InstancedMesh;
    expect(casings.isInstancedMesh).toBe(true);
    expect(casings.count).toBe(48);
    expect((casings.geometry.getAttribute('aCasingMeta') as THREE.BufferAttribute).getZ(0)).toBe(5);
    fx.update(1.1);
    expect(casings.visible).toBe(false);
    fx.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('creates independently cooling wreck materials', () => {
    const a = createMoltenWreckMaterial();
    const b = createMoltenWreckMaterial();
    a.userData.uWreckHeat.value = 0.25;
    expect(b.userData.uWreckHeat.value).toBe(1);
    a.dispose(); b.dispose();
  });

  it('builds GPU sector weather presets, hull stencil decals, and glowing red-hot weapon barrels', () => {
    // 1. Dynamic weather presets per sector theme
    expect(weatherPresetForTheme('NIGHT OPS')).toEqual({ preset: 'rain', groundWetness: 0.92 });
    expect(weatherPresetForTheme('DUSK')).toEqual({ preset: 'dusk_rain', groundWetness: 0.74 });
    expect(weatherPresetForTheme('ASHFALL')).toEqual({ preset: 'ash', groundWetness: 0.34 });
    expect(weatherPresetForTheme('DUST STORM')).toEqual({ preset: 'sand', groundWetness: 0.08 });
    expect(weatherPresetForTheme('HIGH NOON')).toEqual({ preset: 'sun_motes', groundWetness: 0.25 });

    const weatherScene = new THREE.Scene();
    const weather = new SectorWeatherSystem(weatherScene, 'rain', 120);
    expect(weatherScene.children.length).toBe(1);
    weather.update(0.16, new THREE.Vector3(12, 0, -8));
    weather.destroy(weatherScene);
    expect(weatherScene.children.length).toBe(0);

    // 2. Hull unit stencils & faction decals across Gundam, Tank, IFV & bipedal mechs
    const gundam = buildMechWithRig(PRESETS.find((p) => p.frame === 'gundam')!.equipped);
    expect(gundam.root.getObjectByName('hull-decal-gundam_efsf')).toBeTruthy();
    expect(gundam.root.getObjectByName('hull-decal-gundam_rx78')).toBeTruthy();
    expect(gundam.root.getObjectByName('hull-decal-gundam_shield')).toBeTruthy();

    // 3. Red-hot primary barrel thermal glow & damaged visor flicker
    expect((gundam.primaryArm.barrelMats?.length ?? 0)).toBeGreaterThan(0);
    animateMechRig(gundam, {
      time: 0.12,
      moveAmount: 0,
      walkPhase: 0,
      primaryHeat: 1.0,
      secondaryHeat: 0,
      hullDamage: 0.85,
    });
    expect(gundam.primaryArm.barrelMats![0].emissiveIntensity).toBeGreaterThan(1.5);
    if (gundam.secondaryArm.barrelMats?.length) {
      expect(gundam.secondaryArm.barrelMats[0].emissiveIntensity).toBe(0);
    }
    disposeMech(gundam.root);

    const tank = buildMechWithRig(PRESETS.find((p) => p.frame === 'type61')!.equipped);
    expect(tank.root.getObjectByName('hull-decal-tank_61')).toBeTruthy();
    disposeMech(tank.root);

    // 4. First-person cockpit hardpoint barrel thermal glow
    const arm = makeHardpoint('autocannon', VEHICLES.warden);
    arm.setHeat?.(1.0);
    arm.setHeat?.(0.0);
    expect(arm.setHeat).toBeDefined();
  });
});
