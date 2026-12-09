import * as THREE from 'three';
import { VEHICLES } from './vehicles';
import { COMPONENTS, getComponent, type ComponentSlot } from './forge';
import type { VehicleType } from './types';
import {
  getBrushedMetalNormalTexture,
  createBeveledBox,
  enhanceCurvedSurfaceMaterial,
  buildSmoothOrganicLoft,
} from './saltlineVisuals';
import { makeHullDecalMesh } from './mechDecals';

/**
 * Procedural high-detail articulated mech & Forge component models.
 *
 * Coordinate convention across the entire mech rig:
 *   +Z = Forward (direction the mech faces & fires when yaw = 0)
 *   +Y = Up (feet soles rest cleanly on y = 0)
 *   +X = Mech's Left side  (Primary arm & Special Q shoulder pylon)
 *   -X = Mech's Right side (Secondary arm & Special E shoulder pylon)
 *
 * Every component in the Forge catalogue has a bespoke, recognizable 3D model,
 * and every assembled mech exposes a full `MechRig` (`getMechRig(group)`) for
 * real-time bipedal stride, independent waist-turret twist, arm pitch elevation,
 * weapon recoil, rotary barrel spin, and thruster flare animation.
 */

export interface MechPalette {
  hull: number;
  trim: number;
  dark: number;
  accent: number;
  glow: number;
}

export interface LegJoints {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
  restHipX: number;
  restHipY: number;
  restHipZ: number;
  restKneeX: number;
  restAnkleX: number;
  digitigrade: boolean;
  isVehicle?: boolean;
  wheels?: THREE.Object3D[];
}

export interface ArmJoints {
  shoulderPivot: THREE.Group;
  elbowPivot: THREE.Group;
  forearm: THREE.Group;
  muzzle: THREE.Object3D;
  rotor?: THREE.Object3D;
  barrelMats?: THREE.MeshStandardMaterial[];
  baseForearmZ: number;
  restShoulderX: number;
  restShoulderY: number;
  restShoulderZ: number;
}

export interface ShoulderPodJoints {
  pylon: THREE.Group;
  muzzle: THREE.Object3D;
  rotor?: THREE.Object3D;
}

export interface MechRig {
  root: THREE.Group;
  frame: VehicleType;
  pelvis: THREE.Group;
  basePelvisY: number;
  restPelvisPitch: number;
  torso: THREE.Group;
  baseTorsoY: number;
  restTorsoPitch: number;
  head: THREE.Group;
  restHeadPitch: number;
  restHeadYaw: number;
  leftLeg: LegJoints;
  rightLeg: LegJoints;
  /** Pilot's left arm (+X): Primary weapon */
  primaryArm: ArmJoints;
  /** Pilot's right arm (-X): Secondary weapon */
  secondaryArm: ArmJoints;
  shoulderQ?: ShoulderPodJoints;
  shoulderE?: ShoulderPodJoints;
  thrusters: THREE.Mesh[];
  backpackPlumes: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[];
  hullMats: THREE.MeshStandardMaterial[];
  visorMat?: THREE.MeshStandardMaterial;
  baseVisorIntensity?: number;
}

export interface MechPoseInput {
  time: number;
  /** Normalized movement speed 0..1+ */
  moveAmount: number;
  /** Continuous walk cycle phase in radians */
  walkPhase: number;
  /** Lateral strafe ratio -1..1 */
  strafe?: number;
  /** Upper-torso yaw relative to hull/legs (radians) */
  aimYawRel?: number;
  /** Vertical aim pitch (radians, positive = looking up) */
  aimPitch?: number;
  /** Primary weapon recoil 0..1 */
  primaryRecoil?: number;
  /** Secondary weapon recoil 0..1 */
  secondaryRecoil?: number;
  /** Shoulder Q ordnance pod recoil 0..1 */
  shoulderRecoilQ?: number;
  /** Shoulder E ordnance pod recoil 0..1 */
  shoulderRecoilE?: number;
  /** Spin delta or rate for primary rotary barrels */
  dt?: number;
  /** Thruster boost intensity 0..1 (e.g. sprint / overdrive) */
  boost?: number;
  /** Visible backpack exhaust strength, independent of the general boost pose. */
  backpackThrust?: number;
  /** True when the chassis vernier-glides instead of walking (Gundam / Mobile Suit drive) */
  hoverGlide?: boolean;
  /** Airborne blend 0..1 during jump-jet arcs or vernier flight */
  airborne?: number;
  /** Vertical velocity (m/s) for climb/descent leg & thruster articulation */
  verticalVel?: number;
  /** Active Siege Ram intensity 0..1 for tracked tanks & 8x8 IFVs */
  siegeRam?: number;
  /** Primary weapon thermal load 0..1+ for glowing red-hot barrels */
  primaryHeat?: number;
  /** Secondary weapon thermal load 0..1+ for glowing red-hot barrels */
  secondaryHeat?: number;
  /** Chassis battle damage 0 (pristine) .. 1 (critical) for visor flicker */
  hullDamage?: number;
  /**
   * Stage-clear victory gesture, 0..1 (see championPose.ts).
   *
   * Drives the whole rig: arms punched up, chest opened, head lifted, weight
   * settled back. A vehicle chassis has no arms to raise, so it gets a
   * substitute of its own (gun lifted and hull rocked back).
   */
  champion?: number;
}

interface Mats {
  hull: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  tread: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
}

function createMats(p: MechPalette): Mats {
  const normalMap = getBrushedMetalNormalTexture();
  const std = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}, curve = 0.24) =>
    enhanceCurvedSurfaceMaterial(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.4,
        metalness: 0.68,
        normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        ...opts,
      }),
      curve,
    );

  return {
    hull: std(p.hull, { roughness: 0.36, metalness: 0.68 }, 0.26),
    trim: std(p.trim, { roughness: 0.42, metalness: 0.62 }, 0.24),
    dark: std(p.dark, { roughness: 0.48, metalness: 0.78 }, 0.18),
    tread: std(0x14181c, { roughness: 0.82, metalness: 0.36 }, 0.14),
    chrome: std(0xd2dde6, { roughness: 0.18, metalness: 0.94, normalScale: new THREE.Vector2(0.1, 0.1) }, 0.22),
    copper: std(0xb46d3e, { roughness: 0.28, metalness: 0.86 }, 0.22),
    hazard: std(0xdca028, { roughness: 0.46, metalness: 0.42 }, 0.2),
    accent: std(p.accent, { roughness: 0.32, metalness: 0.56 }, 0.26),
    glow: new THREE.MeshStandardMaterial({
      color: p.glow,
      emissive: p.glow,
      emissiveIntensity: 2.8,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    }),
  };
}

const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  enhanceCurvedSurfaceMaterial(
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.4,
      metalness: 0.68,
      normalMap: getBrushedMetalNormalTexture(),
      normalScale: new THREE.Vector2(0.2, 0.2),
      ...opts,
    }),
    0.24,
  );

const glow = (color: number, intensity = 2.8) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.22,
    metalness: 0.1,
    toneMapped: false,
  });

const box = (w: number, h: number, d: number, m: THREE.Material, bevelCap = 0.095) =>
  new THREE.Mesh(
    createBeveledBox(w, h, d, Math.min(bevelCap, Math.min(w, Math.min(h, d)) * 0.34)),
    m,
  );

const cyl = (rt: number, rb: number, h: number, m: THREE.Material, seg = 18) =>
  new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);

/** Axis-aligned barrel pointing forward along +Z. */
function barrel(length: number, radius: number, m: THREE.Material, rTip = radius, seg = 18) {
  const g = new THREE.Mesh(new THREE.CylinderGeometry(rTip, radius, length, seg), m);
  g.rotation.x = Math.PI / 2;
  return g;
}

interface HullRing {
  y: number;
  w: number;
  noseW: number;
  noseZ: number;
  cheekZ: number;
  flankZ?: number;
  backCornerZ?: number;
  tailW?: number;
  tailZ: number;
  /** Optional vertical tilt offset applied to the front nose edge */
  yFront?: number;
}

/**
 * Multi-ring Catmull-Rom curved mecha carapace builder.
 * Produces smooth, rounded compound-curve armor shells with indexed smooth normals.
 */
function loftHull(rings: HullRing[], m: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(buildSmoothOrganicLoft(rings), m);
}

function tagMuzzle(group: THREE.Group, x: number, y: number, z: number): THREE.Object3D {
  const muzzle = new THREE.Object3D();
  muzzle.name = 'weapon-muzzle';
  muzzle.position.set(x, y, z);
  group.add(muzzle);
  return muzzle;
}

/* ------------------------------------------------------------------ *
 * Weapons (all built facing +Z forward, origin at forearm/pylon mount)
 * ------------------------------------------------------------------ */

type ModelBuilder = (p: MechPalette) => THREE.Group;

/** Beam rifle scale, shared by the model and the hand that holds it. */
const BEAM_RIFLE_SCALE = 0.75;

