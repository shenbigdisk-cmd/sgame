import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WreckBatch, buildGroundGeometry } from './mapBuilder';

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

describe('ground mesh', () => {
  // The player walks on this geometry and the terrain is coloured per vertex,
  // so it has to stay exactly what PlaneGeometry+rotateX produced — the
  // hand-written builder only buys load time, not a different surface.
  it('matches PlaneGeometry rotated flat to the last float', () => {
    const ref = new THREE.PlaneGeometry(1000, 1000, 260, 260);
    ref.rotateX(-Math.PI / 2);
    const got = buildGroundGeometry(1000, 260);
    for (const name of ['position', 'normal', 'uv']) {
      const a = (ref.getAttribute(name) as THREE.BufferAttribute).array;
      const b = (got.getAttribute(name) as THREE.BufferAttribute).array;
      expect(b.length).toBe(a.length);
      let worst = 0;
      for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
      // rotateX runs through a cos(-PI/2) matrix, so the reference itself
      // carries ~1e-14 of float noise; nothing above this is perceptible.
      expect(worst, name).toBeLessThan(1e-9);
    }
    const ia = ref.getIndex()!.array;
    const ib = got.getIndex()!.array;
    expect(ib.length).toBe(ia.length);
    let wrong = 0;
    for (let i = 0; i < ia.length; i++) if (ia[i] !== ib[i]) wrong++;
    expect(wrong).toBe(0);
  });
});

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

  it('welds same-material parts into one draw without moving the art', () => {
    const shared = new THREE.MeshStandardMaterial();
    const hullGeo = new THREE.BoxGeometry(4, 2, 6);
    const turretGeo = new THREE.BoxGeometry(2, 1, 2);
    const make = () => {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, shared);
      hull.position.set(0, 1, 0);
      const turret = new THREE.Mesh(turretGeo, shared);
      turret.position.set(1.6, 2.2, -1);
      g.add(hull, turret);
      return g;
    };
    const parent = new THREE.Group();
    const batch = new WreckBatch(parent, make);
    batch.add(0, 0, 0, 0, 0, 0);
    batch.add(30, 0, -12, 0.7, 0, 0);
    const hullTris = hullGeo.index!.count / 3;
    const turretTris = turretGeo.index!.count / 3;

    batch.flush();

    // one material, one draw
    expect(parent.children).toHaveLength(1);
    const draw = parent.children[0] as THREE.InstancedMesh;
    expect(draw.isInstancedMesh).toBe(true);
    const geo = draw.geometry as THREE.BufferGeometry;
    expect(geo.index).toBeNull(); // welded geometry is de-indexed for the merge
    expect(geo.getAttribute('position').count / 3).toBe(hullTris + turretTris);

    // welded bounds = union of the two parts' bounds, offsets baked in
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    expect(box.min.x).toBeCloseTo(-2, 6);
    // the turret overhangs the hull, so its offset has to survive the weld
    expect(box.max.x).toBeCloseTo(2.6, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(2.7, 6);
    expect(box.min.z).toBeCloseTo(-3, 6);
    expect(box.max.z).toBeCloseTo(3, 6);

    // and both placements still sit where they were asked to
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    draw.getMatrixAt(1, m);
    p.setFromMatrixPosition(m);
    expect(p.distanceTo(new THREE.Vector3(30, 0, -12))).toBeLessThan(1e-6);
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
