import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One mesh of a weld: its geometry plus where it sits in the parent's space. */
export interface WeldPart {
  geo: THREE.BufferGeometry;
  local: THREE.Matrix4;
}

/**
 * Weld same-material parts into a single geometry, with each part's offset
 * baked into the vertices.
 *
 * The result is meant to be drawn once (or instanced) instead of once per part.
 * Returns null when the parts cannot be merged — mixed attribute sets, a failed
 * merge — so callers can fall back to drawing the parts separately instead of
 * losing art.
 */
export function weldParts(list: WeldPart[]): THREE.BufferGeometry | null {
  if (list.length < 2) return null;
  // mergeGeometries wants the same attributes in the same order on every part,
  // so normalise to the intersection of what the parts actually carry.
  const common = ['position', 'normal', 'uv'].filter((name) => list.every((p) => p.geo.getAttribute(name)));
  if (!common.includes('position')) return null;

  const clones: THREE.BufferGeometry[] = [];
  for (const part of list) {
    // non-indexed keeps the merge cheap and sidesteps indexed/non-indexed mixes
    const geo = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    for (const name of Object.keys(geo.attributes)) if (!common.includes(name)) geo.deleteAttribute(name);
    geo.applyMatrix4(part.local);
    clones.push(geo);
  }

  let merged: THREE.BufferGeometry | null;
  try {
    merged = mergeGeometries(clones, false);
  } catch {
    merged = null;
  }
  for (const geo of clones) geo.dispose();
  if (!merged) return null;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