const WEAPON_MODELS: Record<string, ModelBuilder> = {
  autocannon: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const hullM = mat(p.hull, { metalness: 0.72 });
    const steelM = mat(0x9aa8b4, { metalness: 0.9, roughness: 0.24 });
    const copperM = mat(0xb26c3d, { metalness: 0.85, roughness: 0.3 });

    const receiver = box(0.74, 0.52, 1.38, hullM);
    receiver.position.set(0, 0, 0.32);
    const feedCover = box(0.56, 0.16, 0.86, darkM);
    feedCover.position.set(0, 0.3, 0.26);
    const ammoDrum = cyl(0.32, 0.32, 0.68, copperM, 16);
    ammoDrum.rotation.z = Math.PI / 2;
    ammoDrum.position.set(0, -0.34, 0.18);
    g.add(receiver, feedCover, ammoDrum);

    const rotor = new THREE.Group();
    rotor.name = 'weapon-rotor';
    rotor.position.set(0, 0.02, 1.0);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const tube = barrel(2.05, 0.068, steelM, 0.064, 10);
      tube.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 1.0);
      rotor.add(tube);
    }
    for (const zOff of [0.35, 1.25, 1.82]) {
      const clampRing = cyl(0.255, 0.255, 0.1, darkM, 16);
      clampRing.rotation.x = Math.PI / 2;
      clampRing.position.z = zOff;
      rotor.add(clampRing);
    }
    g.add(rotor);

    const optic = box(0.16, 0.12, 0.42, glow(p.glow));
    optic.position.set(0, 0.34, 0.72);
    g.add(optic);
    tagMuzzle(g, 0, 0.02, 3.08);
    return g;
  },

  mk2: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.76 });
    const steelM = mat(0xc4d2de, { metalness: 0.94, roughness: 0.2 });
    const copperM = mat(0xb86b3a, { metalness: 0.86, roughness: 0.28 });

    for (const side of [-1, 1]) {
      const receiver = box(0.36, 0.44, 1.72, hullM);
      receiver.position.set(side * 0.24, 0, 0.45);
      const shroud = box(0.3, 0.3, 1.25, darkM);
      shroud.position.set(side * 0.24, 0.02, 1.55);
      const tube = barrel(2.75, 0.11, steelM, 0.1, 12);
      tube.position.set(side * 0.24, 0.02, 1.95);
      const brake = box(0.24, 0.22, 0.36, darkM);
      brake.position.set(side * 0.24, 0.02, 3.35);
      const drum = cyl(0.24, 0.24, 0.36, mat(p.accent, { metalness: 0.65 }), 14);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(side * 0.38, -0.26, 0.2);
      g.add(receiver, shroud, tube, brake, drum);
      for (let i = 0; i < 4; i += 1) {
        const fin = box(0.38, 0.05, 0.1, copperM);
        fin.position.set(side * 0.24, 0.25, 0.35 + i * 0.32);
        g.add(fin);
      }
    }
    const bridge = box(0.86, 0.18, 0.72, darkM);
    bridge.position.set(0, 0.24, 0.45);
    const sensor = box(0.22, 0.1, 0.46, glow(p.glow));
    sensor.position.set(0, 0.36, 0.68);
    g.add(bridge, sensor);
    tagMuzzle(g, 0, 0.02, 3.55);
    return g;
  },

  gatling: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const hullM = mat(p.hull, { metalness: 0.76 });
    const steelM = mat(0xb8c6d2, { metalness: 0.92, roughness: 0.22 });

    const body = box(0.92, 0.68, 1.32, darkM);
    body.position.set(0, -0.04, 0.3);
    const cowling = box(0.82, 0.26, 1.1, hullM);
    cowling.position.set(0, 0.34, 0.35);
    const feedBox = box(0.88, 0.44, 0.72, mat(0x8d5b34, { metalness: 0.7 }));
    feedBox.position.set(0, -0.46, 0.16);
    const collar = cyl(0.42, 0.44, 0.48, hullM, 18);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, 1.05);
    g.add(body, cowling, feedBox, collar);

    const rotor = new THREE.Group();
    rotor.name = 'weapon-rotor';
    rotor.position.set(0, 0, 1.25);
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const tube = barrel(1.95, 0.062, steelM, 0.058, 10);
      tube.position.set(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0.95);
      rotor.add(tube);
    }
    for (const zOff of [0.45, 1.25, 1.78]) {
      const disc = cyl(0.33, 0.33, 0.09, darkM, 18);
      disc.rotation.x = Math.PI / 2;
      disc.position.z = zOff;
      rotor.add(disc);
    }
    g.add(rotor);

    const heatRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 8, 20), glow(p.accent));
    heatRing.position.set(0, 0, 1.28);
    g.add(heatRing);
    tagMuzzle(g, 0, 0, 3.22);
    return g;
  },

  scatter: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const hullM = mat(p.hull, { metalness: 0.74 });
    const steelM = mat(0xa8b8c4, { metalness: 0.9, roughness: 0.24 });
    const boreM = mat(0x090c0f, { metalness: 0.2, roughness: 0.9 });
    const copperM = mat(0xb86e3b, { metalness: 0.86, roughness: 0.28 });

    const breech = loftHull(
      [
        { y: -0.28, w: 0.72, noseW: 0.56, noseZ: 0.92, cheekZ: 0.84, tailZ: -0.28 },
        { y: 0.04, w: 0.88, noseW: 0.68, noseZ: 1.02, cheekZ: 0.92, tailZ: -0.32 },
        { y: 0.28, w: 0.7, noseW: 0.52, noseZ: 0.88, cheekZ: 0.8, tailZ: -0.26 },
      ],
      hullM,
    );
    const shroud = box(0.78, 0.44, 0.96, darkM);
    shroud.position.set(0, 0, 1.32);
    const pump = box(0.64, 0.22, 0.88, copperM);
    pump.position.set(0, -0.28, 1.24);
    g.add(breech, shroud, pump);

    for (const row of [-0.11, 0.11]) {
      for (const col of [-0.22, 0, 0.22]) {
        const tube = barrel(1.52, 0.088, steelM, 0.094, 12);
        tube.position.set(col, row, 1.48);
        const choke = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.02, 8, 14), darkM);
        choke.position.set(col, row, 2.24);
        const bore = barrel(0.06, 0.068, boreM, 0.068, 10);
        bore.position.set(col, row, 2.23);
        g.add(tube, choke, bore);
      }
    }
    for (const x of [-0.22, 0, 0.22]) {
      const shell = barrel(0.38, 0.055, glow(p.accent, 1.8), 0.055, 10);
      shell.position.set(x, 0.32, 0.32);
      g.add(shell);
    }
    tagMuzzle(g, 0, 0, 2.3);
    return g;
  },

  sawed: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const hullM = mat(p.hull, { metalness: 0.76 });

    const receiver = box(0.96, 0.6, 0.96, hullM);
    receiver.position.set(0, 0, 0.22);
    const guard = box(1.02, 0.22, 0.68, darkM);
    guard.position.set(0, -0.28, 0.74);
    g.add(receiver, guard);

    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const tube = barrel(1.02, 0.115, darkM, 0.128, 10);
      tube.position.set(Math.cos(angle) * 0.21, Math.sin(angle) * 0.18, 1.05);
      g.add(tube);
    }
    const muzzleBand = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 18), glow(p.accent));
    muzzleBand.position.set(0, 0, 1.52);
    g.add(muzzleBand);
    tagMuzzle(g, 0, 0, 1.62);
    return g;
  },

  bore: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.78 });
    const chromeM = mat(0xd0dce6, { metalness: 0.94, roughness: 0.2 });

    const breech = box(0.76, 0.68, 1.28, hullM);
    breech.position.set(0, 0, 0.3);
    const jacket = barrel(1.45, 0.3, darkM, 0.28, 14);
    jacket.position.set(0, 0.04, 1.45);
    const mainTube = barrel(2.45, 0.21, chromeM, 0.22, 16);
    mainTube.position.set(0, 0.04, 1.98);
    const brake = box(0.52, 0.44, 0.48, darkM);
    brake.position.set(0, 0.04, 3.22);
    const underTube = barrel(1.65, 0.11, darkM, 0.11, 12);
    underTube.position.set(0, -0.24, 1.55);
    const sight = box(0.18, 0.12, 0.45, glow(p.glow));
    sight.position.set(0, 0.4, 0.55);
    g.add(breech, jacket, mainTube, brake, underTube, sight);
    tagMuzzle(g, 0, 0.04, 3.48);
    return g;
  },

  coil: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.84 });
    const hullM = mat(p.hull, { metalness: 0.76 });
    const needleM = mat(0xd8e8f4, { metalness: 0.96, roughness: 0.16 });

    const capacitor = loftHull(
      [
        { y: -0.26, w: 0.54, noseW: 0.34, noseZ: 0.88, cheekZ: 0.76, tailZ: -0.32 },
        { y: 0.02, w: 0.68, noseW: 0.42, noseZ: 1.02, cheekZ: 0.88, tailZ: -0.36 },
        { y: 0.26, w: 0.5, noseW: 0.28, noseZ: 0.84, cheekZ: 0.72, tailZ: -0.28 },
      ],
      hullM,
    );
    const spine = box(0.22, 0.2, 2.65, darkM);
    spine.position.set(0, 0, 1.62);
    const plasmaRail = box(0.06, 0.07, 2.75, glow(p.accent, 2.6));
    plasmaRail.position.set(0, 0, 1.82);
    g.add(capacitor, spine, plasmaRail);

    for (const side of [-1, 1]) {
      const forkBlade = box(0.085, 0.24, 2.68, needleM);
      forkBlade.position.set(side * 0.17, 0, 1.92);
      const shroud = box(0.11, 0.32, 1.55, darkM);
      shroud.position.set(side * 0.25, 0, 1.24);
      g.add(forkBlade, shroud);
    }
    for (let i = 0; i < 4; i += 1) {
      const bridge = box(0.42, 0.06, 0.1, darkM);
      bridge.position.set(0, 0.14, 1.15 + i * 0.56);
      const node = box(0.28, 0.04, 0.06, glow(p.glow, 2.4));
      node.position.set(0, 0.17, 1.15 + i * 0.56);
      g.add(bridge, node);
    }
    tagMuzzle(g, 0, 0, 3.35);
    return g;
  },

  railcoil: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.84 });
    const hullM = mat(p.hull, { metalness: 0.78 });
    const railM = mat(0xdfe9f5, { metalness: 0.98, roughness: 0.14 });

    const breech = box(0.76, 0.62, 1.32, hullM);
    breech.position.set(0, 0, 0.26);
    const spine = box(0.36, 0.28, 2.85, darkM);
    spine.position.set(0, -0.04, 1.75);
    g.add(breech, spine);

    for (const side of [-1, 1]) {
      const rail = box(0.09, 0.22, 3.25, railM);
      rail.position.set(side * 0.2, 0.06, 2.02);
      const cheek = box(0.12, 0.36, 1.85, darkM);
      cheek.position.set(side * 0.32, 0, 1.35);
      g.add(rail, cheek);
    }
    for (let i = 0; i < 5; i += 1) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.048, 8, 18), glow(p.glow));
      coil.position.set(0, 0.04, 1.05 + i * 0.54);
      g.add(coil);
    }
    tagMuzzle(g, 0, 0.06, 3.68);
    return g;
  },

  cannon: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const hullM = mat(p.hull, { metalness: 0.76 });
    const steelM = mat(0xb8c6d2, { metalness: 0.92, roughness: 0.24 });

    const mantlet = box(0.96, 0.56, 1.24, hullM);
    mantlet.position.set(0, 0, 0.32);
    const recoilBlock = box(0.78, 0.24, 0.92, darkM);
    recoilBlock.position.set(0, 0.32, 0.28);
    g.add(mantlet, recoilBlock);

    for (const side of [-1, 1]) {
      const collar = barrel(0.65, 0.22, darkM, 0.2, 14);
      collar.position.set(side * 0.28, 0, 1.15);
      const tube = barrel(2.15, 0.155, steelM, 0.145, 14);
      tube.position.set(side * 0.28, 0, 2.05);
      const brake = box(0.3, 0.28, 0.42, darkM);
      brake.position.set(side * 0.28, 0, 3.16);
      g.add(collar, tube, brake);
    }
    const optic = box(0.18, 0.12, 0.38, glow(p.glow));
    optic.position.set(0, 0.42, 0.62);
    g.add(optic);
    tagMuzzle(g, 0, 0, 3.4);
    return g;
  },

  cannon90: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const hullM = mat(p.hull, { metalness: 0.78 });
    const steelM = mat(0xc2d0dc, { metalness: 0.92, roughness: 0.22 });

    const mount = box(1.12, 0.66, 1.38, hullM);
    mount.position.set(0, 0, 0.32);
    g.add(mount);

    for (const side of [-1, 1]) {
      const evacuator = barrel(0.82, 0.26, hullM, 0.26, 14);
      evacuator.position.set(side * 0.34, 0.02, 1.55);
      const tube = barrel(2.65, 0.19, steelM, 0.18, 16);
      tube.position.set(side * 0.34, 0.02, 2.2);
      const brake = box(0.38, 0.34, 0.5, darkM);
      brake.position.set(side * 0.34, 0.02, 3.56);
      const recoilCyl = barrel(1.35, 0.09, mat(p.accent, { metalness: 0.7 }), 0.09, 10);
      recoilCyl.position.set(side * 0.34, -0.28, 1.2);
      const magDrum = cyl(0.28, 0.28, 0.38, darkM, 14);
      magDrum.rotation.z = Math.PI / 2;
      magDrum.position.set(side * 0.6, -0.2, 0.15);
      g.add(evacuator, tube, brake, recoilCyl, magDrum);
    }
    const rangefinder = box(0.26, 0.16, 0.48, glow(p.glow));
    rangefinder.position.set(0, 0.42, 0.68);
    g.add(rangefinder);
    tagMuzzle(g, 0, 0.02, 3.84);
    return g;
  },

  atlas: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.84 });
    const hullM = mat(p.hull, { metalness: 0.8 });
    const steelM = mat(0xcad8e4, { metalness: 0.94, roughness: 0.2 });

    const mount = box(1.24, 0.76, 1.52, hullM);
    mount.position.set(0, 0.02, 0.35);
    const topArmor = box(1.04, 0.2, 1.18, darkM);
    topArmor.position.set(0, 0.46, 0.38);
    g.add(mount, topArmor);

    for (const side of [-1, 1]) {
      const shroud = box(0.44, 0.48, 1.35, darkM);
      shroud.position.set(side * 0.38, 0.04, 1.42);
      const tube = barrel(2.95, 0.23, steelM, 0.21, 16);
      tube.position.set(side * 0.38, 0.04, 2.48);
      const brake = cyl(0.32, 0.26, 0.56, darkM, 14);
      brake.rotation.x = Math.PI / 2;
      brake.position.set(side * 0.38, 0.04, 3.98);
      g.add(shroud, tube, brake);
    }
    const sight = box(0.32, 0.18, 0.54, glow(p.glow));
    sight.position.set(0, 0.62, 0.66);
    g.add(sight);
    tagMuzzle(g, 0, 0.04, 4.26);
    return g;
  },

  cryoball: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const hullM = mat(p.hull, { metalness: 0.72 });

    const frame = box(0.84, 0.62, 1.12, hullM);
    frame.position.set(0, -0.04, 0.24);
    const drum = cyl(0.4, 0.4, 0.86, darkM, 18);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, 0.02, 0.92);
    const launcherTube = barrel(0.82, 0.32, hullM, 0.36, 16);
    launcherTube.position.set(0, 0.02, 1.62);
    const mouthRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.048, 8, 20), glow(0x9fe8ff));
    mouthRing.position.set(0, 0.02, 2.04);
    g.add(frame, drum, launcherTube, mouthRing);

    for (let i = 0; i < 3; i += 1) {
      const canister = barrel(0.56, 0.095, glow(0x8be2ff, 1.8), 0.095, 10);
      canister.position.set(-0.24 + i * 0.24, 0.38, 0.48);
      g.add(canister);
    }
    tagMuzzle(g, 0, 0.02, 2.1);
    return g;
  },

  flame: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const tankM = mat(0x983b20, { metalness: 0.55, roughness: 0.38 });
    const copperM = mat(0xb86e3b, { metalness: 0.86, roughness: 0.26 });

    const shroud = box(0.76, 0.52, 1.18, darkM);
    shroud.position.set(0, 0, 0.28);
    for (const side of [-1, 1]) {
      const tank = barrel(1.18, 0.19, tankM, 0.19, 14);
      tank.position.set(side * 0.32, -0.18, 0.35);
      const strap = barrel(0.14, 0.205, copperM, 0.205, 14);
      strap.position.set(side * 0.32, -0.18, 0.55);
      g.add(tank, strap);
    }
    const pipe = barrel(1.45, 0.17, darkM, 0.15, 14);
    pipe.position.set(0, 0.02, 1.38);
    const cone = barrel(0.46, 0.16, copperM, 0.28, 14);
    cone.position.set(0, 0.02, 2.2);
    const burnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.038, 8, 16), glow(0xff7d34));
    burnerRing.position.set(0, 0.02, 2.42);
    const pilot = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glow(0xff9e44));
    pilot.position.set(0.16, -0.18, 2.38);
    g.add(shroud, pipe, cone, burnerRing, pilot);
    tagMuzzle(g, 0, 0.02, 2.5);
    return g;
  },

  vent: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const tankM = mat(0xa43e1e, { metalness: 0.58, roughness: 0.35 });
    const copperM = mat(0xc2743e, { metalness: 0.88, roughness: 0.24 });

    const manifold = box(0.88, 0.58, 1.32, darkM);
    manifold.position.set(0, 0, 0.3);
    for (const side of [-1, 1]) {
      const tank = barrel(1.42, 0.22, tankM, 0.22, 14);
      tank.position.set(side * 0.38, -0.16, 0.38);
      g.add(tank);
    }
    const mainNozzle = barrel(1.75, 0.22, darkM, 0.2, 14);
    mainNozzle.position.set(0, 0.04, 1.55);
    const cage = barrel(0.62, 0.24, copperM, 0.34, 14);
    cage.position.set(0, 0.04, 2.55);
    for (const zOff of [2.35, 2.78]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.04, 8, 18), glow(0xff7830));
      ring.position.set(0, 0.04, zOff);
      g.add(ring);
    }
    g.add(manifold, mainNozzle, cage);
    tagMuzzle(g, 0, 0.04, 2.9);
    return g;
  },

  cryo: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.76 });
    const cryoM = mat(0xc8ecff, { metalness: 0.92, roughness: 0.18 });

    const cooler = box(0.68, 0.56, 1.18, hullM);
    cooler.position.set(0, 0, 0.26);
    const lance = barrel(2.45, 0.125, cryoM, 0.075, 14);
    lance.position.set(0, 0.02, 1.75);
    g.add(cooler, lance);

    for (const side of [-1, 1]) {
      const vane = box(0.09, 0.32, 1.55, darkM);
      vane.position.set(side * 0.26, 0.02, 1.28);
      g.add(vane);
    }
    for (let i = 0; i < 3; i += 1) {
      const emitter = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.02, 0.038, 8, 16), glow(0x8fd8ff));
      emitter.position.set(0, 0.02, 1.05 + i * 0.56);
      g.add(emitter);
    }
    tagMuzzle(g, 0, 0.02, 3.0);
    return g;
  },

  deepfreeze: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const hullM = mat(p.hull, { metalness: 0.78 });
    const cryoM = mat(0xd4f2ff, { metalness: 0.94, roughness: 0.16 });

    const shroud = box(0.78, 0.64, 1.38, darkM);
    shroud.position.set(0, 0, 0.3);
    const lance = barrel(2.9, 0.155, cryoM, 0.095, 14);
    lance.position.set(0, 0.02, 2.02);
    g.add(shroud, lance);

    for (let i = 0; i < 3; i += 1) {
      const fin = box(0.08, 0.34, 1.05, hullM);
      fin.position.set((i - 1) * 0.24, 0.36, 0.45);
      g.add(fin);
    }
    for (let i = 0; i < 4; i += 1) {
      const emitter = new THREE.Mesh(new THREE.TorusGeometry(0.27 - i * 0.02, 0.044, 8, 18), glow(0x82dcff));
      emitter.position.set(0, 0.02, 1.12 + i * 0.58);
      g.add(emitter);
    }
    tagMuzzle(g, 0, 0.02, 3.5);
    return g;
  },

  emp: (p) => {
    const g = new THREE.Group();
    g.name = 'emp-disruptor';
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.82 });

    const housing = box(0.72, 0.6, 1.36, darkM);
    housing.position.set(0, 0, 0.32);
    const core = barrel(1.95, 0.135, glow(0x6feaff), 0.11, 14);
    core.position.set(0, 0, 1.62);
    g.add(housing, core);

    for (const side of [-1, 1]) {
      const rail = box(0.11, 0.34, 2.05, hullM);
      rail.position.set(side * 0.33, 0, 1.52);
      const strip = box(0.05, 0.06, 1.65, glow(0x6feaff));
      strip.position.set(side * 0.33, 0.19, 1.52);
      g.add(rail, strip);
    }
    for (const z of [1.15, 1.68, 2.2]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.042, 8, 18), glow(0x6feaff));
      ring.position.z = z;
      g.add(ring);
    }
    tagMuzzle(g, 0, 0, 2.65);
    return g;
  },

  missiles: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const hullM = mat(p.hull, { metalness: 0.72 });

    const pod = box(1.16, 0.72, 1.18, hullM);
    pod.position.set(0, 0.34, 0.06);
    const face = box(1.06, 0.6, 0.14, darkM);
    face.position.set(0, 0.34, 0.64);
    const hood = box(1.22, 0.14, 1.26, darkM);
    hood.position.set(0, 0.72, 0.08);
    g.add(pod, face, hood);

    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const x = (c - 1) * 0.31;
        const y = 0.2 + r * 0.28;
        const cell = barrel(0.24, 0.105, darkM, 0.105, 10);
        cell.position.set(x, y, 0.68);
        const warhead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), glow(0xff7247));
        warhead.position.set(x, y, 0.78);
        g.add(cell, warhead);
      }
    }
    tagMuzzle(g, 0, 0.36, 0.86);
    return g;
  },

  swarm: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.74 });

    const pod = box(1.44, 0.86, 1.24, hullM);
    pod.position.set(0, 0.42, 0.05);
    const bezel = box(1.34, 0.74, 0.16, darkM);
    bezel.position.set(0, 0.42, 0.65);
    g.add(pod, bezel);

    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const x = -0.45 + c * 0.3;
        const y = 0.18 + r * 0.24;
        const tube = barrel(0.22, 0.075, darkM, 0.075, 8);
        tube.position.set(x, y, 0.7);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), glow(p.accent));
        tip.position.set(x, y, 0.79);
        g.add(tube, tip);
      }
    }
    tagMuzzle(g, 0, 0.42, 0.88);
    return g;
  },

  turret: (p) => {
    const g = new THREE.Group();
    g.name = 'arc-sentry-module';
    const darkM = mat(p.dark, { metalness: 0.82 });
    const hullM = mat(p.hull, { metalness: 0.78 });

    const base = cyl(0.48, 0.56, 0.26, darkM, 16);
    base.position.y = 0.08;
    const bearing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 20), glow(p.glow));
    bearing.rotation.x = Math.PI / 2;
    bearing.position.y = 0.22;
    const pedestal = cyl(0.24, 0.32, 0.36, hullM, 12);
    pedestal.position.y = 0.38;

    const pivot = new THREE.Group();
    pivot.position.y = 0.56;

    const receiver = box(0.92, 0.5, 0.84, darkM);
    pivot.add(receiver);
    for (const side of [-1, 1]) {
      const cheek = box(0.2, 0.6, 0.72, hullM);
      cheek.position.set(side * 0.52, -0.02, 0);
      cheek.rotation.z = side * -0.12;
      const axle = cyl(0.16, 0.16, 0.16, darkM, 12);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(side * 0.56, -0.02, 0);
      const bolt = cyl(0.07, 0.07, 0.18, glow(p.glow), 8);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.copy(axle.position);
      pivot.add(cheek, axle, bolt);
    }
    const roof = box(0.74, 0.14, 0.6, hullM);
    roof.position.set(0, 0.33, 0);
    const gunShroud = barrel(0.44, 0.2, darkM, 0.18, 12);
    gunShroud.position.set(0, -0.06, 0.54);
    const gun = barrel(1.32, 0.11, mat(0xbac8d4, { metalness: 0.92, roughness: 0.24 }), 0.1, 12);
    gun.position.set(0, -0.06, 1.24);
    const muzzle = barrel(0.28, 0.14, darkM, 0.16, 12);
    muzzle.position.set(0, -0.06, 1.94);
    const muzzleBand = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.03, 6, 14), glow(p.glow));
    muzzleBand.position.set(0, -0.06, 2.08);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), glow(p.glow));
    eye.position.set(0, 0.16, 0.45);
    const mast = box(0.11, 0.32, 0.14, darkM);
    mast.position.set(0.28, 0.48, -0.06);
    const mastLens = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), glow(0x9ceeff));
    mastLens.position.set(0.28, 0.67, -0.06);
    pivot.add(roof, gunShroud, gun, muzzle, muzzleBand, eye, mast, mastLens);

    g.add(base, bearing, pedestal, pivot);
    tagMuzzle(g, 0, 0.5, 2.15);
    return g;
  },

  orbital: (p) => {
    const g = new THREE.Group();
    g.name = 'orbital-uplink';
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.82 });

    const base = box(0.92, 0.26, 0.86, darkM);
    base.position.y = 0.12;
    const gimbal = cyl(0.16, 0.24, 0.42, hullM, 12);
    gimbal.position.y = 0.4;

    const dishAssembly = new THREE.Group();
    dishAssembly.position.set(0, 0.68, 0.04);
    dishAssembly.rotation.x = 0.42;

    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.22, 0.26, 22, 1, true),
      mat(p.hull, { metalness: 0.86, roughness: 0.28, side: THREE.DoubleSide }),
    );
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.036, 8, 24), glow(0x80ddff));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.13;
    const feedHorn = cyl(0.035, 0.055, 0.48, darkM, 8);
    feedHorn.position.y = 0.26;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), glow(0xb9efff));
    beacon.position.y = 0.54;
    dishAssembly.add(dish, rim, feedHorn, beacon);

    g.add(base, gimbal, dishAssembly);
    tagMuzzle(g, 0, 1.15, 0.35);
    return g;
  },

  cinder: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const hullM = mat(p.hull, { metalness: 0.74 });

    const cradle = box(1.02, 0.28, 0.92, darkM);
    cradle.position.y = 0.14;
    g.add(cradle);

    for (const x of [-0.32, 0, 0.32]) {
      const tube = cyl(0.155, 0.165, 0.96, hullM, 12);
      tube.rotation.x = Math.PI / 2 - 0.28;
      tube.position.set(x, 0.38, 0.18);
      const cap = cyl(0.125, 0.125, 0.06, glow(0xff8743), 12);
      cap.rotation.x = tube.rotation.x;
      cap.position.set(x, 0.51, 0.64);
      g.add(tube, cap);
    }
    tagMuzzle(g, 0, 0.52, 0.72);
    return g;
  },

  mines: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const hullM = mat(p.hull, { metalness: 0.72 });

    const rack = box(0.98, 0.46, 0.88, darkM);
    rack.position.y = 0.22;
    const cover = box(1.04, 0.12, 0.92, hullM);
    cover.position.y = 0.5;
    g.add(rack, cover);

    for (let i = 0; i < 3; i += 1) {
      const disc = cyl(0.16, 0.16, 0.14, hullM, 12);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(-0.3 + i * 0.3, 0.22, 0.48);
      const core = cyl(0.085, 0.085, 0.17, glow(0xff7a3d), 10);
      core.rotation.x = Math.PI / 2;
      core.position.copy(disc.position);
      g.add(disc, core);
    }
    tagMuzzle(g, 0, 0.22, 0.62);
    return g;
  },

  smoke: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.78 });
    const canisterM = mat(0x4b5c52, { metalness: 0.5, roughness: 0.48 });

    const mount = box(0.84, 0.24, 0.76, darkM);
    mount.position.y = 0.12;
    g.add(mount);

    for (let i = 0; i < 4; i += 1) {
      const angleSpread = (i - 1.5) * 0.2;
      const tube = cyl(0.11, 0.12, 0.62, canisterM, 10);
      tube.rotation.x = Math.PI / 2 - 0.52;
      tube.rotation.z = -angleSpread * 0.5;
      tube.position.set((i - 1.5) * 0.21, 0.38, 0.16);
      const cap = cyl(0.115, 0.115, 0.05, glow(p.accent, 1.6), 10);
      cap.rotation.x = tube.rotation.x;
      cap.rotation.z = tube.rotation.z;
      cap.position.set((i - 1.5) * 0.24, 0.54, 0.42);
      g.add(tube, cap);
    }
    tagMuzzle(g, 0, 0.55, 0.5);
    return g;
  },

  rail: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.84 });
    const hullM = mat(p.hull, { metalness: 0.78 });
    const railM = mat(0xe2ecf6, { metalness: 0.98, roughness: 0.14 });

    const capacitor = loftHull(
      [
        { y: 0.02, w: 0.58, noseW: 0.36, noseZ: 0.45, cheekZ: 0.34, tailZ: -0.72 },
        { y: 0.3, w: 0.72, noseW: 0.44, noseZ: 0.56, cheekZ: 0.42, tailZ: -0.78 },
        { y: 0.54, w: 0.54, noseW: 0.32, noseZ: 0.42, cheekZ: 0.3, tailZ: -0.68 },
      ],
      hullM,
    );
    const spine = box(0.24, 0.22, 3.1, darkM);
    spine.position.set(0, 0.3, 1.28);
    const plasmaCore = box(0.065, 0.08, 3.05, glow(p.glow, 2.8));
    plasmaCore.position.set(0, 0.32, 1.48);
    g.add(capacitor, spine, plasmaCore);

    for (const side of [-1, 1]) {
      const blade = box(0.085, 0.22, 3.35, railM);
      blade.position.set(side * 0.16, 0.32, 1.52);
      g.add(blade);
    }
    for (let i = 0; i < 4; i += 1) {
      const clamp = box(0.42, 0.07, 0.12, darkM);
      clamp.position.set(0, 0.44, 0.68 + i * 0.68);
      g.add(clamp);
    }
    tagMuzzle(g, 0, 0.32, 3.22);
    return g;
  },

  /**
   * Minovsky beam cannon: a fat emitter bell on a vented capacitor block, with
   * a Minovsky core running the length of the barrel. Deliberately heavier and
   * rounder than the Longbow's twin rails so it reads as a different weapon.
   */
  beamcannon: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.86 });
    const hullM = mat(p.hull, { metalness: 0.8, roughness: 0.3 });
    const bellM = mat(0xd9e6f2, { metalness: 0.94, roughness: 0.18 });

    const capacitor = loftHull(
      [
        { y: 0.02, w: 0.62, noseW: 0.4, noseZ: 0.46, cheekZ: 0.36, tailZ: -0.76 },
        { y: 0.34, w: 0.8, noseW: 0.5, noseZ: 0.58, cheekZ: 0.44, tailZ: -0.84 },
        { y: 0.6, w: 0.58, noseW: 0.34, noseZ: 0.44, cheekZ: 0.3, tailZ: -0.72 },
      ],
      hullM,
    );
    g.add(capacitor);

    // vented heatsink fins down both flanks
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const fin = box(0.06, 0.26, 0.5, darkM);
        fin.position.set(side * 0.36, 0.32, -0.42 + i * 0.34);
        fin.rotation.z = side * 0.16;
        g.add(fin);
      }
    }

    // main barrel with a glowing Minovsky core sleeve
    const barrel = cyl(0.2, 0.24, 2.5, darkM, 18);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.34, 1.05);
    const core = cyl(0.11, 0.11, 2.2, glow(0x7beeff, 2.6), 14);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.34, 1.12);
    g.add(barrel, core);
    // rings that read as the accelerator stages
    for (let i = 0; i < 4; i += 1) {
      const stage = cyl(0.29, 0.29, 0.1, bellM, 18);
      stage.rotation.x = Math.PI / 2;
      stage.position.set(0, 0.34, 0.35 + i * 0.44);
      g.add(stage);
    }

    // flared emitter bell at the muzzle
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.24, 0.44, 20, 1, true), bellM);
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, 0.34, 2.42);
    const bellInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.2, 0.4, 20, 1, true),
      glow(0x9df4ff, 1.8),
    );
    bellInner.rotation.x = Math.PI / 2;
    bellInner.position.set(0, 0.34, 2.4);
    g.add(bell, bellInner);

    tagMuzzle(g, 0, 0.34, 2.7);
    return g;
  },

  mortar: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.76 });

    const base = box(0.92, 0.3, 0.92, darkM);
    base.position.y = 0.15;
    const recoilCradle = box(0.68, 0.42, 0.72, hullM);
    recoilCradle.position.set(0, 0.38, -0.05);
    const tube = cyl(0.24, 0.28, 1.55, darkM, 16);
    tube.rotation.x = Math.PI / 2 - 0.62;
    tube.position.set(0, 0.68, 0.42);
    const collar = cyl(0.29, 0.29, 0.22, glow(0xff9e3d, 2.0), 16);
    collar.rotation.x = tube.rotation.x;
    collar.position.set(0, 1.06, 0.94);
    g.add(base, recoilCradle, tube, collar);
    tagMuzzle(g, 0, 1.12, 1.04);
    return g;
  },

  overdrive: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const copperM = mat(0xb86d3c, { metalness: 0.88, roughness: 0.25 });

    const manifold = box(0.94, 0.32, 0.76, darkM);
    manifold.position.y = 0.16;
    g.add(manifold);

    for (let i = 0; i < 3; i += 1) {
      const x = (i - 1) * 0.28;
      const stack = cyl(0.11, 0.14, 0.86, copperM, 12);
      stack.rotation.x = -0.22;
      stack.position.set(x, 0.56, -0.08);
      const shroud = cyl(0.15, 0.15, 0.32, darkM, 12);
      shroud.rotation.x = -0.22;
      shroud.position.set(x, 0.42, -0.05);
      const flameCone = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.26, 10), glow(0xff7a3d));
      flameCone.rotation.x = -0.22;
      flameCone.position.set(x, 1.04, -0.18);
      g.add(stack, shroud, flameCone);
    }
    tagMuzzle(g, 0, 1.08, -0.18);
    return g;
  },

  nova: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.8 });
    const hullM = mat(p.hull, { metalness: 0.78 });

    const mount = box(0.76, 0.32, 0.76, darkM);
    mount.position.y = 0.16;
    const pylon = cyl(0.18, 0.26, 0.36, hullM, 12);
    pylon.position.y = 0.42;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.065, 10, 24), glow(0x8fd8ff));
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.62;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 20), hullM);
    innerRing.position.y = 0.62;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), glow(0xe4f7ff, 3.2));
    core.position.y = 0.62;
    g.add(mount, pylon, outerRing, innerRing, core);
    tagMuzzle(g, 0, 0.62, 0.5);
    return g;
  },

  beam_rifle: () => {
    const g = new THREE.Group();
    const navyM = mat(0x22303e, { roughness: 0.44, metalness: 0.68 });
    const darkM = mat(0x161d26, { roughness: 0.48, metalness: 0.76 });
    const chromeM = mat(0xc8d6e4, { roughness: 0.24, metalness: 0.9 });
    const scopeYellow = glow(0xffd238, 2.4);

    // Main XBR-M79 receiver body & top carry handle
    const receiver = loftHull(
      [
        { y: -0.22, w: 0.28, noseW: 0.18, noseZ: 1.48, cheekZ: 1.32, tailZ: -0.58 },
        { y: 0.2, w: 0.32, noseW: 0.2, noseZ: 1.56, cheekZ: 1.38, tailZ: -0.66 },
      ],
      navyM,
    );
    const topCarryRail = box(0.14, 0.16, 1.08, darkM);
    topCarryRail.position.set(0, 0.31, 0.28);
    const carryOpening = box(0.16, 0.07, 0.62, mat(0x0d131a, { roughness: 0.7, metalness: 0.4 }));
    carryOpening.position.set(0, 0.24, 0.28);

    // Rear e-cap stock & main pistol grip + angled foregrip
    const rearCap = cyl(0.13, 0.15, 0.44, darkM, 12);
    rearCap.rotation.x = Math.PI / 2;
    rearCap.position.set(0, 0.08, -0.78);
    const grip = box(0.14, 0.46, 0.22, darkM);
    grip.name = 'beam-rifle-grip';
    grip.position.set(0, -0.36, -0.06);
    grip.rotation.x = 0.24;
    const foreGrip = box(0.12, 0.4, 0.16, darkM);
    foreGrip.position.set(0.16, -0.34, 0.72);
    foreGrip.rotation.x = -0.18;
    foreGrip.rotation.z = -0.28;

    // Tapered mega-particle accelerator barrel & muzzle focusing cone
    const shroud = barrel(0.95, 0.13, navyM, 0.16, 14);
    shroud.position.set(0, 0.02, 1.92);
    const accelTube = barrel(1.25, 0.085, darkM, 0.11, 14);
    accelTube.position.set(0, 0.02, 2.82);
    const muzzleCone = cyl(0.065, 0.125, 0.36, navyM, 14);
    muzzleCone.rotation.x = Math.PI / 2;
    muzzleCone.position.set(0, 0.02, 3.55);
    const emitterTip = cyl(0.045, 0.06, 0.12, chromeM, 12);
    emitterTip.rotation.x = Math.PI / 2;
    emitterTip.position.set(0, 0.02, 3.74);

    // Signature RX-78 flip-out side circular optical targeting scope (golden-yellow lens!)
    const scopeArm = box(0.32, 0.09, 0.14, darkM);
    scopeArm.position.set(-0.24, 0.14, 1.18);
    const scopeHousing = cyl(0.2, 0.2, 0.26, navyM, 18);
    scopeHousing.rotation.x = Math.PI / 2;
    scopeHousing.position.set(-0.42, 0.2, 1.18);
    const scopeLens = cyl(0.155, 0.155, 0.28, scopeYellow, 18);
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(-0.42, 0.2, 1.19);

    g.add(
      receiver,
      topCarryRail,
      carryOpening,
      rearCap,
      grip,
      foreGrip,
      shroud,
      accelTube,
      muzzleCone,
      emitterTip,
      scopeArm,
      scopeHousing,
      scopeLens,
    );
    // Proportions: the RX-78's rifle is about 55% of the suit's height, not the
    // 74% the raw model came out at, which read as a telephone pole in the fist.
    g.scale.setScalar(BEAM_RIFLE_SCALE);
    tagMuzzle(g, 0, 0.02, 3.82);
    return g;
  },

  star_shield: () => {
    const g = new THREE.Group();
    const whiteM = mat(0xf0f4f8, { roughness: 0.34, metalness: 0.22 });
    const redM = mat(0xc9262c, { roughness: 0.36, metalness: 0.28 });
    const starYellowM = mat(0xf4b924, { roughness: 0.32, metalness: 0.42 });
    const darkM = mat(0x1b232c, { roughness: 0.48, metalness: 0.72 });

    // ---- forearm mount ---------------------------------------------------
    // The guard is strapped to the outside of the forearm: a clamp jaw hugs the
    // arm, a tongue bridges to a plate on the shield's back, and a standoff bar
    // gives the fingers something to close around. Mirror pairs are built so the
    // shield reads the same whichever arm carries it.
    const backPlate = box(0.5, 0.94, 0.12, darkM);
    backPlate.position.set(0, 0.26, -0.17);
    const mountParts: THREE.Object3D[] = [backPlate];
    for (const mountSide of [-1, 1]) {
      const jaw = box(0.26, 0.62, 0.46, darkM);
      jaw.name = 'shield-forearm-mount';
      jaw.position.set(mountSide * 0.62, 0.26, -0.3);
      const tongue = box(0.56, 0.24, 0.26, darkM);
      tongue.position.set(mountSide * 0.38, 0.26, -0.26);
      const jawBolt = cyl(0.075, 0.075, 0.3, starYellowM, 10);
      jawBolt.rotation.x = Math.PI / 2;
      jawBolt.position.set(mountSide * 0.5, 0.26, -0.5);
      // hand grip bar, right where the fingers of the guard hand close
      const gripBar = box(0.13, 0.66, 0.13, darkM);
      gripBar.name = 'shield-grip-bar';
      gripBar.position.set(mountSide * 0.86, 0.14, 0.3);
      const standoffs = [0.42, -0.12].map((gy) => {
        const standoff = box(0.1, 0.11, 0.46, darkM);
        standoff.position.set(mountSide * 0.86, gy, 0.08);
        return standoff;
      });
      // Tagged so the mount can drop the hardware on the side that faces away
      // from the carrying arm: it would otherwise stick out past the shield.
      for (const part of [jaw, tongue, jawBolt, gripBar, ...standoffs]) {
        part.userData.mountSide = mountSide;
      }
      mountParts.push(jaw, tongue, jawBolt, gripBar, ...standoffs);
    }

    // Iconic elongated hexagonal Federation Tower Kite Shield (mounted on outer left forearm)
    const shieldRig = new THREE.Group();
    shieldRig.name = 'guard-shield-rig';
    shieldRig.position.set(0.46, 0.22, 0.18);
    shieldRig.rotation.y = -0.34;
    shieldRig.rotation.z = -0.07;

    // Crisp white beveled hexagonal outer border frame (height ~3.05, width ~1.28)
    const outerRim = loftHull(
      [
        { y: -1.62, w: 0.74, noseW: 0.42, noseZ: 0.16, cheekZ: 0.12, tailZ: -0.08 },
        { y: -0.78, w: 1.18, noseW: 0.76, noseZ: 0.2, cheekZ: 0.14, tailZ: -0.08 },
        { y: 0.68, w: 1.28, noseW: 0.84, noseZ: 0.2, cheekZ: 0.14, tailZ: -0.08 },
        { y: 1.24, w: 1.06, noseW: 0.68, noseZ: 0.18, cheekZ: 0.12, tailZ: -0.08 },
        { y: 1.44, w: 0.68, noseW: 0.42, noseZ: 0.14, cheekZ: 0.1, tailZ: -0.08 },
      ],
      whiteM,
    );
    shieldRig.add(outerRim);

    // Crimson-red armored front face
    const redFace = loftHull(
      [
        { y: -1.48, w: 0.58, noseW: 0.32, noseZ: 0.23, cheekZ: 0.17, tailZ: 0.02 },
        { y: -0.72, w: 0.98, noseW: 0.62, noseZ: 0.27, cheekZ: 0.19, tailZ: 0.02 },
        { y: 0.62, w: 1.08, noseW: 0.68, noseZ: 0.27, cheekZ: 0.19, tailZ: 0.02 },
        { y: 1.14, w: 0.88, noseW: 0.56, noseZ: 0.24, cheekZ: 0.17, tailZ: 0.02 },
      ],
      redM,
    );
    shieldRig.add(redFace);

    // Upper white rectangular peep-window frame & dark Armored Viewport Slit
    const peepFrame = box(0.56, 0.22, 0.1, whiteM);
    peepFrame.position.set(0, 0.92, 0.23);
    const peepSlit = box(0.42, 0.09, 0.12, darkM);
    peepSlit.position.set(0, 0.92, 0.24);
    shieldRig.add(peepFrame, peepSlit);

    // Raised 4-Pointed Golden-Yellow Federation Star Cross Emblem
    const starVert = loftHull(
      [
        { y: -1.28, w: 0.05, noseW: 0.02, noseZ: 0.32, cheekZ: 0.28, tailZ: 0.22 },
        { y: -0.36, w: 0.22, noseW: 0.09, noseZ: 0.36, cheekZ: 0.3, tailZ: 0.22 },
        { y: 0.48, w: 0.05, noseW: 0.02, noseZ: 0.32, cheekZ: 0.28, tailZ: 0.22 },
      ],
      starYellowM,
    );
    const starHoriz = loftHull(
      [
        { y: -0.45, w: 0.78, noseW: 0.12, noseZ: 0.35, cheekZ: 0.29, tailZ: 0.22 },
        { y: -0.27, w: 0.78, noseW: 0.12, noseZ: 0.35, cheekZ: 0.29, tailZ: 0.22 },
      ],
      starYellowM,
    );
    shieldRig.add(starVert, starHoriz);

    // Federation unit stencil right below viewport slit
    const shieldDecal = makeHullDecalMesh('gundam_shield', 0.46, 0.23);
    shieldDecal.position.set(0, 0.64, 0.278);
    shieldRig.add(shieldDecal);

    // Recessed low-profile muzzle port on the shield face: the Star Tower
    // Shield is a cannon, so its shells should leave the face of the shield
    // instead of thin air two metres in front of the arm.
    const muzzlePort = cyl(0.13, 0.15, 0.16, darkM, 14);
    muzzlePort.rotation.x = Math.PI / 2;
    muzzlePort.position.set(0.04, -1.06, 0.3);
    const portRing = cyl(0.17, 0.17, 0.08, starYellowM, 14);
    portRing.rotation.x = Math.PI / 2;
    portRing.position.set(0.04, -1.06, 0.24);
    shieldRig.add(muzzlePort, portRing, ...mountParts);
    tagMuzzle(shieldRig, 0.04, -1.06, 0.44);

    g.add(shieldRig);
    return g;
  },

  coax_vulcan: (p) => {
    const g = new THREE.Group();
    const darkM = mat(0x1f262e, { roughness: 0.42, metalness: 0.78 });
    const trimM = mat(p.trim, { roughness: 0.38, metalness: 0.68 });
    const chromeM = mat(0xc8d4df, { roughness: 0.24, metalness: 0.9 });

    const shroud = loftHull(
      [
        { y: -0.22, w: 0.52, noseW: 0.34, noseZ: 1.05, cheekZ: 0.85, tailZ: -0.45 },
        { y: 0.22, w: 0.56, noseW: 0.38, noseZ: 1.15, cheekZ: 0.92, tailZ: -0.48 },
      ],
      trimM,
    );
    const ammoBox = box(0.28, 0.36, 0.74, darkM);
    ammoBox.position.set(0.28, -0.04, 0.16);
    const rotor = new THREE.Group();
    rotor.name = 'weapon-rotor';
    rotor.position.set(0, 0, 1.85);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = barrel(1.65, 0.036, chromeM, 0.036, 8);
      b.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0);
      rotor.add(b);
    }
    const clampRing = barrel(0.14, 0.16, darkM, 0.16, 14);
    clampRing.position.z = 0.62;
    rotor.add(clampRing);
    g.add(shroud, ammoBox, rotor);
    tagMuzzle(g, 0, 0, 2.75);
    return g;
  },

  bushmaster: (p) => {
    const g = new THREE.Group();
    const darkM = mat(0x1d252d, { roughness: 0.42, metalness: 0.78 });
    const hullM = mat(p.hull, { roughness: 0.4, metalness: 0.62 });
    const sightGlow = glow(p.glow, 2.6);

    const rwsCradle = box(0.46, 0.42, 1.24, hullM);
    rwsCradle.position.set(0, 0, 0.28);
    const flutedJacket = barrel(1.45, 0.11, darkM, 0.095, 12);
    flutedJacket.position.set(0, 0.02, 1.48);
    const longBarrel = barrel(1.55, 0.062, darkM, 0.056, 12);
    longBarrel.position.set(0, 0.02, 2.52);
    const muzzleBrake = box(0.16, 0.14, 0.26, darkM);
    muzzleBrake.position.set(0, 0.02, 3.32);
    const thermalPod = box(0.22, 0.2, 0.48, darkM);
    thermalPod.position.set(0.24, 0.24, 0.56);
    const lens = box(0.14, 0.12, 0.06, sightGlow);
    lens.position.set(0.24, 0.24, 0.81);
    g.add(rwsCradle, flutedJacket, longBarrel, muzzleBrake, thermalPod, lens);
    tagMuzzle(g, 0, 0.02, 3.48);
    return g;
  },

  twin_155: (p) => {
    const g = new THREE.Group();
    const darkM = mat(0x1d2329, { roughness: 0.44, metalness: 0.78 });
    const hullM = mat(p.hull, { roughness: 0.42, metalness: 0.62 });
    const chromeM = mat(0xc4d0db, { roughness: 0.28, metalness: 0.88 });

    // Armored mantlet housing Twin 155mm Tank Smoothbore Cannons (Type-61 style!)
    const mantlet = loftHull(
      [
        { y: -0.28, w: 0.92, noseW: 0.78, noseZ: 0.92, cheekZ: 0.78, tailZ: -0.42 },
        { y: 0.28, w: 0.96, noseW: 0.82, noseZ: 0.98, cheekZ: 0.82, tailZ: -0.46 },
      ],
      hullM,
    );
    g.add(mantlet);

    for (const bx of [-0.22, 0.22]) {
      const recoilSleeve = barrel(1.15, 0.14, darkM, 0.13, 14);
      recoilSleeve.position.set(bx, 0.02, 1.32);
      const mainTube = barrel(2.45, 0.105, chromeM, 0.098, 16);
      mainTube.position.set(bx, 0.02, 2.75);
      // Mid-barrel bore evacuator (fume extractor)
      const fumeExtractor = barrel(0.56, 0.145, hullM, 0.145, 16);
      fumeExtractor.position.set(bx, 0.02, 2.52);
      // Heavy slotted pepperbox muzzle brake
      const brake = box(0.26, 0.22, 0.38, darkM);
      brake.position.set(bx, 0.02, 4.02);
      g.add(recoilSleeve, mainTube, fumeExtractor, brake);
    }
    tagMuzzle(g, 0, 0.02, 4.24);
    return g;
  },

  atgm_pod: (p) => {
    const g = new THREE.Group();
    const hullM = mat(p.hull, { roughness: 0.4, metalness: 0.62 });
    const darkM = mat(0x1b232b, { roughness: 0.46, metalness: 0.76 });
    const empGlow = glow(p.glow, 2.8);

    const podBox = loftHull(
      [
        { y: -0.26, w: 0.68, noseW: 0.6, noseZ: 1.28, cheekZ: 1.18, tailZ: -0.48 },
        { y: 0.28, w: 0.72, noseW: 0.64, noseZ: 1.34, cheekZ: 1.24, tailZ: -0.52 },
      ],
      hullM,
    );
    g.add(podBox);
    for (const tx of [-0.16, 0.16]) {
      const launchTube = barrel(1.88, 0.13, darkM, 0.13, 14);
      launchTube.position.set(tx, 0.02, 0.52);
      const seekerHead = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), empGlow);
      seekerHead.position.set(tx, 0.02, 1.44);
      g.add(launchTube, seekerHead);
    }
    tagMuzzle(g, 0, 0.02, 1.88);
    return g;
  },
};

