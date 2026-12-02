import { nearObstacles, obsDist } from './colliders';
import type { VehicleType } from './types';

export type MobilityMode = 'vernier_flight' | 'jump_jets' | 'heavy_jump' | 'siege_ram';

export interface MobilityStepInput {
  dt: number;
  spaceHeld: boolean;
  spaceJustPressed: boolean;
  moveRatio: number; // 0..1+ horizontal throttle/speed ratio
  time: number;
  x: number;
  z: number;
  currentY: number;
  radius: number;
  terrainAt: (x: number, z: number) => number;
}

export interface MobilityStepResult {
  y: number;
  vy: number;
  altitude: number;
  fuel: number;
  airborne: boolean;
  hoverGlide: boolean;
  thrusting: boolean;
  ramActive: boolean;
  speedMul: number;
  launched: 'flight' | 'jump' | 'ram' | null;
  landedSpeed: number;
  seismicSlam: boolean;
}

/** Strength of the visible backpack exhaust during thrust and airborne glide. */
export function backpackThrustStrength(state: Pick<MobilityStepResult, 'thrusting' | 'airborne'> | null | undefined, alive: boolean): number {
  if (!alive || !state) return 0;
  return state.thrusting ? 1 : state.airborne ? 0.4 : 0;
}

/**
 * Determine mobility archetype from the Forge Drive component first (so custom
 * Forge builds inherit their drive's signature mobility), falling back to the
 * factory chassis class when using stock struts.
 */
export function resolveMobilityMode(vehicle: VehicleType, driveId?: string): MobilityMode {
  // Sustained vernier flight is the Gundam airframe's signature and nobody
  // else's. Fitting humanoid field-motor legs to a Warden gives it the drive's
  // speed and damping, but it still leaves the ground on jump jets — a lighter
  // chassis must not buy its way into the flight profile.
  const canFly = vehicle === 'gundam';

  if (driveId === 'd_heavy_tracks' || driveId === 'd_6x6_wheels') return 'siege_ram';
  if (driveId === 'd_mobile_suit' || driveId === 'd_skimmer') {
    return canFly ? 'vernier_flight' : 'jump_jets';
  }
  if (driveId === 'd_atlas' || driveId === 'd_anvil') return 'heavy_jump';
  if (driveId === 'd_sprint') return 'jump_jets';

  if (canFly) return 'vernier_flight';
  if (vehicle === 'type61' || vehicle === 'stryker') return 'siege_ram';
  if (vehicle === 'pyre') return 'heavy_jump';
  return 'jump_jets';
}

export function mobilityLabel(mode: MobilityMode): string {
  switch (mode) {
    case 'vernier_flight':
      return 'FLIGHT';
    case 'heavy_jump':
      return 'SLAM JET';
    case 'siege_ram':
      return 'SIEGE RAM';
    default:
      return 'JUMP JET';
  }
}

/**
 * Compute support floor height under `(x, z)` — includes rooftop / container / mesa
 * surfaces when the chassis feet are already at or above the obstacle's top!
 */
export function supportHeightAt(
  x: number,
  z: number,
  radius: number,
  currentFootY: number,
  terrainAt: (x: number, z: number) => number,
): number {
  let floor = terrainAt(x, z);
  for (const o of nearObstacles(x, z, radius)) {
    const top = o.y0 + o.h;
    if (top > floor && currentFootY >= top - 0.42 && obsDist(o, x, z) < radius - 0.12) {
      floor = top;
    }
  }
  return floor;
}

export class MobilityController {
  readonly mode: MobilityMode;
  readonly vehicle: VehicleType;
  fuel = 1;
  vy = 0;
  airborne = false;
  ramTimer = 0;
  skimBlend = 0;
  private rechargeDelay = 0;
  readonly rammedEntities = new Set<object>();

  constructor(vehicle: VehicleType, driveId?: string) {
    this.vehicle = vehicle;
    this.mode = resolveMobilityMode(vehicle, driveId);
  }

