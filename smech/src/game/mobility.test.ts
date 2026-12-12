import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gridInsert, resetColliderGrid, type Obstacle } from './colliders';
import { moveHull } from './hullMotion';
import {
  MobilityController,
  backpackThrustStrength,
  mobilityLabel,
  resolveMobilityMode,
  supportHeightAt,
} from './mobility';
import { animateMechRig, buildMechWithRig } from './mechModels';
import { PRESETS } from './forge';
import { Game } from './engine';
import { defaultStats } from './upgrades';

describe('Round 7 Mobility — Vernier Flight, Jump-Jets & Siege Ram', () => {
  beforeEach(() => {
    resetColliderGrid();
  });

  it('only enables backpack exhaust for active thrust or airborne descent', () => {
    expect(backpackThrustStrength(null, true)).toBe(0);
    expect(backpackThrustStrength({ thrusting: false, airborne: false }, true)).toBe(0);
    expect(backpackThrustStrength({ thrusting: true, airborne: false }, true)).toBe(1);
    expect(backpackThrustStrength({ thrusting: false, airborne: true }, true)).toBe(0.4);
    expect(backpackThrustStrength({ thrusting: true, airborne: true }, false)).toBe(0);
  });

  it('maps all 6 factory chassis and all 8 Forge drives to exact mobility modes', () => {
    expect(resolveMobilityMode('gundam')).toBe('vernier_flight');
    expect(resolveMobilityMode('warden')).toBe('jump_jets');
    expect(resolveMobilityMode('glacier')).toBe('jump_jets');
    expect(resolveMobilityMode('pyre')).toBe('heavy_jump');
    expect(resolveMobilityMode('type61')).toBe('siege_ram');
    expect(resolveMobilityMode('stryker')).toBe('siege_ram');

    // Forge drive overrides work cleanly on custom builds too:
    expect(resolveMobilityMode('warden', 'd_heavy_tracks')).toBe('siege_ram');
    expect(resolveMobilityMode('warden', 'd_6x6_wheels')).toBe('siege_ram');
    expect(resolveMobilityMode('warden', 'd_atlas')).toBe('heavy_jump');
    expect(resolveMobilityMode('warden', 'd_anvil')).toBe('heavy_jump');
    expect(resolveMobilityMode('type61', 'd_sprint')).toBe('jump_jets');
    expect(resolveMobilityMode('pyre', 'd_standard')).toBe('heavy_jump');
    expect(resolveMobilityMode('pyre', 'd_sprint')).toBe('jump_jets');

    expect(mobilityLabel('vernier_flight')).toBe('FLIGHT');

    // Sustained flight is the Gundam airframe's alone. A humanoid or skid
    // drive on any other chassis keeps its ground profile and jump jets.
    for (const vehicle of ['warden', 'glacier', 'pyre', 'type61', 'stryker'] as const) {
      for (const drive of ['d_mobile_suit', 'd_skimmer'] as const) {
        expect(resolveMobilityMode(vehicle, drive), `${vehicle}/${drive}`).not.toBe('vernier_flight');
      }
    }
    expect(resolveMobilityMode('gundam', 'd_mobile_suit')).toBe('vernier_flight');
    expect(resolveMobilityMode('gundam', 'd_skimmer')).toBe('vernier_flight');
    expect(mobilityLabel('jump_jets')).toBe('JUMP JET');
    expect(mobilityLabel('heavy_jump')).toBe('SLAM JET');
    expect(mobilityLabel('siege_ram')).toBe('SIEGE RAM');
  });

  it('Gundam Option A: always vernier hover-glides when moving (zero stride) and flies high on Space', () => {
    const mob = new MobilityController('gundam');
    const flatTerrain = () => 0;

    // Move horizontally without pressing Space -> enters vernier hover-glide above terrain!
    let res = mob.step({
      dt: 0.05,
      spaceHeld: false,
      spaceJustPressed: false,
      moveRatio: 1,
      time: 0.1,
      x: 0,
      z: 0,
      currentY: 0,
      radius: 1.9,
      terrainAt: flatTerrain,
    });
    for (let i = 0; i < 12; i++) {
      res = mob.step({
        dt: 0.05,
        spaceHeld: false,
        spaceJustPressed: false,
        moveRatio: 1,
        time: 0.15 + i * 0.05,
        x: 0,
        z: 0,
        currentY: res.y,
        radius: 1.9,
        terrainAt: flatTerrain,
      });
    }
    expect(res.hoverGlide).toBe(true);
    expect(res.airborne).toBe(false);
    expect(res.y).toBeGreaterThan(0.65);
    expect(res.speedMul).toBeCloseTo(1.08, 3);
    expect(res.fuel).toBe(1); // Skimming uses passive Minovsky hover, full fuel preserved for flight!

    // Hold Space -> full sustained vernier flight!
    let flightLaunchSeen = false;
    for (let i = 0; i < 25; i++) {
      res = mob.step({
        dt: 0.05,
        spaceHeld: true,
        spaceJustPressed: i === 0,
        moveRatio: 1,
        time: 1 + i * 0.05,
        x: 0,
        z: 0,
        currentY: res.y,
        radius: 1.9,
        terrainAt: flatTerrain,
      });
      if (res.launched === 'flight') flightLaunchSeen = true;
    }
    expect(flightLaunchSeen).toBe(true);
    expect(res.airborne).toBe(true);
    expect(res.y).toBeGreaterThan(8.0);
    expect(res.fuel).toBeLessThan(1);

    // Rig check: Gundam hover-glide keeps legs in an anime vernier-glide pose (zero walking stride flip!)
    const gundamPreset = PRESETS.find((p) => p.id === 'gundam')!;
    const rig = buildMechWithRig(gundamPreset.equipped);
    animateMechRig(rig, {
      time: 1.0,
      moveAmount: 1,
      walkPhase: 0.4,
      strafe: 0,
      aimYawRel: 0,
      aimPitch: 0,
      primaryRecoil: 0,
      secondaryRecoil: 0,
      shoulderRecoilQ: 0,
      shoulderRecoilE: 0,
      dt: 0.1,
      hoverGlide: true,
    });
    const hipLPhaseA = rig.leftLeg.hip.rotation.x;
    const hipRPhaseA = rig.rightLeg.hip.rotation.x;
    animateMechRig(rig, {
      time: 1.0,
      moveAmount: 1,
      walkPhase: 0.4 + Math.PI, // opposite stride phase!
      strafe: 0,
      aimYawRel: 0,
      aimPitch: 0,
      primaryRecoil: 0,
      secondaryRecoil: 0,
      shoulderRecoilQ: 0,
      shoulderRecoilE: 0,
      dt: 0.1,
      hoverGlide: true,
    });
    // Zero walking leg-swing alternation across opposite walkPhase values!
    expect(rig.leftLeg.hip.rotation.x).toBeCloseTo(hipLPhaseA, 5);
    expect(rig.rightLeg.hip.rotation.x).toBeCloseTo(hipRPhaseA, 5);
    expect(rig.leftLeg.hip.rotation.x).not.toBeCloseTo(0, 2); // swept-back anime glide angle
  });

  it('Bipedal Jump-Jets & Pyre Seismic-Slam Jump launch into the air and trigger slam on heavy touchdown', () => {
    const wardenMob = new MobilityController('warden');
    const first = wardenMob.step({
      dt: 0.05,
      spaceHeld: true,
      spaceJustPressed: true,
      moveRatio: 0.8,
      time: 0,
      x: 0,
      z: 0,
      currentY: 0,
      radius: 1.8,
      terrainAt: () => 0,
    });
    expect(first.launched).toBe('jump');
    expect(first.airborne).toBe(true);
    expect(first.y).toBeGreaterThan(0.4);

    // Pyre heavy jump triggers seismicSlam when touching down from sufficient height
    const pyreMob = new MobilityController('pyre');
    let state = pyreMob.step({
      dt: 0.05,
      spaceHeld: true,
      spaceJustPressed: true,
      moveRatio: 0.5,
      time: 0,
      x: 0,
      z: 0,
      currentY: 0,
      radius: 2.2,
      terrainAt: () => 0,
    });
    // Hold jump-jets to reach high apex
    for (let i = 0; i < 16; i++) {
      state = pyreMob.step({
        dt: 0.05,
        spaceHeld: true,
        spaceJustPressed: false,
        moveRatio: 0.5,
        time: 0.05 * (i + 1),
        x: 0,
        z: 0,
        currentY: state.y,
        radius: 2.2,
        terrainAt: () => 0,
      });
    }
    expect(state.y).toBeGreaterThan(4.5);

    // Release Space and let gravity pull Pyre down to impact
    let slammed = false;
    for (let i = 0; i < 40; i++) {
      state = pyreMob.step({
        dt: 0.05,
        spaceHeld: false,
        spaceJustPressed: false,
        moveRatio: 0,
        time: 1 + 0.05 * i,
        x: 0,
        z: 0,
        currentY: state.y,
        radius: 2.2,
        terrainAt: () => 0,
      });
      if (state.seismicSlam) slammed = true;
      if (!state.airborne) break;
    }
    expect(slammed).toBe(true);
    expect(state.airborne).toBe(false);
    expect(state.y).toBe(0);
  });

  it('3D Overflight & Rooftop Landing: flying mechs clear obstacles below footY and can land on rooftops', () => {
    const bunker: Obstacle = {
      x: 10,
      z: 0,
      r: 5.5,
      h: 6.0,
      y0: 0,
      box: { hw: 4, hd: 4, c: 1, s: 0, rot: 0 },
    };
    gridInsert(bunker);

    // Ground walker at y = 0 is blocked by the 6m bunker
    const groundPos = new THREE.Vector3(4.5, 0, 0);
    const groundSafe = { x: 0, z: 0 };
    const blocked = moveHull(groundPos, 4.0, 0, 1.8, 120, groundSafe);
    expect(blocked).toBe(true);
    expect(groundPos.x).toBeLessThan(5.0);

    // Airborne Gundam / Jump-Jet mech at y = 6.2m flies cleanly right over the bunker!
    const airPos = new THREE.Vector3(4.5, 6.2, 0);
    const airSafe = { x: 0, z: 0 };
    const hitInAir = moveHull(airPos, 5.5, 0, 1.8, 120, airSafe, airPos.y);
    expect(hitInAir).toBe(false);
    expect(airPos.x).toBeCloseTo(10.0, 4);

    // And supportHeightAt resolves the bunker rooftop at y = 6.0m so the mech can perch on top!
    const roofY = supportHeightAt(10, 0, 1.8, 6.2, () => 0);
    expect(roofY).toBeCloseTo(6.0, 4);
  });

  it('Tank & IFV Siege Ram crushes/stuns hostiles, articulates prow surge, and grants 55% armor bracing', () => {
    const tankMob = new MobilityController('type61');
    const ramStep = tankMob.step({
      dt: 0.05,
      spaceHeld: true,
      spaceJustPressed: true,
      moveRatio: 1,
      time: 0,
      x: 0,
      z: 0,
      currentY: 0,
      radius: 2.3,
      terrainAt: () => 0,
    });
    expect(ramStep.launched).toBe('ram');
    expect(ramStep.ramActive).toBe(true);
    expect(ramStep.speedMul).toBeGreaterThan(2.0);
    expect(ramStep.fuel).toBe(0);

    // Tank rig pitches forward aggressively during Siege Ram
    const tankPreset = PRESETS.find((p) => p.id === 'type61')!;
    const tankRig = buildMechWithRig(tankPreset.equipped);
    animateMechRig(tankRig, {
      time: 0.5,
      moveAmount: 1,
      walkPhase: 1.0,
      strafe: 0,
      aimYawRel: 0,
      aimPitch: 0,
      primaryRecoil: 0,
      secondaryRecoil: 0,
      shoulderRecoilQ: 0,
      shoulderRecoilE: 0,
      dt: 0.05,
      siegeRam: 1,
    });
    expect(tankRig.pelvis.rotation.x).toBeGreaterThanOrEqual(0.03);

    // Verify Game.applySiegeRamImpacts crushes, knocks back, and stuns hostiles once per charge
    const enemy = {
      alive: true,
      boss: false,
      cfg: { name: 'Heavy Raider' },
      pos: new THREE.Vector3(0, 0, 3.0),
      radius: 1.4,
      height: 3.5,
      stunTime: 0,
    };
    const damageEnemy = vi.fn();
    const ramHarness = {
      vehicle: 'type61',
      pos: new THREE.Vector3(0, 0, 0),
      enemies: [enemy],
      mobility: tankMob,
      stats: defaultStats(),
      tmpA: new THREE.Vector3(),
      tmpC: new THREE.Vector3(),
      collideCircle: vi.fn(),
      sparks: vi.fn(),
      weaponFx: { shockwave: vi.fn(), muzzleRing: vi.fn() },
      audio: { playExplosion: vi.fn() },
      shake: 0,
      damageEnemy,
      addFeed: vi.fn(),
    };
    (Game.prototype as unknown as { applySiegeRamImpacts: (r: number) => void }).applySiegeRamImpacts.call(
      ramHarness,
      2.3,
    );
    expect(damageEnemy).toHaveBeenCalledTimes(1);
    expect(damageEnemy.mock.calls[0][1]).toBeCloseTo(98, 3);
    expect(enemy.pos.z).toBeGreaterThan(12); // knocked back!
    expect(enemy.stunTime).toBeGreaterThanOrEqual(1.4);

    // Calling applySiegeRamImpacts again during the SAME charge will not double-hit the same enemy
    (Game.prototype as unknown as { applySiegeRamImpacts: (r: number) => void }).applySiegeRamImpacts.call(
      ramHarness,
      2.3,
    );
    expect(damageEnemy).toHaveBeenCalledTimes(1);

    // Verify Game.damagePlayer applies 55% frontal armor bracing (dmg *= 0.45) while ramTimer > 0!
    const dmgHarness = {
      alive: true,
      buffT: { aegis: 0 },
      time: 5,
      lastEnemyCombatTime: 0,
      stats: defaultStats(),
      mobility: tankMob, // ramTimer > 0!
      shieldDelay: 0,
      shieldBroken: false,
      shieldHp: 100,
      pos: new THREE.Vector3(),
      shake: 0,
      audio: { playShieldHit: vi.fn() },
      panFor: vi.fn(() => 0),
      dropShield: vi.fn(),
    };
    (Game.prototype as unknown as { damagePlayer: (d: number, f: THREE.Vector3) => void }).damagePlayer.call(
      dmgHarness,
      40,
      new THREE.Vector3(0, 0, 10),
    );
    // 40 * 0.45 = 18 absorbed by shield -> 82 shield remaining!
    expect(dmgHarness.shieldHp).toBeCloseTo(82, 4);
  });

  it('never refuels in the air: flight is a budget, not a state', () => {
    const mob = new MobilityController('gundam');
    const flatTerrain = () => 0;
    const step = (spaceHeld: boolean, justPressed: boolean, y: number, t: number) =>
      mob.step({
        dt: 0.05,
        spaceHeld,
        spaceJustPressed: justPressed,
        moveRatio: 1,
        time: t,
        x: 0,
        z: 0,
        currentY: y,
        radius: 1.9,
        terrainAt: flatTerrain,
      });

    // Climb to the ceiling and burn most of the tank.
    let res = step(true, true, 0, 0.1);
    for (let i = 0; i < 60; i++) res = step(true, false, res.y, 0.2 + i * 0.05);
    expect(res.airborne).toBe(true);
    const spent = res.fuel;
    expect(spent).toBeLessThan(0.9);

    // Release Space while still in the air: it must glide down, not refuel.
    let peak = spent;
    let airborneSteps = 0;
    for (let i = 0; i < 200 && res.airborne; i++) {
      res = step(false, false, res.y, 20 + i * 0.05);
      if (res.airborne) {
        airborneSteps++;
        expect(res.fuel, `fuel rose mid-air after ${i} steps`).toBeLessThanOrEqual(peak + 1e-9);
        peak = Math.max(peak, res.fuel);
      }
    }

    // It comes down, and only then does the tank start filling again.
    expect(res.airborne).toBe(false);
    expect(airborneSteps).toBeGreaterThan(10);
    const onDeckFuel = res.fuel;
    for (let i = 0; i < 20; i++) res = step(false, false, res.y, 60 + i * 0.05);
    expect(res.fuel).toBeGreaterThan(onDeckFuel);
  });

  it('cannot hover indefinitely by pulsing thrust: the tank empties and the suit lands', () => {
    const mob = new MobilityController('gundam');
    const flatTerrain = () => 0;
    let y = 0;
    let time = 0;
    let res = mob.step({
      dt: 0.05, spaceHeld: true, spaceJustPressed: true, moveRatio: 1, time: 0,
      x: 0, z: 0, currentY: y, radius: 1.9, terrainAt: flatTerrain,
    });
    y = res.y;
    let minFuel = 1;
    let everLanded = false;
    // Pulse thrust the way the old recharge-in-air exploit rewarded.
    for (let i = 0; i < 400; i++) {
      time += 0.05;
      const pulse = i % 4 === 0;
      res = mob.step({
        dt: 0.05, spaceHeld: pulse, spaceJustPressed: pulse, moveRatio: 1, time,
        x: 0, z: 0, currentY: y, radius: 1.9, terrainAt: flatTerrain,
      });
      y = res.y;
      minFuel = Math.min(minFuel, res.fuel);
      if (!res.airborne) everLanded = true;
    }
    expect(minFuel).toBe(0);
    expect(everLanded).toBe(true);
  });

  it('ground jump jets also only refuel on the deck', () => {
    const mob = new MobilityController('warden');
    const flatTerrain = () => 0;
    const step = (spaceHeld: boolean, justPressed: boolean, y: number, t: number) =>
      mob.step({
        dt: 0.05, spaceHeld, spaceJustPressed: justPressed, moveRatio: 1, time: t,
        x: 0, z: 0, currentY: y, radius: 1.9, terrainAt: flatTerrain,
      });

    let res = step(true, true, 0, 0);
    for (let i = 0; i < 12; i++) res = step(true, false, res.y, 0.05 + i * 0.05);
    expect(res.airborne).toBe(true);
    const spent = res.fuel;

    let peak = spent;
    for (let i = 0; i < 200 && res.airborne; i++) {
      res = step(false, false, res.y, 10 + i * 0.05);
      if (res.airborne) {
        expect(res.fuel).toBeLessThanOrEqual(peak + 1e-9);
        peak = Math.max(peak, res.fuel);
      }
    }
    expect(res.airborne).toBe(false);
    expect(res.fuel).toBeLessThanOrEqual(1);
  });

});
