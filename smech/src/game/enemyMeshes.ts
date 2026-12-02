import * as THREE from 'three';
import {
  getBrushedMetalNormalTexture,
  createBeveledBox,
  enhanceCurvedSurfaceMaterial,
  buildSmoothOrganicLoft,
} from './saltlineVisuals';
import { makeHullDecalMesh } from './mechDecals';
import { weldParts } from './geometryWeld';
import type { EnemyKind } from './types';

/**
 * Procedural high-detail faceted 3D meshes for all 9 hostile Syndicate chassis
 * plus Warlord Boss regalia:
 * - T-90 Raider, Bastion Siege Plow Tank & Longbow Rail-Sniper Tank
 * - Hound Skirmisher, Goliath Siege Colossus, Jackal Salvage Runner & Mender Support Walker
 * - Ember Sapper Demolition Rig & Wisp Ducted-Fan Skimmer
 */

export interface Palette {
  hull: number;
  dark: number;
  glow: number;
  glowIntensity: number;
}

export interface TankMesh {
  group: THREE.Group;
  turret: THREE.Group;
  flashMats: THREE.MeshStandardMaterial[];
}

export interface MechMesh {
  group: THREE.Group;
  torso: THREE.Group;
  legs: THREE.Object3D[];
  flashMats: THREE.MeshStandardMaterial[];
}

export interface SapperMesh {
  group: THREE.Group;
  torso: THREE.Group;
  flashMats: THREE.MeshStandardMaterial[];
}

export interface HealthBar {
  bar: THREE.Group;
  fg: THREE.Mesh;
}

export const ENEMY_PALETTES: Record<EnemyKind | 'wreck', Palette> = {
  tank: { hull: 0x6e3b2c, dark: 0x24262b, glow: 0xff3b1f, glowIntensity: 2.5 },
  mech: { hull: 0x4e5a68, dark: 0x1e2228, glow: 0xff2a2a, glowIntensity: 3 },
  heavy: { hull: 0x3c3843, dark: 0x19181e, glow: 0xff8a1f, glowIntensity: 3 },
  sniper: { hull: 0x3f5a63, dark: 0x182126, glow: 0x3dff7a, glowIntensity: 3 },
  skimmer: { hull: 0x685682, dark: 0x22202e, glow: 0xe791ff, glowIntensity: 3 },
  jackal: { hull: 0xbd722d, dark: 0x282b2c, glow: 0xffde65, glowIntensity: 3 },
  bastion: { hull: 0x967329, dark: 0x2c2922, glow: 0xffd547, glowIntensity: 2.8 },
  mender: { hull: 0x4f8677, dark: 0x1f312d, glow: 0x61ffcf, glowIntensity: 3 },
  sapper: { hull: 0x59351f, dark: 0x201510, glow: 0xffa02e, glowIntensity: 3.4 },
  zaku: { hull: 0x5c7646, dark: 0x222a20, glow: 0xff2e88, glowIntensity: 3.5 },
  dom: { hull: 0x624885, dark: 0x1c1926, glow: 0xff3898, glowIntensity: 3.5 },
  mammoth: { hull: 0x6d6850, dark: 0x23241f, glow: 0xff9b28, glowIntensity: 3.0 },
  apc: { hull: 0x4b5f6a, dark: 0x1d252b, glow: 0x44f0d2, glowIntensity: 3.0 },
  mlrs: { hull: 0x7a5c3e, dark: 0x241e19, glow: 0xff4632, glowIntensity: 3.2 },
  wreck: { hull: 0x2b2623, dark: 0x1a1816, glow: 0x111111, glowIntensity: 0 },
};

export const WARLORD_PALETTE: Palette = {
  hull: 0x5c1d28,
  dark: 0x160e12,
  glow: 0xff2d55,
  glowIntensity: 4,
};

// ---------------------------------------------------------------------------
// Faceted Mecha Hull & Material Utilities
// ---------------------------------------------------------------------------

interface EnemyHullRing {
  y: number;
  w: number;
  noseW: number;
  noseZ: number;
  cheekZ: number;
  flankZ?: number;
  backCornerZ?: number;
  tailW?: number;
  tailZ: number;
  yFront?: number;
}

function loftEnemyHull(rings: EnemyHullRing[], m: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(buildSmoothOrganicLoft(rings), m);
}

export function setShadows(obj: THREE.Object3D) {
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

function makeMats(p: Palette) {
  const normalMap = getBrushedMetalNormalTexture();
  const trimColor = new THREE.Color(p.hull).lerp(new THREE.Color(0xd0dce8), 0.22).getHex();
  const hull = enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color: p.hull,
      roughness: 0.38,
      metalness: 0.68,
      normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      emissive: 0xffffff,
      emissiveIntensity: 0,
    }),
    0.26,
  );
  const trim = enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color: trimColor,
      roughness: 0.42,
      metalness: 0.64,
      normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      emissive: 0xffffff,
      emissiveIntensity: 0,
    }),
    0.24,
  );
  const dark = enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color: p.dark,
      roughness: 0.5,
      metalness: 0.78,
      normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      emissive: 0xffffff,
      emissiveIntensity: 0,
    }),
    0.2,
  );
  const chrome = enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xccd6e0,
      roughness: 0.18,
      metalness: 0.94,
      normalMap,
      normalScale: new THREE.Vector2(0.12, 0.12),
    }),
    0.22,
  );
  const hazard = enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xdfa228,
      roughness: 0.46,
      metalness: 0.44,
    }),
    0.2,
  );
  const tread = enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x16191c,
      roughness: 0.78,
      metalness: 0.48,
      normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
    }),
    0.16,
  );
  const glow = new THREE.MeshStandardMaterial({
    color: p.glow,
    emissive: p.glow,
    emissiveIntensity: Math.max(2.4, p.glowIntensity * 1.8),
    toneMapped: false,
  });
  return { hull, trim, dark, chrome, hazard, tread, glow };
}

// ---------------------------------------------------------------------------
// 1. High-Detail Main Battle Tank (T-90 Raider, Bastion Plow, Longbow Sniper)
// ---------------------------------------------------------------------------
export function createTankMesh(
  p: Palette,
  variant: 'tank' | 'bastion' | 'sniper' = 'tank',
): TankMesh {
  const { hull, trim, dark, chrome, hazard, tread, glow } = makeMats(p);
  const group = new THREE.Group();

  // Faceted armored hull chassis
  const hullCarapace = loftEnemyHull(
    [
      { y: 0.38, w: 3.4, noseW: 2.2, noseZ: 2.85, cheekZ: 2.55, tailW: 2.8, tailZ: -3.05 },
      { y: 1.05, w: 4.25, noseW: 2.95, noseZ: 3.42, cheekZ: 3.05, tailW: 3.6, tailZ: -3.35 },
      { y: 1.66, w: 3.85, noseW: 2.55, noseZ: 2.45, cheekZ: 2.15, tailW: 3.25, tailZ: -3.15 },
    ],
    hull,
  );
  group.add(hullCarapace);

  // Explosive Reactive Armor (ERA) tiles on glacis
  for (let row = 0; row < 2; row++) {
    for (let col = -1.3; col <= 1.35; col += 0.88) {
      const era = new THREE.Mesh(createBeveledBox(0.78, 0.11, 0.44, 0.02), dark);
      era.position.set(col, 1.24 + row * 0.24, 2.86 - row * 0.38);
      era.rotation.x = -0.62;
      group.add(era);
    }
  }

  // Driver viewport prism & armored headlights
  const driverSight = new THREE.Mesh(createBeveledBox(0.55, 0.12, 0.16), glow);
  driverSight.position.set(-0.7, 1.56, 2.38);
  group.add(driverSight);

  for (const side of [-1.8, 1.8]) {
    const lightHousing = new THREE.Mesh(createBeveledBox(0.38, 0.26, 0.24, 0.03), dark);
    lightHousing.position.set(side, 1.28, 3.12);
    const lens = new THREE.Mesh(createBeveledBox(0.26, 0.16, 0.08), glow);
    lens.position.set(side, 1.28, 3.24);
    group.add(lightHousing, lens);
  }

  // Rear Engine Deck & External Fuel Drums
  const grille = new THREE.Mesh(createBeveledBox(2.7, 0.12, 1.7), dark);
  grille.position.set(0, 1.68, -1.9);
  group.add(grille);

  for (const side of [-1.08, 1.08]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.25, 16), trim);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(side, 1.12, -3.55);
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 16), dark);
    strap.rotation.z = Math.PI / 2;
    strap.position.copy(drum.position);
    group.add(drum, strap);
  }

  // Track & Running Gear Assemblies
  for (const side of [-1, 1]) {
    const posX = side * 2.62;
    const trackGroup = new THREE.Group();
    trackGroup.position.x = posX;

    const trackTop = new THREE.Mesh(createBeveledBox(1.12, 0.18, 6.7), tread);
    trackTop.position.set(0, 1.12, 0);
    const trackBot = new THREE.Mesh(createBeveledBox(1.12, 0.18, 6.5), tread);
    trackBot.position.set(0, 0.1, 0);
    const trackFront = new THREE.Mesh(createBeveledBox(1.12, 0.88, 0.18), tread);
    trackFront.position.set(0, 0.62, 3.3);
    trackFront.rotation.x = 0.55;
    const trackRear = new THREE.Mesh(createBeveledBox(1.12, 0.88, 0.18), tread);
    trackRear.position.set(0, 0.62, -3.3);
    trackRear.rotation.x = -0.55;
    trackGroup.add(trackTop, trackBot, trackFront, trackRear);

    for (const endZ of [3.08, -3.08]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.04, 16), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.64, endZ);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 12), chrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      trackGroup.add(wheel, hub);
    }

    for (let i = 0; i < 5; i++) {
      const wz = -2.0 + i * 1.0;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.04, 14), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.46, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 10), chrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      trackGroup.add(wheel, hub);
    }

    // Faceted Side Skirt Armor
    const skirtHeight = variant === 'bastion' ? 0.96 : 0.72;
    for (let pIdx = 0; pIdx < 4; pIdx++) {
      const pz = -2.25 + pIdx * 1.5;
      const panel = new THREE.Mesh(
        createBeveledBox(variant === 'bastion' ? 0.24 : 0.16, skirtHeight, 1.38, 0.03),
        variant === 'bastion' ? trim : hull,
      );
      panel.position.set(side * 0.62, 0.86, pz);
      trackGroup.add(panel);
    }

    group.add(trackGroup);
  }

  // BASTION EXCLUSIVE: Multi-faceted V-angled Bulldozer Siege Ram-Plow
  if (variant === 'bastion') {
    const plow = loftEnemyHull(
      [
        { y: 0.14, w: 6.2, noseW: 0.85, noseZ: 4.55, cheekZ: 3.75, tailW: 5.8, tailZ: 3.25 },
        { y: 1.05, w: 6.35, noseW: 0.95, noseZ: 4.25, cheekZ: 3.55, tailW: 5.9, tailZ: 3.1 },
        { y: 1.92, w: 5.9, noseW: 0.8, noseZ: 3.85, cheekZ: 3.3, tailW: 5.4, tailZ: 2.95 },
      ],
      trim,
    );
    const hazardBar = new THREE.Mesh(createBeveledBox(4.8, 0.14, 0.18, 0.02), hazard);
    hazardBar.position.set(0, 1.76, 3.72);
    for (const side of [-1.45, 1.45]) {
      const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.35, 10), chrome);
      ram.rotation.x = Math.PI / 2 - 0.22;
      ram.position.set(side, 1.02, 3.35);
      group.add(ram);
    }
    group.add(plow, hazardBar);
  }

  // --- Faceted Composite Wedge Turret ---
  const turret = new THREE.Group();
  turret.position.set(0, 1.74, -0.25);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.78, 0.26, 20), dark);
  ring.position.y = 0.12;
  const turretCarapace = loftEnemyHull(
    [
      { y: 0.2, w: 3.25, noseW: 1.35, noseZ: 2.05, cheekZ: 1.35, tailW: 2.45, tailZ: -2.25 },
      { y: 0.72, w: 3.55, noseW: 1.48, noseZ: 2.35, cheekZ: 1.52, tailW: 2.65, tailZ: -2.45 },
      { y: 1.18, w: 2.85, noseW: 1.18, noseZ: 1.65, cheekZ: 1.12, tailW: 2.15, tailZ: -2.05 },
    ],
    hull,
  );
  const mantlet = new THREE.Mesh(createBeveledBox(1.48, 0.74, 0.88, 0.05), dark);
  mantlet.position.set(0, 0.68, 2.05);
  turret.add(ring, turretCarapace, mantlet);
  for (const side of [-1, 1]) {
    const tankDecal = makeHullDecalMesh('hostile_hvy', 0.68, 0.34);
    tankDecal.position.set(side * 1.66, 0.72, -0.35);
    tankDecal.rotation.y = side * (Math.PI / 2);
    tankDecal.rotation.z = side * -0.18;
    turret.add(tankDecal);
  }

  if (variant === 'sniper') {
    // LONGBOW EXCLUSIVE: Twin-Fork Electromagnetic Railgun Accelerator + Laser Mast
    const spine = new THREE.Mesh(createBeveledBox(0.34, 0.28, 7.6, 0.03), dark);
    spine.position.set(0, 0.68, 5.6);
    const plasmaCore = new THREE.Mesh(createBeveledBox(0.11, 0.12, 7.4), glow);
    plasmaCore.position.set(0, 0.68, 5.7);
    turret.add(spine, plasmaCore);

    for (const side of [-1, 1]) {
      const railBlade = new THREE.Mesh(createBeveledBox(0.13, 0.3, 7.9, 0.02), chrome);
      railBlade.position.set(side * 0.24, 0.68, 5.85);
      turret.add(railBlade);
    }
    for (let i = 0; i < 5; i++) {
      const clamp = new THREE.Mesh(createBeveledBox(0.68, 0.12, 0.18, 0.02), dark);
      clamp.position.set(0, 0.84, 3.1 + i * 1.45);
      turret.add(clamp);
    }

    // Articulated Tri-Lens Laser Designator Mast
    const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.45, 10), dark);
    mastBase.position.set(-0.98, 1.38, -0.85);
    const mastStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.1, 8), dark);
    mastStrut.position.set(-0.98, 2.45, -0.85);
    const sensorPod = loftEnemyHull(
      [
        { y: 3.32, w: 0.72, noseW: 0.38, noseZ: -0.45, cheekZ: -0.58, tailZ: -1.22 },
        { y: 3.74, w: 0.64, noseW: 0.32, noseZ: -0.5, cheekZ: -0.62, tailZ: -1.18 },
      ],
      trim,
    );
    sensorPod.position.x = -0.98;
    const mainLens = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 14), glow);
    mainLens.rotation.x = Math.PI / 2;
    mainLens.position.set(-0.98, 3.53, -0.42);
    turret.add(mastBase, mastStrut, sensorPod, mainLens);
  } else {
    // T-90 Raider & Bastion Heavy Cannon Barrel
    const barrelLen = variant === 'bastion' ? 4.8 : 5.6;
    const barrelRad = variant === 'bastion' ? 0.24 : 0.19;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelRad * 0.9, barrelRad * 1.15, barrelLen, 16),
      dark,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.68, 2.2 + barrelLen * 0.5);

    const evacuator = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelRad * 1.55, barrelRad * 1.55, 1.25, 16),
      trim,
    );
    evacuator.rotation.x = Math.PI / 2;
    evacuator.position.set(0, 0.68, 4.2);

    const muzzleBrake = new THREE.Mesh(
      new THREE.CylinderGeometry(barrelRad * 1.45, barrelRad * 1.45, 0.65, 16),
      chrome,
    );
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.68, 2.2 + barrelLen + 0.15);
    turret.add(barrel, evacuator, muzzleBrake);
  }

  // Gunner Sight & CITV Thermal Viewer
  const gpsBox = new THREE.Mesh(createBeveledBox(0.56, 0.38, 0.52, 0.03), dark);
  gpsBox.position.set(0.92, 1.32, 0.72);
  const gpsOptic = new THREE.Mesh(createBeveledBox(0.36, 0.18, 0.08), glow);
  gpsOptic.position.set(0.92, 1.32, 0.98);
  turret.add(gpsBox, gpsOptic);

  for (const side of [-1, 1]) {
    for (let tubeIdx = 0; tubeIdx < 3; tubeIdx++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.36, 8), dark);
      tube.rotation.x = -0.42;
      tube.rotation.z = side * (0.35 + tubeIdx * 0.12);
      tube.position.set(side * (1.42 + tubeIdx * 0.1), 1.04, 0.15 + tubeIdx * 0.24);
      turret.add(tube);
    }
  }

  group.add(turret);
  setShadows(group);
  return { group, turret, flashMats: [hull, trim, dark] };
}

