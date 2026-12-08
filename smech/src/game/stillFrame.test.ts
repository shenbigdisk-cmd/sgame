import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game } from './engine';

/**
 * The render loop skips frames that are pixel-identical to the last presented
 * one. That is only safe while "still" really means "nothing on screen can
 * move", so these tests pin both halves of the contract: a parked, settled
 * cockpit is still, and every kind of live motion wakes it up again.
 *
 * They exercise the real detectors; only the objects a detector reads are
 * stubbed, so there is no WebGL and no scene graph to build.
 */

type WakeHarness = {
  camera: THREE.PerspectiveCamera;
  lastFrameX: number; lastFrameY: number; lastFrameZ: number; lastFrameQuat: THREE.Quaternion;
  frameAwake: boolean;
  dirty: boolean;
  turretYaw: number;
  pitch: number;
  alive: boolean;
  shake: number;
  zoom: boolean;
  damageFlash: number;
  mgHeat: number; secHeat: number; mgOverheat: boolean; secOverheat: boolean;
  buffT: Record<string, number>;
  time: number;
  streakTime: number; killTime: number; critTime: number; hitMarkerTime: number;
  expandTime: number; ambushTime: number;
  feed: { text: string; time: number }[];
  damageDirs: { angle: number; time: number }[];
  smokeClouds: unknown[];
  burns: unknown[];
  projectiles: unknown[];
  turrets: unknown[]; strikes: unknown[]; mines: unknown[]; drops: unknown[]; pickups: unknown[];
  wrecks: { life: number; collapseDuration: number }[];
  enemies: { alive: boolean; pos: THREE.Vector3; moving: boolean; laser?: { visible: boolean } }[];
  pos: THREE.Vector3;
  fire: { count: number };
  smoke: { count: number };
  weaponFx: { busy: () => boolean };
  radarRange: () => number;
  stillDeadline: number;
  mapApi: { motionPoints: THREE.Vector3[] };
  walkPhase: number;
  mechMoveBlend: number;
  speed: number;
  landDip: number;
  stillWalkPhase: number;
  updateFrameWake: () => void;
  wakeRender: () => void;
  worldInMotion: () => boolean;
};

function harness(): WakeHarness {
  return Object.assign(Object.create(Game.prototype), {
    camera: new THREE.PerspectiveCamera(),
    lastFrameX: NaN, lastFrameY: NaN, lastFrameZ: NaN,
    lastFrameQuat: new THREE.Quaternion(),
    frameAwake: true,
    dirty: true,
    turretYaw: 0,
    pitch: 0,
    alive: true,
    shake: 0,
    zoom: false,
    damageFlash: 0,
    mgHeat: 0, secHeat: 0, mgOverheat: false, secOverheat: false,
    buffT: { aegis: 0, overcharge: 0, rapid: 0, haste: 0, overdrive: 0, smoke: 0 },
    time: 100,
    // every timed readout has long expired
    streakTime: 0, killTime: 0, critTime: 0, hitMarkerTime: 0, expandTime: 0, ambushTime: 0,
    feed: [],
    damageDirs: [],
    smokeClouds: [],
    burns: [],
    projectiles: [],
    turrets: [], strikes: [], mines: [], drops: [], pickups: [],
    wrecks: [],
    enemies: [],
    pos: new THREE.Vector3(),
    fire: { count: 0 },
    smoke: { count: 0 },
    weaponFx: { busy: () => false },
    radarRange: () => 180,
    stillDeadline: 100 + 0.5,
    mapApi: { motionPoints: [] },
    walkPhase: 0,
    mechMoveBlend: 0,
    speed: 0,
    landDip: 0,
    stillWalkPhase: 0,
  }) as WakeHarness;
}

/** Pose the camera and settle it: two identical frames leave it at rest. */
function settle(h: WakeHarness) {
  h.updateFrameWake();
  h.updateFrameWake();
  return h;
}

