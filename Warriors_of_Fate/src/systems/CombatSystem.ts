import { Box3D } from '../core/types';

export function boxesOverlap3D(a: Box3D, b: Box3D): boolean {
  const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
  const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
  const overlapZ = a.z < b.z + b.depth && a.z + a.depth > b.z;
  return overlapX && overlapY && overlapZ;
}