/* ------------------------------------------------------------------ *
 * Armour & Reactor Modules (contoured to the V-tapered glacis hull)
 * ------------------------------------------------------------------ */

const ARMOUR_MODELS: Record<string, ModelBuilder> = {
  h_service: (p) => {
    const g = new THREE.Group();
    const trimM = mat(p.trim, { metalness: 0.72 });
    const accentM = mat(p.accent, { metalness: 0.58 });
    for (const side of [-1, 1]) {
      const cheekPlate = box(0.56, 0.2, 0.08, trimM);
      cheekPlate.position.set(side * 0.58, 0.96, 1.0);
      cheekPlate.rotation.y = side * -0.36;
      cheekPlate.rotation.z = side * -0.14;
      cheekPlate.rotation.x = -0.12;
      const stripe = box(0.44, 0.055, 0.09, accentM);
      stripe.position.set(side * 0.58, 1.04, 1.02);
      stripe.rotation.copy(cheekPlate.rotation);
      g.add(cheekPlate, stripe);
    }
    return g;
  },

  h_lattice: (p) => {
    const g = new THREE.Group();
    const darkM = mat(p.dark, { metalness: 0.82 });
    const steelM = mat(0x9fb0bc, { metalness: 0.9, roughness: 0.26 });
    for (const side of [-1, 1]) {
      const stanchion = box(0.08, 0.96, 0.22, darkM);
      stanchion.position.set(side * 0.88, 0.88, 0.92);
      stanchion.rotation.y = side * -0.28;
      g.add(stanchion);
      for (let i = 0; i < 4; i += 1) {
        const slat = box(0.76, 0.055, 0.09, steelM);
        slat.position.set(side * 0.56, 0.52 + i * 0.22, 1.06 - i * 0.03);
        slat.rotation.y = side * -0.32;
        slat.rotation.x = -0.12;
        g.add(slat);
      }
    }
    return g;
  },

  h_ballistic: (p) => {
    const g = new THREE.Group();
    const slabM = mat(0x6d5d4d, { metalness: 0.46, roughness: 0.62 });
    const darkM = mat(p.dark, { metalness: 0.8 });
    for (const side of [-1, 1]) {
      const shield = loftHull(
        [
          { y: -0.46, w: 0.52, noseW: 0.34, noseZ: 0.12, cheekZ: 0.08, tailZ: -0.08 },
          { y: 0.06, w: 0.68, noseW: 0.46, noseZ: 0.16, cheekZ: 0.1, tailZ: -0.1 },
          { y: 0.48, w: 0.58, noseW: 0.38, noseZ: 0.12, cheekZ: 0.08, tailZ: -0.08 },
        ],
        slabM,
      );
      shield.position.set(side * 0.68, 0.9, 0.96);
      shield.rotation.y = side * -0.34;
      shield.rotation.x = -0.12;
      const clamp = box(0.22, 0.18, 0.24, darkM);
      clamp.position.set(side * 0.68, 1.28, 0.92);
      g.add(shield, clamp);
    }
    const gorget = box(1.06, 0.24, 0.18, darkM);
    gorget.position.set(0, 1.48, 0.88);
    gorget.rotation.x = -0.24;
    g.add(gorget);
    return g;
  },

  h_reactive: (p) => {
    const g = new THREE.Group();
    const eraM = mat(0x33584b, { metalness: 0.5, roughness: 0.48 });
    const darkM = mat(p.dark, { metalness: 0.8 });
    for (let row = 0; row < 2; row += 1) {
      for (const side of [-1, 1]) {
        for (let col = 0; col < 2; col += 1) {
          const brick = box(0.32, 0.26, 0.12, eraM);
          const x = side * (0.42 + col * 0.34);
          const z = 1.06 - col * 0.12 - row * 0.05;
          brick.position.set(x, 0.68 + row * 0.34, z);
          brick.rotation.y = side * -0.34;
          brick.rotation.x = -0.14;
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), glow(0x7fe0c0, 2.0));
          stud.position.set(x, 0.68 + row * 0.34, z + 0.07);
          g.add(brick, stud);
        }
      }
    }
    const trim = box(1.12, 0.12, 0.16, darkM);
    trim.position.set(0, 1.36, 0.94);
    g.add(trim);
    return g;
  },

  h_ablation: (p) => {
    const g = new THREE.Group();
    const ceramicM = mat(0x886c54, { metalness: 0.44, roughness: 0.64 });
    const darkM = mat(p.dark, { metalness: 0.82 });
    for (let i = 0; i < 3; i += 1) {
      for (const side of [-1, 1]) {
        const plate = box(0.62 - i * 0.05, 0.24, 0.14, ceramicM);
        plate.position.set(side * 0.58, 0.58 + i * 0.28, 1.02 - i * 0.06);
        plate.rotation.y = side * -0.34;
        plate.rotation.x = -0.18;
        g.add(plate);
      }
    }
    const sternumLock = box(0.24, 0.82, 0.18, darkM);
    sternumLock.position.set(0, 0.86, 1.12);
    sternumLock.rotation.x = -0.12;
    g.add(sternumLock);
    return g;
  },

  h_luna_armor: (p) => {
    const g = new THREE.Group();
    const ventYellow = mat(p.accent, { roughness: 0.32, metalness: 0.42 });
    const darkM = mat(p.dark, { roughness: 0.5, metalness: 0.72 });

    // Iconic RX-78 twin inset golden-yellow 3-slat chest intake louvers + yellow collar lip
    for (const side of [-1, 1]) {
      const bezel = box(0.46, 0.34, 0.1, darkM);
      bezel.position.set(side * 0.52, 1.12, 0.86);
      bezel.rotation.y = side * -0.16;
      bezel.rotation.x = -0.16;
      g.add(bezel);
      for (let i = 0; i < 3; i += 1) {
        const louver = box(0.42, 0.068, 0.12, ventYellow);
        louver.position.set(side * 0.52, 1.01 + i * 0.105, 0.88 - i * 0.016);
        louver.rotation.y = side * -0.16;
        louver.rotation.x = -0.22;
        g.add(louver);
      }
    }
    const collarTrim = box(0.76, 0.1, 0.58, ventYellow);
    collarTrim.position.set(0, 1.56, 0.14);
    g.add(collarTrim);
    return g;
  },

  h_era_skirts: (p) => {
    const g = new THREE.Group();
    const eraM = mat(p.trim, { roughness: 0.46, metalness: 0.58 });
    const darkM = mat(0x1f252b, { roughness: 0.5, metalness: 0.72 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const brick = box(0.28, 0.22, 0.12, eraM);
        brick.position.set(side * (0.42 + i * 0.28), 0.54, 1.24 - i * 0.18);
        brick.rotation.y = side * -0.42;
        brick.rotation.x = -0.28;
        g.add(brick);
      }
      for (let s = 0; s < 3; s++) {
        const tube = cyl(0.048, 0.048, 0.28, darkM, 10);
        tube.rotation.x = Math.PI / 3;
        tube.rotation.z = side * -0.25;
        tube.position.set(side * 1.18, 0.72 + s * 0.06, 0.44 - s * 0.16);
        g.add(tube);
      }
    }
    return g;
  },
};

/**
 * Reactor modules mount a sleek armored turbine aperture in the sternum recess (+Z)
 * and showcase distinct reactor hardware on the dorsal spine (-Z).
 */
const REACTOR_MODELS: Record<string, ModelBuilder> = {
  c_standard: (p) => {
    const g = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.04, 8, 18), mat(p.dark, { metalness: 0.86 }));
    bezel.position.set(0, 0.94, 1.18);
    const chestCore = cyl(0.12, 0.12, 0.08, glow(p.glow, 2.8), 12);
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 0.94, 1.17);
    const dorsalCell = cyl(0.24, 0.28, 0.72, mat(p.dark, { metalness: 0.82 }), 14);
    dorsalCell.position.set(0, 1.02, -1.18);
    const dorsalRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.032, 8, 18), glow(p.glow));
    dorsalRing.rotation.x = Math.PI / 2;
    dorsalRing.position.set(0, 1.18, -1.18);
    g.add(bezel, chestCore, dorsalCell, dorsalRing);
    return g;
  },

  c_fused: (p) => {
    const g = new THREE.Group();
    const bezel = box(0.34, 0.44, 0.12, mat(p.dark, { metalness: 0.86 }));
    bezel.position.set(0, 0.94, 1.16);
    const chestSlit = box(0.12, 0.32, 0.14, glow(p.glow, 2.8));
    chestSlit.position.set(0, 0.94, 1.18);
    for (const side of [-0.24, 0.24]) {
      const capCell = cyl(0.17, 0.17, 0.88, mat(0x2b4b54, { metalness: 0.76 }), 14);
      capCell.position.set(side, 1.04, -1.22);
      const glowBand = cyl(0.18, 0.18, 0.15, glow(0x7fe0c0), 14);
      glowBand.position.set(side, 1.04, -1.22);
      g.add(capCell, glowBand);
    }
    g.add(bezel, chestSlit);
    return g;
  },

  c_solar: (p) => {
    const g = new THREE.Group();
    const bezel = box(0.36, 0.24, 0.12, mat(p.dark, { metalness: 0.84 }));
    bezel.position.set(0, 0.94, 1.16);
    const core = box(0.26, 0.14, 0.14, glow(0x52b8ff, 2.8));
    core.position.set(0, 0.94, 1.18);
    g.add(bezel, core);
    for (const side of [-1, 1]) {
      const wingFrame = box(0.84, 1.18, 0.07, mat(p.dark, { metalness: 0.8 }));
      wingFrame.position.set(side * 0.96, 1.28, -1.18);
      wingFrame.rotation.y = side * 0.36;
      wingFrame.rotation.z = side * -0.22;
      const cells = box(0.72, 1.02, 0.09, mat(0x163c62, { emissive: 0x2674b8, emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.22 }));
      cells.position.copy(wingFrame.position);
      cells.rotation.copy(wingFrame.rotation);
      g.add(wingFrame, cells);
    }
    return g;
  },

  c_volatile: (p) => {
    const g = new THREE.Group();
    const shroud = cyl(0.2, 0.22, 0.14, mat(p.dark, { metalness: 0.86 }), 8);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.94, 1.16);
    const ember = cyl(0.13, 0.13, 0.16, glow(0xff7a3d, 3.0), 8);
    ember.rotation.x = Math.PI / 2;
    ember.position.set(0, 0.94, 1.17);
    const dorsalDrum = cyl(0.3, 0.3, 0.82, mat(0x4a3426, { metalness: 0.78 }), 14);
    dorsalDrum.position.set(0, 1.02, -1.24);
    g.add(shroud, ember, dorsalDrum);
    for (let i = 0; i < 4; i += 1) {
      const arc = box(0.055, 0.56, 0.07, glow(0xffb347, 2.6));
      arc.position.set(-0.18 + i * 0.12, 1.02, -1.52);
      arc.rotation.z = (i - 1.5) * 0.28;
      g.add(arc);
    }
    return g;
  },

  c_titan: (p) => {
    const g = new THREE.Group();
    const irisFrame = cyl(0.21, 0.24, 0.14, mat(p.dark, { metalness: 0.88 }), 6);
    irisFrame.rotation.x = Math.PI / 2;
    irisFrame.position.set(0, 0.94, 1.16);
    const chestCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), glow(p.glow, 3.2));
    chestCrystal.position.set(0, 0.94, 1.2);
    const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 8, 18), mat(0xd8e6f2, { metalness: 0.94, roughness: 0.18 }));
    chestRing.position.set(0, 0.94, 1.21);

    const containment = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), mat(0x28343e, { metalness: 0.88 }));
    containment.position.set(0, 1.06, -1.22);
    const sunCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), glow(p.glow, 3.0));
    sunCore.position.set(0, 1.06, -1.42);
    g.add(irisFrame, chestCrystal, chestRing, containment, sunCore);

    for (const side of [-1, 1]) {
      const gyro = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 20), mat(0xcfdbe6, { metalness: 0.94, roughness: 0.2 }));
      gyro.rotation.y = side * 0.65;
      gyro.position.set(side * 0.12, 1.06, -1.22);
      g.add(gyro);
    }
    return g;
  },

  c_minovsky: () => {
    const g = new THREE.Group();
    const packGrey = mat(0x3a4452, { roughness: 0.44, metalness: 0.62 });
    const darkM = mat(0x1b222b, { roughness: 0.48, metalness: 0.75 });
    const saberWhite = mat(0xf2f6fa, { roughness: 0.3, metalness: 0.24 });
    const saberRed = mat(0xc9262c, { roughness: 0.36, metalness: 0.34 });
    const vernierGlow = glow(0x6ad8ff, 2.6);

    // Classic dorsal RX-78 rectangular-chamfered backpack
    const packBody = loftHull(
      [
        { y: 0.56, w: 1.18, noseW: 0.86, noseZ: -0.46, cheekZ: -0.54, tailZ: -1.04 },
        { y: 1.44, w: 1.24, noseW: 0.92, noseZ: -0.46, cheekZ: -0.54, tailZ: -1.08 },
      ],
      packGrey,
    );
    const centerBlock = box(0.46, 0.78, 0.18, darkM);
    centerBlock.position.set(0, 1.0, -1.06);
    g.add(packBody, centerBlock);

    // Twin angled lower vernier rocket bells + twin tilted dorsal Beam Saber hilts!
    for (const side of [-1, 1]) {
      const vernierBell = cyl(0.14, 0.22, 0.34, darkM, 14);
      vernierBell.rotation.x = 0.38;
      vernierBell.position.set(side * 0.34, 0.46, -0.96);
      const vernierCore = cyl(0.1, 0.16, 0.12, vernierGlow, 12);
      vernierCore.rotation.x = 0.38;
      vernierCore.position.set(side * 0.34, 0.36, -1.0);
      g.add(vernierBell, vernierCore);

      // Iconic white Beam Saber hilt angled up and outward behind each shoulder
      const saberSocket = cyl(0.11, 0.12, 0.28, darkM, 12);
      saberSocket.position.set(side * 0.48, 1.48, -0.78);
      saberSocket.rotation.z = side * -0.34;
      saberSocket.rotation.x = -0.14;

      const saberHilt = new THREE.Group();
      saberHilt.position.set(side * 0.56, 1.62, -0.81);
      saberHilt.rotation.z = side * -0.34;
      saberHilt.rotation.x = -0.14;
      const hiltTube = cyl(0.082, 0.088, 0.92, saberWhite, 14);
      hiltTube.position.y = 0.38;
      const redCollar = cyl(0.095, 0.095, 0.12, saberRed, 14);
      redCollar.position.y = 0.06;
      const emitterCap = cyl(0.065, 0.086, 0.14, saberWhite, 12);
      emitterCap.position.y = 0.88;
      saberHilt.add(hiltTube, redCollar, emitterCap);
      g.add(saberSocket, saberHilt);
    }
    return g;
  },

  c_turbine_v12: (p) => {
    const g = new THREE.Group();
    const darkM = mat(0x1c2228, { roughness: 0.48, metalness: 0.76 });
    const drumM = mat(p.trim, { roughness: 0.44, metalness: 0.58 });
    const manifoldGlow = glow(p.glow, 2.2);

    // Bustle stowage basket + twin external auxiliary diesel/fusion drums
    const bustleRack = box(1.42, 0.44, 0.56, darkM);
    bustleRack.position.set(0, 0.68, -1.48);
    g.add(bustleRack);
    for (const side of [-1, 1]) {
      const fuelDrum = cyl(0.24, 0.24, 0.68, drumM, 14);
      fuelDrum.rotation.z = Math.PI / 2;
      fuelDrum.position.set(side * 0.46, 0.58, -1.86);
      const exhaustStack = cyl(0.085, 0.1, 0.62, darkM, 12);
      exhaustStack.rotation.x = -0.28;
      exhaustStack.position.set(side * 0.78, 0.92, -1.52);
      const stackGlow = cyl(0.065, 0.075, 0.08, manifoldGlow, 10);
      stackGlow.rotation.x = -0.28;
      stackGlow.position.set(side * 0.78, 1.2, -1.6);
      g.add(fuelDrum, exhaustStack, stackGlow);
    }
    return g;
  },
};