// ---------------------------------------------------------------------------
// 2. High-Detail Faceted Bipedal Combat Mechs (Hound, Goliath, Jackal, Mender)
// ---------------------------------------------------------------------------
export function createMechMesh(
  p: Palette,
  heavy: boolean,
  variant?: 'mech' | 'heavy' | 'jackal' | 'mender',
): MechMesh {
  const actualVariant = variant ?? (heavy ? 'heavy' : 'mech');
  const s = heavy ? 1.72 : actualVariant === 'jackal' ? 0.94 : 1.0;
  const { hull, trim, dark, chrome, hazard, tread, glow } = makeMats(p);
  const group = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const stanceRoll = 0.05;

  // --- Sculpted Pelvis & Tassets ---
  const pelvis = new THREE.Mesh(createBeveledBox(1.42 * s, 0.48 * s, 1.02 * s, 0.04 * s), dark);
  pelvis.position.y = 2.66 * s;
  const codplate = loftEnemyHull(
    [
      { y: 2.24 * s, w: 0.48 * s, noseW: 0.2 * s, noseZ: 0.72 * s, cheekZ: 0.56 * s, tailZ: 0.18 * s },
      { y: 2.62 * s, w: 0.68 * s, noseW: 0.28 * s, noseZ: 0.86 * s, cheekZ: 0.66 * s, tailZ: 0.2 * s },
      { y: 2.88 * s, w: 0.58 * s, noseW: 0.24 * s, noseZ: 0.68 * s, cheekZ: 0.54 * s, tailZ: 0.18 * s },
    ],
    hull,
  );
  group.add(pelvis, codplate);

  for (const side of [-1, 1]) {
    const tasset = loftEnemyHull(
      [
        { y: -0.44 * s, w: 0.16 * s, noseW: 0.08 * s, noseZ: 0.48 * s, cheekZ: 0.36 * s, tailZ: -0.46 * s },
        { y: 0.14 * s, w: 0.22 * s, noseW: 0.1 * s, noseZ: 0.54 * s, cheekZ: 0.42 * s, tailZ: -0.5 * s },
      ],
      trim,
    );
    tasset.position.set(side * 0.84 * s, 2.6 * s, 0.04 * s);
    tasset.rotation.z = side * 0.24;
    group.add(tasset);
  }

  // --- Articulated A-Stance Leg Assemblies ---
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.92 * s, 2.55 * s, 0);
    hip.rotation.z = side * stanceRoll;

    const hipActuator = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 0.42 * s, 14), dark);
    hipActuator.rotation.z = Math.PI / 2;
    const hipHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.18 * s, 0.48 * s, 12), chrome);
    hipHub.rotation.z = Math.PI / 2;
    hip.add(hipActuator, hipHub);

    const thighFrame = new THREE.Mesh(createBeveledBox(0.38 * s, 1.44 * s, 0.46 * s, 0.03 * s), dark);
    thighFrame.position.y = -0.74 * s;
    const thighCarapace = loftEnemyHull(
      [
        { y: -1.36 * s, w: 0.52 * s, noseW: 0.22 * s, noseZ: 0.38 * s, cheekZ: 0.26 * s, tailZ: -0.18 * s },
        { y: -0.62 * s, w: 0.74 * s, noseW: 0.3 * s, noseZ: 0.48 * s, cheekZ: 0.34 * s, tailZ: -0.24 * s },
        { y: -0.08 * s, w: 0.62 * s, noseW: 0.26 * s, noseZ: 0.36 * s, cheekZ: 0.26 * s, tailZ: -0.2 * s },
      ],
      hull,
    );
    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * s, 0.065 * s, 1.15 * s, 10), chrome);
    pistonRod.position.set(0, -0.78 * s, -0.28 * s);
    hip.add(thighFrame, thighCarapace, pistonRod);

    // Articulated Knee Joint & Chevron Spike Shield
    const kneeGroup = new THREE.Group();
    kneeGroup.position.y = -1.48 * s;
    const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * s, 0.34 * s, 0.54 * s, 14), dark);
    kneeJoint.rotation.z = Math.PI / 2;
    const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * s, 0.19 * s, 0.6 * s, 12), chrome);
    kneeCap.rotation.z = Math.PI / 2;
    const kneeShield = loftEnemyHull(
      [
        { y: -0.26 * s, w: 0.5 * s, noseW: 0.18 * s, noseZ: 0.48 * s, cheekZ: 0.32 * s, tailZ: 0.08 * s },
        { y: 0.08 * s, w: 0.64 * s, noseW: 0.22 * s, noseZ: 0.62 * s, cheekZ: 0.4 * s, tailZ: 0.1 * s },
        { y: 0.38 * s, w: 0.44 * s, noseW: 0.14 * s, noseZ: 0.42 * s, cheekZ: 0.28 * s, tailZ: 0.1 * s },
      ],
      trim,
    );
    kneeGroup.add(kneeJoint, kneeCap, kneeShield);

    // Flared Shin Greave & Calf Thruster
    const shinFrame = new THREE.Mesh(createBeveledBox(0.42 * s, 1.12 * s, 0.48 * s, 0.03 * s), dark);
    shinFrame.position.set(0, -0.52 * s, 0.04 * s);
    const shinGreave = loftEnemyHull(
      [
        { y: -0.96 * s, w: 0.84 * s, noseW: 0.32 * s, noseZ: 0.52 * s, cheekZ: 0.38 * s, tailZ: -0.22 * s },
        { y: -0.5 * s, w: 0.74 * s, noseW: 0.28 * s, noseZ: 0.48 * s, cheekZ: 0.34 * s, tailZ: -0.18 * s },
        { y: -0.12 * s, w: 0.56 * s, noseW: 0.22 * s, noseZ: 0.36 * s, cheekZ: 0.26 * s, tailZ: -0.14 * s },
      ],
      hull,
    );
    const calfThruster = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.24 * s, 0.56 * s, 12), dark);
    calfThruster.rotation.x = -0.28;
    calfThruster.position.set(0, -0.46 * s, -0.26 * s);
    const thrusterRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.19 * s, 0.12 * s, 12), glow);
    thrusterRing.rotation.x = -0.28;
    thrusterRing.position.set(0, -0.72 * s, -0.34 * s);
    kneeGroup.add(shinFrame, shinGreave, calfThruster, thrusterRing);

    // Articulated Ankle & Splayed Talons
    const ankleGroup = new THREE.Group();
    ankleGroup.position.set(0, -0.96 * s, 0.08 * s);
    ankleGroup.rotation.z = -side * stanceRoll;
    const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 10, 10), dark);
    const footSole = new THREE.Mesh(createBeveledBox(0.92 * s, 0.22 * s, 1.42 * s, 0.03 * s), tread);
    footSole.position.set(0, -0.1 * s, 0.14 * s);
    for (const toeSide of [-1, 1]) {
      const talon = loftEnemyHull(
        [
          { y: -0.18 * s, w: 0.34 * s, noseW: 0.14 * s, noseZ: 1.18 * s, cheekZ: 0.98 * s, tailZ: 0.46 * s },
          { y: 0.08 * s, w: 0.28 * s, noseW: 0.1 * s, noseZ: 0.98 * s, cheekZ: 0.84 * s, tailZ: 0.44 * s },
        ],
        hull,
      );
      talon.position.x = toeSide * 0.24 * s;
      talon.rotation.y = toeSide * -0.1;
      ankleGroup.add(talon);
    }
    const heelSpur = new THREE.Mesh(createBeveledBox(0.58 * s, 0.24 * s, 0.48 * s, 0.03 * s), dark);
    heelSpur.position.set(0, -0.08 * s, -0.58 * s);
    heelSpur.rotation.x = -0.22;
    ankleGroup.add(ankle, footSole, heelSpur);

    kneeGroup.add(ankleGroup);
    hip.add(kneeGroup);
    hip.userData.knee = kneeGroup;
    hip.userData.ankle = ankleGroup;

    group.add(hip);
    legs.push(hip);
  }

  // --- Faceted V-Tapered Hostile Torso & Predatory Head ---
  const torso = new THREE.Group();
  torso.position.y = 2.94 * s;

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.62 * s, 0.72 * s, 0.4 * s, 18), dark);
  waist.position.y = 0.16 * s;
  const spineCore = new THREE.Mesh(createBeveledBox(1.18 * s, 1.48 * s, 1.12 * s, 0.04 * s), dark);
  spineCore.position.set(0, 0.88 * s, -0.04 * s);

  const chestCarapace = loftEnemyHull(
    [
      { y: 0.16 * s, w: 1.18 * s, noseW: 0.34 * s, noseZ: 0.68 * s, cheekZ: 0.5 * s, tailW: 0.78 * s, tailZ: -0.68 * s },
      { y: 0.62 * s, w: 1.76 * s, noseW: 0.44 * s, noseZ: 1.06 * s, cheekZ: 0.78 * s, tailW: 1.08 * s, tailZ: -0.84 * s },
      { y: 1.08 * s, w: 2.24 * s, noseW: 0.48 * s, noseZ: 1.24 * s, cheekZ: 0.92 * s, tailW: 1.32 * s, tailZ: -0.94 * s, yFront: -0.06 * s },
      { y: 1.54 * s, w: 1.98 * s, noseW: 0.4 * s, noseZ: 0.92 * s, cheekZ: 0.7 * s, tailW: 1.18 * s, tailZ: -0.86 * s, yFront: -0.08 * s },
      { y: 1.82 * s, w: 1.38 * s, noseW: 0.32 * s, noseZ: 0.52 * s, cheekZ: 0.4 * s, tailW: 0.92 * s, tailZ: -0.66 * s },
    ],
    hull,
  );

  const sternumProw = loftEnemyHull(
    [
      { y: 0.58 * s, w: 0.78 * s, noseW: 0.28 * s, noseZ: 1.28 * s, cheekZ: 1.04 * s, tailZ: 0.35 * s },
      { y: 1.46 * s, w: 0.98 * s, noseW: 0.34 * s, noseZ: 1.04 * s, cheekZ: 0.84 * s, tailZ: 0.22 * s },
    ],
    trim,
  );
  const coreEye = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.12 * s, 10), glow);
  coreEye.rotation.x = Math.PI / 2;
  coreEye.position.set(0, 0.96 * s, 1.24 * s);
  torso.add(waist, spineCore, chestCarapace, sternumProw, coreEye);

  // Predatory Mono-Eye / Horned Syndicate Helmet
  const helm = loftEnemyHull(
    [
      { y: 1.84 * s, w: 0.76 * s, noseW: 0.24 * s, noseZ: 0.74 * s, cheekZ: 0.52 * s, tailZ: -0.34 * s },
      { y: 2.14 * s, w: 0.94 * s, noseW: 0.28 * s, noseZ: 0.88 * s, cheekZ: 0.62 * s, tailZ: -0.44 * s },
      { y: 2.42 * s, w: 0.68 * s, noseW: 0.2 * s, noseZ: 0.58 * s, cheekZ: 0.44 * s, tailZ: -0.36 * s },
    ],
    hull,
  );
  const visorSlot = new THREE.Mesh(createBeveledBox(0.72 * s, 0.14 * s, 0.14 * s), dark);
  visorSlot.position.set(0, 2.12 * s, 0.78 * s);
  const cyclopsEye = new THREE.Mesh(createBeveledBox(0.58 * s, 0.09 * s, 0.14 * s), glow);
  cyclopsEye.position.set(0, 2.12 * s, 0.82 * s);
  torso.add(helm, visorSlot, cyclopsEye);

  if (heavy) {
    // Goliath Twin Swept Command Horns
    for (const side of [-1, 1]) {
      const horn = loftEnemyHull(
        [
          { y: 2.24 * s, w: 0.12 * s, noseW: 0.05 * s, noseZ: 0.52 * s, cheekZ: 0.38 * s, tailZ: 0.04 * s },
          { y: 2.78 * s, w: 0.07 * s, noseW: 0.03 * s, noseZ: 0.82 * s, cheekZ: 0.68 * s, tailZ: 0.36 * s },
        ],
        trim,
      );
      horn.position.x = side * 0.36 * s;
      horn.rotation.z = side * -0.38;
      torso.add(horn);
    }
  } else {
    const commsBlade = new THREE.Mesh(createBeveledBox(0.06 * s, 0.72 * s, 0.22 * s), chrome);
    commsBlade.position.set(-0.36 * s, 2.58 * s, 0.08 * s);
    commsBlade.rotation.z = 0.22;
    commsBlade.rotation.x = -0.28;
    torso.add(commsBlade);
  }

  // --- Dorsal Variant Equipment (Standard Jetpack vs Jackal Vault vs Mender Nano-Array) ---
  if (actualVariant === 'jackal') {
    // JACKAL EXCLUSIVE: Armored Salvage Vault & Credit Canisters (replaces plain orange box!)
    const vault = loftEnemyHull(
      [
        { y: 0.42 * s, w: 1.95 * s, noseW: 1.45 * s, noseZ: -0.68 * s, cheekZ: -0.82 * s, tailZ: -1.88 * s },
        { y: 1.38 * s, w: 2.18 * s, noseW: 1.65 * s, noseZ: -0.72 * s, cheekZ: -0.88 * s, tailZ: -2.04 * s },
        { y: 2.12 * s, w: 1.82 * s, noseW: 1.35 * s, noseZ: -0.66 * s, cheekZ: -0.8 * s, tailZ: -1.78 * s },
      ],
      hazard,
    );
    const beacon = new THREE.Mesh(createBeveledBox(1.52 * s, 0.18 * s, 0.22 * s), glow);
    beacon.position.set(0, 2.18 * s, -1.32 * s);
    for (const side of [-0.68 * s, 0.68 * s]) {
      const clampStrap = new THREE.Mesh(createBeveledBox(0.22 * s, 1.78 * s, 1.38 * s, 0.02 * s), dark);
      clampStrap.position.set(side, 1.28 * s, -1.34 * s);
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * s, 0.26 * s, 1.25 * s, 12), chrome);
      canister.position.set(side * 1.68, 1.24 * s, -1.32 * s);
      torso.add(clampStrap, canister);
    }
    torso.add(vault, beacon);
  } else if (actualVariant === 'mender') {
    // MENDER EXCLUSIVE: Dual Dorsal Nano-Repair Pylons, Gyro Rings & Levitating Crystal
    const pack = loftEnemyHull(
      [
        { y: 0.52 * s, w: 1.48 * s, noseW: 0.92 * s, noseZ: -0.68 * s, cheekZ: -0.8 * s, tailZ: -1.48 * s },
        { y: 1.56 * s, w: 1.62 * s, noseW: 1.04 * s, noseZ: -0.72 * s, cheekZ: -0.86 * s, tailZ: -1.62 * s },
      ],
      dark,
    );
    torso.add(pack);
    for (const side of [-1, 1]) {
      const pylon = loftEnemyHull(
        [
          { y: 1.42 * s, w: 0.26 * s, noseW: 0.14 * s, noseZ: -0.78 * s, cheekZ: -0.88 * s, tailZ: -1.38 * s },
          { y: 2.68 * s, w: 0.18 * s, noseW: 0.1 * s, noseZ: -0.96 * s, cheekZ: -1.06 * s, tailZ: -1.52 * s },
        ],
        trim,
      );
      pylon.position.x = side * 0.72 * s;
      pylon.rotation.z = side * -0.18;
      const gyro = new THREE.Mesh(new THREE.TorusGeometry(0.68 * s, 0.055 * s, 8, 22), glow);
      gyro.position.set(0, 2.48 * s, -1.18 * s);
      gyro.rotation.y = side * 0.58;
      gyro.rotation.x = 0.35;
      torso.add(pylon, gyro);
    }
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32 * s, 0), glow);
    crystal.position.set(0, 2.48 * s, -1.18 * s);
    torso.add(crystal);
  } else {
    // Standard Hound & Goliath Twin Faceted Jump Nacelles
    for (const side of [-0.58 * s, 0.58 * s]) {
      const nacelle = loftEnemyHull(
        [
          { y: 0.42 * s, w: 0.52 * s, noseW: 0.3 * s, noseZ: -0.68 * s, cheekZ: -0.8 * s, tailZ: -1.52 * s },
          { y: 1.24 * s, w: 0.62 * s, noseW: 0.36 * s, noseZ: -0.74 * s, cheekZ: -0.88 * s, tailZ: -1.68 * s },
          { y: 1.72 * s, w: 0.46 * s, noseW: 0.28 * s, noseZ: -0.66 * s, cheekZ: -0.78 * s, tailZ: -1.42 * s },
        ],
        dark,
      );
      nacelle.position.x = side;
      const ventGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.24 * s, 0.12 * s, 12), glow);
      ventGlow.position.set(side, 0.34 * s, -1.28 * s);
      torso.add(nacelle, ventGlow);
    }
  }

  // --- Faceted Winged Shoulder Pauldrons & Weapon Arms ---
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 1.56 * s, 1.24 * s, 0);

    const pauldron = loftEnemyHull(
      [
        { y: -0.3 * s, w: 0.88 * s, noseW: 0.42 * s, noseZ: 0.64 * s, cheekZ: 0.48 * s, tailZ: -0.64 * s },
        { y: 0.18 * s, w: 1.08 * s, noseW: 0.52 * s, noseZ: 0.76 * s, cheekZ: 0.58 * s, tailZ: -0.76 * s },
        { y: 0.56 * s, w: 0.74 * s, noseW: 0.34 * s, noseZ: 0.54 * s, cheekZ: 0.42 * s, tailZ: -0.54 * s },
      ],
      hull,
    );
    pauldron.position.set(side * 0.12 * s, 0.12 * s, 0);
    pauldron.rotation.z = side * -0.22;

    const wingFin = loftEnemyHull(
      [
        { y: 0.24 * s, w: 0.14 * s, noseW: 0.06 * s, noseZ: 0.48 * s, cheekZ: 0.34 * s, tailZ: -0.58 * s },
        { y: 0.82 * s, w: 0.08 * s, noseW: 0.04 * s, noseZ: 0.18 * s, cheekZ: 0.08 * s, tailZ: -0.82 * s },
      ],
      trim,
    );
    wingFin.position.set(side * 0.48 * s, 0.18 * s, -0.04 * s);
    wingFin.rotation.z = side * -0.36;
    arm.add(pauldron, wingFin);

    const bicep = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.25 * s, 0.92 * s, 12), dark);
    bicep.position.set(side * 0.08 * s, -0.58 * s, 0);
    const bicepPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 0.9 * s, 10), chrome);
    bicepPiston.position.set(side * 0.08 * s, -0.58 * s, 0.2 * s);
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 0.56 * s, 14), dark);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(side * 0.08 * s, -1.06 * s, 0);
    arm.add(bicep, bicepPiston, elbow);

    const gunHousing = loftEnemyHull(
      [
        { y: -1.36 * s, w: 0.62 * s, noseW: 0.38 * s, noseZ: 1.92 * s, cheekZ: 1.72 * s, tailZ: 0.12 * s },
        { y: -0.78 * s, w: 0.72 * s, noseW: 0.44 * s, noseZ: 2.02 * s, cheekZ: 1.82 * s, tailZ: 0.08 * s },
      ],
      dark,
    );
    gunHousing.position.x = side * 0.08 * s;
    arm.add(gunHousing);

    if (heavy) {
      // Goliath Heavy Siege Railcannon + 6-Cell Shoulder Missile Silo
      const heavyBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.25 * s, 3.6 * s, 16), dark);
      heavyBarrel.rotation.x = Math.PI / 2;
      heavyBarrel.position.set(side * 0.08 * s, -1.06 * s, 3.5 * s);
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 1.45 * s, 14), trim);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(side * 0.08 * s, -1.06 * s, 2.55 * s);
      const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 0.58 * s, 14), chrome);
      muzzleBrake.rotation.x = Math.PI / 2;
      muzzleBrake.position.set(side * 0.08 * s, -1.06 * s, 5.4 * s);
      arm.add(heavyBarrel, shroud, muzzleBrake);

      const missilePod = loftEnemyHull(
        [
          { y: 0.66 * s, w: 1.08 * s, noseW: 0.86 * s, noseZ: 0.88 * s, cheekZ: 0.76 * s, tailZ: -0.72 * s },
          { y: 1.48 * s, w: 1.16 * s, noseW: 0.92 * s, noseZ: 0.92 * s, cheekZ: 0.8 * s, tailZ: -0.76 * s },
        ],
        dark,
      );
      arm.add(missilePod);
      for (let r = 0; r < 2; r++) {
        for (let c = -1; c <= 1; c++) {
          const warhead = new THREE.Mesh(new THREE.SphereGeometry(0.085 * s, 8, 8), glow);
          warhead.position.set(c * 0.3 * s, (0.9 + r * 0.34) * s, 0.92 * s);
          arm.add(warhead);
        }
      }
    } else if (actualVariant === 'mender') {
      // Mender Twin Arc-Repair Emitter Lances
      const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.16 * s, 2.2 * s, 12), chrome);
      lance.rotation.x = Math.PI / 2;
      lance.position.set(side * 0.08 * s, -1.06 * s, 2.75 * s);
      const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.22 * s, 0.04 * s, 8, 16), glow);
      emitterRing.position.set(side * 0.08 * s, -1.06 * s, 3.65 * s);
      arm.add(lance, emitterRing);
    } else {
      // Hound & Jackal Dual Rapid-Fire Autocannons
      for (const barrelSide of [-0.18 * s, 0.18 * s]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * s, 0.12 * s, 2.55 * s, 12), dark);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(side * 0.08 * s + barrelSide, -1.06 * s, 2.85 * s);
        const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.12 * s, 0.32 * s, 12), chrome);
        flashHider.rotation.x = Math.PI / 2;
        flashHider.position.set(side * 0.08 * s + barrelSide, -1.06 * s, 4.2 * s);
        arm.add(barrel, flashHider);
      }
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * s, 0.34 * s, 0.42 * s, 14), trim);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(side * 0.46 * s, -1.06 * s, 0.72 * s);
      arm.add(drum);
    }

    torso.add(arm);
  }

  group.add(torso);
  setShadows(group);
  return { group, torso, legs, flashMats: [hull, trim, dark] };
}

