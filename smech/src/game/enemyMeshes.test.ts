import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createEnemyInstance, createEnemyMesh, type MechMesh, type TankMesh } from './enemyMeshes';
import { disposeMech } from './mechModels';
import type { EnemyKind } from './types';

const ALL_KINDS: EnemyKind[] = [
  'mech',
  'heavy',
  'jackal',
  'mender',
  'tank',
  'bastion',
  'sniper',
  'sapper',
  'skimmer',
  'zaku',
  'dom',
  'mammoth',
  'apc',
  'mlrs',
];

function countVertices(group: THREE.Group): number {
  let total = 0;
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    if (pos) total += pos.count;
  });
  return total;
}

describe('hostile chassis 3D meshes', () => {
  it('builds distinct faceted geometry for every hostile class with valid bounding boxes', () => {
    const vertexCounts = new Map<EnemyKind, number>();
    for (const kind of ALL_KINDS) {
      const built = createEnemyMesh(kind);
      built.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(built.group);
      const size = box.getSize(new THREE.Vector3());
      expect(size.x).toBeGreaterThan(1.5);
      expect(size.y).toBeGreaterThan(1.0);
      expect(size.z).toBeGreaterThan(2.0);
      expect(built.flashMats.length).toBeGreaterThanOrEqual(3);

      const verts = countVertices(built.group);
      expect(verts).toBeGreaterThan(200);
      vertexCounts.set(kind, verts);

      if (kind === 'mech' || kind === 'heavy' || kind === 'jackal' || kind === 'mender' || kind === 'zaku' || kind === 'dom') {
        const walker = built as MechMesh;
        expect(walker.legs).toHaveLength(2);
        for (const leg of walker.legs) {
          expect(leg.userData.knee).toBeDefined();
          expect(leg.userData.ankle).toBeDefined();
        }
      }
      disposeMech(built.group);
    }

    // Variant tanks, walkers, and mono-eye Mobile Suits carry bespoke silhouette geometry
    expect(vertexCounts.get('bastion')).not.toBe(vertexCounts.get('tank'));
    expect(vertexCounts.get('sniper')).not.toBe(vertexCounts.get('tank'));
    expect(vertexCounts.get('mender')).not.toBe(vertexCounts.get('mech'));
    expect(vertexCounts.get('jackal')).not.toBe(vertexCounts.get('mech'));
    expect(vertexCounts.get('zaku')).not.toBe(vertexCounts.get('mech'));
    expect(vertexCounts.get('mammoth')).not.toBe(vertexCounts.get('tank'));
    expect(vertexCounts.get('apc')).not.toBe(vertexCounts.get('tank'));
    expect(vertexCounts.get('mlrs')).not.toBe(vertexCounts.get('mammoth'));
    expect(vertexCounts.get('dom')).not.toBe(vertexCounts.get('zaku'));
  });

  it('attaches Warlord Boss regalia and scales Boss / Elite units cleanly', () => {
    const standard = createEnemyMesh('heavy');
    const elite = createEnemyMesh('heavy', { elite: true });
    const boss = createEnemyMesh('heavy', { boss: true });

    expect(elite.group.scale.x).toBeCloseTo(1.18, 2);
    expect(boss.group.scale.x).toBeCloseTo(1.35, 2);
    expect(countVertices(boss.group)).toBeGreaterThan(countVertices(standard.group));

    disposeMech(standard.group);
    disposeMech(elite.group);
    disposeMech(boss.group);
  });
});