/** Every model key the factory floor knows how to assemble. */
export const MODEL_KEYS: ReadonlySet<string> = new Set([
  ...Object.keys(WEAPON_MODELS),
  ...Object.keys(ARMOUR_MODELS),
  ...Object.keys(REACTOR_MODELS),
  ...COMPONENTS.filter((c) => c.slot === 'drive').map((c) => c.model ?? c.id),
]);

/** The model key a mounted component contributes (frames use FRAME_SHAPES). */
export function componentModelKey(id: string): string | null {
  const comp = getComponent(id);
  if (!comp || comp.slot === 'frame') return null;
  return comp.model ?? comp.weapon ?? comp.id;
}

/* ------------------------------------------------------------------ *
 * Chassis Specifications & Palette
 * ------------------------------------------------------------------ */

interface FrameSpec {
  hipWidth: number;
  hipY: number;
  pelvisY: number;
  torsoY: number;
  shoulderX: number;
  shoulderY: number;
  pylonX: number;
  pylonY: number;
  stanceRoll: number;
  digitigrade: boolean;
}

const FRAME_SPECS: Record<VehicleType, FrameSpec> = {
  warden: {
    hipWidth: 0.94,
    hipY: 2.94,
    pelvisY: 3.0,
    torsoY: 3.34,
    shoulderX: 1.52,
    shoulderY: 1.28,
    pylonX: 1.04,
    pylonY: 1.78,
    stanceRoll: 0.125,
    digitigrade: false,
  },
  pyre: {
    hipWidth: 1.04,
    hipY: 2.8,
    pelvisY: 2.88,
    torsoY: 3.2,
    shoulderX: 1.7,
    shoulderY: 1.22,
    pylonX: 1.18,
    pylonY: 1.74,
    stanceRoll: 0.135,
    digitigrade: false,
  },
  glacier: {
    hipWidth: 0.88,
    hipY: 3.12,
    pelvisY: 3.18,
    torsoY: 3.5,
    shoulderX: 1.4,
    shoulderY: 1.32,
    pylonX: 0.96,
    pylonY: 1.82,
    stanceRoll: 0.115,
    digitigrade: true,
  },
  gundam: {
    hipWidth: 0.68,
    hipY: 3.38,
    pelvisY: 3.42,
    torsoY: 3.74,
    shoulderX: 1.28,
    shoulderY: 1.44,
    pylonX: 0.52,
    pylonY: 1.06,
    stanceRoll: 0.175, // Master Grade Katoki-dachi wide heroic A-stance!
    digitigrade: false,
  },
  type61: {
    hipWidth: 1.66,
    hipY: 0.62,
    pelvisY: 0.98,
    torsoY: 1.86,
    shoulderX: 1.38,
    shoulderY: 0.44,
    pylonX: 0.84,
    pylonY: 0.98,
    stanceRoll: 0,
    digitigrade: false,
  },
  stryker: {
    hipWidth: 1.48,
    hipY: 0.68,
    pelvisY: 1.18,
    torsoY: 2.18,
    shoulderX: 1.32,
    shoulderY: 0.42,
    pylonX: 0.72,
    pylonY: 0.94,
    stanceRoll: 0,
    digitigrade: false,
  },
};

export type MechPaintId =
  | 'standard'
  | 'tricolor'
  | 'obsidian'
  | 'crimson'
  | 'desert'
  | 'arctic'
  | 'cobalt'
  | 'hazard';

export interface MechPaintDef {
  id: MechPaintId;
  name: string;
  swatch: string;
  trimSwatch: string;
  accentSwatch: string;
  palette?: MechPalette;
}

export const MECH_PAINTS: readonly MechPaintDef[] = [
  {
    id: 'standard',
    name: 'Factory Issue',
    swatch: '#5a6d7c',
    trimSwatch: '#8ea2b2',
    accentSwatch: '#7fe0d4',
  },
  {
    id: 'tricolor',
    name: 'RX-78 Tricolor',
    swatch: '#eef3f8',
    trimSwatch: '#1d58a8',
    accentSwatch: '#c9262c',
    palette: { hull: 0xeef3f8, trim: 0x1d58a8, dark: 0x242d38, accent: 0xf4b924, glow: 0xffd238 },
  },
  {
    id: 'obsidian',
    name: 'Spec-Ops Obsidian',
    swatch: '#262d36',
    trimSwatch: '#4c5868',
    accentSwatch: '#ff4f38',
    palette: { hull: 0x262d36, trim: 0x4c5868, dark: 0x12161b, accent: 0xff4f38, glow: 0xff4f38 },
  },
  {
    id: 'crimson',
    name: 'Crimson Ace',
    swatch: '#8e242c',
    trimSwatch: '#d4dde6',
    accentSwatch: '#ffc44d',
    palette: { hull: 0x8e242c, trim: 0xd4dde6, dark: 0x1b1619, accent: 0xffc44d, glow: 0xffc44d },
  },
  {
    id: 'desert',
    name: 'Sandstorm Tan',
    swatch: '#9e845b',
    trimSwatch: '#5e5b48',
    accentSwatch: '#5ce0ff',
    palette: { hull: 0x9e845b, trim: 0x5e5b48, dark: 0x211e18, accent: 0x5ce0ff, glow: 0x5ce0ff },
  },
  {
    id: 'arctic',
    name: 'Arctic Whiteout',
    swatch: '#c4d2de',
    trimSwatch: '#4d6378',
    accentSwatch: '#4eedff',
    palette: { hull: 0xc4d2de, trim: 0x4d6378, dark: 0x19232c, accent: 0x4eedff, glow: 0x4eedff },
  },
  {
    id: 'cobalt',
    name: 'Cobalt Vanguard',
    swatch: '#2b4f82',
    trimSwatch: '#bccde0',
    accentSwatch: '#64f4ff',
    palette: { hull: 0x2b4f82, trim: 0xbccde0, dark: 0x151e2b, accent: 0x64f4ff, glow: 0x64f4ff },
  },
  {
    id: 'hazard',
    name: 'Foundry Hazard',
    swatch: '#b08026',
    trimSwatch: '#464b52',
    accentSwatch: '#ff8c32',
    palette: { hull: 0xb08026, trim: 0x464b52, dark: 0x1c1b17, accent: 0xff8c32, glow: 0xff8c32 },
  },
];

export function isValidMechPaint(id: unknown): id is MechPaintId {
  return typeof id === 'string' && MECH_PAINTS.some((p) => p.id === id);
}

function paletteFor(vehicle: VehicleType, paint?: MechPaintId): MechPalette {
  if (paint && paint !== 'standard') {
    const custom = MECH_PAINTS.find((entry) => entry.id === paint)?.palette;
    if (custom) return { ...custom };
  }
  if (vehicle === 'gundam') {
    return {
      hull: 0xeff3f8,
      trim: 0x1d58a8,
      dark: 0x242d38,
      accent: 0xf4b924,
      glow: 0xffd238,
    };
  }
  const v = VEHICLES[vehicle];
  const base = new THREE.Color(v.armorColor);
  const trim = base.clone().lerp(new THREE.Color(0xdde8f2), 0.24);
  const accentHex = new THREE.Color(v.accent).getHex();
  return {
    hull: v.armorColor,
    trim: trim.getHex(),
    dark: 0x182028,
    accent: accentHex,
    glow: accentHex,
  };
}

/* ------------------------------------------------------------------ *
 * Articulated Leg Builder (Heroic A-stance grounded cleanly on y = 0)
 * ------------------------------------------------------------------ */

function buildArticulatedLegs(
  m: Mats,
  vehicle: VehicleType,
  spec: FrameSpec,
  driveId: string,
  thrusters: THREE.Mesh[],
): { group: THREE.Group; leftLeg: LegJoints; rightLeg: LegJoints } {
  const group = new THREE.Group();

  // 1. Tracked Tank Caterpillar Running Gear (M61A5 Valkyrie or Caterpillar Siege Tracks)
  if (vehicle === 'type61' || driveId === 'd_heavy_tracks') {
    let leftLeg!: LegJoints;
    let rightLeg!: LegJoints;
    const trackX = vehicle === 'type61' ? spec.hipWidth : 1.54;
    for (const side of [1, -1] as const) {
      const hip = new THREE.Group();
      hip.position.set(side * trackX, 0.58, 0);
      const knee = new THREE.Group();
      const ankle = new THREE.Group();
      const wheels: THREE.Object3D[] = [];

      // Endless rubber-pad caterpillar track belt (bottom touches y = 0 cleanly!)
      const beltLower = box(0.76, 0.24, 4.46, m.tread);
      beltLower.position.set(0, -0.46, 0.05);
      const beltUpper = box(0.76, 0.2, 4.72, m.tread);
      beltUpper.position.set(0, 0.44, 0.05);
      const beltFrontSlope = box(0.76, 0.68, 0.22, m.tread);
      beltFrontSlope.position.set(0, 0.04, 2.44);
      beltFrontSlope.rotation.x = 0.48;
      const beltRearSlope = box(0.76, 0.68, 0.22, m.tread);
      beltRearSlope.position.set(0, 0.04, -2.34);
      beltRearSlope.rotation.x = -0.48;
      hip.add(beltLower, beltUpper, beltFrontSlope, beltRearSlope);

      // 5 dual-rimmed steel roadwheels + toothed front drive sprocket + rear idler wheel
      const wheelZs = [-1.72, -0.86, 0.0, 0.86, 1.72];
      for (const wz of wheelZs) {
        const wGroup = new THREE.Group();
        wGroup.position.set(0, -0.14, wz);
        const rim = cyl(0.34, 0.34, 0.68, m.dark, 16);
        rim.rotation.z = Math.PI / 2;
        const hub = cyl(0.16, 0.16, 0.74, m.chrome, 10);
        hub.rotation.z = Math.PI / 2;
        const spoke = box(0.76, 0.08, 0.48, m.trim);
        wGroup.add(rim, hub, spoke);
        hip.add(wGroup);
        wheels.push(wGroup);
      }
      for (const sz of [2.36, -2.26]) {
        const sprocket = new THREE.Group();
        sprocket.position.set(0, 0.16, sz);
        const gear = cyl(0.32, 0.32, 0.7, m.dark, 12);
        gear.rotation.z = Math.PI / 2;
        const cross = box(0.74, 0.46, 0.1, m.chrome);
        sprocket.add(gear, cross);
        hip.add(sprocket);
        wheels.push(sprocket);
      }

      // Armored Chobham ballistic side track skirts + mudguards
      const sideSkirt = loftHull(
        [
          { y: -0.02, w: 0.22, noseW: 0.18, noseZ: 2.66, cheekZ: 2.42, tailZ: -2.56 },
          { y: 0.64, w: 0.26, noseW: 0.2, noseZ: 2.74, cheekZ: 2.5, tailZ: -2.62 },
        ],
        m.hull,
      );
      sideSkirt.position.set(side * 0.38, 0, 0.05);
      const hazardPlate = box(0.08, 0.14, 0.68, m.hazard);
      hazardPlate.position.set(side * 0.5, 0.32, 2.15);
      hip.add(sideSkirt, hazardPlate, knee);
      knee.add(ankle);
      group.add(hip);

      const joints: LegJoints = {
        hip,
        knee,
        ankle,
        restHipX: 0,
        restHipY: 0,
        restHipZ: 0,
        restKneeX: 0,
        restAnkleX: 0,
        digitigrade: false,
        isVehicle: true,
        wheels,
      };
      if (side === 1) leftLeg = joints;
      else rightLeg = joints;
    }
    return { group, leftLeg, rightLeg };
  }

  // 2. 6x6 All-Terrain Combat Wheels & Wishbone Suspension (LAV-88 Stryker or 6x6 Wheels)
  if (vehicle === 'stryker' || driveId === 'd_6x6_wheels') {
    let leftLeg!: LegJoints;
    let rightLeg!: LegJoints;
    const wheelX = vehicle === 'stryker' ? spec.hipWidth : 1.44;
    for (const side of [1, -1] as const) {
      const hip = new THREE.Group();
      hip.position.set(side * wheelX, 0.68, 0);
      const knee = new THREE.Group();
      const ankle = new THREE.Group();
      const wheels: THREE.Object3D[] = [];

      // 3 oversize run-flat off-road combat tires per side (6x6 total, resting at y = 0!)
      for (const wz of [-1.76, 0.0, 1.76]) {
        const wGroup = new THREE.Group();
        wGroup.position.set(0, 0, wz);
        const tire = cyl(0.68, 0.68, 0.54, m.tread, 22);
        tire.rotation.z = Math.PI / 2;
        const sidewall = cyl(0.46, 0.46, 0.58, m.dark, 18);
        sidewall.rotation.z = Math.PI / 2;
        const ctisHub = cyl(0.24, 0.24, 0.62, m.trim, 12);
        ctisHub.rotation.z = Math.PI / 2;
        const lugBar = box(0.64, 0.1, 0.68, m.chrome);
        const lugBar2 = box(0.64, 0.68, 0.1, m.chrome);
        wGroup.add(tire, sidewall, ctisHub, lugBar, lugBar2);
        hip.add(wGroup);
        wheels.push(wGroup);

        // Angled independent wishbone coilover strut & flared wheel-arch fender
        const shock = cyl(0.065, 0.065, 0.86, m.chrome, 8);
        shock.position.set(-side * 0.28, 0.34, wz);
        shock.rotation.z = side * 0.34;
        const fender = box(0.64, 0.14, 1.34, m.hull);
        fender.position.set(0, 0.78, wz);
        hip.add(shock, fender);
      }

      hip.add(knee);
      knee.add(ankle);
      group.add(hip);

      const joints: LegJoints = {
        hip,
        knee,
        ankle,
        restHipX: 0,
        restHipY: 0,
        restHipZ: 0,
        restKneeX: 0,
        restAnkleX: 0,
        digitigrade: false,
        isVehicle: true,
        wheels,
      };
      if (side === 1) leftLeg = joints;
      else rightLeg = joints;
    }
    return { group, leftLeg, rightLeg };
  }

  const heavy = driveId === 'd_atlas' || driveId === 'd_anvil';
  const light = driveId === 'd_sprint';
  const skimmer = driveId === 'd_skimmer';
  const anvil = driveId === 'd_anvil';
  const isMobileSuit = vehicle === 'gundam' || driveId === 'd_mobile_suit';
  const wScale = heavy ? 1.2 : light ? 0.86 : 1.0;

  let leftLeg!: LegJoints;
  let rightLeg!: LegJoints;

  const msWhite = m.hull;
  const msRed = mat(0xc9262c, { roughness: 0.36, metalness: 0.28 });

  for (const side of [1, -1] as const) {
    const hip = new THREE.Group();
    // Subtle heroic lead-foot Z offset on Gundam (left leg slightly forward, right braced back!)
    const heroLeadZ = vehicle === 'gundam' ? (side === 1 ? 0.12 : -0.1) : 0;
    hip.position.set(side * spec.hipWidth, spec.hipY, heroLeadZ);

    // Master Grade Katoki-dachi wide A-stance splay + outward toe-turn!
    const restHipZ = side * spec.stanceRoll;
    const restHipY = side * (isMobileSuit ? 0.22 : 0.15);
    hip.rotation.order = 'YXZ';
    hip.rotation.y = restHipY;
    hip.rotation.z = restHipZ;

    // Geared rotary hip ball-and-drum
    const hipDrum = cyl(0.26, 0.26, 0.38 * wScale, m.dark, 16);
    hipDrum.rotation.z = Math.PI / 2;
    const hipHub = cyl(0.15, 0.15, 0.44 * wScale, m.chrome, 12);
    hipHub.rotation.z = Math.PI / 2;
    hip.add(hipDrum, hipHub);

    const knee = new THREE.Group();
    const ankle = new THREE.Group();
    ankle.rotation.order = 'ZXY';
    ankle.rotation.z = -restHipZ;

    let restHipX: number;
    let restKneeX: number;
    let restAnkleX: number;

    if (isMobileSuit && !spec.digitigrade) {
      // RX-78 MASTER GRADE PROPORTIONS: Sleek 1 : 1.32 thigh-to-shin Katoki ratio & heroic S-stance!
      const totalDrop = spec.hipY / Math.cos(spec.stanceRoll);
      const thighLen = totalDrop * 0.395;
      const shinLen = totalDrop * 0.505;
      const footDrop = totalDrop - thighLen - shinLen;

      // Left leg (+1) steps slightly forward, right leg (-1) braces back with crisp knee articulation
      restHipX = side === 1 ? -0.13 : -0.02;
      restKneeX = side === 1 ? 0.22 : 0.12;
      restAnkleX = -(restHipX + restKneeX);

      hip.rotation.x = restHipX;
      knee.position.set(0, -thighLen, 0);
      knee.rotation.x = restKneeX;
      ankle.position.set(0, -shinLen, 0);
      ankle.rotation.x = restAnkleX;

      // Sleek tapered white Master Grade thigh armor with upper hip cut-line
      const thighCore = box(0.34 * wScale, thighLen, 0.4, m.dark);
      thighCore.position.set(0, -thighLen * 0.5, 0);
      const thighArmor = loftHull(
        [
          { y: -thighLen * 0.94, w: 0.48 * wScale, noseW: 0.28, noseZ: 0.32, cheekZ: 0.24, tailZ: -0.26 },
          { y: -thighLen * 0.42, w: 0.56 * wScale, noseW: 0.34, noseZ: 0.38, cheekZ: 0.28, tailZ: -0.3 },
          { y: -0.05, w: 0.52 * wScale, noseW: 0.3, noseZ: 0.34, cheekZ: 0.26, tailZ: -0.28 },
        ],
        msWhite,
      );
      hip.add(thighCore, thighArmor);

      // Exposed dark-grey double-jointed knee + circular side caps + sharp Katoki polygonal kneecap
      const kneeDrum = cyl(0.2, 0.2, 0.5 * wScale, m.dark, 16);
      kneeDrum.rotation.z = Math.PI / 2;
      const kneeCap = loftHull(
        [
          { y: -0.36, w: 0.38 * wScale, noseW: 0.2, noseZ: 0.46, cheekZ: 0.34, tailZ: 0.06 },
          { y: 0.06, w: 0.42 * wScale, noseW: 0.22, noseZ: 0.52, cheekZ: 0.38, tailZ: 0.08 },
          { y: 0.34, w: 0.32 * wScale, noseW: 0.16, noseZ: 0.4, cheekZ: 0.3, tailZ: 0.08 },
        ],
        msWhite,
      );
      const kneeVent = box(0.16 * wScale, 0.22, 0.1, m.dark);
      kneeVent.position.set(0, -0.06, 0.48);
      knee.add(kneeDrum, kneeCap, kneeVent);

      // Sculpted flared white Gunpla shin & calf with front panel recess
      const shinCore = box(0.36 * wScale, shinLen, 0.4, m.dark);
      shinCore.position.set(0, -shinLen * 0.5, 0);
      const shinArmor = loftHull(
        [
          { y: -shinLen * 0.94, w: 0.56 * wScale, noseW: 0.3, noseZ: 0.34, cheekZ: 0.26, tailZ: -0.34 },
          { y: -shinLen * 0.56, w: 0.78 * wScale, noseW: 0.38, noseZ: 0.44, cheekZ: 0.34, tailZ: -0.48 },
          { y: -shinLen * 0.28, w: 0.74 * wScale, noseW: 0.36, noseZ: 0.42, cheekZ: 0.32, tailZ: -0.44 },
          { y: -0.08, w: 0.56 * wScale, noseW: 0.28, noseZ: 0.34, cheekZ: 0.26, tailZ: -0.32 },
        ],
        msWhite,
      );
      const shinSeam = box(0.045 * wScale, shinLen * 0.48, 0.06, m.dark);
      shinSeam.position.set(0, -shinLen * 0.52, 0.42);
      const calfVernier = cyl(0.07, 0.09, 0.06, m.glow, 10);
      calfVernier.rotation.x = 0.65;
      calfVernier.position.set(0, -shinLen * 0.66, -0.46);
      knee.add(shinCore, shinArmor, shinSeam, calfVernier);
      thrusters.push(calfVernier);

      // Angled white ankle guard cuff + circular side ankle discs + crimson-red Mobile Suit boot!
      const ankleBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), m.dark);
      const ankleGuard = box(0.72 * wScale, 0.24, 0.72, msWhite);
      ankleGuard.position.set(0, -0.02, 0.14);
      ankleGuard.rotation.x = 0.24;
      for (const sx of [-1, 1]) {
        const ankleDisc = cyl(0.14, 0.14, 0.08, msWhite, 14);
        ankleDisc.rotation.z = Math.PI / 2;
        ankleDisc.position.set(sx * 0.38 * wScale, -0.02, -0.04);
        ankle.add(ankleDisc);
      }

      const soleH = 0.14;
      const soleY = -footDrop + soleH * 0.5;
      // Red heel & forefoot sole grounded cleanly at y = 0
      const redSole = box(0.68 * wScale, soleH, 1.38, msRed);
      redSole.position.set(0, soleY, 0.26);
      const redToe = loftHull(
        [
          { y: soleY - 0.05, w: 0.68 * wScale, noseW: 0.46, noseZ: 1.04, cheekZ: 0.88, tailZ: 0.28 },
          { y: soleY + 0.18, w: 0.58 * wScale, noseW: 0.38, noseZ: 0.88, cheekZ: 0.74, tailZ: 0.24 },
        ],
        msRed,
      );
      const whiteInstep = loftHull(
        [
          { y: soleY + 0.06, w: 0.62 * wScale, noseW: 0.4, noseZ: 0.52, cheekZ: 0.4, tailZ: -0.34 },
          { y: soleY + 0.28, w: 0.5 * wScale, noseW: 0.32, noseZ: 0.36, cheekZ: 0.28, tailZ: -0.28 },
        ],
        msWhite,
      );
      ankle.add(ankleBall, ankleGuard, redSole, redToe, whiteInstep);
    } else if (spec.digitigrade) {
      // GLACIER-7: Tall, razor-sharp reverse-joint (digitigrade) predator legs
      const thighLen = 1.42;
      const shinLen = 1.48;
      restHipX = -0.34;
      restKneeX = 0.8;
      restAnkleX = -(restHipX + restKneeX);

      hip.rotation.x = restHipX;
      knee.position.set(0, -thighLen, 0);
      knee.rotation.x = restKneeX;
      ankle.position.set(0, -shinLen, 0);
      ankle.rotation.x = restAnkleX;

      const thighCore = box(0.32 * wScale, thighLen, 0.42, m.dark);
      thighCore.position.set(0, -thighLen * 0.5, 0);
      const thighCarapace = loftHull(
        [
          { y: -thighLen * 0.92, w: 0.42 * wScale, noseW: 0.18, noseZ: 0.36, cheekZ: 0.24, tailZ: -0.14 },
          { y: -thighLen * 0.42, w: 0.62 * wScale, noseW: 0.24, noseZ: 0.46, cheekZ: 0.32, tailZ: -0.2 },
          { y: -0.06, w: 0.52 * wScale, noseW: 0.22, noseZ: 0.34, cheekZ: 0.24, tailZ: -0.18 },
        ],
        m.hull,
      );
      const thighTrim = box(0.5 * wScale, 0.12, 0.32, m.accent);
      thighTrim.position.set(0, -thighLen * 0.36, 0.28);
      const thighPiston = cyl(0.06, 0.06, thighLen * 0.82, m.chrome, 10);
      thighPiston.position.set(0, -thighLen * 0.52, -0.24);
      hip.add(thighCore, thighCarapace, thighTrim, thighPiston);

      // Sharp forward-jutting reverse knee chevron
      const kneeDrum = cyl(0.26, 0.26, 0.44 * wScale, m.dark, 14);
      kneeDrum.rotation.z = Math.PI / 2;
      const kneeSpur = loftHull(
        [
          { y: -0.22, w: 0.38 * wScale, noseW: 0.14, noseZ: 0.48, cheekZ: 0.26, tailZ: -0.1 },
          { y: 0.12, w: 0.46 * wScale, noseW: 0.16, noseZ: 0.58, cheekZ: 0.3, tailZ: -0.08 },
          { y: 0.36, w: 0.3 * wScale, noseW: 0.1, noseZ: 0.36, cheekZ: 0.2, tailZ: -0.06 },
        ],
        m.trim,
      );
      knee.add(kneeDrum, kneeSpur);

      // Sleek reverse-swept shin blade & calf thruster
      const shinCore = box(0.28 * wScale, shinLen, 0.36, m.dark);
      shinCore.position.set(0, -shinLen * 0.5, 0);
      const shinGreave = loftHull(
        [
          { y: -shinLen * 0.92, w: 0.54 * wScale, noseW: 0.2, noseZ: 0.34, cheekZ: 0.22, tailZ: -0.16 },
          { y: -shinLen * 0.46, w: 0.48 * wScale, noseW: 0.18, noseZ: 0.38, cheekZ: 0.26, tailZ: -0.14 },
          { y: -0.1, w: 0.42 * wScale, noseW: 0.16, noseZ: 0.3, cheekZ: 0.2, tailZ: -0.12 },
        ],
        m.hull,
      );
      const shockCyl = cyl(0.085, 0.085, 0.66, m.copper, 10);
      shockCyl.position.set(0, -0.44, -0.22);
      const shockRod = cyl(0.048, 0.048, 0.72, m.chrome, 10);
      shockRod.position.set(0, -0.92, -0.22);

      const calfJet = cyl(0.12, 0.19, 0.52, m.dark, 12);
      calfJet.rotation.x = -0.28;
      calfJet.position.set(0, -0.62, -0.3);
      const jetGlow = cyl(0.095, 0.15, 0.12, m.glow, 12);
      jetGlow.rotation.x = -0.28;
      jetGlow.position.set(0, -0.88, -0.38);
      thrusters.push(jetGlow);
      knee.add(shinCore, shinGreave, shockCyl, shockRod, calfJet, jetGlow);

      const dropToAnkle =
        (thighLen * Math.cos(restHipX) + shinLen * Math.cos(restHipX + restKneeX)) *
        Math.cos(spec.stanceRoll);
      const footBottomOffset = spec.hipY - dropToAnkle;

      const ankleBall = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), m.dark);
      const soleH = 0.18;
      const soleY = -footBottomOffset + soleH * 0.5;
      const strutLen = Math.max(0.18, Math.abs(soleY));
      const tarsusStrut = box(0.28 * wScale, strutLen, 0.32, m.dark);
      tarsusStrut.position.set(0, soleY * 0.5, 0.12);
      tarsusStrut.rotation.x = -0.28;

      const sole = box(0.82 * wScale, soleH, 1.32, m.tread);
      sole.position.set(0, soleY, 0.26);
      for (const talonSide of [-0.24, 0.24]) {
        const talon = loftHull(
          [
            { y: soleY - 0.06, w: 0.28 * wScale, noseW: 0.1, noseZ: 1.24, cheekZ: 1.02, tailZ: 0.56 },
            { y: soleY + 0.16, w: 0.24 * wScale, noseW: 0.08, noseZ: 1.06, cheekZ: 0.9, tailZ: 0.52 },
          ],
          m.hull,
        );
        talon.position.x = talonSide * wScale;
        talon.rotation.y = talonSide * -0.12;
        ankle.add(talon);
      }
      const heel = box(0.42 * wScale, 0.2, 0.48, m.dark);
      heel.position.set(0, soleY + 0.02, -0.42);
      heel.rotation.x = -0.22;
      ankle.add(ankleBall, tarsusStrut, sole, heel);
    } else {
      // WARDEN-9 & PYRE-12: Sculpted armored titan legs with chevron knees & flared greaves
      const totalDrop = spec.hipY / Math.cos(spec.stanceRoll);
      const thighLen = totalDrop * 0.46;
      const shinLen = totalDrop * 0.45;
      const footDrop = totalDrop - thighLen - shinLen;

      restHipX = -0.09;
      restKneeX = 0.18;
      restAnkleX = -0.09;

      hip.rotation.x = restHipX;
      knee.position.set(0, -thighLen, 0);
      knee.rotation.x = restKneeX;
      ankle.position.set(0, -shinLen, 0);
      ankle.rotation.x = restAnkleX;

      // Dark mechanical thigh endoskeleton + sculpted V-tapered thigh carapace
      const thighFrame = box(0.42 * wScale, thighLen, 0.48, m.dark);
      thighFrame.position.set(0, -thighLen * 0.5, 0);
      const thighCarapace = loftHull(
        [
          { y: -thighLen * 0.88, w: 0.56 * wScale, noseW: 0.24, noseZ: 0.38, cheekZ: 0.28, tailZ: -0.18 },
          { y: -thighLen * 0.38, w: 0.78 * wScale, noseW: 0.34, noseZ: 0.48, cheekZ: 0.36, tailZ: -0.24 },
          { y: -0.06, w: 0.68 * wScale, noseW: 0.3, noseZ: 0.38, cheekZ: 0.28, tailZ: -0.2 },
        ],
        m.hull,
      );
      const thighSide = box(0.14, thighLen * 0.64, 0.46, m.trim);
      thighSide.position.set(side * 0.41 * wScale, -thighLen * 0.44, 0.04);
      const pistonHousing = cyl(0.11, 0.11, thighLen * 0.54, m.copper, 10);
      pistonHousing.position.set(0, -thighLen * 0.34, -0.28);
      const pistonRod = cyl(0.064, 0.064, thighLen * 0.62, m.chrome, 10);
      pistonRod.position.set(0, -thighLen * 0.68, -0.28);
      hip.add(thighFrame, thighCarapace, thighSide, pistonHousing, pistonRod);

      // Geared knee drum + aggressive jutting chevron knee-spike shield
      const kneeDrum = cyl(0.32, 0.32, 0.54 * wScale, m.dark, 16);
      kneeDrum.rotation.z = Math.PI / 2;
      const kneeCap = cyl(0.18, 0.18, 0.6 * wScale, m.chrome, 12);
      kneeCap.rotation.z = Math.PI / 2;
      const kneeShield = loftHull(
        [
          { y: -0.28, w: 0.54 * wScale, noseW: 0.2, noseZ: 0.5, cheekZ: 0.34, tailZ: 0.08 },
          { y: 0.08, w: 0.68 * wScale, noseW: 0.26, noseZ: 0.62, cheekZ: 0.42, tailZ: 0.1 },
          { y: 0.38, w: 0.48 * wScale, noseW: 0.18, noseZ: 0.44, cheekZ: 0.32, tailZ: 0.12 },
        ],
        m.trim,
      );
      const kneeHazard = box(0.38 * wScale, 0.075, 0.12, m.hazard);
      kneeHazard.position.set(0, 0.18, 0.54);
      kneeHazard.rotation.x = -0.24;
      knee.add(kneeDrum, kneeCap, kneeShield, kneeHazard);

      // Flared mecha shin greave (narrow below knee -> wide armored ankle flare!)
      const shinFrame = box(0.44 * wScale, shinLen, 0.5, m.dark);
      shinFrame.position.set(0, -shinLen * 0.5, 0.02);
      const shinGreave = loftHull(
        [
          { y: -shinLen * 0.94, w: 0.88 * wScale, noseW: 0.34, noseZ: 0.54, cheekZ: 0.4, tailZ: -0.24 },
          { y: -shinLen * 0.52, w: 0.78 * wScale, noseW: 0.3, noseZ: 0.5, cheekZ: 0.38, tailZ: -0.2 },
          { y: -0.14, w: 0.58 * wScale, noseW: 0.24, noseZ: 0.38, cheekZ: 0.28, tailZ: -0.16 },
        ],
        m.hull,
      );
      const shinCrest = box(0.24 * wScale, shinLen * 0.68, 0.14, m.trim);
      shinCrest.position.set(0, -shinLen * 0.56, 0.48);
      shinCrest.rotation.x = 0.1;

      const calfThruster = cyl(0.15, 0.24, 0.56, m.dark, 14);
      calfThruster.rotation.x = -0.28;
      calfThruster.position.set(0, -shinLen * 0.46, -0.28);
      const calfGlow = cyl(0.12, 0.19, 0.12, m.glow, 12);
      calfGlow.rotation.x = -0.28;
      calfGlow.position.set(0, -shinLen * 0.72, -0.36);
      thrusters.push(calfGlow);
      knee.add(shinFrame, shinGreave, shinCrest, calfThruster, calfGlow);

      // Ankle pistons & wide splayed 3-point talon foot grounded on y = 0
      const ankleJoint = cyl(0.22, 0.22, 0.42 * wScale, m.chrome, 12);
      ankleJoint.rotation.z = Math.PI / 2;
      const soleH = 0.2;
      const soleY = -footDrop + soleH * 0.5;
      const sole = box(0.96 * wScale, soleH, 1.38, m.tread);
      sole.position.set(0, soleY, 0.2);

      for (const toeSide of [-1, 1]) {
        const toe = loftHull(
          [
            { y: soleY - 0.06, w: 0.38 * wScale, noseW: 0.18, noseZ: 1.24, cheekZ: 1.06, tailZ: 0.48 },
            { y: soleY + 0.18, w: 0.32 * wScale, noseW: 0.14, noseZ: 1.04, cheekZ: 0.9, tailZ: 0.46 },
          ],
          m.hull,
        );
        toe.position.x = toeSide * 0.25 * wScale;
        toe.rotation.y = toeSide * -0.1;
        ankle.add(toe);
      }
      const bridgeGuard = loftHull(
        [
          { y: soleY + 0.04, w: 0.68 * wScale, noseW: 0.32, noseZ: 0.76, cheekZ: 0.62, tailZ: 0.16 },
          { y: soleY + 0.28, w: 0.52 * wScale, noseW: 0.24, noseZ: 0.56, cheekZ: 0.46, tailZ: 0.14 },
        ],
        m.trim,
      );
      const heelSpur = box(0.62 * wScale, 0.22, 0.46, m.dark);
      heelSpur.position.set(0, soleY + 0.02, -0.52);
      heelSpur.rotation.x = -0.22;
      ankle.add(ankleJoint, sole, bridgeGuard, heelSpur);
    }

    // Drive-specific visual upgrades (distinct mesh counts & silhouettes)
    if (light) {
      const aeroVane = box(0.09, 0.96, 0.36, m.accent);
      aeroVane.position.set(side * 0.38, -0.52, -0.22);
      aeroVane.rotation.x = 0.22;
      const sprintBoost = cyl(0.075, 0.12, 0.28, m.glow, 10);
      sprintBoost.position.set(side * 0.38, -0.94, -0.3);
      thrusters.push(sprintBoost);
      knee.add(aeroVane, sprintBoost);
    }
    if (driveId === 'd_atlas') {
      const brace = box(0.22, 1.02, 0.58, m.trim);
      brace.position.set(side * 0.5, -0.56, 0.06);
      const damper = cyl(0.105, 0.105, 0.92, m.chrome, 10);
      damper.position.set(side * 0.56, -0.56, -0.14);
      knee.add(brace, damper);
    }
    if (anvil) {
      const outrigger = box(1.32, 0.18, 1.66, m.dark);
      outrigger.position.set(0, -0.14, 0.2);
      for (const zOff of [-0.56, 0.98]) {
        const spade = box(0.88, 0.24, 0.2, m.hazard);
        spade.position.set(0, -0.12, zOff);
        ankle.add(spade);
      }
      ankle.add(outrigger);
    }
    if (skimmer) {
      const pontoon = box(1.24, 0.18, 1.98, m.trim);
      pontoon.position.set(0, -0.14, 0.24);
      for (const jetX of [-0.32, 0.32]) {
        const hoverJet = barrel(0.36, 0.12, m.glow, 0.15, 10);
        hoverJet.position.set(jetX, -0.06, -0.78);
        thrusters.push(hoverJet);
        ankle.add(hoverJet);
      }
      ankle.add(pontoon);
    }

    knee.add(ankle);
    hip.add(knee);
    group.add(hip);

    const joints: LegJoints = {
      hip,
      knee,
      ankle,
      restHipX,
      restHipY,
      restHipZ,
      restKneeX,
      restAnkleX,
      digitigrade: spec.digitigrade,
    };
    if (side === 1) leftLeg = joints;
    else rightLeg = joints;
  }

  return { group, leftLeg, rightLeg };
}