// ---------------------------------------------------------------------------
// 3. High-Detail Ember Sapper (Demolition Drone)
// ---------------------------------------------------------------------------
export function createSapperMesh(p: Palette): SapperMesh {
  const { hull, trim, dark, chrome, tread, glow } = makeMats(p);
  const group = new THREE.Group();
  const torso = new THREE.Group();

  const chassis = loftEnemyHull(
    [
      { y: 0.38, w: 2.3, noseW: 0.9, noseZ: 2.15, cheekZ: 1.75, tailZ: -1.85 },
      { y: 0.92, w: 2.75, noseW: 1.15, noseZ: 2.45, cheekZ: 1.95, tailZ: -1.98 },
      { y: 1.28, w: 2.2, noseW: 0.85, noseZ: 1.85, cheekZ: 1.5, tailZ: -1.72 },
    ],
    hull,
  );
  torso.add(chassis);

  const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.85, 6), dark);
  warhead.rotation.x = Math.PI / 2;
  warhead.position.set(0, 0.82, 2.85);
  const detonatorSpike = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.85, 8), chrome);
  detonatorSpike.rotation.x = Math.PI / 2;
  detonatorSpike.position.set(0, 0.82, 3.95);
  torso.add(warhead, detonatorSpike);

  for (const side of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.4, 16), trim);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(side * 1.62, 0.72, -0.15);
    torso.add(drum);
    for (const off of [-0.68, 0.68]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.14, 16), glow);
      band.rotation.x = Math.PI / 2;
      band.position.set(side * 1.62, 0.72, off - 0.15);
      torso.add(band);
    }
  }

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), glow);
  core.position.set(0, 1.38, 0.45);
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const bar = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 6, 12, Math.PI), chrome);
    bar.rotation.x = Math.PI / 2;
    bar.rotation.y = angle;
    bar.position.set(0, 1.38, 0.45);
    torso.add(bar);
  }
  torso.add(core);

  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(createBeveledBox(0.84, 0.56, 3.8), tread);
    track.position.set(side * 1.32, 0.3, 0);
    for (let w = -1.2; w <= 1.25; w += 0.8) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.9, 12), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.32, 0.28, w);
      group.add(wheel);
    }
    group.add(track);
  }

  group.add(torso);
  setShadows(group);
  return { group, torso, flashMats: [hull, trim, dark] };
}

