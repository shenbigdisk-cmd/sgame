/**
 * The victory gesture in the live engine.
 *
 * The curve itself is covered in championPose.test.ts; what matters here is
 * that the engine actually feeds it to the rig, fires its burst once, and has
 * let go of the pose again by the time the reward draft opens.
 */
import { describe, expect, it } from 'vitest';
import { Game } from './engine';
import { DEFAULT_SETTINGS } from './settings';
import { stubAudio, stubCanvas, stub2d } from '../test/webglStub';

const { canvas, gl } = stubCanvas();
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
  if (kind === '2d') return stub2d(this) as never;
  return gl as never;
} as never;
// @ts-expect-error partial
globalThis.WebGL2RenderingContext ??= class {};

function newGame(thirdPerson = true) {
  const game = new Game({
    canvas,
    vehicle: 'warden',
    seed: 'CHAMPION-1',
    audio: stubAudio() as never,
    settings: { ...DEFAULT_SETTINGS, quality: 'low', weather: false },
    onHud: () => {},
    onGameOver: () => {},
    onPause: () => {},
  });
  const g = game as unknown as Record<string, unknown> & {
    thirdPerson: boolean;
    championAmount: () => number;
  };
  g.thirdPerson = thirdPerson;
  return g;
}

/** Clear a stage without fighting one: the same state the wave loop sets. */
function clearStage(g: ReturnType<typeof newGame>) {
  Object.assign(g, {
    waveActive: false,
    enemies: [],
    spawnQueue: [],
    alive: true,
    victoryPending: true,
    victoryTotal: 2.8,
    victoryTimer: 2.8,
    championBurst: false,
  });
  (g as unknown as { updateWaves: (dt: number) => void }).updateWaves(0.001);
}

describe('stage-clear victory gesture', () => {
  it('holds the gesture through the clear and lets go before the draft', () => {
    const g = newGame();
    clearStage(g);
    const amounts: number[] = [];
    const step = (g as unknown as { updateWaves: (dt: number) => void }).updateWaves.bind(g);
    for (let i = 0; i < 280; i++) {
      step(0.01);
      amounts.push(g.championAmount());
    }
    // something happened: the pose passed through a real celebration
    expect(Math.max(...amounts)).toBeGreaterThan(0.9);
    // and it is over before the draft can appear
    expect(amounts[amounts.length - 1]).toBe(0);
    expect((g as unknown as { victoryPending: boolean }).victoryPending).toBe(false);
  });

  it('fires its burst exactly once per clear', () => {
    const g = newGame();
    clearStage(g);
    const step = (g as unknown as { updateWaves: (dt: number) => void }).updateWaves.bind(g);
    let bursts = 0;
    for (let i = 0; i < 280; i++) {
      const before = (g as unknown as { championBurst: boolean }).championBurst;
      step(0.01);
      const after = (g as unknown as { championBurst: boolean }).championBurst;
      if (!before && after) bursts++;
    }
    expect(bursts).toBe(1);
  });

  it('stays out of the way in first person, where there is no show mech', () => {
    const g = newGame(false);
    clearStage(g);
    const step = (g as unknown as { updateWaves: (dt: number) => void }).updateWaves.bind(g);
    for (let i = 0; i < 60; i++) step(0.01);
    expect((g as unknown as { championBurst: boolean }).championBurst).toBe(true);
    // no sparks were thrown into the cockpit view
    expect((g as unknown as { fire: { count: number } }).fire.count).toBe(0);
  });

  it('does nothing while a stage is still being fought', () => {
    const g = newGame();
    Object.assign(g, { victoryPending: false, victoryTimer: 0, alive: true });
    expect(g.championAmount()).toBe(0);
  });
});