/* ------------------------------------------------------------------ *
 * Frame-Specific Pelvis / Lower Vehicle Hull, Faceted V-Torso & Head
 * ------------------------------------------------------------------ */

function buildPelvis(
  m: Mats,
  vehicle: VehicleType,
  spec: FrameSpec,
  thrusters: THREE.Mesh[],
): THREE.Group {
  const pelvis = new THREE.Group();
  pelvis.position.y = spec.pelvisY;

  if (vehicle === 'type61') {
    // M61A5 VALKYRIE: Low-slung sloped composite Main Battle Tank lower & upper hull!
    const tankHull = loftHull(
      [
        { y: -0.52, w: 2.38, noseW: 2.02, noseZ: 2.48, cheekZ: 2.18, tailW: 2.18, tailZ: -2.42 },
        { y: 0.08, w: 2.66, noseW: 2.28, noseZ: 2.98, cheekZ: 2.62, tailW: 2.44, tailZ: -2.68 },
        { y: 0.72, w: 2.58, noseW: 2.12, noseZ: 2.12, cheekZ: 1.88, tailW: 2.38, tailZ: -2.58 },
      ],
      m.hull,
    );
    // Front lower glacis dozer lip, tow shackles & dual armored tactical headlights
    const lowerGlacis = box(2.14, 0.24, 0.36, m.trim);
    lowerGlacis.position.set(0, -0.18, 2.74);
    lowerGlacis.rotation.x = 0.42;
    const driverHatch = box(0.62, 0.14, 0.46, m.dark);
    driverHatch.position.set(0, 0.68, 1.56);
    const driverPeriscope = box(0.42, 0.075, 0.12, m.glow);
    driverPeriscope.position.set(0, 0.75, 1.72);

    for (const side of [-1, 1]) {
      const towHook = box(0.14, 0.18, 0.28, m.chrome);
      towHook.position.set(side * 0.82, 0.04, 2.94);
      const headlightBox = box(0.32, 0.2, 0.22, m.dark);
      headlightBox.position.set(side * 1.06, 0.46, 2.38);
      const headlightLens = cyl(0.075, 0.075, 0.08, m.glow, 12);
      headlightLens.rotation.x = Math.PI / 2;
      headlightLens.position.set(side * 1.06, 0.46, 2.48);

      // Rear turbine radiator louvers & twin glowing exhaust manifolds
      const louverGrille = box(0.86, 0.08, 0.92, m.dark);
      louverGrille.position.set(side * 0.58, 0.73, -1.82);
      const exhaustPipe = barrel(0.38, 0.13, m.glow, 0.16, 12);
      exhaustPipe.position.set(side * 0.76, 0.24, -2.72);
      thrusters.push(exhaustPipe);
      pelvis.add(towHook, headlightBox, headlightLens, louverGrille, exhaustPipe);
    }

    const turretRing = cyl(1.18, 1.24, 0.24, m.dark, 24);
    turretRing.position.set(0, 0.8, -0.08);
    pelvis.add(tankHull, lowerGlacis, driverHatch, driverPeriscope, turretRing);
    return pelvis;
  }

  if (vehicle === 'stryker') {
    // LAV-88 STRYKER: Sloped V-Hull Mine-Resistant 6x6 Armored Fighting Vehicle!
    const ifvHull = loftHull(
      [
        { y: -0.58, w: 1.72, noseW: 1.24, noseZ: 2.38, cheekZ: 2.08, tailW: 1.62, tailZ: -2.42 },
        { y: 0.12, w: 2.36, noseW: 1.88, noseZ: 2.92, cheekZ: 2.48, tailW: 2.22, tailZ: -2.64 },
        { y: 0.88, w: 2.18, noseW: 1.62, noseZ: 1.86, cheekZ: 1.62, tailW: 2.06, tailZ: -2.52 },
      ],
      m.hull,
    );
    // Ribbed trim-vane nose, brush-guard bullbar & armored driver windshield
    const trimVane = box(1.68, 0.44, 0.1, m.trim);
    trimVane.position.set(0, 0.34, 2.66);
    trimVane.rotation.x = -0.56;
    const bullBar = box(1.84, 0.12, 0.18, m.dark);
    bullBar.position.set(0, 0.08, 2.98);
    const driverWindshield = box(0.92, 0.16, 0.14, m.glow);
    driverWindshield.position.set(0, 0.74, 1.78);
    driverWindshield.rotation.x = -0.45;

    for (const side of [-1, 1]) {
      const headlight = box(0.24, 0.12, 0.12, m.glow);
      headlight.position.set(side * 0.78, 0.22, 2.86);
      const stowagePack = box(0.18, 0.42, 1.48, m.trim);
      stowagePack.position.set(side * 1.16, 0.56, -0.62);
      const turboVent = barrel(0.36, 0.12, m.glow, 0.15, 12);
      turboVent.position.set(side * 0.68, 0.18, -2.68);
      thrusters.push(turboVent);
      pelvis.add(headlight, stowagePack, turboVent);
    }

    const rwsCollar = cyl(0.94, 1.04, 0.24, m.dark, 22);
    rwsCollar.position.set(0, 0.94, -0.14);
    pelvis.add(ifvHull, trimVane, bullBar, driverWindshield, rwsCollar);
    return pelvis;
  }

  if (vehicle === 'gundam') {
    const msWhite = m.hull;
    const msRed = mat(0xc9262c, { roughness: 0.36, metalness: 0.28 });
    const msYellow = m.accent;

    // Katoki S-Curve: pelvis thrusts subtly forward with angled independent hip skirts!
    pelvis.rotation.x = -0.07;

    const hipCore = box(1.22, 0.4, 0.82, m.dark);
    // Central crotch block: sleek chamfered white cheeks + crimson face + golden-yellow V-chevron!
    const crotchHousing = loftHull(
      [
        { y: -0.44, w: 0.36, noseW: 0.24, noseZ: 0.6, cheekZ: 0.48, tailZ: -0.4 },
        { y: 0.18, w: 0.42, noseW: 0.3, noseZ: 0.68, cheekZ: 0.54, tailZ: -0.44 },
      ],
      msWhite,
    );
    const crotchRed = box(0.22, 0.34, 0.14, msRed);
    crotchRed.position.set(0, -0.06, 0.62);
    crotchRed.rotation.x = -0.14;
    for (const vx of [-1, 1]) {
      const vArm = box(0.11, 0.045, 0.08, msYellow);
      vArm.position.set(vx * 0.045, 0.04, 0.68);
      vArm.rotation.z = vx * 0.52;
      pelvis.add(vArm);
    }

    // Flared left & right white front skirt plates angled outward over the wide A-stance thighs!
    for (const side of [-1, 1]) {
      const frontSkirt = box(0.46, 0.56, 0.13, msWhite);
      frontSkirt.position.set(side * 0.46, -0.1, 0.48);
      frontSkirt.rotation.x = -0.18;
      frontSkirt.rotation.y = side * -0.12;
      frontSkirt.rotation.z = side * 0.08;
      const yellowPod = box(0.3, 0.3, 0.1, msYellow);
      yellowPod.position.set(side * 0.46, -0.1, 0.55);
      yellowPod.rotation.copy(frontSkirt.rotation);

      const sideSkirt = box(0.14, 0.5, 0.7, msWhite);
      sideSkirt.position.set(side * 0.76, -0.08, 0.02);
      sideSkirt.rotation.z = side * 0.22;

      const rearSkirt = box(0.44, 0.52, 0.13, msWhite);
      rearSkirt.position.set(side * 0.42, -0.1, -0.44);
      rearSkirt.rotation.x = 0.16;
      pelvis.add(frontSkirt, yellowPod, sideSkirt, rearSkirt);
    }

    const waistJoint = cyl(0.36, 0.4, 0.34, m.dark, 18);
    waistJoint.position.y = 0.24;
    pelvis.add(hipCore, crotchHousing, crotchRed, waistJoint);
    return pelvis;
  }

  const coreW = vehicle === 'pyre' ? 1.56 : vehicle === 'glacier' ? 1.24 : 1.4;
  const subFrame = box(coreW, 0.44, 0.96, m.dark);
  const codpiece = loftHull(
    [
      { y: -0.44, w: coreW * 0.34, noseW: 0.18, noseZ: 0.68, cheekZ: 0.54, tailZ: 0.16 },
      { y: -0.06, w: coreW * 0.48, noseW: 0.26, noseZ: 0.82, cheekZ: 0.64, tailZ: 0.18 },
      { y: 0.24, w: coreW * 0.42, noseW: 0.24, noseZ: 0.66, cheekZ: 0.54, tailZ: 0.18 },
    ],
    m.hull,
  );
  const codSensor = box(0.22, 0.08, 0.12, m.accent);
  codSensor.position.set(0, 0.08, 0.76);
  codSensor.rotation.x = -0.28;

  const rearButtress = loftHull(
    [
      { y: -0.34, w: coreW * 0.62, noseW: 0.32, noseZ: -0.18, cheekZ: -0.26, tailZ: -0.76 },
      { y: 0.18, w: coreW * 0.74, noseW: 0.38, noseZ: -0.18, cheekZ: -0.28, tailZ: -0.82 },
    ],
    m.trim,
  );

  // Narrow geared hydraulic waist turret & dual chrome waist pistons
  const turretRing = cyl(coreW * 0.38, coreW * 0.44, 0.42, m.dark, 20);
  turretRing.position.y = 0.24;
  const ringCollar = cyl(coreW * 0.4, coreW * 0.4, 0.07, m.chrome, 20);
  ringCollar.position.y = 0.34;
  pelvis.add(subFrame, codpiece, codSensor, rearButtress, turretRing, ringCollar);

  for (const side of [-1, 1]) {
    // Swept articulated hip-tasset armor plates + hydraulic waist struts
    const tasset = loftHull(
      [
        { y: -0.52, w: 0.16, noseW: 0.08, noseZ: 0.48, cheekZ: 0.38, tailZ: -0.46 },
        { y: 0.12, w: 0.22, noseW: 0.12, noseZ: 0.56, cheekZ: 0.46, tailZ: -0.52 },
      ],
      m.hull,
    );
    tasset.position.set(side * (coreW * 0.58), -0.06, 0.04);
    tasset.rotation.z = side * 0.28;
    const waistPiston = cyl(0.055, 0.055, 0.46, m.chrome, 8);
    waistPiston.position.set(side * (coreW * 0.34), 0.28, 0.26);
    waistPiston.rotation.z = side * -0.16;
    pelvis.add(tasset, waistPiston);
  }

  return pelvis;
}