// ---------------------------------------------------------------------------
// 4. High-Detail Wisp Skimmer (Stealth Hover Gunship)
// ---------------------------------------------------------------------------
export function createSkimmerMesh(p: Palette): TankMesh {
  const { hull, trim, dark, chrome, glow } = makeMats(p);
  const group = new THREE.Group();
  const turret = new THREE.Group();

  const fuselage = loftEnemyHull(
    [
      { y: 0.68, w: 1.35, noseW: 0.24, noseZ: 2.65, cheekZ: 1.65, tailW: 0.72, tailZ: -2.05 },
      { y: 1.04, w: 1.72, noseW: 0.28, noseZ: 2.95, cheekZ: 1.85, tailW: 0.92, tailZ: -2.25 },
      { y: 1.36, w: 1.18, noseW: 0.2, noseZ: 2.15, cheekZ: 1.35, tailW: 0.64, tailZ: -1.85 },
    ],
    hull,
  );
  const canopy = loftEnemyHull(
    [
      { y: 1.28, w: 0.72, noseW: 0.18, noseZ: 1.65, cheekZ: 1.1, tailZ: -0.55 },
      { y: 1.56, w: 0.52, noseW: 0.14, noseZ: 1.15, cheekZ: 0.75, tailZ: -0.45 },
    ],
    glow,
  );
  group.add(fuselage, canopy);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(createBeveledBox(0.95, 0.12, 0.72, 0.02), trim);
    wing.position.set(side * 1.1, 1.0, 0);
    const duct = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.22, 8, 20), dark);
    duct.rotation.x = Math.PI / 2;
    duct.position.set(side * 1.92, 0.98, 0);
    const ductCowling = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.36, 20, 1, true), hull);
    ductCowling.position.set(side * 1.92, 0.98, 0);
    const rotorBlade1 = new THREE.Mesh(createBeveledBox(2.05, 0.07, 0.2), chrome);
    rotorBlade1.position.copy(duct.position);
    const rotorBlade2 = new THREE.Mesh(createBeveledBox(0.2, 0.07, 2.05), chrome);
    rotorBlade2.position.copy(duct.position);
    const liftRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.055, 6, 16), glow);
    liftRing.rotation.x = Math.PI / 2;
    liftRing.position.copy(duct.position);
    group.add(wing, duct, ductCowling, rotorBlade1, rotorBlade2, liftRing);
  }

  turret.position.y = 0.72;
  const gimbalHousing = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), dark);
  gimbalHousing.position.z = 1.75;
  const sensorLens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 12), glow);
  sensorLens.rotation.x = Math.PI / 2;
  sensorLens.position.set(0, 0, 1.92);
  turret.add(gimbalHousing, sensorLens);

  group.add(turret);
  setShadows(group);
  return { group, turret, flashMats: [hull, trim, dark] };
}

