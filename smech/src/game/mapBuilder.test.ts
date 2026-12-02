import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WreckBatch } from './mapBuilder';

/** A stand-in wreck: two parts, one offset from the hull origin. */
function makeStubWreck() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 6), new THREE.MeshStandardMaterial());
  hull.castShadow = true;
  hull.position.set(0, 1, 0);
  const turret = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), new THREE.MeshStandardMaterial());
  turret.position.set(0.5, 2.2, -1);
  turret.receiveShadow = true;
  g.add(hull, turret);
  return g;
}

describe('wreck batching', () => {
  it('packs every parked wreck into one instanced draw per part', () => {
    const parent = new THREE.Group();
    const batch = new WreckBatch(parent, makeStubWreck);
    const placements = [
      new THREE.Euler(0, Math.PI / 2, 0),
      new THREE.Euler(0.1, 2.2, -0.05),
      new THREE.Euler(0, 4.9, 0),
    ];
    placements.forEach((rot, i) => batch.add(i * 10, 1, i * -7, rot.y, rot.x, rot.z));

    batch.flush();

    // one draw per wreck part, not per wreck
    expect(parent.children).toHaveLength(2);
    const draws = parent.children as THREE.InstancedMesh[];
    expect(draws.every((d) => d.isInstancedMesh)).toBe(true);
    expect(draws.map((d) => d.count)).toEqual([3, 3]);

    // the template itself never enters the world graph
    expect(parent.children.some((c) => !(c as THREE.InstancedMesh).isInstancedMesh)).toBe(false);

    // instances land exactly where the old per-wreck groups stood
    const hull = draws.find((d) => (d.material as THREE.MeshStandardMaterial).type === 'MeshStandardMaterial' && d.geometry.type === 'BoxGeometry' && (d.geometry as THREE.BoxGeometry).parameters.width === 4)!;
    expect(hull).toBeDefined();
    expect(hull.castShadow).toBe(true);
    expect(hull.receiveShadow).toBe(false);
    const turret = draws.find((d) => (d.geometry as THREE.BoxGeometry).parameters.width === 2)!;
    expect(turret.receiveShadow).toBe(true);
    expect(turret.castShadow).toBe(false);

    const m = new THREE.Matrix4();
    const expected = new THREE.Vector3();
    const actual = new THREE.Vector3();
    placements.forEach((rot, i) => {
      const place = new THREE.Matrix4().compose(
        new THREE.Vector3(i * 10, 1, i * -7),
        new THREE.Quaternion().setFromEuler(rot),
        new THREE.Vector3(1, 1, 1),
      );
      hull.getMatrixAt(i, m);
      // hull sits one metre above the hull origin in the template's own space
      expected.set(0, 1, 0).applyMatrix4(place);
      actual.set(0, 0, 0).applyMatrix4(m);
      expect(actual.distanceTo(expected)).toBeLessThan(1e-6);
      // and keeps the placement's heading
      expect(m.elements[0]).toBeCloseTo(place.elements[0], 6);
      expect(m.elements[10]).toBeCloseTo(place.elements[10], 6);
    });
  });

  it('is a no-op when a sector parks no wrecks, and does not double up on a second flush', () => {
    const parent = new THREE.Group();
    const batch = new WreckBatch(parent, makeStubWreck);
    batch.flush();
    expect(parent.children).toHaveLength(0);
    batch.add(0, 0, 0, 0, 0, 0);
    batch.flush();
    expect(parent.children).toHaveLength(2);
    batch.flush();
    expect(parent.children).toHaveLength(2);
  });
});