  reset() {
    this.fuel = 1;
    this.vy = 0;
    this.airborne = false;
    this.ramTimer = 0;
    this.skimBlend = 0;
    this.rechargeDelay = 0;
    this.rammedEntities.clear();
  }

  step(input: MobilityStepInput): MobilityStepResult {
    const { dt, spaceHeld, spaceJustPressed, moveRatio, time, x, z, radius, terrainAt } = input;
    const supportY = supportHeightAt(x, z, radius, input.currentY, terrainAt);

    let y = input.currentY;
    let launched: 'flight' | 'jump' | 'ram' | null = null;
    let landedSpeed = 0;
    let thrusting = false;

    // -----------------------------------------------------------------------
    // 1. Tracked Tank & 8x8 IFV: SIEGE RAM (Turbine Bull-Charge)
    // -----------------------------------------------------------------------
    if (this.mode === 'siege_ram') {
      const ramDuration = this.vehicle === 'stryker' ? 0.58 : 0.72;
      const cooldownSec = this.vehicle === 'stryker' ? 3.3 : 4.2;

      if ((spaceJustPressed || spaceHeld) && this.ramTimer <= 0 && this.fuel >= 0.999) {
        this.ramTimer = ramDuration;
        this.fuel = 0;
        this.rammedEntities.clear();
        launched = 'ram';
      }

      if (this.ramTimer > 0) {
        this.ramTimer = Math.max(0, this.ramTimer - dt);
        thrusting = true;
      } else {
        this.fuel = Math.min(1, this.fuel + dt / cooldownSec);
      }

      y = terrainAt(x, z);
      this.vy = 0;
      this.airborne = false;

      const ramActive = this.ramTimer > 0;
      const speedMul = ramActive ? (this.vehicle === 'stryker' ? 2.28 : 2.12) : 1;

      return {
        y,
        vy: 0,
        altitude: 0,
        fuel: this.fuel,
        airborne: false,
        hoverGlide: false,
        thrusting,
        ramActive,
        speedMul,
        launched,
        landedSpeed: 0,
        seismicSlam: false,
      };
    }

    // -----------------------------------------------------------------------
    // 2. Gundam Mobile Suit: VERNIER HOVER-GLIDE + FULL FLIGHT
    // -----------------------------------------------------------------------
    if (this.mode === 'vernier_flight') {
      const targetSkim = Math.min(1, moveRatio * 1.45);
      this.skimBlend += (targetSkim - this.skimBlend) * Math.min(1, dt * 7.5);
      const bobWave = Math.sin(time * 3.6) * 0.075 * (0.25 + 0.75 * this.skimBlend);
      const skimFloor = supportY + this.skimBlend * 0.88 + Math.max(0, bobWave);

      const maxCeiling = supportY + 22;

      if (spaceJustPressed && !this.airborne && this.fuel >= 0.14) {
        this.vy = 12.8;
        this.airborne = true;
        this.fuel = Math.max(0, this.fuel - 0.1);
        this.rechargeDelay = 0.28;
        launched = 'flight';
        thrusting = true;
      }

      if (spaceHeld && this.fuel > 0.01) {
        if (!this.airborne) {
          this.vy = Math.max(this.vy, 10.5);
          this.airborne = true;
          launched = launched ?? 'flight';
        }
        const ceilingTaper = Math.max(0, Math.min(1, (maxCeiling - y) / 5));
        const upAccel = 26 * ceilingTaper;
        this.vy = Math.min(12.5, this.vy + upAccel * dt);
        if (y >= maxCeiling && this.vy > 0) this.vy *= Math.exp(-dt * 8);
        this.fuel = Math.max(0, this.fuel - dt * 0.24);
        this.rechargeDelay = 0.3;
        thrusting = true;
      } else {
        // Refuel only on the deck. Recharging while airborne is what used to
        // let a Mobile Suit hover forever: glide down, top the tank back up in
        // the air, thrust again. Flight is a budget, not a state.
        if (this.rechargeDelay > 0) this.rechargeDelay = Math.max(0, this.rechargeDelay - dt);
        else if (!this.airborne) this.fuel = Math.min(1, this.fuel + dt * 0.42);
      }

      if (this.airborne) {
        if (!thrusting) {
          // Vernier-damped anime Mobile Suit glide descent
          this.vy = Math.max(-8.8, this.vy - 11.8 * dt);
        }
        y += this.vy * dt;
        if (y <= skimFloor) {
          landedSpeed = Math.max(0, -this.vy);
          y = skimFloor;
          this.vy = 0;
          if (!spaceHeld || this.fuel <= 0.01) {
            this.airborne = false;
          }
        }
      } else {
        // Smoothly follow terrain + vernier skim cushion without abrupt snaps
        if (y > skimFloor + 0.65) {
          // Glided off a cliff or rooftop edge -> enter vernier glide!
          this.airborne = true;
          this.vy = -1.5;
        } else {
          y += (skimFloor - y) * Math.min(1, dt * 14);
          if (y < supportY) y = supportY;
        }
      }

      const altitude = Math.max(0, y - supportY);
      const speedMul = this.airborne && thrusting ? 1.22 : this.skimBlend > 0.2 ? 1.08 : 1;

      return {
        y,
        vy: this.vy,
        altitude,
        fuel: this.fuel,
        airborne: this.airborne,
        hoverGlide: true,
        thrusting: thrusting || this.skimBlend > 0.12,
        ramActive: false,
        speedMul,
        launched,
        landedSpeed,
        seismicSlam: false,
      };
    }

    // -----------------------------------------------------------------------
    // 3. Bipedal Mechs: TACTICAL JUMP-JETS & HEAVY SEISMIC SLAM JUMP
    // -----------------------------------------------------------------------
    const heavy = this.mode === 'heavy_jump';
    const launchVy = heavy ? 12.6 : 14.4;
    const launchCost = heavy ? 0.36 : 0.28;
    const sustainAccel = heavy ? 11.0 : 15.5;
    const sustainBurn = heavy ? 0.52 : 0.42;
    const gravity = heavy ? 25.5 : 21.5;
    const maxJumpCeiling = supportY + (heavy ? 8.5 : 13.5);

    if ((spaceJustPressed || spaceHeld) && !this.airborne && this.fuel >= launchCost) {
      this.vy = launchVy;
      this.airborne = true;
      this.fuel = Math.max(0, this.fuel - launchCost);
      this.rechargeDelay = 0.35;
      launched = 'jump';
      thrusting = true;
    } else if (spaceHeld && this.airborne && this.vy > -2.5 && this.fuel > 0.01 && y < maxJumpCeiling) {
      this.vy += sustainAccel * dt;
      this.fuel = Math.max(0, this.fuel - sustainBurn * dt);
      this.rechargeDelay = 0.35;
      thrusting = true;
    }

    if (!thrusting) {
      // Jump jets refill on the ground only; you cannot air-refuel a jump.
      if (this.rechargeDelay > 0) this.rechargeDelay = Math.max(0, this.rechargeDelay - dt);
      else if (!this.airborne) this.fuel = Math.min(1, this.fuel + dt * (heavy ? 0.36 : 0.45));
    }

    if (this.airborne) {
      this.vy -= gravity * dt;
      y += this.vy * dt;
      if (y <= supportY) {
        landedSpeed = Math.max(0, -this.vy);
        y = supportY;
        this.vy = 0;
        this.airborne = false;
      }
    } else {
      if (y > supportY + 0.75) {
        // Walked off a rooftop / mesa ledge!
        this.airborne = true;
        this.vy = 0;
      } else {
        y = supportY;
      }
    }

    const altitude = Math.max(0, y - supportY);
    const seismicSlam = heavy && landedSpeed >= 9.0;

    return {
      y,
      vy: this.vy,
      altitude,
      fuel: this.fuel,
      airborne: this.airborne,
      hoverGlide: false,
      thrusting,
      ramActive: false,
      speedMul: this.airborne ? 1.08 : 1,
      launched,
      landedSpeed,
      seismicSlam,
    };
  }
}