// ---------------------------------------------------------------------------
// 4b. Mono-Eye Mobile Suits (MS-06 Zaku Trooper & MS-09 Rick Dom)
// ---------------------------------------------------------------------------
export function createZakuMesh(p: Palette): MechMesh {
  const { hull, dark, chrome, tread, glow } = makeMats(p);
  const chestMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(p.hull).multiplyScalar(0.58),
    roughness: 0.42,
    metalness: 0.38,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(p.hull).lerp(new THREE.Color(0xc8d8b0), 0.25),
    roughness: 0.46,
    metalness: 0.35,
  });
  const visorBlack = new THREE.MeshStandardMaterial({ color: 0x090c0e, roughness: 0.5, metalness: 0.3 });
  const heatHawkGlow = new THREE.MeshStandardMaterial({
    color: 0xff8c24,
    emissive: 0xff6210,
    emissiveIntensity: 2.8,
    toneMapped: false,
  });

  const group = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const stanceRoll = 0.165; // Aggressive wide Zeon A-stance!

  // Zaku Skirt Armor + Waist Power Cables + Hip-Stowed Heat Hawk
  const pelvis = new THREE.Mesh(createBeveledBox(1.42, 0.52, 1.02, 0.05), hull);
  pelvis.position.y = 3.04;
  pelvis.rotation.x = -0.06;
  const crotchBlock = loftEnemyHull(
    [
      { y: 2.62, w: 0.44, noseW: 0.26, noseZ: 0.68, cheekZ: 0.54, tailZ: -0.48 },
      { y: 3.2, w: 0.5, noseW: 0.3, noseZ: 0.74, cheekZ: 0.6, tailZ: -0.52 },
    ],
    dark,
  );
  group.add(pelvis, crotchBlock);

  for (const side of [-1, 1]) {
    const frontSkirt = new THREE.Mesh(createBeveledBox(0.54, 0.62, 0.16, 0.03), hull);
    frontSkirt.position.set(side * 0.48, 2.86, 0.52);
    frontSkirt.rotation.x = -0.2;
    frontSkirt.rotation.z = side * 0.08;
    const sideSkirt = new THREE.Mesh(createBeveledBox(0.18, 0.64, 0.88, 0.03), hull);
    sideSkirt.position.set(side * 0.86, 2.88, 0);
    sideSkirt.rotation.z = side * 0.24;
    const waistCable = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.075, 8, 16, Math.PI * 0.9), cableMat);
    waistCable.rotation.x = Math.PI / 2;
    waistCable.rotation.z = side === 1 ? -0.3 : Math.PI - 0.3;
    waistCable.position.set(side * 0.32, 3.24, 0.18);
    group.add(frontSkirt, sideSkirt, waistCable);
  }

  // Stowed Heat Hawk Battle Axe on left hip
  const hawkShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 8), dark);
  hawkShaft.position.set(1.02, 2.82, -0.05);
  hawkShaft.rotation.x = 0.48;
  const hawkBlade = new THREE.Mesh(createBeveledBox(0.06, 0.38, 0.32), heatHawkGlow);
  hawkBlade.position.set(1.04, 3.19, 0.26);
  hawkBlade.rotation.x = 0.48;
  group.add(hawkShaft, hawkBlade);

  // Humanoid Flared Zaku Legs in Wide Athletic Combat Stance
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.72, 2.98, side === 1 ? 0.1 : -0.08);
    hip.rotation.order = 'YXZ';
    hip.rotation.y = side * 0.2;
    hip.rotation.z = side * stanceRoll;
    hip.rotation.x = -0.14;

    const thigh = loftEnemyHull(
      [
        { y: -1.32, w: 0.58, noseW: 0.34, noseZ: 0.36, cheekZ: 0.28, tailZ: -0.32 },
        { y: -0.58, w: 0.68, noseW: 0.4, noseZ: 0.42, cheekZ: 0.32, tailZ: -0.36 },
        { y: -0.06, w: 0.6, noseW: 0.34, noseZ: 0.36, cheekZ: 0.28, tailZ: -0.32 },
      ],
      hull,
    );
    hip.add(thigh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -1.34, 0);
    kneeGroup.rotation.x = 0.26;

    const kneePad = loftEnemyHull(
      [
        { y: -0.32, w: 0.44, noseW: 0.24, noseZ: 0.5, cheekZ: 0.38, tailZ: 0.08 },
        { y: 0.28, w: 0.48, noseW: 0.26, noseZ: 0.54, cheekZ: 0.42, tailZ: 0.08 },
      ],
      dark,
    );
    const calf = loftEnemyHull(
      [
        { y: -1.34, w: 0.88, noseW: 0.48, noseZ: 0.46, cheekZ: 0.36, tailZ: -0.52 },
        { y: -0.78, w: 0.96, noseW: 0.52, noseZ: 0.5, cheekZ: 0.4, tailZ: -0.58 },
        { y: -0.12, w: 0.62, noseW: 0.34, noseZ: 0.36, cheekZ: 0.28, tailZ: -0.36 },
      ],
      hull,
    );
    const legCable = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 12, Math.PI), cableMat);
    legCable.rotation.y = Math.PI / 2;
    legCable.position.set(0, -0.18, -0.34);
    kneeGroup.add(kneePad, calf, legCable);

    const ankleGroup = new THREE.Group();
    ankleGroup.position.set(0, -1.36, 0);
    ankleGroup.rotation.order = 'ZXY';
    ankleGroup.rotation.z = -side * stanceRoll;
    ankleGroup.rotation.x = -0.12;

    const boot = loftEnemyHull(
      [
        { y: -0.32, w: 0.78, noseW: 0.5, noseZ: 1.08, cheekZ: 0.88, tailZ: -0.44 },
        { y: 0.04, w: 0.66, noseW: 0.42, noseZ: 0.78, cheekZ: 0.62, tailZ: -0.38 },
      ],
      dark,
    );
    const sole = new THREE.Mesh(createBeveledBox(0.8, 0.1, 1.48), tread);
    sole.position.set(0, -0.29, 0.28);
    ankleGroup.add(boot, sole);

    kneeGroup.add(ankleGroup);
    hip.add(kneeGroup);
    hip.userData.knee = kneeGroup;
    hip.userData.ankle = ankleGroup;
    group.add(hip);
    legs.push(hip);
  }

  // Torso + Iconic Mono-Eye Zaku Head + Spiked Pauldron & Shoulder Shield + 120mm Drum Machine Gun
  const torso = new THREE.Group();
  torso.position.y = 3.3;
  torso.userData.baseY = 3.3;
  torso.rotation.x = 0.08; // Aggressive forward combat lean!

  const chest = loftEnemyHull(
    [
      { y: 0.02, w: 1.24, noseW: 0.68, noseZ: 0.62, cheekZ: 0.5, tailZ: -0.56 },
      { y: 0.78, w: 1.78, noseW: 0.94, noseZ: 0.88, cheekZ: 0.72, tailZ: -0.68 },
      { y: 1.46, w: 1.66, noseW: 0.86, noseZ: 0.72, cheekZ: 0.58, tailZ: -0.62 },
    ],
    chestMat,
  );
  const rightPecBlock = new THREE.Mesh(createBeveledBox(0.56, 0.68, 0.24, 0.03), hull);
  rightPecBlock.position.set(-0.5, 1.02, 0.74);
  const leftPecBlock = new THREE.Mesh(createBeveledBox(0.56, 0.68, 0.24, 0.03), hull);
  leftPecBlock.position.set(0.5, 1.02, 0.74);
  const backpack = new THREE.Mesh(createBeveledBox(1.08, 0.96, 0.48, 0.04), dark);
  backpack.position.set(0, 0.96, -0.78);
  torso.add(chest, rightPecBlock, leftPecBlock, backpack);

  // Iconic Zaku Mono-Eye Dome Head + Neck + Snout Cables + Commander Horn!
  const zakuNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.32, 14), dark);
  zakuNeck.position.set(0, 1.54, 0.04);
  torso.add(zakuNeck);

  const head = new THREE.Group();
  head.position.set(0, 1.76, 0.08);
  head.rotation.x = 0.12; // Menacing chin-tucked mono-eye glare!
  head.rotation.y = 0.1;
  const dome = loftEnemyHull(
    [
      { y: -0.22, w: 0.74, noseW: 0.36, noseZ: 0.48, cheekZ: 0.38, tailZ: -0.46 },
      { y: 0.08, w: 0.82, noseW: 0.4, noseZ: 0.52, cheekZ: 0.42, tailZ: -0.5 },
      { y: 0.34, w: 0.68, noseW: 0.32, noseZ: 0.42, cheekZ: 0.34, tailZ: -0.42 },
      { y: 0.48, w: 0.38, noseW: 0.18, noseZ: 0.24, cheekZ: 0.2, tailZ: -0.26 },
    ],
    hull,
  );
  const monoTrack = loftEnemyHull(
    [
      { y: 0.01, w: 0.76, noseW: 0.42, noseZ: 0.51, cheekZ: 0.43, tailZ: -0.05 },
      { y: 0.16, w: 0.76, noseW: 0.42, noseZ: 0.51, cheekZ: 0.43, tailZ: -0.05 },
    ],
    visorBlack,
  );
  const monoEye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), glow);
  monoEye.position.set(0.04, 0.085, 0.52);
  const snout = new THREE.Mesh(createBeveledBox(0.24, 0.2, 0.34, 0.03), hull);
  snout.position.set(0, -0.09, 0.46);
  const commanderHorn = loftEnemyHull(
    [
      { y: 0, w: 0.06, noseW: 0.03, noseZ: 0.12, cheekZ: 0.08, tailZ: -0.08 },
      { y: 0.58, w: 0.02, noseW: 0.01, noseZ: -0.18, cheekZ: -0.2, tailZ: -0.28 },
    ],
    hull,
  );
  commanderHorn.position.set(0, 0.36, 0.34);
  commanderHorn.rotation.x = -0.35;
  for (const sx of [-1, 1]) {
    const headCable = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 14, Math.PI * 0.85), cableMat);
    headCable.rotation.x = Math.PI / 2;
    headCable.rotation.z = sx === 1 ? -0.2 : Math.PI + 0.2;
    headCable.position.set(sx * 0.12, -0.12, 0.08);
    head.add(headCable);
  }
  head.add(dome, monoTrack, monoEye, snout, commanderHorn);
  torso.add(head);

  // Left Arm (+X): Iconic 3-Spiked Zaku Pauldron!
  // Right Arm (-X): Tall L-Shaped Zeon Shoulder Shield + 120mm Drum-Fed Zaku Machine Gun!
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 1.24, 1.28, 0);
    arm.rotation.z = side * 0.18;
    arm.rotation.x = side === -1 ? -0.12 : 0.14;

    if (side === 1) {
      const spikedPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), hull);
      spikedPauldron.position.set(0.14, -0.08, 0);
      spikedPauldron.rotation.z = -0.35;
      arm.add(spikedPauldron);
      const spikeAngles = [
        [0.48, 0.28, 0, -0.95, 0],
        [0.36, 0.12, 0.38, -0.75, 0.55],
        [0.36, 0.12, -0.38, -0.75, -0.55],
      ] as const;
      for (const [sx, sy, sz, rz, rx] of spikeAngles) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 10), hull);
        spike.position.set(sx + 0.06, sy + 0.04, sz);
        spike.rotation.z = rz;
        spike.rotation.x = rx;
        arm.add(spike);
      }
    } else {
      const shoulderBlock = new THREE.Mesh(createBeveledBox(0.58, 0.54, 0.62, 0.04), hull);
      shoulderBlock.position.set(-0.1, 0.06, 0);
      const lShield = new THREE.Mesh(createBeveledBox(0.16, 1.48, 0.92, 0.03), hull);
      lShield.position.set(-0.52, -0.14, 0.04);
      lShield.rotation.z = 0.12;
      const zakuDecal = makeHullDecalMesh('zeon_06', 0.56, 0.28);
      zakuDecal.position.set(-0.61, 0.08, 0.04);
      zakuDecal.rotation.y = -Math.PI / 2;
      zakuDecal.rotation.z = 0.12;
      arm.add(shoulderBlock, lShield, zakuDecal);
    }

    const bicep = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.78, 12), hull);
    bicep.position.set(side * 0.12, -0.54, 0);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), dark);
    elbow.position.set(side * 0.12, -0.96, 0);
    const forearm = new THREE.Mesh(createBeveledBox(0.42, 0.44, 0.88, 0.04), hull);
    forearm.position.set(side * 0.12, -1.12, 0.42);
    forearm.rotation.x = -0.24;
    const fist = new THREE.Mesh(createBeveledBox(0.28, 0.28, 0.3, 0.03), dark);
    fist.position.set(side * 0.12, -1.22, 0.94);
    arm.add(bicep, elbow, forearm, fist);

    if (side === -1) {
      // Iconic 120mm Zaku Machine Gun with Top Pan-Drum Magazine!
      const receiver = new THREE.Mesh(createBeveledBox(0.24, 0.34, 1.42, 0.03), dark);
      receiver.position.set(-0.12, -1.12, 1.48);
      const panDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.16, 18), dark);
      panDrum.position.set(-0.12, -0.88, 1.56);
      const barrelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 1.85, 12), dark);
      barrelTube.rotation.x = Math.PI / 2;
      barrelTube.position.set(-0.12, -1.08, 2.88);
      const stock = new THREE.Mesh(createBeveledBox(0.14, 0.28, 0.62, 0.02), dark);
      stock.position.set(-0.12, -1.18, 0.56);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 12), glow);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(-0.28, -0.96, 1.92);
      arm.add(receiver, panDrum, barrelTube, stock, scope);
    }

    torso.add(arm);
  }

  group.add(torso);
  setShadows(group);
  return { group, torso, legs, flashMats: [hull, chestMat, dark, chrome] };
}