describe('spawning hostiles from cached templates', () => {
  it('shares chassis geometry between spawns but keeps materials per unit', () => {
    const first = createEnemyInstance('tank', {});
    const second = createEnemyInstance('tank', {});

    const geometries = (built: { group: THREE.Group }) => {
      const set = new Set<THREE.BufferGeometry>();
      built.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) set.add(mesh.geometry);
      });
      return set;
    };
    const materials = (built: { group: THREE.Group }) => {
      const set = new Set<THREE.Material>();
      built.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.Material | THREE.Material[];
        (Array.isArray(mat) ? mat : [mat]).forEach((m) => set.add(m));
      });
      return set;
    };

    // Geometry is the expensive part: it must be shared with the template so a
    // spawn is a clone instead of a rebuild.
    const firstGeos = geometries(first);
    const secondGeos = geometries(second);
    // welding collapses a chassis to one draw per material per moving part, so a
    // tank is a dozen geometries instead of forty-odd loose parts
    expect(firstGeos.size).toBeGreaterThan(3);
    expect(firstGeos.size).toBeLessThan(20);
    expect([...firstGeos].every((geo) => secondGeos.has(geo))).toBe(true);
    expect([...firstGeos].every((geo) => geo.userData.shared === true)).toBe(true);

    // Materials are tinted per unit (hit flash, wreck charring), so they must
    // not be shared between two hostiles.
    const firstMats = materials(first);
    const secondMats = materials(second);
    expect(firstMats.size).toBeGreaterThan(3);
    for (const mat of firstMats) expect(secondMats.has(mat)).toBe(false);
  });

  it('welds a chassis into one draw per material per moving part', () => {
    const KINDS = ['tank', 'mech', 'heavy', 'sniper', 'skimmer', 'sapper', 'zaku', 'dom', 'mammoth', 'apc', 'mlrs', 'bastion'] as const;
    for (const kind of KINDS) {
      const built = createEnemyInstance(kind, {});
      const draws: THREE.Mesh[] = [];
      built.group.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) draws.push(mesh);
      });
      // Chassis used to be 16-89 loose meshes; welding per bone per material
      // brings every one of them under 35 draws.
      expect(draws.length).toBeLessThan(35);
      // Every material is still drawn: welding merges parts, it never drops one.
      const mats = new Set<THREE.Material>();
      for (const mesh of draws) {
        const mat = mesh.material as THREE.Material | THREE.Material[];
        (Array.isArray(mat) ? mat : [mat]).forEach((m) => mats.add(m));
      }
      expect(mats.size).toBeGreaterThanOrEqual(3);
    }
  });

  it('welds inside the bone, so a hinged leg still articulates', () => {
    const built = createEnemyInstance('mech', {}) as Extract<ReturnType<typeof createEnemyInstance>, { legs: THREE.Object3D[] }>;
    expect(built.legs.length).toBe(2);
    const leg = built.legs[0];
    expect(leg.userData.knee).toBeDefined();
    const before = new THREE.Box3();
    const after = new THREE.Box3();
    leg.updateMatrixWorld(true);
    // the welded hull of the leg is a child of the leg, so swinging the hip
    // moves the whole welded mass with it
    const meshes: THREE.Mesh[] = [];
    leg.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) meshes.push(mesh);
    });
    expect(meshes.length).toBeGreaterThan(0);
    before.setFromObject(meshes[0]);
    leg.rotation.x += 0.6;
    leg.updateMatrixWorld(true);
    meshes[0].geometry.computeBoundingBox();
    after.copy(meshes[0].geometry.boundingBox!).applyMatrix4(meshes[0].matrixWorld);
    expect(Math.abs(after.max.z - before.max.z)).toBeGreaterThan(0.05);
    leg.rotation.x -= 0.6;
  });

  it('keeps the animated parts wired up on the clone', () => {
    const walker = createEnemyInstance('mech') as MechMesh;
    expect(walker.legs).toHaveLength(2);
    expect(walker.torso).toBeTruthy();
    expect(walker.group.getObjectById(walker.torso.id)).toBe(walker.torso);
    for (const leg of walker.legs) {
      expect(leg.userData.knee).toBeDefined();
      expect(leg.userData.ankle).toBeDefined();
    }

    const tank = createEnemyInstance('tank') as TankMesh;
    expect(tank.turret).toBeTruthy();
    expect(tank.group.getObjectById(tank.turret.id)).toBe(tank.turret);
  });

  it('preserves the hand-written armour shader patch on cloned materials', () => {
    const built = createEnemyInstance('zaku', {});
    const patched: THREE.Material[] = [];
    built.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.Material & { customProgramCacheKey?: () => string };
      if (mat.customProgramCacheKey?.().startsWith('sgame_curved_armor')) patched.push(mat);
    });
    expect(patched.length).toBeGreaterThan(0);
    for (const mat of patched) expect(typeof mat.onBeforeCompile).toBe('function');
  });

  it('reuses the Warlord regalia template for boss spawns', () => {
    const boss = createEnemyInstance('heavy', { boss: true });
    expect(boss.group.scale.x).toBeCloseTo(1.35, 2);
    const again = createEnemyInstance('heavy', { boss: true });
    expect(countVertices(again.group)).toBe(countVertices(boss.group));
    expect(again.flashMats[0]).not.toBe(boss.flashMats[0]);
  });
});
