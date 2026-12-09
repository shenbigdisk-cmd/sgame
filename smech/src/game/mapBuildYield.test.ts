/**
 * The deploy path builds the arena across animation frames so the loading
 * screen keeps painting. These tests pin the two properties that must hold
 * for that to be safe: the cooperative build yields (it is not one big block)
 * and it produces the same sector a plain build does.
 */
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { generateLayout } from './layout';
import { buildMap, buildMapCooperative } from './mapBuilder';
import { stubCanvas, stub2d } from '../test/webglStub';

const { gl } = stubCanvas();
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
  if (kind === '2d') return stub2d(this) as never;
  return gl as never;
} as never;

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

function summary(map: { barrels: unknown[]; fires: unknown[]; motionPoints: unknown[]; obstacles: unknown[] }) {
  return [map.barrels.length, map.fires.length, map.motionPoints.length, map.obstacles.length];
}

it('yields to the browser instead of blocking through the build', async () => {
  let framesSeen = 0;
  let running = true;
  const tick = () => {
    framesSeen++;
    if (running) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const map = await buildMapCooperative(new THREE.Group(), [], () => new THREE.Group(), generateLayout('YIELD-1'));
  running = false;
  expect(map).not.toBeNull();
  // 10 stage boundaries: the build cannot have hogged a single frame
  expect(framesSeen).toBeGreaterThanOrEqual(8);
});

it('assembles the same sector as the synchronous build', async () => {
  // warm the texture caches first: the first sector of a session repaints
  // canvases into its own random stream, exactly as in the real game
  buildMap(new THREE.Group(), [], () => new THREE.Group(), generateLayout('YIELD-2'));
  const plain = buildMap(new THREE.Group(), [], () => new THREE.Group(), generateLayout('YIELD-2'));
  const coop = await buildMapCooperative(new THREE.Group(), [], () => new THREE.Group(), generateLayout('YIELD-2'));
  expect(coop).not.toBeNull();
  expect(summary(coop!)).toEqual(summary(plain));
});

it('abandons a half-built sector when the player leaves', async () => {
  let leaving = false;
  const pending = buildMapCooperative(new THREE.Group(), [], () => new THREE.Group(), generateLayout('YIELD-3'), () => leaving);
  leaving = true;
  for (let i = 0; i < 20; i++) await frame();
  expect(await pending).toBeNull();
});