export function createDomMesh(p: Palette): MechMesh {
  const { hull, dark, chrome, tread, glow } = makeMats(p);
  const obsidianChest = new THREE.MeshStandardMaterial({ color: 0x1a1724, roughness: 0.38, metalness: 0.62 });
  const crimsonTrim = new THREE.MeshStandardMaterial({ color: 0xa62436, roughness: 0.4, metalness: 0.35 });
  const scatterBeam = new THREE.MeshStandardMaterial({
    color: 0xffd23c,
    emissive: 0xffb824,
    emissiveIntensity: 2.6,
    toneMapped: false,
  });

  const group = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const s = 1.15;

  // Heavy Flared Rick Dom Battle Skirt (Purple outer + Crimson inner lining)
  const battleSkirt = loftEnemyHull(
    [
      { y: 2.25 * s, w: 2.15 * s, noseW: 1.1 * s, noseZ: 1.05 * s, cheekZ: 0.85 * s, tailZ: -1.15 * s },
      { y: 3.05 * s, w: 1.55 * s, noseW: 0.8 * s, noseZ: 0.78 * s, cheekZ: 0.62 * s, tailZ: -0.85 * s },
    ],
    hull,
  );
  const skirtLiner = new THREE.Mesh(new THREE.CylinderGeometry(0.75 * s, 1.02 * s, 0.18 * s, 18), crimsonTrim);
  skirtLiner.position.y = 2.24 * s;
  group.add(battleSkirt, skirtLiner);

  // Massive Bell-Bottom Thermonuclear Hover Legs in Wide Hover-Skate Glide Pose!
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.78 * s, 2.82 * s, side === 1 ? 0.14 : -0.12);
    hip.rotation.order = 'YXZ';
    hip.rotation.y = side * 0.22;
    hip.rotation.z = side * 0.175;
    hip.rotation.x = -0.16;

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.34 * s, 1.15 * s, 14), hull);
    thigh.position.y = -0.58 * s;
    hip.add(thigh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -1.18 * s, 0);
    kneeGroup.rotation.x = 0.28;

    const kneeArmor = new THREE.Mesh(createBeveledBox(0.56 * s, 0.52 * s, 0.58 * s, 0.04 * s), obsidianChest);
    kneeArmor.position.set(0, 0, 0.16 * s);
    const hoverBell = loftEnemyHull(
      [
        { y: -1.32 * s, w: 1.24 * s, noseW: 0.68 * s, noseZ: 0.68 * s, cheekZ: 0.54 * s, tailZ: -0.78 * s },
        { y: -0.68 * s, w: 1.08 * s, noseW: 0.58 * s, noseZ: 0.58 * s, cheekZ: 0.46 * s, tailZ: -0.64 * s },
        { y: -0.08 * s, w: 0.68 * s, noseW: 0.36 * s, noseZ: 0.38 * s, cheekZ: 0.3 * s, tailZ: -0.4 * s },
      ],
      hull,
    );
    kneeGroup.add(kneeArmor, hoverBell);

    const ankleGroup = new THREE.Group();
    ankleGroup.position.set(0, -1.34 * s, 0);
    ankleGroup.rotation.order = 'ZXY';
    ankleGroup.rotation.z = -side * 0.175;
    ankleGroup.rotation.x = -0.12;

    const hoverFoot = loftEnemyHull(
      [
        { y: -0.3 * s, w: 1.06 * s, noseW: 0.68 * s, noseZ: 1.16 * s, cheekZ: 0.94 * s, tailZ: -0.62 * s },
        { y: 0.04 * s, w: 0.88 * s, noseW: 0.56 * s, noseZ: 0.86 * s, cheekZ: 0.68 * s, tailZ: -0.48 * s },
      ],
      obsidianChest,
    );
    const sole = new THREE.Mesh(createBeveledBox(1.04 * s, 0.1 * s, 1.68 * s), tread);
    sole.position.set(0, -0.28 * s, 0.24 * s);
    ankleGroup.add(hoverFoot, sole);

    kneeGroup.add(ankleGroup);
    hip.add(kneeGroup);
    hip.userData.knee = kneeGroup;
    hip.userData.ankle = ankleGroup;
    group.add(hip);
    legs.push(hip);
  }

  // Broad Obsidian Dom Torso + Chest Scattering Beam Port + Cross-Visor Mono-Eye Head
  const torso = new THREE.Group();
  torso.position.y = 3.0 * s;
  torso.userData.baseY = 3.0 * s;
  torso.rotation.x = 0.1; // Forward-leaning thermonuclear hover-skate stance!

  const heavyTorso = loftEnemyHull(
    [
      { y: 0, w: 1.48 * s, noseW: 0.82 * s, noseZ: 0.78 * s, cheekZ: 0.62 * s, tailZ: -0.74 * s },
      { y: 0.88 * s, w: 2.08 * s, noseW: 1.14 * s, noseZ: 1.08 * s, cheekZ: 0.86 * s, tailZ: -0.88 * s },
      { y: 1.56 * s, w: 1.84 * s, noseW: 0.98 * s, noseZ: 0.82 * s, cheekZ: 0.68 * s, tailZ: -0.76 * s },
    ],
    obsidianChest,
  );
  const redBelt = new THREE.Mesh(createBeveledBox(1.52 * s, 0.22 * s, 1.46 * s, 0.03 * s), crimsonTrim);
  redBelt.position.y = 0.08 * s;
  const beamPort = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.16 * s, 0.12 * s, 16), scatterBeam);
  beamPort.rotation.x = Math.PI / 2;
  beamPort.position.set(-0.36 * s, 1.12 * s, 0.98 * s);
  torso.add(heavyTorso, redBelt, beamPort);

  // Recessed Cross-Slit Mono-Eye Dom Head inside Armored Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.56 * s, 0.68 * s, 0.26 * s, 16), crimsonTrim);
  collar.position.set(0, 1.62 * s, 0.06 * s);
  const domHelm = loftEnemyHull(
    [
      { y: 1.58 * s, w: 0.78 * s, noseW: 0.42 * s, noseZ: 0.56 * s, cheekZ: 0.44 * s, tailZ: -0.46 * s },
      { y: 2.08 * s, w: 0.64 * s, noseW: 0.32 * s, noseZ: 0.44 * s, cheekZ: 0.36 * s, tailZ: -0.38 * s },
    ],
    hull,
  );
  const crossH = new THREE.Mesh(createBeveledBox(0.52 * s, 0.1 * s, 0.1 * s), dark);
  crossH.position.set(0, 1.82 * s, 0.52 * s);
  const crossV = new THREE.Mesh(createBeveledBox(0.12 * s, 0.38 * s, 0.1 * s), dark);
  crossV.position.set(0, 1.84 * s, 0.52 * s);
  const domEye = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 12, 10), glow);
  domEye.position.set(0, 1.82 * s, 0.56 * s);
  torso.add(collar, domHelm, crossH, crossV, domEye);

  // Dom Rounded Pauldrons + 360mm Giant Bazooka!
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 1.38 * s, 1.28 * s, 0);
    arm.rotation.z = side * 0.18;

    const domShoulder = loftEnemyHull(
      [
        { y: -0.32 * s, w: 0.88 * s, noseW: 0.58 * s, noseZ: 0.58 * s, cheekZ: 0.46 * s, tailZ: -0.58 * s },
        { y: 0.28 * s, w: 0.96 * s, noseW: 0.64 * s, noseZ: 0.64 * s, cheekZ: 0.52 * s, tailZ: -0.64 * s },
      ],
      hull,
    );
    const innerRed = new THREE.Mesh(createBeveledBox(0.8 * s, 0.08 * s, 0.96 * s), crimsonTrim);
    innerRed.position.y = -0.32 * s;
    const domBicep = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.24 * s, 0.68 * s, 12), obsidianChest);
    domBicep.position.set(side * 0.12 * s, -0.56 * s, 0.04 * s);
    const domElbow = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 10, 10), dark);
    domElbow.position.set(side * 0.12 * s, -0.88 * s, 0.08 * s);
    const forearm = new THREE.Mesh(createBeveledBox(0.48 * s, 0.5 * s, 0.96 * s, 0.04 * s), hull);
    forearm.position.set(side * 0.12 * s, -0.96 * s, 0.42 * s);
    forearm.rotation.x = -0.2;
    const domFist = new THREE.Mesh(createBeveledBox(0.32 * s, 0.32 * s, 0.32 * s, 0.03 * s), obsidianChest);
    domFist.position.set(side * 0.12 * s, -1.06 * s, 0.96 * s);
    const domDecal = makeHullDecalMesh('zeon_09', 0.48 * s, 0.24 * s);
    domDecal.position.set(side * 0.46 * s, 0.02 * s, 0.02 * s);
    domDecal.rotation.y = side * (Math.PI / 2);
    arm.add(domShoulder, innerRed, domBicep, domElbow, forearm, domFist, domDecal);

    if (side === -1) {
      // Massive 360mm Giant Bazooka!
      const bazookaTube = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.24 * s, 3.8 * s, 16), dark);
      bazookaTube.rotation.x = Math.PI / 2;
      bazookaTube.position.set(-0.18 * s, -0.78 * s, 1.55 * s);
      const muzzleBell = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.22 * s, 0.48 * s, 16), chrome);
      muzzleBell.rotation.x = Math.PI / 2;
      muzzleBell.position.set(-0.18 * s, -0.78 * s, 3.55 * s);
      const muzzleBore = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.5 * s, 14), obsidianChest);
      muzzleBore.rotation.x = Math.PI / 2;
      muzzleBore.position.set(-0.18 * s, -0.78 * s, 3.57 * s);
      const magBox = new THREE.Mesh(createBeveledBox(0.48 * s, 0.62 * s, 0.86 * s, 0.04 * s), dark);
      magBox.position.set(-0.18 * s, -0.52 * s, -0.25 * s);
      const bazookaScope = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.11 * s, 0.28 * s, 12), scatterBeam);
      bazookaScope.rotation.x = Math.PI / 2;
      bazookaScope.position.set(-0.42 * s, -0.64 * s, 2.15 * s);
      arm.add(bazookaTube, muzzleBell, muzzleBore, magBox, bazookaScope);
    }

    torso.add(arm);
  }

  group.add(torso);
  setShadows(group);
  return { group, torso, legs, flashMats: [hull, obsidianChest, crimsonTrim, dark] };
}

// ---------------------------------------------------------------------------
// 4c. Heavy Siege Tank, 8x8 Wheeled Strike IFV & Tracked MLRS Rocket Truck
// ---------------------------------------------------------------------------
export function createMammothTankMesh(p: Palette): TankMesh {
  const { hull, trim, dark, tread, chrome, hazard, glow } = makeMats(p);
  const group = new THREE.Group();

  // Quad-Sponson Caterpillar Tracks + Roadwheels (Type-61 / Mammoth Super-Heavy Tank!)
  for (const side of [-1, 1]) {
    for (const podZ of [-1.62, 1.62]) {
      const trackBelt = new THREE.Mesh(createBeveledBox(0.92, 0.96, 2.75, 0.05), tread);
      trackBelt.position.set(side * 2.02, 0.48, podZ);
      const trackSkirt = new THREE.Mesh(createBeveledBox(0.22, 0.62, 2.86, 0.03), hull);
      trackSkirt.position.set(side * 2.46, 0.68, podZ);
      group.add(trackBelt, trackSkirt);
      for (const wz of [-0.9, 0, 0.9]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.96, 14), dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 2.02, 0.4, podZ + wz);
        group.add(wheel);
      }
    }
  }

  // Wide Sloped Composite Tank Hull + Front Siege Bulldozer Plow!
  const lowerHull = loftEnemyHull(
    [
      { y: 0.35, w: 3.35, noseW: 2.85, noseZ: 3.15, cheekZ: 2.75, tailZ: -3.15 },
      { y: 1.15, w: 3.85, noseW: 3.25, noseZ: 3.55, cheekZ: 3.1, tailZ: -3.45 },
      { y: 1.72, w: 3.45, noseW: 2.75, noseZ: 2.45, cheekZ: 2.15, tailZ: -3.25 },
    ],
    hull,
  );
  group.add(lowerHull);

  // Heavy V-Angled Front Bulldozer Siege Plow + Hydraulic Rams
  for (const side of [-1, 1]) {
    const dozerWing = new THREE.Mesh(createBeveledBox(1.88, 0.88, 0.22, 0.03), hazard);
    dozerWing.position.set(side * 0.92, 0.56, 3.82);
    dozerWing.rotation.y = side * -0.2;
    dozerWing.rotation.x = 0.24;
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8), chrome);
    ram.rotation.x = Math.PI / 2;
    ram.position.set(side * 0.96, 0.68, 3.42);
    const fuelDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.05, 14), trim);
    fuelDrum.rotation.z = Math.PI / 2;
    fuelDrum.position.set(side * 0.92, 1.38, -3.56);
    const headlight = new THREE.Mesh(createBeveledBox(0.34, 0.16, 0.14, 0.02), glow);
    headlight.position.set(side * 1.28, 1.36, 3.12);
    group.add(dozerWing, ram, fuelDrum, headlight);
  }

  // Massive Twin-150mm Siege Turret + ERA Bricks + Pintle Autocannon
  const turret = new THREE.Group();
  turret.position.set(0, 1.74, -0.15);

  const turretShell = loftEnemyHull(
    [
      { y: 0, w: 2.85, noseW: 1.85, noseZ: 1.75, cheekZ: 1.42, tailZ: -2.05 },
      { y: 0.62, w: 3.15, noseW: 1.98, noseZ: 1.95, cheekZ: 1.56, tailZ: -2.35 },
      { y: 1.12, w: 2.48, noseW: 1.52, noseZ: 1.28, cheekZ: 1.04, tailZ: -1.98 },
    ],
    hull,
  );
  const mantlet = new THREE.Mesh(createBeveledBox(1.56, 0.64, 0.95, 0.04), dark);
  mantlet.position.set(0, 0.58, 1.78);
  turret.add(turretShell, mantlet);

  // Twin Parallel 150mm Long-Barrel Siege Cannons with Fume Extractors & Muzzle Brakes!
  for (const bx of [-0.44, 0.44]) {
    const gunTube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 4.45, 16), chrome);
    gunTube.rotation.x = Math.PI / 2;
    gunTube.position.set(bx, 0.58, 3.85);
    const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 16), hull);
    evacuator.rotation.x = Math.PI / 2;
    evacuator.position.set(bx, 0.58, 3.65);
    const muzzleBrake = new THREE.Mesh(createBeveledBox(0.36, 0.3, 0.48, 0.03), dark);
    muzzleBrake.position.set(bx, 0.58, 6.08);
    turret.add(gunTube, evacuator, muzzleBrake);
  }

  // Commander Radar Cupola & Optical Visor
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.34, 16), trim);
  cupola.position.set(-0.62, 1.24, -0.35);
  const sightVisor = new THREE.Mesh(createBeveledBox(0.46, 0.16, 0.14, 0.02), glow);
  sightVisor.position.set(0.62, 1.22, 0.92);
  turret.add(cupola, sightVisor);

  group.add(turret);
  setShadows(group);
  return { group, turret, flashMats: [hull, trim, dark, chrome] };
}

