import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_MISSIONS } from './campaign';
import { CampaignWorldManager } from './campaignWorld';

describe('CampaignWorldManager', () => {
  const dummyAudio = { playExplosion: vi.fn(), playPickup: vi.fn() } as unknown as import('./audio').AudioManager;

  it('spawns 3D installations and extraction pad in scene', () => {
    const scene = new THREE.Scene();
    const mission = CAMPAIGN_MISSIONS[3]; // Ghost Signal — flak + generator
    const manager = new CampaignWorldManager(scene, mission, dummyAudio);

    expect(scene.children.length).toBeGreaterThan(0);

    const waypoints = manager.getWaypoints(0, 0, 0, 2, false);
    expect(waypoints.length).toBeGreaterThan(0);

    // Flak Batteries are Stage 2 waypoints
    const flakWp = waypoints.find((w) => w.title.includes('FLAK BATTERY'));
    expect(flakWp).toBeDefined();

    manager.dispose();
  });

  it('damages and destroys an installation when hit by projectiles', () => {
    const scene = new THREE.Scene();
    const mission = CAMPAIGN_MISSIONS[3]; // Ghost Signal
    const onDestroyed = vi.fn();
    const manager = new CampaignWorldManager(scene, mission, dummyAudio, {
      onInstallationDestroyed: onDestroyed,
    });

    // Flak Battery Alpha is at [-90, 60]
    const start = new THREE.Vector3(-80, 2, 60);
    const end = new THREE.Vector3(-95, 2, 60);

    // Test swept collision hit
    const hit = manager.checkHit(start, end, 900, 5);
    expect(hit).toBe(true);
    expect(onDestroyed).toHaveBeenCalledWith(
      expect.stringContaining('flak_a'),
      'FLAK BATTERY ALPHA',
      -90,
      60,
    );

    manager.dispose();
  });

  it('hides completed objectives from waypoints when given live objectives', () => {
    const scene = new THREE.Scene();
    const mission = CAMPAIGN_MISSIONS[3];
    const manager = new CampaignWorldManager(scene, mission, dummyAudio);

    const live = mission.objectives.map((o) => ({ ...o }));
    const before = manager.getWaypoints(0, 0, 0, 2, false, live);
    expect(before.length).toBeGreaterThan(0);

    // Complete every stage-2 objective in the live list
    for (const o of live) {
      if (o.stage === 2) o.completed = true;
    }
    const after = manager.getWaypoints(0, 0, 0, 2, false, live);
    expect(after).toHaveLength(0);

    manager.dispose();
  });
});

describe('installation collision volume', () => {
  const audio = { playExplosion: vi.fn() } as unknown as import('./audio').AudioManager;

  it('rejects direct and splash hits far above a target but accepts a swept hit at ground level', () => {
    const scene = new THREE.Scene();
    const destroyed = vi.fn();
    const manager = new CampaignWorldManager(scene, CAMPAIGN_MISSIONS[3], audio, { onInstallationDestroyed: destroyed });
    const target = scene.children.find((c) => c.position.x === -90 && c.position.z === 60)!;
    const y = target.position.y;
    expect(manager.checkHit(new THREE.Vector3(-100, y + 1000, 60), new THREE.Vector3(-80, y + 1000, 60), 900, 0)).toBe(false);
    manager.applySplashDamage(new THREE.Vector3(-90, y + 1000, 60), 900, 10);
    expect(destroyed).not.toHaveBeenCalled();
    expect(manager.checkHit(new THREE.Vector3(-100, y + 2, 60), new THREE.Vector3(-80, y + 2, 60), 900, 0)).toBe(true);
    expect(destroyed).toHaveBeenCalledWith('obj_ghost_flak_a', expect.any(String), -90, 60);
    manager.dispose();
  });
});

describe('defense zone markers', () => {
  it('shows only a live hold objective and disposes its marker', () => {
    const scene = new THREE.Scene();
    const mission = CAMPAIGN_MISSIONS[2];
    const audio = {} as import('./audio').AudioManager;
    const manager = new CampaignWorldManager(scene, mission, audio);
    const ring = scene.getObjectByName('hold-zone:obj_harvest_hold') as THREE.Mesh;
    expect(ring).toBeDefined();
    expect(ring.visible).toBe(false);
    const objectives = mission.objectives.map((obj) => ({ ...obj }));
    manager.update(0.1, 0, 0, false, 1, objectives);
    expect(ring.visible).toBe(true);
    manager.update(0.1, 0, 0, false, 2, objectives);
    expect(ring.visible).toBe(false);
    objectives.find((o) => o.id === 'obj_harvest_hold')!.completed = true;
    manager.update(0.1, 0, 0, false, 1, objectives);
    expect(ring.visible).toBe(false);
    const disposeGeometry = vi.spyOn(ring.geometry, 'dispose');
    manager.dispose();
    expect(disposeGeometry).toHaveBeenCalledOnce();
    expect(scene.getObjectByName(ring.name)).toBeUndefined();
  });
});
