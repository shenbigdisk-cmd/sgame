import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import HUD from './HUD';
import type { HudState } from '../game/types';

/**
 * The cockpit skips frames that are pixel-identical to the previous one, so
 * these tests pin the one rule that makes that safe: a frame whose readouts
 * moved must never be skipped, and every commit (update, data load, hover)
 * re-arms the check so the next paint always happens.
 */

function hud(overrides: Partial<HudState> = {}): HudState {
  return {
    driveBlocked: false,
    lootCredits: 0,
    hp: 100,
    maxHp: 100,
    shield: 0,
    shieldMax: 0,
    shieldActive: false,
    shieldStatus: 'online',
    shieldDelay: 0,
    mgHeat: 0,
    mgOverheat: false,
    priName: 'CANNON',
    priReady: 1,
    priIsHeat: false,
    priHeat: 0,
    priOverheat: false,
    secName: 'FLAME',
    secReady: 1,
    secIsHeat: false,
    secHeat: 0,
    secOverheat: false,
    secCharging: false,
    secCharge: 1,
    secCooldownLeft: 0,
    score: 0,
    kills: 0,
    wave: 1,
    enemiesLeft: 3,
    turretYaw: 0,
    hullYaw: 0,
    pitch: 0,
    speed: 0,
    maxSpeed: 10,
    blips: [],
    message: '',
    messageAge: 9,
    feed: [],
    hitMarkerAge: 9,
    damageFlash: 0,
    damageDirs: [],
    waveCountdown: 0,
    power: 10,
    powerMax: 10,
    powerOutput: 1,
    powerDraw: 1,
    victoryCountdown: 0,
    alive: true,
    time: 1,
    zoom: false,
    thirdPerson: false,
    aimedEnemy: false,
    vehicleName: 'WARDEN',
    controls: 'arcade',
    autoAlign: true,
    lean: 0,
    critAge: 9,
    killAge: 9,
    streakAge: 9,
    floaters: [],
    detected: 0,
    seenBy: 0,
    ambushAge: 9,
    inWater: false,
    concealed: false,
    district: 'TEST',
    seed: 'TST-1',
    themeName: 'HIGH NOON',
    condition: 'CLEAR',
    zone: 0,
    maxZone: 3,
    arenaRadius: 200,
    expandIn: 2,
    expandAge: 9,
    fps: 60,
    frameStats: {
      submit: 60,
      awake: 60,
      updateP50: 0.4,
      updateP90: 0.9,
      submitP50: 2,
      submitP90: 3,
      draws: 190,
      casters: 88,
    },
    overchargeCount: 0,
    buffs: [],
    drops: [],
    weapons: [],
    offer: null,
    perks: [],
    strikeInbound: 0,
    lockWarning: false,
    streak: 0,
    musicOn: false,
    waveTag: '',
    ...overrides,
  } as HudState;
}

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
function mount(state: HudState) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const update = (next: HudState) => act(() => root!.render(<HUD hud={next} vehicle="warden" />));
  update(state);
  const overlay = () => host.querySelector('.cp-overlay');
  return { update, silent: () => overlay()?.className.includes('is-quiet') ?? false };
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('cockpit quiet frames', () => {
  it('paints the first frame and every frame whose readouts move', () => {
    const view = mount(hud());
    expect(view.silent()).toBe(false);
    view.update(hud({ hp: 74 }));
    expect(view.silent()).toBe(false);
    view.update(hud({ hp: 74, speed: 7.31 }));
    expect(view.silent()).toBe(false);
  });

  it('skips a repaint when the frame is pixel-identical', () => {
    const view = mount(hud());
    view.update(hud());
    expect(view.silent()).toBe(true);
    // and a real change still lands afterwards
    view.update(hud({ enemiesLeft: 2 }));
    expect(view.silent()).toBe(false);
  });

  it('ignores the fps readout, which changes with the machine not the cockpit', () => {
    const view = mount(hud());
    view.update(hud({ fps: 12 }));
    expect(view.silent()).toBe(true);
  });
});

describe('detailed performance readout', () => {
  it('reports the scene cost next to the frame timings', async () => {
    // @ts-expect-error React act environment flag
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () =>
      root.render(
        <HUD
          hud={hud({ fps: 58 })}
          vehicle="warden"
          settings={{ fov: 70, volume: 0.7, music: 0.5, sensitivity: 1, invertY: false, pitchAssist: true, quality: 'auto', weather: false, perfReadout: 'detailed', crosshair: true }}

        />,
      ),
    );
    const readout = container.querySelector('.cp-perf')!;
    expect(readout.textContent).toContain('DRAW 60/60');
    // draw calls / shadow casters, so a slow sector can be diagnosed live
    expect(readout.textContent).toContain('SCN 190/88');
    await act(async () => root.unmount());
  });
});