function buildTorsoAndHead(
  m: Mats,
  vehicle: VehicleType,
  spec: FrameSpec,
  thrusters: THREE.Mesh[],
): { torso: THREE.Group; head: THREE.Group } {
  const torso = new THREE.Group();
  torso.position.y = spec.torsoY;
  const head = new THREE.Group();

  if (vehicle === 'type61') {
    // M61A5 VALKYRIE: Wide wedge-armored Heavy Battle Tank Turret + CITV Hunter-Killer Cupola + Whip Antennas!
    const turretShell = loftHull(
      [
        { y: -0.06, w: 2.34, noseW: 1.48, noseZ: 1.46, cheekZ: 1.18, tailW: 1.88, tailZ: -1.56 },
        { y: 0.48, w: 2.68, noseW: 1.62, noseZ: 1.62, cheekZ: 1.28, tailW: 2.08, tailZ: -1.86, yFront: -0.06 },
        { y: 0.94, w: 2.18, noseW: 1.28, noseZ: 1.08, cheekZ: 0.88, tailW: 1.76, tailZ: -1.68 },
      ],
      m.hull,
    );
    const commanderCupola = cyl(0.38, 0.42, 0.22, m.trim, 16);
    commanderCupola.position.set(-0.52, 1.02, -0.18);
    const gunnerSight = box(0.36, 0.26, 0.44, m.dark);
    gunnerSight.position.set(0.54, 1.04, 0.46);
    const gunnerLens = box(0.24, 0.14, 0.08, m.glow);
    gunnerLens.position.set(0.54, 1.04, 0.68);
    torso.add(turretShell, commanderCupola, gunnerSight, gunnerLens);

    // Panoramic CITV Optical Mast (`head` swivels independently!) + Twin Flexible Comms Whip Antennas!
    head.position.set(-0.52, 1.22, -0.18);
    const citvDrum = cyl(0.22, 0.24, 0.34, m.dark, 14);
    const citvLens = box(0.24, 0.12, 0.1, m.glow);
    citvLens.position.set(0, 0.02, 0.22);
    head.add(citvDrum, citvLens);

    for (const side of [-1, 1]) {
      const whipBase = cyl(0.055, 0.075, 0.24, m.dark, 8);
      whipBase.position.set(side * 0.86, 1.02, -1.48);
      const whipRod = cyl(0.014, 0.028, 2.05, m.chrome, 6);
      whipRod.position.set(side * 0.88, 2.06, -1.58);
      whipRod.rotation.x = -0.1;
      const whipTip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), m.glow);
      whipTip.position.set(side * 0.88, 3.06, -1.68);
      const turretDecal = makeHullDecalMesh('tank_61', 0.62, 0.31);
      turretDecal.position.set(side * 1.24, 0.5, -0.22);
      turretDecal.rotation.y = side * (Math.PI / 2);
      turretDecal.rotation.z = side * -0.18;
      torso.add(whipBase, whipRod, whipTip, turretDecal);
    }

    torso.add(head);
    return { torso, head };
  }

  if (vehicle === 'stryker') {
    // LAV-88 STRYKER: Angular Unmanned Remote Weapon Station (RWS) Turret + Mast Radar!
    const rwsTurret = loftHull(
      [
        { y: -0.04, w: 1.88, noseW: 1.08, noseZ: 1.18, cheekZ: 0.94, tailW: 1.52, tailZ: -1.24 },
        { y: 0.44, w: 2.14, noseW: 1.22, noseZ: 1.32, cheekZ: 1.04, tailW: 1.68, tailZ: -1.42, yFront: -0.05 },
        { y: 0.84, w: 1.68, noseW: 0.92, noseZ: 0.86, cheekZ: 0.68, tailW: 1.34, tailZ: -1.18 },
      ],
      m.hull,
    );
    const armorCrown = box(1.12, 0.12, 1.18, m.trim);
    armorCrown.position.set(0, 0.88, -0.14);
    torso.add(rwsTurret, armorCrown);

    // Electro-Optical Target Acquisition Mast (`head`) + Dual Tactical Whip Antennas
    head.position.set(0, 1.18, -0.08);
    const mastPillar = cyl(0.12, 0.16, 0.42, m.dark, 12);
    const eoBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), m.trim);
    eoBall.position.y = 0.24;
    const eoLens = box(0.22, 0.09, 0.12, m.glow);
    eoLens.position.set(0, 0.24, 0.2);
    head.add(mastPillar, eoBall, eoLens);

    for (const side of [-1, 1]) {
      const whip = cyl(0.012, 0.025, 1.92, m.chrome, 6);
      whip.position.set(side * 0.72, 1.78, -1.16);
      whip.rotation.x = -0.14;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), m.glow);
      tip.position.set(side * 0.72, 2.72, -1.29);
      const hullDecal = makeHullDecalMesh('stryker_88', 0.5, 0.25);
      hullDecal.position.set(side * 0.98, 0.44, -0.14);
      hullDecal.rotation.y = side * (Math.PI / 2);
      hullDecal.rotation.z = side * -0.18;
      torso.add(whip, tip, hullDecal);
    }

    torso.add(head);
    return { torso, head };
  }

  if (vehicle === 'gundam') {
    // RX-78-2 MASTER GRADE PROPORTIONS: Sharp V-taper crimson core waist + broad heroic cobalt chest + fierce chin-tucked V-Fin head!
    const msWhite = m.hull;
    const msRed = mat(0xc9262c, { roughness: 0.36, metalness: 0.28 });
    const msBlue = m.trim;
    const msYellow = m.accent;

    // 1. Narrow athletic V-tapered crimson-red core-block abdomen + angled protruding cockpit hatch!
    const lowerAb = loftHull(
      [
        { y: -0.04, w: 0.8, noseW: 0.46, noseZ: 0.46, cheekZ: 0.36, tailZ: -0.42 },
        { y: 0.34, w: 0.94, noseW: 0.54, noseZ: 0.54, cheekZ: 0.42, tailZ: -0.46 },
      ],
      msRed,
    );
    const upperAb = loftHull(
      [
        { y: 0.35, w: 0.98, noseW: 0.56, noseZ: 0.56, cheekZ: 0.44, tailZ: -0.48 },
        { y: 0.74, w: 1.18, noseW: 0.66, noseZ: 0.66, cheekZ: 0.52, tailZ: -0.54 },
      ],
      msRed,
    );
    const cockpitBlock = loftHull(
      [
        { y: 0.32, w: 0.38, noseW: 0.3, noseZ: 0.84, cheekZ: 0.7, tailZ: 0.2 },
        { y: 0.98, w: 0.42, noseW: 0.34, noseZ: 1.02, cheekZ: 0.84, tailZ: 0.2 },
        { y: 1.44, w: 0.36, noseW: 0.28, noseZ: 0.78, cheekZ: 0.66, tailZ: 0.2 },
      ],
      msRed,
    );

    // 2. Broad, sharply canted Cobalt-Blue Master Grade pectoral carapace (strong V-taper silhouette!)
    const blueChest = loftHull(
      [
        { y: 0.68, w: 1.32, noseW: 0.72, noseZ: 0.7, cheekZ: 0.56, tailW: 1.04, tailZ: -0.54 },
        { y: 1.1, w: 1.92, noseW: 1.02, noseZ: 0.94, cheekZ: 0.76, tailW: 1.36, tailZ: -0.64, yFront: -0.05 },
        { y: 1.5, w: 1.84, noseW: 0.94, noseZ: 0.76, cheekZ: 0.62, tailW: 1.3, tailZ: -0.6, yFront: -0.07 },
        { y: 1.64, w: 1.38, noseW: 0.72, noseZ: 0.48, cheekZ: 0.4, tailW: 1.02, tailZ: -0.52 },
      ],
      msBlue,
    );

    // Raised golden-yellow collar & recessed dark mechanical neck actuator
    const yellowCollar = loftHull(
      [
        { y: 1.52, w: 0.82, noseW: 0.52, noseZ: 0.46, cheekZ: 0.36, tailZ: -0.34 },
        { y: 1.68, w: 0.68, noseW: 0.42, noseZ: 0.38, cheekZ: 0.3, tailZ: -0.28 },
      ],
      msYellow,
    );
    const neck = cyl(0.22, 0.28, 0.28, m.dark, 14);
    neck.position.set(0, 1.78, 0.02);
    torso.add(lowerAb, upperAb, cockpitBlock, blueChest, yellowCollar, neck);

    // 3. Iconic RX-78-2 Head — Tucked Chin & Fierce Angled Brow Glare!
    head.position.set(0, 2.02, 0.06);
    head.rotation.x = 0.14; // Chin tucked down into fierce heroic glare!
    head.rotation.y = -0.07;

    const helmet = loftHull(
      [
        { y: -0.22, w: 0.58, noseW: 0.26, noseZ: 0.4, cheekZ: 0.32, tailZ: -0.42 },
        { y: 0.04, w: 0.68, noseW: 0.32, noseZ: 0.46, cheekZ: 0.36, tailZ: -0.48 },
        { y: 0.28, w: 0.64, noseW: 0.28, noseZ: 0.44, cheekZ: 0.34, tailZ: -0.44 },
        { y: 0.44, w: 0.44, noseW: 0.18, noseZ: 0.32, cheekZ: 0.24, tailZ: -0.34 },
      ],
      msWhite,
    );

    // Central raised Mohican camera crest + glowing crimson forehead camera
    const mohican = box(0.15, 0.18, 0.74, msWhite);
    mohican.position.set(0, 0.44, -0.02);
    const foreheadCam = box(0.1, 0.12, 0.08, glow(0xff2638, 2.8));
    foreheadCam.position.set(0, 0.42, 0.36);

    // Longer, razor-sharp swept Twin White V-Fin Antenna Blades + Crimson Central Pentagon Boss
    const vBoss = box(0.13, 0.15, 0.1, msRed);
    vBoss.position.set(0, 0.27, 0.46);
    for (const side of [-1, 1]) {
      const vBlade = loftHull(
        [
          { y: 0, w: 0.068, noseW: 0.028, noseZ: 0.05, cheekZ: 0.03, tailZ: -0.05 },
          { y: 0.76, w: 0.016, noseW: 0.008, noseZ: 0.016, cheekZ: 0.008, tailZ: -0.025 },
        ],
        msWhite,
      );
      vBlade.position.set(side * 0.045, 0.27, 0.47);
      vBlade.rotation.z = side * -0.88;
      vBlade.rotation.x = -0.14;
      head.add(vBlade);

      // Fierce narrow canted Gundam dual eyes under an aggressive V-angled brow!
      const optic = box(0.125, 0.048, 0.08, m.glow);
      optic.position.set(side * 0.115, 0.105, 0.44);
      optic.rotation.y = side * -0.2;
      optic.rotation.z = side * 0.14;

      const browRidge = box(0.18, 0.04, 0.12, msWhite);
      browRidge.position.set(side * 0.11, 0.15, 0.45);
      browRidge.rotation.z = side * 0.16;

      // Cheek guards & 60mm temple vulcan ports
      const vulcan = cyl(0.03, 0.03, 0.12, m.dark, 8);
      vulcan.rotation.x = Math.PI / 2;
      vulcan.position.set(side * 0.24, 0.24, 0.35);
      const earVent = box(0.055, 0.2, 0.16, m.dark);
      earVent.position.set(side * 0.33, 0.02, 0.08);
      head.add(optic, browRidge, vulcan, earVent);
    }

    const eyeMask = box(0.4, 0.1, 0.12, mat(0x090d12, { roughness: 0.6, metalness: 0.3 }));
    eyeMask.position.set(0, 0.105, 0.4);

    // White angled faceplate + twin mouth slits + crimson-red chin guard
    const faceplate = box(0.25, 0.2, 0.16, msWhite);
    faceplate.position.set(0, -0.05, 0.41);
    for (const my of [-0.02, -0.08]) {
      const mouthSlit = box(0.16, 0.022, 0.06, m.dark);
      mouthSlit.position.set(0, my, 0.48);
      head.add(mouthSlit);
    }
    const redChin = box(0.12, 0.085, 0.14, msRed);
    redChin.position.set(0, -0.17, 0.42);

    head.add(helmet, mohican, foreheadCam, vBoss, eyeMask, faceplate, redChin);
    // Dorsal backpack vernier nozzle cores (pulse & emit exhaust plumes in 3rd-person sprint/jump!)
    for (const bx of [-0.34, 0.34]) {
      const vernierCore = cyl(0.09, 0.11, 0.06, m.glow, 12);
      vernierCore.rotation.x = 0.42;
      vernierCore.position.set(bx, 0.32, -0.94);
      torso.add(vernierCore);
      thrusters.push(vernierCore);
    }

    torso.add(head);
    return { torso, head };
  }

  if (vehicle === 'warden') {
    // WARDEN-9: Sculpted V-Tapered Frontline Assault Titan
    const spineCore = box(1.18, 1.48, 1.12, m.dark);
    spineCore.position.set(0, 0.84, -0.04);

    // 5-ring faceted V-tapered assault carapace with sharp prow ridge & sloped glacis
    const carapace = loftHull(
      [
        { y: 0.14, w: 1.16, noseW: 0.34, noseZ: 0.64, cheekZ: 0.48, tailW: 0.78, tailZ: -0.68 },
        { y: 0.56, w: 1.68, noseW: 0.44, noseZ: 0.98, cheekZ: 0.74, tailW: 1.06, tailZ: -0.82 },
        { y: 1.02, w: 2.12, noseW: 0.48, noseZ: 1.18, cheekZ: 0.88, tailW: 1.28, tailZ: -0.92, yFront: -0.05 },
        { y: 1.46, w: 1.94, noseW: 0.42, noseZ: 0.88, cheekZ: 0.68, tailW: 1.18, tailZ: -0.86, yFront: -0.08 },
        { y: 1.72, w: 1.38, noseW: 0.36, noseZ: 0.48, cheekZ: 0.38, tailW: 0.92, tailZ: -0.68 },
      ],
      m.hull,
    );

    // Contrasting sloped upper cockpit cowl & collar turbine intakes
    const upperCowl = loftHull(
      [
        { y: 1.12, w: 1.24, noseW: 0.46, noseZ: 1.16, cheekZ: 0.92, tailZ: 0.18 },
        { y: 1.56, w: 1.12, noseW: 0.38, noseZ: 0.78, cheekZ: 0.62, tailZ: 0.08 },
        { y: 1.78, w: 0.92, noseW: 0.32, noseZ: 0.48, cheekZ: 0.38, tailZ: -0.08 },
      ],
      m.trim,
    );
    const cockpitSlit = box(0.58, 0.08, 0.12, m.glow);
    cockpitSlit.position.set(0, 1.38, 1.02);
    cockpitSlit.rotation.x = -0.52;

    for (const side of [-1, 1]) {
      // Swept collar air-intake shrouds with glowing cyan louvers
      const intake = loftHull(
        [
          { y: 0.72, w: 0.42, noseW: 0.24, noseZ: 0.76, cheekZ: 0.66, tailZ: -0.32 },
          { y: 1.52, w: 0.54, noseW: 0.3, noseZ: 0.84, cheekZ: 0.72, tailZ: -0.38 },
        ],
        m.dark,
      );
      intake.position.x = side * 0.92;
      intake.rotation.z = side * -0.14;
      intake.rotation.y = side * -0.18;
      const intakeGlow = box(0.24, 0.07, 0.08, m.glow);
      intakeGlow.position.set(side * 0.86, 1.32, 0.84);
      intakeGlow.rotation.y = side * -0.28;
      const hazardTag = box(0.26, 0.07, 0.08, m.hazard);
      hazardTag.position.set(side * 0.56, 0.52, 0.92);
      hazardTag.rotation.y = side * -0.34;
      torso.add(intake, intakeGlow, hazardTag);
    }

    const neckCollar = cyl(0.46, 0.58, 0.28, m.dark, 12);
    neckCollar.position.set(0, 1.78, 0.08);
    torso.add(spineCore, carapace, upperCowl, cockpitSlit, neckCollar);

    // Angular Strike-Commander Head with V-brow hood, glowing visor & V-antenna blades
    head.position.set(0, 2.04, 0.14);
    const helm = loftHull(
      [
        { y: -0.24, w: 0.72, noseW: 0.24, noseZ: 0.54, cheekZ: 0.38, tailZ: -0.44 },
        { y: 0.06, w: 0.86, noseW: 0.28, noseZ: 0.64, cheekZ: 0.46, tailZ: -0.52 },
        { y: 0.32, w: 0.68, noseW: 0.22, noseZ: 0.46, cheekZ: 0.34, tailZ: -0.46 },
      ],
      m.hull,
    );
    const visorRecess = box(0.68, 0.16, 0.28, m.dark);
    visorRecess.position.set(0, 0.02, 0.46);
    for (const side of [-1, 1]) {
      const eyeVisor = box(0.28, 0.085, 0.08, m.glow);
      eyeVisor.position.set(side * 0.17, 0.03, 0.58);
      eyeVisor.rotation.y = side * -0.24;
      eyeVisor.rotation.z = side * -0.12;
      const vFin = box(0.055, 0.58, 0.18, m.trim);
      vFin.position.set(side * 0.28, 0.42, 0.26);
      vFin.rotation.z = side * -0.52;
      vFin.rotation.x = -0.28;
      head.add(eyeVisor, vFin);
    }
    const foreheadCamera = box(0.16, 0.18, 0.38, m.trim);
    foreheadCamera.position.set(0, 0.34, 0.16);
    const foreheadLens = box(0.09, 0.09, 0.08, m.glow);
    foreheadLens.position.set(0, 0.34, 0.36);
    const rearMast = cyl(0.02, 0.038, 0.82, m.chrome, 6);
    rearMast.position.set(-0.34, 0.56, -0.28);
    rearMast.rotation.x = -0.24;
    head.add(helm, visorRecess, foreheadCamera, foreheadLens, rearMast);

    // Sculpted twin-nacelle jump-pack (-Z)
    for (const side of [-0.54, 0.54]) {
      const nacelle = loftHull(
        [
          { y: 0.38, w: 0.48, noseW: 0.28, noseZ: -0.68, cheekZ: -0.78, tailZ: -1.46 },
          { y: 1.12, w: 0.58, noseW: 0.34, noseZ: -0.72, cheekZ: -0.84, tailZ: -1.62 },
          { y: 1.64, w: 0.44, noseW: 0.26, noseZ: -0.66, cheekZ: -0.76, tailZ: -1.38 },
        ],
        m.trim,
      );
      nacelle.position.x = side;
      nacelle.rotation.z = side > 0 ? -0.08 : 0.08;
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 14), m.dark);
      nozzle.rotation.x = Math.PI + 0.22;
      nozzle.position.set(side * 1.04, 0.28, -1.24);
      const thrusterRing = cyl(0.15, 0.2, 0.1, m.glow, 12);
      thrusterRing.rotation.x = 0.22;
      thrusterRing.position.set(side * 1.04, 0.12, -1.28);
      thrusters.push(thrusterRing);
      torso.add(nacelle, nozzle, thrusterRing);
    }
  } else if (vehicle === 'pyre') {
    // PYRE-12: Heavy Faceted Siege Brawler / Thermal Juggernaut (Zero flat boxes!)
    const bellyCore = box(1.36, 1.46, 1.24, m.dark);
    bellyCore.position.set(0, 0.82, -0.04);

    // Multi-angled heavy sloped bunker carapace (like Scorch / Atlas / Armored Core Tank-core)
    const hulkHull = loftHull(
      [
        { y: 0.12, w: 1.34, noseW: 0.48, noseZ: 0.72, cheekZ: 0.56, tailW: 0.92, tailZ: -0.76 },
        { y: 0.58, w: 1.92, noseW: 0.64, noseZ: 1.14, cheekZ: 0.88, tailW: 1.24, tailZ: -0.94 },
        { y: 1.06, w: 2.34, noseW: 0.68, noseZ: 1.24, cheekZ: 0.96, tailW: 1.44, tailZ: -1.02, yFront: -0.06 },
        { y: 1.5, w: 2.08, noseW: 0.58, noseZ: 0.88, cheekZ: 0.7, tailW: 1.3, tailZ: -0.92, yFront: -0.1 },
        { y: 1.76, w: 1.56, noseW: 0.46, noseZ: 0.52, cheekZ: 0.42, tailW: 1.02, tailZ: -0.74 },
      ],
      m.hull,
    );

    // Recessed molten-core blast grille in lower sternum
    const grilleFrame = box(0.92, 0.36, 0.18, m.dark);
    grilleFrame.position.set(0, 0.58, 1.12);
    grilleFrame.rotation.x = 0.22;
    const furnaceGlow = box(0.78, 0.22, 0.14, m.glow);
    furnaceGlow.position.set(0, 0.58, 1.15);
    furnaceGlow.rotation.x = 0.22;
    for (let i = -2; i <= 2; i += 1) {
      const bar = box(0.055, 0.34, 0.18, m.dark);
      bar.position.set(i * 0.16, 0.58, 1.18);
      bar.rotation.x = 0.22;
      torso.add(bar);
    }

    // Raised armored gorget blast-walls flanking the sunken juggernaut head
    for (const side of [-1, 1]) {
      const collarWall = loftHull(
        [
          { y: 1.44, w: 0.36, noseW: 0.18, noseZ: 0.68, cheekZ: 0.54, tailZ: -0.44 },
          { y: 1.98, w: 0.28, noseW: 0.14, noseZ: 0.48, cheekZ: 0.38, tailZ: -0.36 },
        ],
        m.trim,
      );
      collarWall.position.x = side * 0.68;
      collarWall.rotation.z = side * 0.14;
      const rollCage = cyl(0.042, 0.042, 0.72, m.hazard, 8);
      rollCage.position.set(side * 0.78, 1.48, 0.76);
      rollCage.rotation.x = -0.46;
      torso.add(collarWall, rollCage);
    }
    torso.add(bellyCore, hulkHull, grilleFrame, furnaceGlow);

    // Fierce Juggernaut Siege Helm sunken into blast collar
    head.position.set(0, 1.88, 0.22);
    const dome = loftHull(
      [
        { y: -0.18, w: 0.88, noseW: 0.36, noseZ: 0.56, cheekZ: 0.44, tailZ: -0.46 },
        { y: 0.12, w: 0.96, noseW: 0.4, noseZ: 0.64, cheekZ: 0.5, tailZ: -0.5 },
        { y: 0.34, w: 0.72, noseW: 0.28, noseZ: 0.42, cheekZ: 0.34, tailZ: -0.4 },
      ],
      m.hull,
    );
    const browHood = box(0.86, 0.14, 0.38, m.dark);
    browHood.position.set(0, 0.12, 0.46);
    browHood.rotation.x = 0.2;
    for (const xOff of [-0.24, 0, 0.24]) {
      const optic = box(0.16, 0.085, 0.1, m.glow);
      optic.position.set(xOff, 0.01, 0.58);
      optic.rotation.y = -xOff * 0.6;
      head.add(optic);
    }
    const horn = loftHull(
      [
        { y: 0.24, w: 0.16, noseW: 0.06, noseZ: 0.52, cheekZ: 0.38, tailZ: 0.04 },
        { y: 0.54, w: 0.1, noseW: 0.04, noseZ: 0.68, cheekZ: 0.52, tailZ: 0.18 },
      ],
      m.trim,
    );
    head.add(dome, browHood, horn);

    // Twin angled dorsal foundry exhaust stacks & pressurized fuel drums
    for (const side of [-0.62, 0.62]) {
      const stackShroud = loftHull(
        [
          { y: 0.52, w: 0.46, noseW: 0.28, noseZ: -0.74, cheekZ: -0.84, tailZ: -1.42 },
          { y: 1.54, w: 0.38, noseW: 0.22, noseZ: -0.86, cheekZ: -0.96, tailZ: -1.56 },
        ],
        m.dark,
      );
      stackShroud.position.x = side;
      const stackPipe = cyl(0.17, 0.22, 1.38, m.copper, 12);
      stackPipe.rotation.x = -0.22;
      stackPipe.rotation.z = side > 0 ? -0.1 : 0.1;
      stackPipe.position.set(side * 1.08, 1.72, -1.32);
      const stackGlow = cyl(0.18, 0.18, 0.1, m.glow, 12);
      stackGlow.rotation.copy(stackPipe.rotation);
      stackGlow.position.set(side * 1.18, 2.38, -1.46);
      const fuelDrum = cyl(0.26, 0.26, 0.78, m.trim, 14);
      fuelDrum.rotation.z = Math.PI / 2;
      fuelDrum.position.set(side * 0.72, 0.44, -1.38);
      thrusters.push(stackGlow);
      torso.add(stackShroud, stackPipe, stackGlow, fuelDrum);
    }
  } else {
    // GLACIER-7: Razor-Sharp Fighter-Prow Stealth / Cryo Sniper Chassis
    const innerSpine = box(0.98, 1.52, 1.04, m.dark);
    innerSpine.position.set(0, 0.86, -0.04);

    // Fighter-jet diamond-faceted torso prow (narrow waist -> sharp forward nose beak!)
    const stealthHull = loftHull(
      [
        { y: 0.14, w: 0.98, noseW: 0.18, noseZ: 0.68, cheekZ: 0.44, tailW: 0.64, tailZ: -0.64 },
        { y: 0.6, w: 1.46, noseW: 0.22, noseZ: 1.08, cheekZ: 0.72, tailW: 0.88, tailZ: -0.78 },
        { y: 1.06, w: 1.88, noseW: 0.24, noseZ: 1.24, cheekZ: 0.84, tailW: 1.08, tailZ: -0.88, yFront: -0.08 },
        { y: 1.52, w: 1.64, noseW: 0.2, noseZ: 0.86, cheekZ: 0.62, tailW: 0.96, tailZ: -0.8, yFront: -0.1 },
        { y: 1.78, w: 1.16, noseW: 0.18, noseZ: 0.46, cheekZ: 0.34, tailW: 0.76, tailZ: -0.62 },
      ],
      m.hull,
    );

    // Sleek angled dorsal/upper canopy ridge & glowing cryo radiator ribs
    const canopySpine = loftHull(
      [
        { y: 1.18, w: 0.82, noseW: 0.2, noseZ: 1.18, cheekZ: 0.88, tailZ: 0.12 },
        { y: 1.68, w: 0.68, noseW: 0.16, noseZ: 0.68, cheekZ: 0.5, tailZ: -0.14 },
      ],
      m.trim,
    );
    for (const side of [-1, 1]) {
      const cryoVane = box(0.07, 0.68, 0.36, m.glow);
      cryoVane.position.set(side * 0.86, 1.12, 0.28);
      cryoVane.rotation.z = side * -0.26;
      cryoVane.rotation.y = side * -0.24;
      torso.add(cryoVane);
    }
    const neck = cyl(0.38, 0.48, 0.3, m.dark, 10);
    neck.position.set(0, 1.84, 0.08);
    torso.add(innerSpine, stealthHull, canopySpine, neck);

    // Sleek Valkyrie / Hunter Sniper Head with elongated sensor prow & swept blades
    head.position.set(0, 2.1, 0.18);
    const skull = loftHull(
      [
        { y: -0.2, w: 0.62, noseW: 0.14, noseZ: 0.74, cheekZ: 0.42, tailZ: -0.48 },
        { y: 0.06, w: 0.74, noseW: 0.16, noseZ: 0.86, cheekZ: 0.5, tailZ: -0.56 },
        { y: 0.28, w: 0.54, noseW: 0.12, noseZ: 0.52, cheekZ: 0.34, tailZ: -0.46 },
      ],
      m.hull,
    );
    const sniperLens = cyl(0.085, 0.085, 0.14, m.glow, 12);
    sniperLens.rotation.x = Math.PI / 2;
    sniperLens.position.set(0, 0.04, 0.82);
    for (const side of [-1, 1]) {
      const visorSlit = box(0.28, 0.065, 0.1, m.glow);
      visorSlit.position.set(side * 0.22, 0.05, 0.62);
      visorSlit.rotation.y = side * -0.42;
      visorSlit.rotation.z = side * -0.16;
      const earBlade = loftHull(
        [
          { y: 0.04, w: 0.08, noseW: 0.04, noseZ: 0.18, cheekZ: 0.1, tailZ: -0.32 },
          { y: 0.72, w: 0.06, noseW: 0.03, noseZ: -0.18, cheekZ: -0.24, tailZ: -0.62 },
        ],
        m.trim,
      );
      earBlade.position.x = side * 0.34;
      earBlade.rotation.z = side * -0.28;
      head.add(visorSlit, earBlade);
    }
    head.add(skull, sniperLens);

    // Swept X-wing cryo-stabilizer binders on rear spine
    for (const side of [-1, 1]) {
      const binder = loftHull(
        [
          { y: 0.62, w: 0.14, noseW: 0.06, noseZ: -0.68, cheekZ: -0.76, tailZ: -1.32 },
          { y: 1.78, w: 0.1, noseW: 0.05, noseZ: -0.92, cheekZ: -1.04, tailZ: -1.78 },
        ],
        m.trim,
      );
      binder.position.x = side * 0.68;
      binder.rotation.z = side * -0.38;
      const wingGlow = box(0.07, 0.92, 0.08, m.glow);
      wingGlow.position.set(side * 0.92, 1.32, -1.62);
      wingGlow.rotation.z = side * -0.38;
      thrusters.push(wingGlow);
      torso.add(binder, wingGlow);
    }
  }

  torso.add(head);
  return { torso, head };
}