export function createWheeledApcMesh(p: Palette): TankMesh {
  const { hull, trim, dark, tread, chrome, glow } = makeMats(p);
  const group = new THREE.Group();

  // 8x8 Chunky Off-Road Combat Tires (4 Axles!)
  for (const side of [-1, 1]) {
    for (const wz of [-2.28, -0.76, 0.76, 2.28]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.52, 20), tread);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(side * 1.54, 0.64, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.58, 12), trim);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 1.54, 0.64, wz);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.46, 8), chrome);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(side * 1.22, 0.64, wz);
      group.add(tire, hub, axle);
    }
  }

  // Sleek Amphibious Boat-Prow BTR-9 Armored IFV Hull
  const apcHull = loftEnemyHull(
    [
      { y: 0.56, w: 2.08, noseW: 1.48, noseZ: 3.18, cheekZ: 2.68, tailZ: -3.12 },
      { y: 1.28, w: 2.58, noseW: 1.96, noseZ: 3.62, cheekZ: 3.04, tailZ: -3.32 },
      { y: 1.98, w: 2.18, noseW: 1.54, noseZ: 2.38, cheekZ: 2.04, tailZ: -3.05 },
    ],
    hull,
  );
  const trimVane = new THREE.Mesh(createBeveledBox(1.78, 0.42, 0.1, 0.02), trim);
  trimVane.position.set(0, 1.48, 3.38);
  trimVane.rotation.x = -0.58;
  const driverVisor = new THREE.Mesh(createBeveledBox(1.12, 0.18, 0.14, 0.02), glow);
  driverVisor.position.set(0, 1.84, 2.48);
  driverVisor.rotation.x = -0.42;
  group.add(apcHull, trimVane, driverVisor);

  for (const side of [-1, 1]) {
    const sidePack = new THREE.Mesh(createBeveledBox(0.2, 0.48, 2.45, 0.03), trim);
    sidePack.position.set(side * 1.32, 1.62, -0.55);
    const headlight = new THREE.Mesh(createBeveledBox(0.26, 0.14, 0.12, 0.02), glow);
    headlight.position.set(side * 0.84, 1.34, 3.48);
    group.add(sidePack, headlight);
  }

  // Unmanned High-Velocity 30mm Autocannon + Twin ATGM Strike Turret
  const turret = new THREE.Group();
  turret.position.set(0, 2.0, -0.15);

  const rwsBody = loftEnemyHull(
    [
      { y: 0, w: 1.68, noseW: 0.98, noseZ: 1.15, cheekZ: 0.92, tailZ: -1.25 },
      { y: 0.64, w: 1.38, noseW: 0.78, noseZ: 0.88, cheekZ: 0.7, tailZ: -1.02 },
    ],
    trim,
  );
  const gunShroud = new THREE.Mesh(createBeveledBox(0.36, 0.34, 1.45, 0.03), dark);
  gunShroud.position.set(0, 0.36, 1.35);
  const autoBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 2.35, 12), chrome);
  autoBarrel.rotation.x = Math.PI / 2;
  autoBarrel.position.set(0, 0.36, 2.85);
  const atgmPod = new THREE.Mesh(createBeveledBox(0.48, 0.44, 1.35, 0.03), hull);
  atgmPod.position.set(-0.98, 0.42, 0.1);
  const opticEye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), glow);
  opticEye.position.set(0.42, 0.74, 0.56);
  turret.add(rwsBody, gunShroud, autoBarrel, atgmPod, opticEye);

  group.add(turret);
  setShadows(group);
  return { group, turret, flashMats: [hull, trim, dark] };
}

export function createMlrsMesh(p: Palette): TankMesh {
  const { hull, trim, dark, tread, chrome, hazard, glow } = makeMats(p);
  const group = new THREE.Group();

  // Caterpillar Artillery Carrier Tracks
  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(createBeveledBox(0.78, 0.92, 5.45, 0.05), tread);
    track.position.set(side * 1.58, 0.46, 0);
    const fender = new THREE.Mesh(createBeveledBox(0.86, 0.14, 5.65, 0.03), hull);
    fender.position.set(side * 1.58, 0.96, 0);
    group.add(track, fender);
    for (const wz of [-2.0, -1.0, 0, 1.0, 2.0]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.82, 14), dark);
      w.rotation.z = Math.PI / 2;
      w.position.set(side * 1.58, 0.38, wz);
      group.add(w);
    }
  }

  // Flatbed Carrier Deck + Cab-Forward Armored Crew Truck Cabin!
  const deck = new THREE.Mesh(createBeveledBox(2.55, 0.54, 5.55, 0.04), dark);
  deck.position.set(0, 0.94, 0);
  const cab = loftEnemyHull(
    [
      { y: 1.18, w: 2.68, noseW: 2.48, noseZ: 2.95, cheekZ: 2.75, tailZ: 0.75 },
      { y: 2.38, w: 2.52, noseW: 2.28, noseZ: 2.68, cheekZ: 2.52, tailZ: 0.75 },
    ],
    hull,
  );
  const roofRack = new THREE.Mesh(createBeveledBox(2.2, 0.14, 1.35, 0.02), trim);
  roofRack.position.set(0, 2.45, 1.68);
  group.add(deck, cab, roofRack);

  // Twin Armored Blast-Shuttered Cab Windshields & Bumper Hazard Bar
  const bumper = new THREE.Mesh(createBeveledBox(2.68, 0.26, 0.24, 0.03), hazard);
  bumper.position.set(0, 0.98, 2.96);
  group.add(bumper);
  for (const side of [-1, 1]) {
    const windowSlit = new THREE.Mesh(createBeveledBox(0.84, 0.28, 0.1, 0.02), glow);
    windowSlit.position.set(side * 0.58, 1.98, 2.78);
    windowSlit.rotation.x = -0.22;
    const shutter = new THREE.Mesh(createBeveledBox(0.9, 0.08, 0.14, 0.01), trim);
    shutter.position.set(side * 0.58, 2.1, 2.82);
    group.add(windowSlit, shutter);
  }

  // Rear Turntable + Massive Elevating 12-Tube Armored MLRS Rocket Pod!
  const turret = new THREE.Group();
  turret.position.set(0, 1.24, -1.05);

  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.28, 20), dark);
  const podCradle = new THREE.Group();
  podCradle.position.set(0, 0.92, -0.1);
  podCradle.rotation.x = -0.34; // Elevated siege artillery firing angle!

  const podHousing = new THREE.Mesh(createBeveledBox(2.24, 1.28, 2.68, 0.05), hull);
  const podTrim = new THREE.Mesh(createBeveledBox(2.3, 0.16, 2.72, 0.02), trim);
  podTrim.position.y = 0.62;
  podCradle.add(podHousing, podTrim);

  // 2x6 Grid of 12 Rocket Launch Cells with Glowing Warhead Tips!
  for (const rowY of [-0.3, 0.24]) {
    for (let col = 0; col < 6; col++) {
      const cx = -0.85 + col * 0.34;
      const cellTube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.74, 12), dark);
      cellTube.rotation.x = Math.PI / 2;
      cellTube.position.set(cx, rowY, 0);
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.28, 10), glow);
      warhead.rotation.x = Math.PI / 2;
      warhead.position.set(cx, rowY, 1.34);
      podCradle.add(cellTube, warhead);
    }
  }

  const pistonL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 8), chrome);
  pistonL.position.set(-0.72, 0.46, 0.55);
  pistonL.rotation.x = 0.35;
  const pistonR = pistonL.clone();
  pistonR.position.x = 0.72;
  turret.add(turntable, podCradle, pistonL, pistonR);

  group.add(turret);
  setShadows(group);
  return { group, turret, flashMats: [hull, trim, dark, chrome] };
}

// ---------------------------------------------------------------------------
// 5. Warlord Boss Regalia & Unified Enemy Factory
// ---------------------------------------------------------------------------
export function attachWarlordRegalia(
  built: TankMesh | SapperMesh | MechMesh,
  kind: EnemyKind,
  p: Palette,
): void {
  const s = kind === 'heavy' ? 1.72 : 1.0;
  const crownGlow = new THREE.MeshStandardMaterial({
    color: p.glow,
    emissive: p.glow,
    emissiveIntensity: 3.6,
    toneMapped: false,
  });
  const obsidian = new THREE.MeshStandardMaterial({
    color: 0x180e14,
    roughness: 0.34,
    metalness: 0.86,
  });

  const mountTarget = 'torso' in built ? built.torso : built.turret;
  const baseY = 'torso' in built ? 2.15 * s : 1.35;

  // Blazing Dorsal Singularity Halo & Swept Warlord Command Fins
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.15 * s, 0.075 * s, 8, 28), crownGlow);
  halo.position.set(0, baseY + 0.35 * s, -0.95 * s);
  const coreStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.34 * s, 0), crownGlow);
  coreStar.position.set(0, baseY + 0.35 * s, -0.95 * s);
  mountTarget.add(halo, coreStar);

  for (const side of [-1, 1]) {
    const bannerWing = loftEnemyHull(
      [
        { y: baseY - 0.3 * s, w: 0.14 * s, noseW: 0.06 * s, noseZ: -0.45 * s, cheekZ: -0.6 * s, tailZ: -1.35 * s },
        { y: baseY + 1.25 * s, w: 0.09 * s, noseW: 0.04 * s, noseZ: -0.95 * s, cheekZ: -1.15 * s, tailZ: -2.05 * s },
      ],
      obsidian,
    );
    bannerWing.position.x = side * 0.92 * s;
    bannerWing.rotation.z = side * -0.34;
    const edgeBlade = new THREE.Mesh(
      createBeveledBox(0.06 * s, 1.38 * s, 0.09 * s),
      crownGlow,
    );
    edgeBlade.position.set(side * 1.18 * s, baseY + 0.48 * s, -1.72 * s);
    edgeBlade.rotation.z = side * -0.34;
    mountTarget.add(bannerWing, edgeBlade);
  }
}

export interface EnemyMeshOptions {
  boss?: boolean;
  elite?: boolean;
  palette?: Palette;
}

export type EnemyMesh = TankMesh | SapperMesh | MechMesh;

function resolvePalette(kind: EnemyKind, opts: EnemyMeshOptions): Palette {
  return opts.palette ?? (opts.boss ? WARLORD_PALETTE : ENEMY_PALETTES[kind]);
}

