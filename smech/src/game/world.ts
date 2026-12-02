/**
 * Public surface of the world generator.
 *
 * `layout` describes the seeded skeleton of a sector, `colliders` stores the
 * static props and `mapBuilder` dresses the arena. This module simply
 * re-exports the pieces the game engine needs.
 */

export {
  MAX_ZONE,
  START_RADIUS,
  WORLD_RADIUS,
  ZONE_STEP,
  districtAt,
  generateLayout,
  heightAt,
  inWater,
  zoneRadius,
  onBridge,
  riverDist,
  archStyleForDistrict,
  ARCH_STYLES,
  BRIDGES,
  RIVERS,
} from './layout';
export type { District, DistrictType, Layout, Theme, Bridge, RiverSegment, ArchitectureStyle } from './layout';
export { randomSeedCode, seedFromString, stageSeedCode } from './rng';
export { nearObstacles, obsCorners, obsDist, obsResolve } from './colliders';
export type { Obstacle } from './colliders';
export { buildMap, disposeSectorTextures } from './mapBuilder';
export type { ExplosiveBarrel, MapResult } from './mapBuilder';
