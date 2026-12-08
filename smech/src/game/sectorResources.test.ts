// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildMap, disposeSectorTextures, generateLayout } from './world';

/**
 * The sector is the biggest churn point in the game: every stage transition
 * throws away a whole arena and paints a new one. These tests pin down the two
 * things that used to leak there — the painted canvas textures and the shadow
 * caster budget.
 */

beforeAll(() => {
  // jsdom has no canvas backend; the patched surface only has to accept the
  // drawing calls the painters make.
  const result = () => ({ addColorStop() {}, width: 10, data: new Uint8ClampedArray(4) });
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind !== '2d') return null;
    return new Proxy({ canvas: this, globalAlpha: 1 } as Record<string, unknown>, {
      get: (target, key) => (key in target ? target[key as string] : () => result()),
      set: (target, key, value) => {
        target[key as string] = value;
        return true;
      },
    }) as never;
  } as never;
});

function build(): { root: THREE.Group; canvases: number } {
  const root = new THREE.Group();
  let canvases = 0;
  const create = document.createElement.bind(document);
  const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string, o?: unknown) => {
    if (tag === 'canvas') canvases++;
    return create(tag, o as never);
  }) as never);
  try {
    buildMap(root, [], () => new THREE.Group(), generateLayout('RESOURCE-TEST'));
  } finally {
    spy.mockRestore();
  }
  return { root, canvases };
}

describe('sector resources', () => {
  it('releases every painted texture when the sector is torn down', () => {
    const disposeSpy = vi.spyOn(THREE.Texture.prototype, 'dispose');
    try {
      const { root, canvases } = build();
      expect(root.children.length).toBeGreaterThan(0);
      disposeSpy.mockClear();

      disposeSectorTextures();

      // Every canvas except the water skin (handed back to the engine so it can
      // fade it out) is owned by the sector and must be returned here.
      expect(canvases).toBeGreaterThan(5);
      expect(disposeSpy).toHaveBeenCalledTimes(canvases - 1);
    } finally {
      disposeSpy.mockRestore();
    }
  });

  it('paints the same amount of texture work for every sector', () => {
    const first = build().canvases;
    disposeSectorTextures();
    const second = build().canvases;
    disposeSectorTextures();
    // No growth across rebuilds (the road skin is painted once and shared).
    expect(second).toBe(first);
  });

  it('keeps the shadow map to meaningful masses only', () => {
    const { root } = build();
    const small: string[] = [];
    let casters = 0;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.castShadow) return;
      casters++;
      const geo = m.geometry;
      if (!geo) return;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const r = (geo.boundingSphere?.radius ?? 0) * Math.max(m.scale.x, m.scale.y, m.scale.z);
      if (r < 1.2) small.push(`${m.name || m.type} r=${r.toFixed(2)}`);
    });
    expect(small).toEqual([]);
    // The landmark props still cast; only the small dressing is skipped.
    expect(casters).toBeGreaterThan(160);
    disposeSectorTextures();
  });
});
