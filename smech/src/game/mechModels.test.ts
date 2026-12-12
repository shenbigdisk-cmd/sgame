import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { COMPONENTS, PRESETS, STARTER_EQUIPPED } from './forge';
import {
  MECH_PAINTS,
  MODEL_KEYS,
  animateMechRig,
  buildMech,
  buildMechWithRig,
  componentModelKey,
  disposeMech,
  getMechRig,
  isValidMechPaint,
} from './mechModels';

type Mech = ReturnType<typeof buildMech>;

const meshCount = (mech: Mech): number => {
  let count = 0;
  mech.traverse((object) => {
    if ((object as { isMesh?: boolean }).isMesh) count += 1;
  });
  return count;
};

describe('factory floor models', () => {
  it('gives every non-frame component a distinct, known model', () => {
    const keys = COMPONENTS.filter((comp) => comp.slot !== 'frame').map((comp) => componentModelKey(comp.id));
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(MODEL_KEYS.has(key!), key ?? undefined).toBe(true);
  });

  it('assembles visibly different geometry for catalogue variants', () => {
    const builds = [
      STARTER_EQUIPPED,
      { ...STARTER_EQUIPPED, primary: 'p_autocannon_mk2' },
      { ...STARTER_EQUIPPED, primary: 'p_scatter_sawed' },
      { ...STARTER_EQUIPPED, secondary: 's_cannon_90' },
    ];
    const mechs = builds.map((equipped) => buildMech(equipped));
    const signatures = mechs.map(meshCount);
    expect(signatures.every((n) => n > 10)).toBe(true);
    expect(new Set(signatures).size).toBe(signatures.length);
    for (const mech of mechs) disposeMech(mech);
  });

  it('builds a detailed sentry pod on the turret hardpoint', () => {
    const sentry = buildMech({ ...STARTER_EQUIPPED, specialQ: 'x_turret' });
    const stock = buildMech(STARTER_EQUIPPED);
    expect(sentry.getObjectByName('arc-sentry-module')).toBeTruthy();
    expect(meshCount(sentry)).toBeGreaterThan(meshCount(stock));
    disposeMech(sentry);
    disposeMech(stock);
  });

  it('builds a distinct satellite uplink on the Skyfall shoulder', () => {
    const orbital = buildMech({ ...STARTER_EQUIPPED, specialQ: 'x_orbital' });
    const cinder = buildMech({ ...STARTER_EQUIPPED, specialQ: 'x_jump' });
    expect(orbital.getObjectByName('orbital-uplink')).toBeTruthy();
    expect(cinder.getObjectByName('orbital-uplink')).toBeUndefined();
    expect(componentModelKey('x_orbital')).not.toBe(componentModelKey('x_jump'));
    disposeMech(orbital);
    disposeMech(cinder);
  });

  it('still assembles a bare frame when every weapon socket is stripped', () => {
    const mech = buildMech({ frame: 'f_glacier' });
    expect(meshCount(mech)).toBeGreaterThan(10);
    expect(getMechRig(mech)?.frame).toBe('glacier');
    disposeMech(mech);
  });

  it('grounds every preset chassis near y = 0 and points weapon muzzles forward (+Z)', () => {
    for (const preset of PRESETS) {
      const rig = buildMechWithRig(preset.equipped);
      rig.root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(rig.root);
      expect(bounds.min.y).toBeGreaterThan(-0.18);
      expect(bounds.min.y).toBeLessThan(0.12);
      expect(bounds.max.y).toBeGreaterThan(4.6);

      const priMuzzle = rig.primaryArm.muzzle.getWorldPosition(new THREE.Vector3());
      const secMuzzle = rig.secondaryArm.muzzle.getWorldPosition(new THREE.Vector3());
      expect(priMuzzle.z).toBeGreaterThan(2.4);
      // The Star Tower Shield carries its cannon in the plate, and the plate
      // hangs at the side rather than pointing ahead, so its shells leave from
      // beside the mech instead of from an imaginary barrel in front of it.
      expect(secMuzzle.z).toBeGreaterThan(0.3);
      if (preset.frame === 'gundam') {
        expect(priMuzzle.x).toBeLessThan(-1.2);
        expect(secMuzzle.x).toBeGreaterThan(1.2);
      } else if (preset.frame === 'type61') {
        expect(Math.abs(secMuzzle.x)).toBeLessThan(0.05);
        expect(priMuzzle.x).toBeGreaterThan(0.5);
      } else if (preset.frame === 'stryker') {
        expect(Math.abs(priMuzzle.x)).toBeLessThan(0.05);
        expect(secMuzzle.x).toBeLessThan(-0.5);
      } else {
        expect(priMuzzle.x).toBeGreaterThan(1.2);
        expect(secMuzzle.x).toBeLessThan(-1.2);
      }
      disposeMech(rig.root);
    }
  });

  it('aligns the RX-78 rifle and shield grips with their hands', () => {
    const preset = PRESETS.find((p) => p.frame === 'gundam')!;
    const rig = buildMechWithRig(preset.equipped);
    rig.root.updateMatrixWorld(true);
    const rifleGrip = rig.primaryArm.forearm.getObjectByName('beam-rifle-grip')!;
    const palm = rig.primaryArm.forearm.getObjectByName('gundam-hand-palm')!;
    const finger = rig.primaryArm.forearm.getObjectByName('gundam-grip-finger-1')!;
    const grip = rig.secondaryArm.forearm.getObjectByName('shield-grip-bar')!;
    expect(rifleGrip).toBeDefined();
    expect(finger).toBeDefined();
    expect(rifleGrip.getWorldPosition(new THREE.Vector3()).distanceTo(palm.getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.2);
    // The fists close on the grip, not next to it.
    expect(rifleGrip.getWorldPosition(new THREE.Vector3()).distanceTo(finger.getWorldPosition(new THREE.Vector3()))).toBeLessThan(0.15);

    // Suit-scale proportions. The raw rifle model came out at 74% of the RX-78's
    // height with its stock buried in the chest; it reads as a rifle at ~55%.
    const rifle = rifleGrip.parent!;
    const rifleBox = new THREE.Box3().setFromObject(rifle);
    const mechBox = new THREE.Box3().setFromObject(rig.root);
    const mechHeight = mechBox.max.y - mechBox.min.y;
    const rifleLength = rifleBox.max.z - rifleBox.min.z;
    expect(rifleLength).toBeGreaterThan(0.45 * mechHeight);
    expect(rifleLength).toBeLessThan(0.6 * mechHeight);
    // the stock starts in front of the chest instead of passing through it
    expect(rifleBox.min.z).toBeGreaterThan(0.1);

    // The guard used to inherit the whole arm chain and end up 32 degrees off
    // vertical and 39 degrees off its own facing. It hangs upright now, facing
    // the mech's front with a slight outboard cant.
    const shield = rig.root.getObjectByName('guard-shield-rig')!;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(shield.getWorldQuaternion(new THREE.Quaternion()));
    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(shield.getWorldQuaternion(new THREE.Quaternion()));
    expect(up.y).toBeGreaterThan(0.99);
    expect(face.z).toBeGreaterThan(0.9);
    expect(face.x).toBeGreaterThan(0.05);
    expect(face.x).toBeLessThan(0.45);
    const hand = rig.secondaryArm.forearm.getObjectByName('guard-shield-handle')!;
    const guardFinger = rig.secondaryArm.forearm.getObjectByName('gundam-grip-finger-1')!;
    const assertGrip = () => {
      rig.root.updateMatrixWorld(true);
      const handPos = hand.getWorldPosition(new THREE.Vector3());
      expect(grip.getWorldPosition(new THREE.Vector3()).distanceTo(handPos)).toBeLessThan(0.01);
      expect(guardFinger.getWorldPosition(new THREE.Vector3()).distanceTo(handPos)).toBeLessThan(0.1);
      // The hand grips the back of the shield, never its red front face.
      const localHand = shield.worldToLocal(handPos.clone());
      expect(localHand.z).toBeLessThan(-0.4);
    };
    assertGrip();
    // Recoil, aim and running rotate the arm: the shield must stay in hand.
    for (const pose of [
      { time: 1.2, moveAmount: 0.8, walkPhase: 2, aimPitch: 0.35, secondaryRecoil: 0.9 },
      { time: 3.5, moveAmount: 0.1, walkPhase: 5, aimPitch: -0.25, aimYawRel: 0.5 },
    ]) {
      animateMechRig(rig, pose);
      rig.root.rotation.y = 0.7;
      rig.root.position.set(12, 0, -8);
      assertGrip();
    }
    disposeMech(rig.root);
  });

  it('animates waist turret twist, arm pitch, recoil, rotary barrels, and bipedal knees', () => {
    const rig = buildMechWithRig(STARTER_EQUIPPED);
    expect(rig.primaryArm.rotor).toBeDefined();

    animateMechRig(rig, {
      time: 1.5,
      moveAmount: 0.9,
      walkPhase: 0,
      aimYawRel: 0.65,
      aimPitch: 0.3,
      primaryRecoil: 0.8,
      secondaryRecoil: 0.2,
      dt: 0.05,
      boost: 0.5,
    });

    expect(rig.torso.rotation.y).toBeLessThan(0.65);
    expect(rig.torso.rotation.y).toBeGreaterThan(0.55);
    expect(rig.primaryArm.shoulderPivot.rotation.x).toBeLessThan(-0.2);
    expect(rig.primaryArm.forearm.position.z).toBeLessThan(rig.primaryArm.baseForearmZ - 0.2);
    expect(rig.primaryArm.rotor!.rotation.z).toBeGreaterThan(0.5);
    expect(rig.leftLeg.knee.rotation.x).toBeGreaterThan(rig.leftLeg.restKneeX + 0.3);
    disposeMech(rig.root);
  });

  it('applies distinct hull liveries across all paint schemes and animates shoulder pod recoil', () => {
    const seenHullHex = new Set<number>();
    for (const paint of MECH_PAINTS) {
      expect(isValidMechPaint(paint.id)).toBe(true);
      const rig = buildMechWithRig(STARTER_EQUIPPED, paint.id);
      seenHullHex.add(rig.hullMats[0].color.getHex());
      animateMechRig(rig, {
        time: 0.5,
        moveAmount: 0,
        walkPhase: 0,
        shoulderRecoilQ: 0.9,
        shoulderRecoilE: 0.6,
      });
      if (rig.shoulderQ) {
        expect(rig.shoulderQ.pylon.position.z).toBeLessThan(-0.35);
      }
      disposeMech(rig.root);
    }
    expect(seenHullHex.size).toBe(MECH_PAINTS.length);
  });

  it('builds the RX-78 Mobile Suit preset alongside all existing Western mech frames', () => {
    const gundamPreset = PRESETS.find((p) => p.id === 'gundam');
    expect(gundamPreset).toBeDefined();
    const gundamRig = buildMechWithRig(gundamPreset!.equipped);
    const wardenRig = buildMechWithRig(STARTER_EQUIPPED);

    expect(gundamRig.frame).toBe('gundam');
    expect(wardenRig.frame).toBe('warden');
    expect(meshCount(gundamRig.root)).toBeGreaterThan(40);
    expect(meshCount(gundamRig.root)).not.toBe(meshCount(wardenRig.root));
    expect(gundamRig.thrusters.length).toBeGreaterThanOrEqual(4);

    // Katoki-dachi heroic A-stance & S-curve posture preserved after animation tick
    animateMechRig(gundamRig, { time: 0.4, moveAmount: 0, walkPhase: 0 });
    expect(Math.abs(gundamRig.leftLeg.hip.rotation.z)).toBeGreaterThan(0.1);
    expect(Math.abs(gundamRig.rightLeg.hip.rotation.z)).toBeGreaterThan(0.1);
    expect(gundamRig.pelvis.rotation.x).toBeLessThan(-0.04);

    disposeMech(gundamRig.root);
    disposeMech(wardenRig.root);
  });

  it('shows twin nozzle-aligned backpack exhaust only while flying or thrusting', () => {
    const rig = buildMechWithRig(PRESETS.find((p) => p.frame === 'gundam')!.equipped);
    expect(rig.backpackPlumes).toHaveLength(2);
    expect(rig.backpackPlumes.every((plume) => !plume.visible && plume.parent === rig.torso && !plume.castShadow)).toBe(true);
    expect(rig.backpackPlumes[0].position.x).toBeCloseTo(-rig.backpackPlumes[1].position.x);
    const material = rig.backpackPlumes[0].material;
    const dispose = vi.spyOn(material, 'dispose');
    animateMechRig(rig, { time: 1, moveAmount: 0, walkPhase: 0, airborne: 1, backpackThrust: 0.4 });
    expect(rig.backpackPlumes.every((plume) => plume.visible)).toBe(true);
    const glideLength = rig.backpackPlumes[0].scale.y;
    animateMechRig(rig, { time: 1, moveAmount: 0, walkPhase: 0, airborne: 1, backpackThrust: 1 });
    expect(rig.backpackPlumes[0].scale.y).toBeGreaterThan(glideLength);
    expect(material.uniforms.uStrength.value).toBe(1);
    animateMechRig(rig, { time: 2, moveAmount: 0, walkPhase: 0, backpackThrust: 0 });
    expect(rig.backpackPlumes.every((plume) => !plume.visible)).toBe(true);
    disposeMech(rig.root);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('keeps vehicle main guns on the rotating turret centreline through aim and recoil', () => {
    for (const frame of ['type61', 'stryker'] as const) {
      const rig = buildMechWithRig(PRESETS.find((p) => p.id === frame)!.equipped);
      const main = frame === 'type61' ? rig.secondaryArm : rig.primaryArm;
      const auxiliary = frame === 'type61' ? rig.primaryArm : rig.secondaryArm;
      expect(main.shoulderPivot.name).toBe('vehicle-main-gun-mount');
      expect(auxiliary.shoulderPivot.name).toBe('vehicle-aux-gun-mount');
      expect(main.shoulderPivot.position.x).toBe(0);
      for (const aimYawRel of [0, 0.6, -1.1]) {
        animateMechRig(rig, { time: 1, moveAmount: 0.5, walkPhase: 2, aimYawRel, aimPitch: 0.2, primaryRecoil: 0.6, secondaryRecoil: 0.4 });
        rig.root.updateMatrixWorld(true);
        const tip = main.muzzle.getWorldPosition(new THREE.Vector3());
        rig.torso.worldToLocal(tip);
        expect(Math.abs(tip.x)).toBeLessThan(0.05);
        expect(tip.z).toBeGreaterThan(2);
      }
      disposeMech(rig.root);
    }
  });

  it('builds playable heavy tank (M61A5 Valkyrie) and 6x6 strike IFV (LAV-88 Stryker) with spinning running gear', () => {
    const tankPreset = PRESETS.find((p) => p.id === 'type61')!;
    const ifvPreset = PRESETS.find((p) => p.id === 'stryker')!;
    const tankRig = buildMechWithRig(tankPreset.equipped);
    const ifvRig = buildMechWithRig(ifvPreset.equipped);

    expect(tankRig.leftLeg.wheels!.length + tankRig.rightLeg.wheels!.length).toBe(14);
    expect(ifvRig.leftLeg.wheels!.length + ifvRig.rightLeg.wheels!.length).toBe(6);

    animateMechRig(tankRig, { time: 1.0, moveAmount: 0.85, walkPhase: 2.2, aimYawRel: 0.4 });
    animateMechRig(ifvRig, { time: 1.0, moveAmount: 1.0, walkPhase: 2.6, aimYawRel: -0.35 });
    expect(tankRig.leftLeg.wheels![0].rotation.x).toBeGreaterThan(1.0);
    expect(ifvRig.leftLeg.wheels![0].rotation.x).toBeGreaterThan(1.0);
    expect(tankRig.torso.rotation.y).toBeGreaterThan(0.3);
    expect(ifvRig.torso.rotation.y).toBeLessThan(-0.25);

    disposeMech(tankRig.root);
    disposeMech(ifvRig.root);
  });
});