export function createEnemyMesh(kind: EnemyKind, opts: EnemyMeshOptions = {}): EnemyMesh {
  const palette = resolvePalette(kind, opts);
  let built: EnemyMesh;

  if (kind === 'skimmer') {
    built = createSkimmerMesh(palette);
  } else if (kind === 'sapper') {
    built = createSapperMesh(palette);
  } else if (kind === 'zaku') {
    built = createZakuMesh(palette);
  } else if (kind === 'dom') {
    built = createDomMesh(palette);
  } else if (kind === 'mammoth') {
    built = createMammothTankMesh(palette);
  } else if (kind === 'apc') {
    built = createWheeledApcMesh(palette);
  } else if (kind === 'mlrs') {
    built = createMlrsMesh(palette);
  } else if (kind === 'tank' || kind === 'bastion' || kind === 'sniper') {
    built = createTankMesh(palette, kind);
  } else {
    built = createMechMesh(palette, kind === 'heavy', kind);
  }

  if (opts.boss) {
    attachWarlordRegalia(built, kind, palette);
    built.group.scale.setScalar(1.35);
  } else if (opts.elite) {
    built.group.scale.setScalar(1.18);
  }

  return built;
}

// ---------------------------------------------------------------------------
// Instanced spawns: cached templates
// ---------------------------------------------------------------------------
/**
 * Spawning a hostile used to rebuild its whole chassis from scratch — 60 to 90
 * meshes, geometries and materials — in the frame the wave appeared. With a
 * full wave that was a hundred-millisecond freeze right when the fight started.
 *
 * Each chassis shape is now built once per (kind, boss/elite, palette) and kept
 * as a template. A spawn clones the template: the clone shares the template's
 * geometries (no CPU work, no GPU upload, no extra draw-call state) and gets
 * its own copies of the handful of materials, because hit flashes and wreck
 * charring tint them per unit.
 */
interface EnemyTemplate {
  built: EnemyMesh;
  /** node -> pre-order index, so a clone's nodes can be matched exactly */
  index: Map<THREE.Object3D, number>;
}

const TEMPLATES = new Map<string, EnemyTemplate>();
const PALETTE_IDS = new WeakMap<Palette, number>();
let nextPaletteId = 1;

function templateKey(kind: EnemyKind, opts: EnemyMeshOptions): string {
  const palette = resolvePalette(kind, opts);
  let id = PALETTE_IDS.get(palette);
  if (id === undefined) {
    id = nextPaletteId++;
    PALETTE_IDS.set(palette, id);
  }
  return `${kind}|${opts.boss ? 'b' : ''}${opts.elite ? 'e' : ''}|${id}`;
}

/**
 * Template geometry is shared by every spawned clone, so it must survive the
 * death of any single unit. The engine's disposal helpers skip geometry marked
 * this way; materials are always owned per unit.
 */
function markShared(obj: THREE.Object3D) {
  obj.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.userData = { ...mesh.geometry.userData, shared: true };
  });
}

/** Release the per-unit material copies of a spawned chassis (geometry is shared). */
export function disposeInstanceMaterials(root: THREE.Object3D) {
  const seen = new Set<THREE.Material>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material || seen.has(material)) continue;
      seen.add(material);
      material.dispose();
    }
  });
}

/**
 * Collapse a chassis into one draw per material per moving part.
 *
 * A hostile is 40-90 separate meshes, but only four kinds of node ever move:
 * the root, the torso or turret, and each leg's hip / knee / ankle. Everything
 * hanging off a moving node holds still relative to it, so those meshes are
 * welded per material and drawn once. Templates are built once per chassis and
 * cloned, so a 90-mesh mech ends up costing a dozen draw calls per spawn with
 * no per-frame work added.
 *
 * Parts are welded in their bone's space, so hinged legs still articulate; a
 * part that cannot be welded (multi-material, mixed attributes) is left alone.
 */
function weldBones(built: EnemyMesh) {
  const bones = new Set<THREE.Object3D>([built.group]);
  if ('turret' in built && built.turret) bones.add(built.turret);
  if ('torso' in built && built.torso) bones.add(built.torso);
  if ('legs' in built) {
    for (const leg of built.legs) {
      bones.add(leg);
      const knee = leg.userData.knee as THREE.Object3D | undefined;
      const ankle = leg.userData.ankle as THREE.Object3D | undefined;
      if (knee) bones.add(knee);
      if (ankle) bones.add(ankle);
    }
  }

  const boneOf = (mesh: THREE.Object3D): THREE.Object3D | null => {
    let cur = mesh.parent;
    while (cur) {
      if (bones.has(cur)) return cur;
      cur = cur.parent;
    }
    return null;
  };

  built.group.updateMatrixWorld(true);
  const byBone = new Map<THREE.Object3D, Map<THREE.Material, THREE.Mesh[]>>();
  built.group.traverse((node) => {
    const mesh = node as THREE.Mesh & { isInstancedMesh?: boolean };
    if (!mesh.isMesh || mesh.visible === false) return;
    // an InstancedMesh already draws many copies in one call; welding it would
    // collapse those copies into the single matrix of the base geometry
    if (mesh.isInstancedMesh) return;
    if (Array.isArray(mesh.material)) return;
    const bone = boneOf(mesh);
    if (!bone) return;
    let byMaterial = byBone.get(bone);
    if (!byMaterial) byBone.set(bone, (byMaterial = new Map()));
    const list = byMaterial.get(mesh.material) ?? [];
    list.push(mesh);
    byMaterial.set(mesh.material, list);
  });

  for (const [bone, byMaterial] of byBone) {
    const inverse = new THREE.Matrix4().copy(bone.matrixWorld).invert();
    for (const [material, list] of byMaterial) {
      if (list.length < 2) continue;
      const parts = list.map((mesh) => ({
        geo: mesh.geometry,
        local: new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld),
      }));
      const welded = weldParts(parts);
      if (!welded) continue;
      const merged = new THREE.Mesh(welded, material);
      merged.castShadow = list.every((mesh) => mesh.castShadow);
      merged.receiveShadow = list.every((mesh) => mesh.receiveShadow);
      merged.name = 'welded';
      bone.add(merged);
      for (const mesh of list) mesh.parent?.remove(mesh);
    }
  }
}

function getTemplate(kind: EnemyKind, opts: EnemyMeshOptions): EnemyTemplate {
  const key = templateKey(kind, opts);
  let template = TEMPLATES.get(key);
  if (!template) {
    const built = createEnemyMesh(kind, opts);
    weldBones(built);
    markShared(built.group);
    const index = new Map<THREE.Object3D, number>();
    let next = 0;
    built.group.traverse((node) => index.set(node, next++));
    template = { built, index };
    TEMPLATES.set(key, template);
  }
  return template;
}

/**
 * Materials carry hand-written shader patches (`onBeforeCompile`) that
 * `Material.clone()` does not copy, so they are re-attached explicitly.
 */
function cloneEnemyMaterial<T extends THREE.Material>(source: T): T {
  const copy = source.clone() as T & {
    onBeforeCompile?: THREE.Material['onBeforeCompile'];
    customProgramCacheKey?: () => string;
  };
  const origin = source as unknown as {
    onBeforeCompile?: THREE.Material['onBeforeCompile'];
    customProgramCacheKey?: () => string;
  };
  if (origin.onBeforeCompile) copy.onBeforeCompile = origin.onBeforeCompile;
  if (origin.customProgramCacheKey) copy.customProgramCacheKey = origin.customProgramCacheKey;
  return copy;
}

/**
 * Structural clone of a chassis node tree.
 *
 * `Object3D.clone()` is not usable here: it deep-copies `userData` through
 * `JSON.stringify`, and the walker rigs keep direct references to their knee
 * and ankle joints in `userData`. Serialising those walks the whole scene graph
 * (including canvas textures) and took tens of milliseconds per hostile. This
 * copy shares geometry and materials by reference and re-links object
 * references afterwards, which is what a spawn actually needs.
 */
function cloneEnemyNode(source: THREE.Object3D, links: { node: THREE.Object3D; key: string; from: THREE.Object3D }[]): THREE.Object3D {
  const Ctor = source.constructor as new () => THREE.Object3D;
  const node = new Ctor();
  node.name = source.name;
  node.position.copy(source.position);
  node.quaternion.copy(source.quaternion);
  node.scale.copy(source.scale);
  node.visible = source.visible;
  node.castShadow = source.castShadow;
  node.receiveShadow = source.receiveShadow;
  node.frustumCulled = source.frustumCulled;
  node.renderOrder = source.renderOrder;
  node.layers.mask = source.layers.mask;

  const mesh = node as THREE.Mesh;
  const sourceMesh = source as THREE.Mesh;
  if (sourceMesh.isMesh) {
    mesh.geometry = sourceMesh.geometry;
    mesh.material = sourceMesh.material;
    mesh.morphTargetInfluences = sourceMesh.morphTargetInfluences;
  }

  for (const [key, value] of Object.entries(source.userData)) {
    if (value && typeof value === 'object' && (value as THREE.Object3D).isObject3D) {
      // re-linked from the template once the whole tree exists
      links.push({ node, key, from: value as THREE.Object3D });
      node.userData[key] = null;
    } else if (typeof value !== 'function') {
      node.userData[key] = value;
    }
  }

  for (const child of source.children) node.add(cloneEnemyNode(child, links));
  return node;
}

/**
 * A spawnable hostile: a clone of the cached template with per-unit materials.
 * Carries the same shape as `createEnemyMesh` returns.
 */
export function createEnemyInstance(kind: EnemyKind, opts: EnemyMeshOptions = {}): EnemyMesh {
  const { built, index } = getTemplate(kind, opts);
  const links: { node: THREE.Object3D; key: string; from: THREE.Object3D }[] = [];
  const group = cloneEnemyNode(built.group, links) as THREE.Group;

  const copies: THREE.Object3D[] = [];
  group.traverse((node) => copies.push(node));
  for (const link of links) {
    const at = index.get(link.from);
    link.node.userData[link.key] = at === undefined ? null : copies[at];
  }

  const materials = new Map<THREE.Material, THREE.Material>();
  const instanceMaterial = (source: THREE.Material): THREE.Material => {
    let copy = materials.get(source);
    if (!copy) {
      copy = cloneEnemyMaterial(source);
      materials.set(source, copy);
    }
    return copy;
  };
  for (const node of copies) {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) continue;
    const material = mesh.material as THREE.Material | THREE.Material[];
    mesh.material = Array.isArray(material) ? material.map(instanceMaterial) : instanceMaterial(material);
  }

  const pick = <T extends THREE.Object3D>(node: T | null | undefined): T | null => {
    if (!node) return null;
    const i = index.get(node);
    return i === undefined ? null : ((copies[i] ?? null) as T | null);
  };
  const flashMats = built.flashMats.map(
    (material) => instanceMaterial(material) as THREE.MeshStandardMaterial,
  );
  if ('legs' in built) {
    const legs = built.legs.map((leg) => pick(leg)).filter((leg): leg is THREE.Object3D => Boolean(leg));
    return { group, torso: pick(built.torso) as THREE.Group, legs, flashMats };
  }
  if ('turret' in built) {
    return { group, turret: pick(built.turret) as THREE.Group, flashMats };
  }
  return { group, torso: pick(built.torso) as THREE.Group, flashMats };
}


// ---------------------------------------------------------------------------
// Health Bar UI Billboard
// ---------------------------------------------------------------------------
export function createBar(): HealthBar {
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.5),
    new THREE.MeshBasicMaterial({ color: 0x1a0000, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false }),
  );
  bg.renderOrder = 20;
  const fgGeo = new THREE.PlaneGeometry(4, 0.34);
  fgGeo.translate(2, 0, 0);
  const fg = new THREE.Mesh(fgGeo, new THREE.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false, depthWrite: false }));
  fg.position.set(-2, 0, 0.01);
  fg.renderOrder = 21;
  bar.add(bg, fg);
  return { bar, fg };
}
