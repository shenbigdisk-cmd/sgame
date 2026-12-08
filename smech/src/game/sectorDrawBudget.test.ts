// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildMap } from './world';
import { generateLayout } from './layout';
import type { Obstacle } from './colliders';

beforeAll(() => {
  // the map painter needs a 2d context; jsdom has none
  const result = () => ({ addColorStop() {}, width: 10 });
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind !== '2d') return null;
    return new Proxy({ canvas: this } as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k as string] : () => result()),
      set: (t, k, v) => { t[k as string] = v; return true; },
    }) as never;
  } as never;
});

/**
 * A hostile wreck is a 79-part vehicle model, so parked wrecks used to be the
 * sector's dominant draw cost (1,027 of 1,563 meshes in a measured sector).
 * They are welded per material and instanced now, and the static dressing
 * (buildings, tanks, cranes, bridges, plaza) is welded per material too:
 * a measured sector went from 498 drawn meshes / 289 shadow casters to
 * 154 / 56 without changing a pixel. This budget keeps the next
 * "just one more prop" from undoing that — if it trips, look at what was added
 * to the map before raising the number.
 */
describe('sector draw budget', () => {
  it('builds a sector well under a thousand draws', () => {
    const root = new THREE.Group();
    const obstacles: Obstacle[] = [];
    buildMap(root, obstacles, () => {
      const wreck = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const part = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
        part.position.set(i, 0, 0);
        wreck.add(part);
      }
      return wreck;
    }, generateLayout('DRAW-BUDGET'));

    let draws = 0;
    let visible = 0;
    let instanced = 0;
    let casters = 0;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      draws++;
      if (!mesh.visible) return;
      visible++;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) instanced++;
      if (mesh.castShadow) casters++;
    });

    expect(draws).toBeGreaterThan(0);
    expect(draws).toBeLessThan(1000);
    // the wreck batch and the far-field pools must be carrying their share
    expect(instanced).toBeGreaterThan(10);
    // and the static weld has to keep the submitted set small
    expect(visible).toBeLessThan(260);
    expect(casters).toBeLessThan(120);
  }, 120000);
});