/* ------------------------------------------------------------------ *
 * Articulated Weapon Arms & Faceted Wing Pauldrons
 * ------------------------------------------------------------------ */

/**
 * Clone forward barrel materials inside a weapon group so sustained weapon heat
 * makes only the hot gun barrels glow cherry-orange without tinting chassis armor.
 */
function collectBarrelMaterials(weaponGroup: THREE.Group): THREE.MeshStandardMaterial[] {
  const cloned = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  weaponGroup.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
    const std = mesh.material as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial || std.transparent) return;
    if (std.emissive.r + std.emissive.g + std.emissive.b > 0.2) return;
    let zInWeapon = mesh.position.z;
    let inRotor = false;
    let cur: THREE.Object3D | null = mesh.parent;
    while (cur && cur !== weaponGroup) {
      zInWeapon += cur.position.z;
      if (cur.name === 'weapon-rotor') inRotor = true;
      cur = cur.parent;
    }
    if (!inRotor && zInWeapon < 0.75) return;
    let copy = cloned.get(std);
    if (!copy) {
      copy = std.clone();
      copy.onBeforeCompile = std.onBeforeCompile;
      copy.customProgramCacheKey = std.customProgramCacheKey;
      cloned.set(std, copy);
    }
    mesh.material = copy;
  });
  return [...cloned.values()];
}

function buildWeaponArm(
  m: Mats,
  p: MechPalette,
  vehicle: VehicleType,
  spec: FrameSpec,
  side: 1 | -1,
  compId: string | undefined,
): ArmJoints {
  const shoulderPivot = new THREE.Group();
  shoulderPivot.position.set(side * spec.shoulderX, spec.shoulderY, 0.02);

  // Turret-cheek weapon trunnions for Heavy Tank (`type61`) & 6x6 Strike IFV (`stryker`)
  if (vehicle === 'type61' || vehicle === 'stryker') {
    const trunnion = cyl(0.24, 0.24, 0.38, m.dark, 14);
    trunnion.rotation.z = Math.PI / 2;
    const cheekSponson = box(0.44, 0.46, 0.88, m.trim);
    cheekSponson.position.set(side * 0.08, 0, 0.18);
    shoulderPivot.add(trunnion, cheekSponson);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.08, 0, 0.36);
    const baseForearmZ = 0.42;
    const forearm = new THREE.Group();
    forearm.position.set(0, 0, baseForearmZ);

    let muzzle: THREE.Object3D | undefined;
    let rotor: THREE.Object3D | undefined;
    let barrelMats: THREE.MeshStandardMaterial[] | undefined;
    const comp = compId ? getComponent(compId) : undefined;
    const modelFn = comp ? WEAPON_MODELS[componentModelKey(comp.id) ?? ''] : undefined;
    if (modelFn) {
      const weaponGroup = modelFn(p);
      weaponGroup.position.set(0, 0, 0.56);
      forearm.add(weaponGroup);
      muzzle = weaponGroup.getObjectByName('weapon-muzzle');
      rotor = weaponGroup.getObjectByName('weapon-rotor');
      barrelMats = collectBarrelMaterials(weaponGroup);
    }
    if (!muzzle) {
      muzzle = new THREE.Object3D();
      muzzle.position.set(0, 0, 2.05);
      forearm.add(muzzle);
    }
    elbowPivot.add(forearm);
    shoulderPivot.add(elbowPivot);
    return {
      shoulderPivot,
      elbowPivot,
      forearm,
      muzzle,
      rotor,
      barrelMats,
      baseForearmZ,
      restShoulderX: 0,
      restShoulderY: 0,
      restShoulderZ: 0,
    };
  }

  // Geared shoulder actuator ring
  const shoulderDrum = cyl(0.28, 0.28, 0.48, m.dark, 14);
  shoulderDrum.rotation.z = Math.PI / 2;
  const shoulderHub = cyl(0.16, 0.16, 0.54, m.chrome, 12);
  shoulderHub.rotation.z = Math.PI / 2;
  shoulderPivot.add(shoulderDrum, shoulderHub);

  if (vehicle === 'gundam') {
    const msWhite = m.hull;
    const handM = mat(0x232d38, { roughness: 0.46, metalness: 0.72 });

    // Master Grade Katoki-dachi heroic arm pose: flared shoulders, relaxed outward Beam Rifle & 3/4 Star Shield guard!
    const isRifleArm = side === -1;
    const restShoulderX = isRifleArm ? 0.22 : -0.14;
    const restShoulderY = isRifleArm ? -0.08 : -0.16;
    const restShoulderZ = side * 0.2;
    shoulderPivot.rotation.order = 'YXZ';
    shoulderPivot.rotation.set(restShoulderX, restShoulderY, restShoulderZ);

    // Clean boxy Gunpla Mobile Suit shoulder pauldron (canted proudly upward at outer rim!)
    const pauldron = loftHull(
      [
        { y: -0.34, w: 0.8, noseW: 0.6, noseZ: 0.5, cheekZ: 0.44, tailZ: -0.5 },
        { y: 0.22, w: 0.88, noseW: 0.66, noseZ: 0.54, cheekZ: 0.48, tailZ: -0.54 },
        { y: 0.4, w: 0.74, noseW: 0.56, noseZ: 0.46, cheekZ: 0.4, tailZ: -0.46 },
      ],
      msWhite,
    );
    pauldron.position.set(side * 0.16, 0.1, 0);
    pauldron.rotation.z = side * -0.1;
    const innerLiner = box(0.72, 0.08, 0.86, m.dark);
    innerLiner.position.set(side * 0.16, -0.33, 0);
    innerLiner.rotation.z = side * -0.1;
    const msDecal = makeHullDecalMesh(side === 1 ? 'gundam_efsf' : 'gundam_rx78', 0.44, 0.22);
    msDecal.position.set(side * 0.58, 0.18, 0.02);
    msDecal.rotation.y = side * (Math.PI / 2);
    msDecal.rotation.z = side * -0.1;
    shoulderPivot.add(pauldron, innerLiner, msDecal);

    // Clean white upper arm (bicep) casing
    const bicepCore = cyl(0.17, 0.18, 0.88, m.dark, 14);
    bicepCore.position.set(side * 0.14, -0.58, 0);
    const bicepCasing = box(0.4, 0.62, 0.42, msWhite);
    bicepCasing.position.set(side * 0.14, -0.56, 0);
    shoulderPivot.add(bicepCore, bicepCasing);

    // Exposed dark-grey double-jointed Mobile Suit elbow with natural athletic Gunpla bend!
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.14, -1.06, 0);
    elbowPivot.rotation.x = isRifleArm ? -0.26 : -0.08;
    const elbowBlock = box(0.3, 0.36, 0.36, handM);
    const elbowPin = cyl(0.17, 0.17, 0.42, handM, 14);
    elbowPin.rotation.z = Math.PI / 2;
    elbowPivot.add(elbowBlock, elbowPin);

    // Clean white rectangular-tapered forearm + dark-grey 5-fingered manipulator hand!
    const baseForearmZ = 0.46;
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.16, baseForearmZ);
    // A gun arm reaches forward from the elbow; a guard arm hangs from it, so the
    // shield can be carried at the side instead of being pushed out in front of
    // the mech at the end of a straight arm.
    const isGuardArm = componentModelKey(compId ?? '') === 'star_shield';
    if (isGuardArm) forearm.rotation.x = 1.05;
    const forearmShell = loftHull(
      [
        { y: -0.23, w: 0.46, noseW: 0.32, noseZ: 0.44, cheekZ: 0.36, tailZ: -0.46 },
        { y: 0.21, w: 0.5, noseW: 0.36, noseZ: 0.46, cheekZ: 0.38, tailZ: -0.48 },
      ],
      msWhite,
    );
    const wristCuff = box(0.36, 0.32, 0.16, handM);
    wristCuff.position.set(0, -0.02, 0.5);

    // RX-78 weapon hands: a palm behind the handle, separate curled knuckles,
    // and a thumb opposing them instead of a solid block through the weapon.
    const palm = box(0.20, 0.27, 0.24, handM);
    palm.name = 'gundam-hand-palm';
    palm.position.set(-side * 0.15, -0.08, 0.70);
    forearm.add(forearmShell, wristCuff, palm);
    for (let i = 0; i < 4; i++) {
      const finger = box(0.23, 0.052, 0.085, handM);
      finger.name = `gundam-grip-finger-${i}`;
      finger.position.set(0, 0.025 - i * 0.072, 0.78);
      forearm.add(finger);
    }
    const thumb = box(0.13, 0.11, 0.15, handM);
    thumb.name = 'gundam-grip-thumb';
    thumb.position.set(side * 0.12, 0.02, 0.68);
    thumb.rotation.z = -side * 0.3;
    forearm.add(thumb);

    // The guard arm closes its fingers around a real handle instead of miming a
    // grip in mid-air; the shield's mount jaw is anchored to this bar.
    if (compId && componentModelKey(compId) === 'star_shield') {
      const guardHandle = box(0.14, 0.32, 0.14, handM);
      guardHandle.name = 'guard-shield-handle';
      guardHandle.position.set(-side * 0.02, -0.03, 0.8);
      forearm.add(guardHandle);
    }

    let muzzle: THREE.Object3D | undefined;
    let rotor: THREE.Object3D | undefined;
    let barrelMats: THREE.MeshStandardMaterial[] | undefined;

    const comp = compId ? getComponent(compId) : undefined;
    const modelKey = comp ? componentModelKey(comp.id) : undefined;
    const modelFn = modelKey ? WEAPON_MODELS[modelKey] : undefined;
    if (modelFn) {
      const weaponGroup = modelFn(p);
      if (modelKey === 'beam_rifle') {
        // Hold the rifle by its pistol grip: the weapon is scaled to about 55%
        // of body height (the RX-78's proportions) and then shifted so the grip
        // sits exactly where the curled fingers close, which pulls the stock
        // clear of the chest at the same time.
        const gripLocal = new THREE.Vector3(0, -0.36, -0.06).multiplyScalar(BEAM_RIFLE_SCALE);
        const fistLocal = new THREE.Vector3(0, -0.06, 0.72);
        weaponGroup.position.copy(fistLocal).sub(gripLocal);
      } else if (modelKey === 'star_shield') {
        // Shield is pegged to the outside of the left forearm, not the fingertips.
        weaponGroup.position.set(0.05, 0, 0.05);
      } else {
        weaponGroup.position.set(0, 0.04, 0.78);
      }
      forearm.add(weaponGroup);
      muzzle = weaponGroup.getObjectByName('weapon-muzzle');
      rotor = weaponGroup.getObjectByName('weapon-rotor');
      barrelMats = collectBarrelMaterials(weaponGroup);
    }

    if (!muzzle) {
      muzzle = new THREE.Object3D();
      muzzle.position.set(0, 0, 1.35);
      forearm.add(muzzle);
    }

    elbowPivot.add(forearm);
    shoulderPivot.add(elbowPivot);

    return {
      shoulderPivot,
      elbowPivot,
      forearm,
      muzzle,
      rotor,
      barrelMats,
      baseForearmZ,
      restShoulderX,
      restShoulderY,
      restShoulderZ,
    };
  }

  // Frame-specific faceted multi-plate mecha pauldrons (NO soap-bar boxes!)
  if (vehicle === 'pyre') {
    const pauldron = loftHull(
      [
        { y: -0.32, w: 0.96, noseW: 0.52, noseZ: 0.66, cheekZ: 0.52, tailZ: -0.66 },
        { y: 0.16, w: 1.14, noseW: 0.62, noseZ: 0.74, cheekZ: 0.58, tailZ: -0.74 },
        { y: 0.54, w: 0.82, noseW: 0.44, noseZ: 0.56, cheekZ: 0.44, tailZ: -0.56 },
      ],
      m.hull,
    );
    pauldron.position.set(side * 0.16, 0.14, 0);
    pauldron.rotation.z = side * -0.18;
    const crestPlate = loftHull(
      [
        { y: 0.42, w: 0.88, noseW: 0.48, noseZ: 0.58, cheekZ: 0.46, tailZ: -0.58 },
        { y: 0.66, w: 0.62, noseW: 0.34, noseZ: 0.44, cheekZ: 0.34, tailZ: -0.44 },
      ],
      m.trim,
    );
    crestPlate.position.set(side * 0.14, 0.08, 0);
    crestPlate.rotation.z = side * -0.18;
    const hazardBand = box(0.84, 0.08, 0.14, m.hazard);
    hazardBand.position.set(side * 0.2, -0.06, 0.64);
    hazardBand.rotation.z = side * -0.18;
    const pyreDecal = makeHullDecalMesh('pyre_09', 0.5, 0.25);
    pyreDecal.position.set(side * 0.71, 0.2, 0.02);
    pyreDecal.rotation.y = side * (Math.PI / 2);
    pyreDecal.rotation.z = side * -0.18;
    shoulderPivot.add(pauldron, crestPlate, hazardBand, pyreDecal);
  } else if (vehicle === 'glacier') {
    const pauldron = loftHull(
      [
        { y: -0.24, w: 0.74, noseW: 0.28, noseZ: 0.64, cheekZ: 0.46, tailZ: -0.64 },
        { y: 0.2, w: 0.92, noseW: 0.34, noseZ: 0.76, cheekZ: 0.54, tailZ: -0.78 },
        { y: 0.52, w: 0.62, noseW: 0.22, noseZ: 0.52, cheekZ: 0.38, tailZ: -0.56 },
      ],
      m.hull,
    );
    pauldron.position.set(side * 0.12, 0.16, 0);
    pauldron.rotation.z = side * -0.28;
    const wingBlade = loftHull(
      [
        { y: 0.08, w: 0.14, noseW: 0.06, noseZ: 0.56, cheekZ: 0.42, tailZ: -0.68 },
        { y: 0.78, w: 0.08, noseW: 0.04, noseZ: 0.24, cheekZ: 0.14, tailZ: -0.92 },
      ],
      m.trim,
    );
    wingBlade.position.set(side * 0.46, 0.18, -0.06);
    wingBlade.rotation.z = side * -0.38;
    const glacierDecal = makeHullDecalMesh('glacier_07', 0.42, 0.21);
    glacierDecal.position.set(side * 0.56, 0.22, 0.02);
    glacierDecal.rotation.y = side * (Math.PI / 2);
    glacierDecal.rotation.z = side * -0.28;
    shoulderPivot.add(pauldron, wingBlade, glacierDecal);
  } else {
    const pauldron = loftHull(
      [
        { y: -0.28, w: 0.86, noseW: 0.42, noseZ: 0.62, cheekZ: 0.48, tailZ: -0.62 },
        { y: 0.16, w: 1.04, noseW: 0.5, noseZ: 0.72, cheekZ: 0.56, tailZ: -0.72 },
        { y: 0.5, w: 0.74, noseW: 0.36, noseZ: 0.52, cheekZ: 0.4, tailZ: -0.52 },
      ],
      m.hull,
    );
    pauldron.position.set(side * 0.14, 0.14, 0);
    pauldron.rotation.z = side * -0.2;
    const upperWing = loftHull(
      [
        { y: 0.38, w: 0.84, noseW: 0.4, noseZ: 0.54, cheekZ: 0.42, tailZ: -0.54 },
        { y: 0.62, w: 0.56, noseW: 0.28, noseZ: 0.4, cheekZ: 0.32, tailZ: -0.4 },
      ],
      m.trim,
    );
    upperWing.position.set(side * 0.12, 0.08, 0);
    upperWing.rotation.z = side * -0.22;
    const iffStrip = box(0.68, 0.065, 0.12, m.accent);
    iffStrip.position.set(side * 0.18, 0.1, 0.64);
    iffStrip.rotation.z = side * -0.2;
    const wardenDecal = makeHullDecalMesh('warden_04', 0.48, 0.24);
    wardenDecal.position.set(side * 0.64, 0.2, 0.02);
    wardenDecal.rotation.y = side * (Math.PI / 2);
    wardenDecal.rotation.z = side * -0.2;
    shoulderPivot.add(pauldron, upperWing, iffStrip, wardenDecal);
  }

  // Sculpted armored bicep & chrome hydraulic actuator
  const bicep = cyl(0.2, 0.22, 0.94, m.dark, 12);
  bicep.position.set(side * 0.1, -0.58, 0);
  const bicepArmor = box(0.38, 0.62, 0.42, m.trim);
  bicepArmor.position.set(side * 0.14, -0.54, 0.04);
  const bicepPiston = cyl(0.07, 0.07, 0.9, m.chrome, 10);
  bicepPiston.position.set(side * 0.1, -0.58, 0.22);
  shoulderPivot.add(bicep, bicepArmor, bicepPiston);

  // Geared elbow pivot
  const elbowPivot = new THREE.Group();
  elbowPivot.position.set(side * 0.12, -1.08, 0);
  const elbowDrum = cyl(0.25, 0.25, 0.5, m.dark, 14);
  elbowDrum.rotation.z = Math.PI / 2;
  const elbowGuard = loftHull(
    [
      { y: -0.24, w: 0.38, noseW: 0.18, noseZ: -0.06, cheekZ: -0.14, tailZ: -0.42 },
      { y: 0.2, w: 0.42, noseW: 0.2, noseZ: -0.06, cheekZ: -0.14, tailZ: -0.46 },
    ],
    m.trim,
  );
  elbowPivot.add(elbowDrum, elbowGuard);

  // Forearm weapon cradle (slides along Z on recoil)
  const baseForearmZ = 0.52;
  const forearm = new THREE.Group();
  forearm.position.set(0, -0.04, baseForearmZ);
  const cradle = box(0.62, 0.56, 1.28, m.dark);
  const railGuard = box(0.68, 0.18, 1.12, m.trim);
  railGuard.position.set(0, -0.26, 0.06);
  forearm.add(cradle, railGuard);

  let muzzle: THREE.Object3D | undefined;
  let rotor: THREE.Object3D | undefined;
  let barrelMats: THREE.MeshStandardMaterial[] | undefined;

  const comp = compId ? getComponent(compId) : undefined;
  const modelFn = comp ? WEAPON_MODELS[componentModelKey(comp.id) ?? ''] : undefined;
  if (modelFn) {
    const weaponGroup = modelFn(p);
    weaponGroup.position.set(0, -0.02, 0.48);
    forearm.add(weaponGroup);
    muzzle = weaponGroup.getObjectByName('weapon-muzzle');
    rotor = weaponGroup.getObjectByName('weapon-rotor');
    barrelMats = collectBarrelMaterials(weaponGroup);
  } else {
    // Clean capped hardpoint clamp when socket is stripped
    const cap = box(0.46, 0.38, 0.36, m.hull);
    cap.position.set(0, 0, 0.72);
    forearm.add(cap);
  }

  if (!muzzle) {
    muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, 1.2);
    forearm.add(muzzle);
  }

  const restShoulderX = 0.06;
  const restShoulderY = -side * 0.04;
  const restShoulderZ = side * 0.14;
  shoulderPivot.rotation.order = 'YXZ';
  shoulderPivot.rotation.set(restShoulderX, restShoulderY, restShoulderZ);
  elbowPivot.rotation.x = -0.16;

  elbowPivot.add(forearm);
  shoulderPivot.add(elbowPivot);

  return {
    shoulderPivot,
    elbowPivot,
    forearm,
    muzzle,
    rotor,
    barrelMats,
    baseForearmZ,
    restShoulderX,
    restShoulderY,
    restShoulderZ,
  };
}

function buildShoulderPod(
  m: Mats,
  p: MechPalette,
  vehicle: VehicleType,
  spec: FrameSpec,
  side: 1 | -1,
  compId: string | undefined,
): ShoulderPodJoints | undefined {
  const comp = compId ? getComponent(compId) : undefined;
  const modelFn = comp ? WEAPON_MODELS[componentModelKey(comp.id) ?? ''] : undefined;
  if (!modelFn) return undefined;

  const pylon = new THREE.Group();
  if (vehicle === 'gundam') {
    // Keep RX-78's clean white shoulder silhouette & Beam Sabers unobstructed by tucking Q/E onto dorsal backpack!
    pylon.position.set(side * spec.pylonX, spec.pylonY, -0.88);
    const weaponGroup = modelFn(p);
    weaponGroup.scale.setScalar(0.38);
    pylon.add(weaponGroup);
    let muzzle = weaponGroup.getObjectByName('weapon-muzzle');
    if (!muzzle) {
      muzzle = new THREE.Object3D();
      muzzle.position.set(0, 0.35, 0.65);
      pylon.add(muzzle);
    }
    const rotor = weaponGroup.getObjectByName('weapon-rotor');
    return { pylon, muzzle, rotor };
  }

  pylon.position.set(side * spec.pylonX, spec.pylonY, -0.22);

  const armYoke = box(0.44, 0.42, 0.68, m.dark);
  armYoke.position.set(0, -0.1, 0);
  armYoke.rotation.z = side * 0.18;
  const saddle = box(0.72, 0.22, 0.76, m.trim);
  saddle.position.set(0, 0.14, 0.04);
  pylon.add(armYoke, saddle);

  const weaponGroup = modelFn(p);
  const podScale = vehicle === 'type61' || vehicle === 'stryker' ? 0.58 : 0.84;
  weaponGroup.position.set(0, 0.22, 0.06);
  weaponGroup.scale.setScalar(podScale);
  pylon.add(weaponGroup);

  let muzzle = weaponGroup.getObjectByName('weapon-muzzle');
  if (!muzzle) {
    muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.45, 0.65);
    pylon.add(muzzle);
  }
  const rotor = weaponGroup.getObjectByName('weapon-rotor');

  return { pylon, muzzle, rotor };
}

/* ------------------------------------------------------------------ *
 * Public Assembly & Animation API
 * ------------------------------------------------------------------ */

/** Retrieve the articulated `MechRig` attached to a mech group built by `buildMech`. */
export function getMechRig(group: THREE.Group): MechRig | undefined {
  return group.userData.mechRig as MechRig | undefined;
}

/**
 * Guard shield mount.
 *
 * A forearm-mounted shield inherits every rotation between the shoulder and the
 * wrist, so a shield authored in the arm's local space ends up canted at
 * whatever angle that frame's rest pose happens to use — the RX-78's guard came
 * out 32 degrees off vertical and 39 degrees off its own facing, like a tray
 * hanging off the elbow. The mount therefore plants the rig in world terms once
 * the rest pose is posed: the shield stands upright, faces the mech's front
 * with a slight outboard cant, and hangs a little below the forearm.
 */
const GUARD_YAW = 0.2;    // face turned outboard, so a front view still reads as a shield
const GUARD_PITCH = 0.05; // top tipped forward, the way a raised guard sits
const GUARD_SCALE = 0.86; // a tower shield this size reads as carried, not dragged
/** Where the shield hangs, measured from the forearm origin in world axes. */
const GUARD_OFFSET = new THREE.Vector3(0.8, -0.48, 0.02);

