import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createEnemyMesh, type MechMesh } from './enemyMeshes';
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