describe('still-frame detection', () => {
  it('treats a parked cockpit with no live motion as a still frame', () => {
    const h = settle(harness());
    expect(h.frameAwake).toBe(false);
  });

  it('stays awake while the camera moves', () => {
    const h = harness();
    h.updateFrameWake();
    h.camera.position.x += 0.5;
    h.updateFrameWake();
    expect(h.frameAwake).toBe(true);
  });

  it('stays awake while the turret turns or the chassis rings', () => {
    // a turret turn poses the camera, so it moves the pose signature
    const h = harness();
    h.updateFrameWake();
    h.turretYaw += 0.2;
    h.camera.rotation.y = h.turretYaw;
    h.updateFrameWake();
    expect(h.frameAwake).toBe(true);
    // shake jitters the camera every frame even when everything else rests
    const k = settle(harness());
    k.shake = 0.3;
    k.updateFrameWake();
    expect(k.frameAwake).toBe(true);
  });

  it('stays awake for live particles, effects, readouts and contacts', () => {
    const cases: [string, (h: WakeHarness) => void][] = [
      ['fire particles', (h) => { h.fire.count = 40; }],
      ['smoke particles', (h) => { h.smoke.count = 12; }],
      ['weapon effect', (h) => { h.weaponFx.busy = () => true; }],
      ['projectiles in flight', (h) => { h.projectiles.push({}); }],
      ['a burning pool', (h) => { h.burns.push({}); }],
      ['a smoke cloud', (h) => { h.smokeClouds.push({}); }],
      ['a supply drop', (h) => { h.drops.push({}); }],
      ['a pickup', (h) => { h.pickups.push({}); }],
      ['a sentry', (h) => { h.turrets.push({}); }],
      ['an inbound strike', (h) => { h.strikes.push({}); }],
      ['an armed mine', (h) => { h.mines.push({}); }],
      ['a collapsing wreck', (h) => { h.wrecks.push({ life: 25, collapseDuration: 6 }); }],
      ['a hit marker fading', (h) => { h.hitMarkerTime = h.time - 0.1; }],
      ['damage flash', (h) => { h.damageFlash = 0.3; }],
      ['kill readout', (h) => { h.killTime = h.time - 0.2; }],
      ['comfeed line', (h) => { h.feed.push({ text: 'RELAY CLAIMED', time: h.time - 1 }); }],
      ['damage arc', (h) => { h.damageDirs.push({ angle: 1, time: h.time - 0.1 }); }],
      ['status buff', (h) => { h.buffT.overdrive = 3; }],
      ['overheated barrel', (h) => { h.mgOverheat = true; }],
      ['scope', (h) => { h.zoom = true; }],
      ['death', (h) => { h.alive = false; }],
    ];
    for (const [label, live] of cases) {
      const h = settle(harness());
      expect(h.frameAwake, `${label} should wake the renderer`).toBe(false);
      live(h);
      h.updateFrameWake();
      expect(h.frameAwake, `${label} should wake the renderer`).toBe(true);
    }
  });

  it('stays awake while the chassis itself is still animating', () => {
    for (const live of [
      // striding forward: the wheel advances and the hull bobs
      (h: WakeHarness) => { h.speed = 1.2; h.walkPhase = 0.4; },
      // easing out of a move blend
      (h: WakeHarness) => { h.mechMoveBlend = 0.5; },
      // still compressing out of a bump
      (h: WakeHarness) => { h.landDip = 0.05; },
    ]) {
      const h = settle(harness());
      expect(h.frameAwake).toBe(false);
      live(h);
      h.updateFrameWake();
      expect(h.frameAwake).toBe(true);
    }
  });

  it('does not mistake a parked stride wheel for motion', () => {
    const h = settle(harness());
    // the wheel is left mid-stride but the chassis is stationary, so the bob
    // it feeds is scaled to zero and nothing on screen changes
    h.walkPhase = 2.1;
    h.updateFrameWake();
    expect(h.frameAwake).toBe(false);
  });

  it('stays awake when a hostile walks into sight', () => {
    const h = settle(harness());
    h.enemies.push({ alive: true, pos: new THREE.Vector3(60, 0, 0), moving: true });
    h.updateFrameWake();
    expect(h.frameAwake).toBe(true);
  });

  it('ignores hostiles that are standing still beyond the radar', () => {
    const h = settle(harness());
    h.enemies.push({ alive: true, pos: new THREE.Vector3(400, 0, 0), moving: false });
    h.updateFrameWake();
    expect(h.frameAwake).toBe(false);
  });

  it('holds a still for a bounded time, then redraws anyway', () => {
    const h = settle(harness());
    expect(h.frameAwake).toBe(false);
    // half a second later the hold expires on its own
    h.time += 0.5;
    h.updateFrameWake();
    expect(h.frameAwake).toBe(true);
  });

  it('keeps spinning props near the cockpit alive even when parked', () => {
    const h = settle(harness());
    h.mapApi.motionPoints.push(new THREE.Vector3(30, 0, 0));
    h.updateFrameWake();
    expect(h.frameAwake).toBe(true);
    const far = settle(harness());
    far.mapApi.motionPoints.push(new THREE.Vector3(300, 0, 0));
    far.updateFrameWake();
    expect(far.frameAwake).toBe(false);
  });

  it('re-arms the loop so the next frame after a still always redraws', () => {
    const h = settle(harness());
    expect(h.frameAwake).toBe(false);
    // the loop marks the skipped frame as owing a redraw
    h.dirty = true;
    h.wakeRender();
    expect(h.dirty).toBe(true);
    expect(h.frameAwake).toBe(true);
  });
});