function mountGuardShield(rig: MechRig) {
  const shield = rig.root.getObjectByName('guard-shield-rig');
  const jaw = shield?.getObjectByName('shield-forearm-mount');
  const parent = shield?.parent;
  if (!shield || !jaw || !parent) return;

  rig.root.updateMatrixWorld(true);

  // The mount is authored for the mech's left arm; mirror it when the shield
  // rides on the right one.
  const forearm = rig.secondaryArm?.forearm;
  if (!forearm) return;
  const forearmPos = new THREE.Vector3();
  forearm.getWorldPosition(forearmPos);
  const outboard = forearmPos.x < 0 ? -1 : 1;

  // Orientation: express the wanted pose in world space, then convert it into
  // the arm frame the shield actually hangs from.
  const wanted = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(GUARD_PITCH, GUARD_YAW * outboard, 0, 'YXZ'),
  );
  const parentWorld = new THREE.Quaternion();
  parent.getWorldQuaternion(parentWorld);
  shield.quaternion.copy(parentWorld.invert().multiply(wanted));
  shield.scale.setScalar(GUARD_SCALE);
  shield.updateMatrixWorld(true);

  // Position: hang the guard off the elbow end of the forearm and let the clamp
  // jaw land on the arm's outer face, so the arm stays visible and nothing
  // pokes through the plate.
  const anchor = forearmPos.clone();
  anchor.x += GUARD_OFFSET.x * outboard;
  anchor.y += GUARD_OFFSET.y;
  anchor.z += GUARD_OFFSET.z;
  shield.position.copy(parent.worldToLocal(anchor));

  // Keep only the half of the mount that reaches toward the carrying arm.
  shield.traverse((part) => {
    const mountSide = part.userData?.mountSide;
    if (typeof mountSide === 'number') part.visible = mountSide === -outboard;
  });

  rig.root.updateMatrixWorld(true);
}

/**
 * Assemble a complete, articulated mech from an equipped Forge component map
 * and return both its scene graph and its animation rig.
 */
export function buildMechWithRig(
  equipped: Partial<Record<ComponentSlot, string>>,
  paint?: MechPaintId,
): MechRig {
  const frameId = equipped.frame ?? 'f_warden';
  const frameComp = getComponent(frameId);
  const vehicle: VehicleType = frameComp?.frame ?? 'warden';
  const p = paletteFor(vehicle, paint);
  const spec = FRAME_SPECS[vehicle];
  const m = createMats(p);
  if (vehicle === 'gundam' && (!paint || paint === 'standard' || paint === 'tricolor')) {
    m.hull.roughness = 0.34;
    m.hull.metalness = 0.22;
    m.trim.roughness = 0.36;
    m.trim.metalness = 0.32;
  }

  const root = new THREE.Group();
  const thrusters: THREE.Mesh[] = [];

  // 1. Articulated legs + pelvis
  const { group: legsGroup, leftLeg, rightLeg } = buildArticulatedLegs(
    m,
    vehicle,
    spec,
    equipped.drive ?? 'd_standard',
    thrusters,
  );
  root.add(legsGroup);

  const pelvis = buildPelvis(m, vehicle, spec, thrusters);
  root.add(pelvis);

  // 2. Sculpted upper torso + head (rotates independently on waist turret ring)
  const { torso, head } = buildTorsoAndHead(m, vehicle, spec, thrusters);
  root.add(torso);

  // 3. Chest armour & sternum/dorsal reactor (ride on torso so they swivel with aim!)
  const armour = getComponent(equipped.armour ?? 'h_service');
  if (armour) {
    const model = ARMOUR_MODELS[componentModelKey(armour.id) ?? ''];
    if (model) torso.add(model(p));
  }
  const reactor = getComponent(equipped.reactor ?? 'c_standard');
  if (reactor) {
    const model = REACTOR_MODELS[componentModelKey(reactor.id) ?? ''];
    if (model) torso.add(model(p));
  }

  // Twin narrow vernier plumes, attached to the torso so they follow aiming,
  // lean and flight. They are hidden until the live mobility system requests them.
  const backpackPlumes: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>[] = [];
  if (vehicle === 'gundam') {
    const plumeMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uStrength: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uStrength;
        void main() {
          float tip = smoothstep(0.0, 0.48, vUv.y);
          float flicker = 0.86 + 0.14 * sin(uTime * 21.0 + vUv.y * 10.0);
          vec3 color = mix(vec3(0.12, 0.50, 1.0), vec3(0.82, 0.96, 1.0), vUv.y * vUv.y);
          gl_FragColor = vec4(color, tip * flicker * uStrength * 0.52);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    for (const side of [-1, 1]) {
      const geometry = new THREE.CylinderGeometry(0.18, 0.012, 1.35, 8, 1, true);
      geometry.translate(0, -0.675, 0);
      const plume = new THREE.Mesh(geometry, plumeMaterial);
      plume.name = side < 0 ? 'gundam-backpack-plume-left' : 'gundam-backpack-plume-right';
      plume.position.set(side * 0.34, 0.30, -1.02);
      plume.rotation.x = 0.38;
      plume.visible = false;
      torso.add(plume);
      backpackPlumes.push(plume);
    }
  }

  // 4. Articulated weapon arms: RX-78 holds Beam Rifle in right hand (-X) & Star Shield on left arm (+X)!
  const primarySide: 1 | -1 = vehicle === 'gundam' ? -1 : 1;
  const secondarySide: 1 | -1 = vehicle === 'gundam' ? 1 : -1;
  const primaryArm = buildWeaponArm(m, p, vehicle, spec, primarySide, equipped.primary);
  const secondaryArm = buildWeaponArm(m, p, vehicle, spec, secondarySide, equipped.secondary);
  torso.add(primaryArm.shoulderPivot, secondaryArm.shoulderPivot);

  // 5. Dorsal shoulder hardpoint pylons: Q on left (+X), E on right (-X)
  const shoulderQ = buildShoulderPod(m, p, vehicle, spec, 1, equipped.specialQ);
  const shoulderE = buildShoulderPod(m, p, vehicle, spec, -1, equipped.specialE);
  if (shoulderQ) torso.add(shoulderQ.pylon);
  if (shoulderE) torso.add(shoulderE.pylon);

  const restPelvisPitch = pelvis.rotation.x;
  const restTorsoPitch = vehicle === 'gundam' ? -0.04 : 0;
  torso.rotation.x = restTorsoPitch;
  const restHeadPitch = vehicle === 'gundam' ? 0.14 : vehicle === 'type61' || vehicle === 'stryker' ? 0 : 0.07;
  const restHeadYaw = vehicle === 'gundam' ? -0.07 : 0;
  head.rotation.x = restHeadPitch;
  head.rotation.y = restHeadYaw;

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  // Exhaust is emissive only and must not create shadow-map geometry.
  for (const plume of backpackPlumes) { plume.castShadow = false; plume.receiveShadow = false; }

  const rig: MechRig = {
    root,
    frame: vehicle,
    pelvis,
    basePelvisY: spec.pelvisY,
    restPelvisPitch,
    torso,
    baseTorsoY: spec.torsoY,
    restTorsoPitch,
    head,
    restHeadPitch,
    restHeadYaw,
    leftLeg,
    rightLeg,
    primaryArm,
    secondaryArm,
    shoulderQ,
    shoulderE,
    thrusters,
    backpackPlumes,
    hullMats: [m.hull, m.trim, m.dark],
    visorMat: m.glow,
    baseVisorIntensity: m.glow.emissiveIntensity,
  };
  // The guard shield is planted against the finished rest pose, so it hangs
  // upright instead of inheriting the elbow bend.
  mountGuardShield(rig);
  root.userData.mechRig = rig;
  return rig;
}

/**
 * Assemble a mech from an equipped set (compatible with FactoryView, tests, and Game).
 */
export function buildMech(
  equipped: Partial<Record<ComponentSlot, string>>,
  paint?: MechPaintId,
): THREE.Group {
  return buildMechWithRig(equipped, paint).root;
}

/**
 * Pose an articulated `MechRig` for idle hangar breathing or live 3rd-person combat:
 * bipedal stride with knee & ankle articulation, independent waist turret twist,
 * arm & shoulder pitch aiming, weapon recoil kickback, rotary barrel spin, and thruster flare.
 */
export function animateMechRig(rig: MechRig, pose: MechPoseInput): void {
  const move = Math.max(0, Math.min(1.25, pose.moveAmount));
  const phase = pose.walkPhase;
  const strafe = Math.max(-1, Math.min(1, pose.strafe ?? 0));
  const yawRel = pose.aimYawRel ?? 0;
  const pitch = Math.max(-0.65, Math.min(0.75, pose.aimPitch ?? 0));
  const priRecoil = Math.max(0, Math.min(1.5, pose.primaryRecoil ?? 0));
  const secRecoil = Math.max(0, Math.min(1.5, pose.secondaryRecoil ?? 0));
  const dt = pose.dt ?? 0;
  const boost = Math.max(0, Math.min(1, pose.boost ?? 0));
  const air = Math.max(0, Math.min(1, pose.airborne ?? 0));
  const vy = Math.max(-16, Math.min(16, pose.verticalVel ?? 0));
  const ram = Math.max(0, Math.min(1, pose.siegeRam ?? 0));
  // Victory gesture: a scalar 0..1 that all three branches below blend toward.
  const champ = Math.max(0, Math.min(1.08, pose.champion ?? 0));
  const isHoverMobileSuit = Boolean(pose.hoverGlide ?? rig.frame === 'gundam');

  const isVehicleChassis = Boolean(rig.leftLeg.isVehicle || rig.rightLeg.isVehicle);

  if (isVehicleChassis) {
    // Tracked Tank / 6x6 Wheeled IFV: turbine vibration, hull throttle squat, Siege Ram surge & spinning roadwheels!
    const engineVib = Math.sin(pose.time * (26 + ram * 18)) * 0.008 * (0.4 + move + ram * 1.2);
    const recoilRock = (priRecoil * 0.4 + secRecoil) * 0.055;
    const ramPitch = ram * 0.065;
    rig.pelvis.position.set(0, rig.basePelvisY + engineVib + ram * 0.04, ram * 0.14 + champ * 0.05);
    rig.pelvis.rotation.x = -move * 0.035 - recoilRock + ramPitch - champ * 0.05;
    rig.pelvis.rotation.z = -strafe * 0.045;
    rig.pelvis.rotation.y = 0;

    rig.torso.position.set(0, rig.baseTorsoY + engineVib + ram * 0.04, ram * 0.1);
    rig.torso.rotation.order = 'YXZ';
    rig.torso.rotation.y = yawRel;
    rig.torso.rotation.x = -recoilRock * 0.7 + ramPitch * 0.45;
    rig.torso.rotation.z = -strafe * 0.035;

    // Commander CITV / radar mast counter-scans subtly
    rig.head.rotation.y = Math.sin(pose.time * 1.6) * 0.28 + yawRel * 0.15;
    rig.head.rotation.x = -pitch * 0.25 - champ * 0.12;

    for (const leg of [rig.leftLeg, rig.rightLeg]) {
      if (leg.wheels) {
        for (const w of leg.wheels) {
          w.rotation.x = phase * (1.45 + ram * 1.8);
        }
      }
    }
  } else if (isHoverMobileSuit) {
    // Japanese Anime Mobile Suit Vernier-Glide & Aerial Flight Posture (ZERO clunky walking!):
    // At rest: heroic Katoki-dachi S-curve & wide A-stance.
    // Moving or flying: ignites verniers, leans forward into glide, lead knee tucked up & trailing leg swept back!
    const glideAmt = Math.max(0, Math.min(1, Math.max(move * 1.15, air)));
    const idleFactor = 1 - glideAmt;
    const hoverFloat = Math.sin(pose.time * 3.4) * 0.042 * (0.35 + 0.65 * glideAmt);
    const climbPitch = Math.max(-0.22, Math.min(0.22, vy * 0.016));
    const dashLean = 0.26 * glideAmt + 0.14 * boost - climbPitch * 0.45;

    rig.pelvis.position.set(-strafe * 0.12 * glideAmt, rig.basePelvisY + hoverFloat, 0);
    rig.pelvis.rotation.x = rig.restPelvisPitch * idleFactor + dashLean * 0.48;
    rig.pelvis.rotation.z = -strafe * 0.15 * (0.35 + 0.65 * glideAmt);
    rig.pelvis.rotation.y = 0.05 * idleFactor - strafe * 0.08 * glideAmt;

    rig.torso.position.set(-strafe * 0.1 * glideAmt, rig.baseTorsoY + hoverFloat * 1.1, 0);
    rig.torso.rotation.order = 'YXZ';
    rig.torso.rotation.y = yawRel + (secRecoil - priRecoil) * 0.045;
    rig.torso.rotation.x =
      rig.restTorsoPitch * idleFactor + dashLean - pitch * 0.2 - (priRecoil + secRecoil) * 0.04;
    rig.torso.rotation.z = -strafe * 0.16 * (0.35 + 0.65 * glideAmt);

    // Fierce chin-tucked Gundam glare tracking the target during high-speed vernier flight
    rig.head.rotation.y = rig.restHeadYaw * idleFactor + Math.max(-0.42, Math.min(0.42, yawRel * 0.26));
    rig.head.rotation.x =
      rig.restHeadPitch * (1 - Math.min(1, Math.abs(pitch) * 1.5)) - pitch * 0.4 - dashLean * 0.52;

    // Lead leg (+X / leftLeg) bends forward-up; trailing leg (-X / rightLeg) sweeps sleekly aft with pointed toes!
    const poseVernierLeg = (leg: LegJoints, isLead: boolean) => {
      leg.hip.position.z = (isLead ? 0.12 : -0.1) * idleFactor + (isLead ? 0.14 : -0.18) * glideAmt;
      const targetHipX = isLead ? -0.34 + climbPitch * 0.5 : 0.28 + climbPitch * 0.65;
      const targetKneeX = isLead ? 0.78 : 0.36;
      const targetAnkleX = isLead ? 0.38 : 0.48; // pointed toes exposing sole vernier nozzles!

      leg.hip.rotation.order = 'YXZ';
      leg.hip.rotation.y = leg.restHipY * (1 - glideAmt * 0.55);
      leg.hip.rotation.x = leg.restHipX * idleFactor + targetHipX * glideAmt;
      leg.hip.rotation.z = leg.restHipZ * (1 - glideAmt * 0.45) - strafe * 0.14 * glideAmt;
      leg.knee.rotation.x = leg.restKneeX * idleFactor + targetKneeX * glideAmt;
      leg.ankle.rotation.z = -leg.hip.rotation.z * idleFactor;
      leg.ankle.rotation.x = -(leg.restHipX + leg.restKneeX) * idleFactor + targetAnkleX * glideAmt;
    };
    poseVernierLeg(rig.leftLeg, true);
    poseVernierLeg(rig.rightLeg, false);
  } else {
    // Bipedal Western Mech: Heavy articulated stride on ground + Jump-Jet aerial tuck in mid-air!
    const groundMove = move * (1 - air);
    const idleFactor = (1 - Math.min(1, move * 1.2)) * (1 - air);
    const idleBreath = Math.sin(pose.time * 2.1) * 0.028 * idleFactor;
    const strideDip = Math.abs(Math.sin(phase)) * 0.16 * groundMove;
    const weightSwayX = Math.sin(phase) * 0.08 * groundMove;
    const dashLean = 0.1 * move + 0.08 * boost + 0.14 * air;
    const climbShift = Math.max(-0.2, Math.min(0.2, vy * 0.014)) * air;

    rig.pelvis.position.set(weightSwayX, rig.basePelvisY - strideDip * 0.45 + idleBreath * 0.5, 0);
    rig.pelvis.rotation.x = rig.restPelvisPitch * idleFactor + dashLean * 0.35 - climbShift * 0.4;
    rig.pelvis.rotation.z = Math.sin(phase) * 0.045 * groundMove - strafe * 0.08;
    rig.pelvis.rotation.y = Math.sin(phase) * 0.06 * groundMove;

    rig.torso.position.set(
      weightSwayX * 0.8,
      rig.baseTorsoY - strideDip * 0.55 + idleBreath,
      0,
    );
    rig.torso.rotation.order = 'YXZ';
    rig.torso.rotation.y = yawRel + (secRecoil - priRecoil) * 0.045 - Math.sin(phase) * 0.04 * groundMove;
    rig.torso.rotation.x =
      rig.restTorsoPitch * idleFactor + dashLean - pitch * 0.18 - (priRecoil + secRecoil) * 0.04 - climbShift * 0.3;
    rig.torso.rotation.z = -strafe * 0.09 + Math.sin(phase) * 0.025 * groundMove;

    rig.head.rotation.y = rig.restHeadYaw * idleFactor + Math.max(-0.38, Math.min(0.38, yawRel * 0.22));
    rig.head.rotation.x = rig.restHeadPitch * (1 - Math.min(1, Math.abs(pitch) * 1.5)) - pitch * 0.38 - dashLean * 0.45;

    const poseLeg = (leg: LegJoints, legPhase: number, sideSign: 1 | -1) => {
      const s = Math.sin(legPhase);
      const lift = Math.max(0, Math.cos(legPhase));
      const hipSwing = -s * 0.48 * groundMove;
      const walkKnee = (leg.digitigrade ? 0.42 : 0.62) * lift * groundMove + Math.max(0, s) * 0.14 * groundMove;

      // Jump-jet aerial brace tuck
      const jumpHipX = (sideSign === 1 ? -0.26 : -0.1) + climbShift * 0.7;
      const jumpKneeX = leg.digitigrade ? 0.52 : 0.68;
      const jumpAnkleX = 0.28;

      leg.hip.rotation.order = 'YXZ';
      leg.hip.rotation.y = leg.restHipY * (1 - groundMove * 0.45);
      leg.hip.rotation.x = (leg.restHipX * (1 - groundMove * 0.6) + hipSwing) * (1 - air) + jumpHipX * air;
      leg.hip.rotation.z = leg.restHipZ * (1 - groundMove * 0.35) + strafe * 0.14 * move;
      leg.knee.rotation.x = (leg.restKneeX + walkKnee) * (1 - air) + (leg.restKneeX + jumpKneeX) * air;
      leg.ankle.rotation.z = -leg.hip.rotation.z * (1 - air * 0.5);
      leg.ankle.rotation.x =
        (-(leg.hip.rotation.x + leg.knee.rotation.x) + lift * 0.16 * groundMove) * (1 - air) + jumpAnkleX * air;
    };
    poseLeg(rig.leftLeg, phase, 1);
    poseLeg(rig.rightLeg, phase + Math.PI, -1);
  }

  // Weapon arms: preserve flared shoulders & heroic ready angle at idle, snapping onto aim pitch in combat!
  const armCounterSwing = isVehicleChassis || isHoverMobileSuit ? 0 : Math.sin(phase) * 0.11 * move * (1 - air);
  const priCombatBlend = Math.min(1, Math.abs(pitch) * 2.2 + priRecoil * 1.8);
  const secCombatBlend = Math.min(1, Math.abs(pitch) * 2.2 + secRecoil * 1.8);

  // Victory gesture: both arms driven up and slightly out, a fist to the sky
  // rather than a slow stretch. Vehicle chassis skip the arm block entirely —
  // they were given their own gesture in the branch above.
  rig.primaryArm.shoulderPivot.rotation.order = 'YXZ';
  rig.primaryArm.shoulderPivot.rotation.x =
    rig.primaryArm.restShoulderX * (1 - priCombatBlend) - pitch * 0.84 - priRecoil * 0.18 + armCounterSwing - champ * 2.15;
  rig.primaryArm.shoulderPivot.rotation.y = rig.primaryArm.restShoulderY * (1 - priCombatBlend * 0.6) + champ * 0.12;
  rig.primaryArm.shoulderPivot.rotation.z = rig.primaryArm.restShoulderZ + champ * 0.3;

  rig.secondaryArm.shoulderPivot.rotation.order = 'YXZ';
  rig.secondaryArm.shoulderPivot.rotation.x =
    rig.secondaryArm.restShoulderX * (1 - secCombatBlend) - pitch * 0.84 - secRecoil * 0.18 - armCounterSwing - champ * 2.15;
  rig.secondaryArm.shoulderPivot.rotation.y = rig.secondaryArm.restShoulderY * (1 - secCombatBlend * 0.6) - champ * 0.12;
  rig.secondaryArm.shoulderPivot.rotation.z = rig.secondaryArm.restShoulderZ - champ * 0.3;

  rig.primaryArm.forearm.position.z = rig.primaryArm.baseForearmZ - priRecoil * 0.34;
  rig.secondaryArm.forearm.position.z = rig.secondaryArm.baseForearmZ - secRecoil * 0.34;

  if (dt > 0) {
    if (rig.primaryArm.rotor) {
      rig.primaryArm.rotor.rotation.z += dt * (1.8 + priRecoil * 22);
    }
    if (rig.secondaryArm.rotor) {
      rig.secondaryArm.rotor.rotation.z += dt * (1.8 + secRecoil * 22);
    }
  }

  // The gesture reaches past the arms: the chest opens and the head comes up,
  // so the pose reads as a cheer at cockpit distance, not just raised guns.
  if (champ > 0.001) {
    rig.torso.rotation.x -= champ * 0.14;
    rig.head.rotation.x -= champ * 0.2;
  }

  // Dorsal shoulder pods track vertical elevation and kick back when firing ordnance
  const qRec = Math.max(0, Math.min(1.5, pose.shoulderRecoilQ ?? 0));
  const eRec = Math.max(0, Math.min(1.5, pose.shoulderRecoilE ?? 0));
  const basePylonZ = rig.frame === 'gundam' ? -0.88 : -0.22;
  if (rig.shoulderQ) {
    rig.shoulderQ.pylon.rotation.x = -pitch * 0.42 - qRec * 0.22;
    rig.shoulderQ.pylon.position.z = basePylonZ - qRec * 0.24;
  }
  if (rig.shoulderE) {
    rig.shoulderE.pylon.rotation.x = -pitch * 0.42 - eRec * 0.22;
    rig.shoulderE.pylon.position.z = basePylonZ - eRec * 0.24;
  }

  // Thruster flare scales dynamically with speed, boost, vernier flight & Siege Ram
  const flare =
    0.82 +
    move * (isHoverMobileSuit ? 0.65 : 0.38) +
    boost * 0.65 +
    air * 0.95 +
    ram * 1.15 +
    Math.sin(pose.time * 22) * (0.05 + air * 0.08 + ram * 0.1);
  for (const thruster of rig.thrusters) {
    thruster.scale.set(1 + (air + ram) * 0.22, flare, 1 + (air + ram) * 0.22);
  }

  const backpackThrust = Math.max(0, Math.min(1, pose.backpackThrust ?? 0));
  for (const plume of rig.backpackPlumes) {
    plume.visible = backpackThrust > 0.01;
    if (plume.visible) {
      const pulse = 0.94 + Math.sin(pose.time * 19) * 0.06;
      plume.scale.set(0.8 + backpackThrust * 0.2, (0.55 + backpackThrust * 0.7) * pulse, 0.8 + backpackThrust * 0.2);
      plume.material.uniforms.uTime.value = pose.time;
      plume.material.uniforms.uStrength.value = 0.35 + backpackThrust * 0.65;
    }
  }

  // Thermal weapon barrel glow: heats from cherry-red to molten orange-gold under sustained fire
  const applyBarrelHeat = (mats: THREE.MeshStandardMaterial[] | undefined, rawHeat: number | undefined) => {
    if (!mats?.length) return;
    const h = Math.max(0, Math.min(1.25, rawHeat ?? 0));
    if (h <= 0.15) {
      for (const bm of mats) bm.emissiveIntensity = 0;
      return;
    }
    const t = Math.min(1, (h - 0.15) / 0.85);
    const r = Math.pow(t, 0.85);
    const g = Math.pow(t, 2.1) * 0.42;
    const b = Math.pow(t, 3.6) * 0.08;
    const intensity = t * 2.2;
    for (const bm of mats) {
      bm.emissive.setRGB(r, g, b);
      bm.emissiveIntensity = intensity;
    }
  };
  applyBarrelHeat(rig.primaryArm.barrelMats, pose.primaryHeat);
  applyBarrelHeat(rig.secondaryArm.barrelMats, pose.secondaryHeat);

  // Battle-damaged optical visor brownout flicker when hull integrity drops below 35%
  if (rig.visorMat) {
    const dmg = Math.max(0, Math.min(1, pose.hullDamage ?? 0));
    const baseI = rig.baseVisorIntensity ?? 2.2;
    if (dmg > 0.65) {
      const glitch = Math.sin(pose.time * 43) * Math.sin(pose.time * 19 + 1.3);
      rig.visorMat.emissiveIntensity = glitch > 0.52 ? baseI * 0.18 : baseI * (0.85 + 0.35 * Math.abs(glitch));
    } else {
      rig.visorMat.emissiveIntensity = baseI;
    }
  }
}

/** Release every GPU resource a built mech holds. */
export function disposeMech(group: THREE.Group): void {
  const disposedMats = new Set<THREE.Material>();
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    const release = (matItem?: THREE.Material) => {
      if (matItem && !disposedMats.has(matItem)) {
        disposedMats.add(matItem);
        matItem.dispose();
      }
    };
    if (Array.isArray(material)) material.forEach(release);
    else release(material);
  });
}
