import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { weldParts } from './geometryWeld';

const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

describe('weldParts', () => {
  it('bakes each part offset into one geometry', () => {
    const welded = weldParts([
      { geo: new THREE.BoxGeometry(2, 2, 2), local: at(0, 0, 0) },
      { geo: new THREE.BoxGeometry(1, 1, 1), local: at(4, 0, 0) },
    ])!;
    expect(welded).toBeDefined();
    welded.computeBoundingBox();
    const box = welded.boundingBox!;
    expect(box.min.x).toBeCloseTo(-1, 6);
    expect(box.max.x).toBeCloseTo(4.5, 6);
  });

  it('keeps the triangles of every part', () => {
    const welded = weldParts([
      { geo: new THREE.BoxGeometry(2, 2, 2), local: at(0, 0, 0) },
      { geo: new THREE.BoxGeometry(1, 1, 1), local: at(4, 0, 0) },
    ])!;
    const positions = welded.getAttribute('position');
    // 12 triangles each, de-indexed
    expect(positions.count).toBe(12 * 3 * 2);
  });

  it('refuses a single part rather than paying for a merge', () => {
    expect(weldParts([{ geo: new THREE.BoxGeometry(1, 1, 1), local: at(0, 0, 0) }])).toBeNull();
  });

  it('drops attributes the parts do not share instead of failing', () => {
    const withUv = new THREE.BoxGeometry(1, 1, 1);
    const withoutUv = new THREE.BoxGeometry(1, 1, 1);
    withoutUv.deleteAttribute('uv');
    const welded = weldParts([
      { geo: withUv, local: at(0, 0, 0) },
      { geo: withoutUv, local: at(2, 0, 0) },
    ]);
    expect(welded).not.toBeNull();
    expect(welded!.getAttribute('position')).toBeDefined();
    expect(welded!.getAttribute('uv')).toBeUndefined();
  });
});
