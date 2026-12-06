import { Container, Graphics } from 'pixi.js';
import { EnemyArchetype, VIEW_HEIGHT, Z_MAX, Z_MIN } from '../core/types';
import { PickupKind } from '../entities/Pickup';

export interface WaveEnemyDef {
  archetype: EnemyArchetype;
  offsetX: number; // relative to arena left or right edge
  side: 'left' | 'right';
  z: number;
}

export interface WaveDef {
  id: number;
  triggerX: number;
  arenaMinX: number;
  arenaMaxX: number;
  isBossWave?: boolean;
  enemies: WaveEnemyDef[];
}

export interface CrateDef {
  x: number;
  z: number;
  drop: PickupKind;
}

export const STAGE_1_WIDTH = 2600;

export const STAGE_1_WAVES: WaveDef[] = [
  {
    id: 1,
    triggerX: 220,
    arenaMinX: 160,
    arenaMaxX: 800,
    enemies: [
      { archetype: 'grunt', side: 'right', offsetX: 30, z: 235 },
      { archetype: 'grunt', side: 'right', offsetX: 70, z: 295 },
      { archetype: 'grunt', side: 'left', offsetX: -30, z: 265 },
      { archetype: 'archer', side: 'right', offsetX: 100, z: 255 },
    ],
  },
  {
    id: 2,
    triggerX: 980,
    arenaMinX: 900,
    arenaMaxX: 1540,
    enemies: [
      { archetype: 'grunt', side: 'right', offsetX: 25, z: 225 },
      { archetype: 'grunt', side: 'right', offsetX: 60, z: 310 },
      { archetype: 'heavy', side: 'right', offsetX: 85, z: 265 },
      { archetype: 'archer', side: 'left', offsetX: -35, z: 245 },
      { archetype: 'grunt', side: 'left', offsetX: -55, z: 300 },
    ],
  },
  {
    id: 3,
    triggerX: 1860,
    arenaMinX: 1820,
    arenaMaxX: 2460,
    isBossWave: true,
    enemies: [
      { archetype: 'boss', side: 'right', offsetX: 50, z: 265 },
      { archetype: 'grunt', side: 'right', offsetX: 25, z: 220 },
      { archetype: 'archer', side: 'right', offsetX: 95, z: 310 },
      { archetype: 'heavy', side: 'left', offsetX: -35, z: 270 },
    ],
  },
];

export const STAGE_1_CRATES: CrateDef[] = [
  { x: 520, z: 230, drop: 'bun' },
  { x: 1180, z: 315, drop: 'sword' },
  { x: 1640, z: 240, drop: 'chicken' },
  { x: 2050, z: 215, drop: 'bun' },
];

export const STAGE_1_HORSE_SPAWN = { x: 860, z: 270 };

/**
 * Builds stylized parallax background & ground lane for Stage 1: Battle of Bowang (博望坡).
 */
export function buildStage1Background(): {
  skyLayer: Container;
  farLayer: Container;
  midLayer: Container;
  groundLayer: Container;
} {
  const skyLayer = new Container();
  const farLayer = new Container();
  const midLayer = new Container();
  const groundLayer = new Container();

  // Sky gradient bands
  const sky = new Graphics();
  sky.rect(0, 0, STAGE_1_WIDTH, 70);
  sky.fill(0x1b263b);
  sky.rect(0, 70, STAGE_1_WIDTH, 60);
  sky.fill(0x415a77);
  sky.rect(0, 130, STAGE_1_WIDTH, 60);
  sky.fill(0x778da9);
  // Warm sunset horizon glow
  sky.rect(0, 155, STAGE_1_WIDTH, 35);
  sky.fill({ color: 0xe07a5f, alpha: 0.45 });
  skyLayer.addChild(sky);

  // Far mountains
  const mountains = new Graphics();
  for (let x = -40; x < STAGE_1_WIDTH; x += 180) {
    const h = 75 + ((x * 37) % 45);
    mountains.poly([x, 185, x + 95, 185 - h, x + 195, 185]);
    mountains.fill(0x2b3a4a);
  }
  farLayer.addChild(mountains);

  // Midground pine forest & Wei camp banners
  const mid = new Graphics();
  for (let x = 30; x < STAGE_1_WIDTH; x += 95) {
    // Pine tree
    mid.rect(x - 4, 145, 8, 45);
    mid.fill(0x3e2723);
    mid.poly([x - 24, 155, x, 110, x + 24, 155]);
    mid.fill(0x2d4f3c);
    mid.poly([x - 18, 132, x, 95, x + 18, 132]);
    mid.fill(0x3a6b4c);

    // Every 380px place a Wei war banner / tent
    if (x % 380 < 95) {
      mid.rect(x + 40, 118, 3, 72);
      mid.fill(0x5d4037);
      mid.rect(x + 43, 120, 22, 28);
      mid.fill(0x1f3a60);
      mid.rect(x + 43, 120, 22, 4);
      mid.fill(0xf1c40f);
    }
  }
  midLayer.addChild(mid);

  // Walkable 2.5D Dirt Road & Grass Borders
  const ground = new Graphics();
  // Upper grass border
  ground.rect(0, 180, STAGE_1_WIDTH, Z_MIN - 180);
  ground.fill(0x3b5233);
  // Dirt battle road
  ground.rect(0, Z_MIN - 6, STAGE_1_WIDTH, Z_MAX - Z_MIN + 22);
  ground.fill(0x8d7355);
  // Subtle road ruts & pebbles
  for (let x = 20; x < STAGE_1_WIDTH; x += 65) {
    ground.rect(x, Z_MIN + 26 + ((x * 13) % 85), 22, 3);
    ground.fill({ color: 0x6f583e, alpha: 0.55 });
  }
  // Wooden fence along upper border
  for (let x = 0; x < STAGE_1_WIDTH; x += 50) {
    ground.rect(x, Z_MIN - 24, 5, 22);
    ground.fill(0x5c3c24);
  }
  ground.rect(0, Z_MIN - 18, STAGE_1_WIDTH, 4);
  ground.fill(0x795538);

  // Lower foreground grass strip
  ground.rect(0, Z_MAX + 16, STAGE_1_WIDTH, VIEW_HEIGHT - (Z_MAX + 16));
  ground.fill(0x2c3e26);

  groundLayer.addChild(ground);

  return { skyLayer, farLayer, midLayer, groundLayer };
}
