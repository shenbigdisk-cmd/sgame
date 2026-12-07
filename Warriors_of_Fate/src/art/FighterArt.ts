import { Painter, P } from './Painter';
import { Chars, Limb, Pose, drawWarrior } from './Chars';

export type AnimName =
  | 'idle' | 'walk' | 'run' | 'jump' | 'attack1' | 'attack2' | 'attack3' | 'finisher'
  | 'jumpattack' | 'dash' | 'dashattack' | 'hurt' | 'down' | 'getup' | 'guard'
  | 'special' | 'musou' | 'grab' | 'throw' | 'victory' | 'mount';

export interface FighterSprites {
  anims: Record<AnimName, Painter[]>;
  /** mirrored (right-facing) versions */
  flip: Record<AnimName, Painter[]>;
  frameW: number;
  frameH: number;
  groundY: number;
  centerX: number;
}

const FRAME_W = 112;
const FRAME_H = 96;
const GROUND_Y = 88;
const CENTER_X = 58;

const TAU = Math.PI * 2;

interface P {
  hipY: number;
  hipX: number;
  lean: number;
  headX: number;
  headY: number;
  ba: Limb;
  fa: Limb;
  bl: Limb;
  fl: Limb;
  wa: number;
  wl: number;
  action: 'idle' | 'walk' | 'attack' | 'hurt' | 'air' | 'guard' | 'down' | 'ride';
  crouch: number;
  tilt: number;
}

/**
 * Build a pose from a compact description: hip height, lean, limb angles in
 * radians (0 = straight down, positive = forward/left in screen space).
 */
function makePose(H: number, o: {
  hipY: number;
  lean?: number;
  headX?: number;
  headY?: number;
  armFront?: number;
  armBack?: number;
  elbowFront?: number;
  elbowBack?: number;
  legFront?: number;
  legBack?: number;
  kneeFront?: number;
  kneeBack?: number;
  wa: number;
  wl: number;
  action?: P['action'];
  crouch?: number;
  tilt?: number;
  hipX?: number;
}): P {
  // CPS1 fighters are short and wide: long enough limbs to pose clearly, but
  // a big head and stubby legs. Stubby legs also stop them reading as lanky.
  const upperArm = H * 0.152;
  const foreArm = H * 0.15;
  const thigh = H * 0.175;
  const shin = H * 0.165;
  const hipY = o.hipY;
  const hipX = o.hipX ?? 0;
  const lean = o.lean ?? 0;

  const shX = hipX + Math.sin(lean) * H * 0.33;
  const shY = hipY + Math.cos(lean) * H * 0.33;

  const arm = (a1: number, elbow: number): Limb => {
    const ax = shX + Math.sin(a1) * upperArm;
    const ay = shY - Math.cos(a1) * upperArm;
    const a2 = a1 + elbow;
    const hx = ax + Math.sin(a2) * foreArm;
    const hy = ay - Math.cos(a2) * foreArm;
    return { a: [shX, shY], b: [ax, ay], c: [hx, hy] };
  };

  const leg = (a1: number, knee: number): Limb => {
    const kx = hipX + Math.sin(a1) * thigh;
    const ky = hipY - Math.cos(a1) * thigh;
    const a2 = a1 + knee;
    const fx = kx + Math.sin(a2) * shin;
    const fy = ky - Math.cos(a2) * shin;
    return { a: [hipX, hipY], b: [kx, ky], c: [fx, fy] };
  };

  return {
    hipY,
    hipX,
    lean,
    headX: o.headX ?? 0,
    headY: o.headY ?? 0,
    ba: arm(o.armBack ?? 0.25, o.elbowBack ?? 0.4),
    fa: arm(o.armFront ?? 0.45, o.elbowFront ?? 0.55),
    bl: leg(o.legBack ?? -0.12, o.kneeBack ?? 0.15),
    fl: leg(o.legFront ?? 0.12, o.kneeFront ?? 0.1),
    wa: o.wa,
    wl: o.wl,
    crouch: o.crouch ?? 0,
    tilt: o.tilt ?? 0,
    action: o.action ?? 'idle',
  };
}

const poseToDraw = (p: P): Pose => ({
  hipY: p.hipY,
  hipX: p.hipX,
  lean: p.lean,
  headX: p.headX,
  headY: p.headY,
  backArm: p.ba,
  frontArm: p.fa,
  backLeg: p.bl,
  frontLeg: p.fl,
  wa: p.wa,
  wl: p.wl,
  crouch: p.crouch,
  tilt: p.tilt,
});

const WEAPON_LEN: Record<string, number> = {
  guandao: 0.95,
  halberd: 0.98,
  spear: 1.02,
  saber: 0.62,
  sword: 0.58,
  twinblade: 0.5,
  hammer: 0.8,
  bow: 0.5,
  fist: 0.2,
  whipsword: 0.62,
};
const WEAPON_REST: Record<string, number> = {
  guandao: -0.95,
  halberd: -0.95,
  spear: -1.1,
  saber: -1.0,
  sword: -1.0,
  twinblade: -1.1,
  hammer: -1.2,
  bow: -0.2,
  fist: 0,
  whipsword: -1.0,
};

function render(chars: Chars, pose: P, phase: number): Painter {
  return drawWarrior(chars, poseToDraw(pose), {
    frameW: FRAME_W,
    frameH: FRAME_H,
    groundY: GROUND_Y,
    centerX: CENTER_X,
    phase,
    action: pose.action,
  });
}

export function buildFighterSheet(chars: Chars, opts: { scale?: number } = {}): FighterSprites {
  const H = chars.height;
  const W = WEAPON_LEN[chars.weapon] ?? 0.8;
  const REST = WEAPON_REST[chars.weapon] ?? -0.9;
  const anims = {} as Record<AnimName, Painter[]>;
  const flip = {} as Record<AnimName, Painter[]>;

  const push = (name: AnimName, poses: P[], phases?: number[]) => {
    anims[name] = poses.map((p, i) => render(chars, p, phases?.[i] ?? i * 0.6));
    flip[name] = anims[name].map((f) => f.mirrorX());
  };

  const base = (o: Partial<Parameters<typeof makePose>[1]> = {}): P =>
    makePose(H, {
      hipY: H * 0.36,
      lean: 0.08,
      // bare-handed fighters carry a boxer's guard, not a weapon-carry stance
      armFront: chars.weapon === 'fist' ? 0.95 : 0.5,
      elbowFront: chars.weapon === 'fist' ? 1.5 : 0.5,
      armBack: chars.weapon === 'fist' ? 0.55 : 0.1,
      elbowBack: chars.weapon === 'fist' ? 1.6 : 0.7,
      legFront: 0.52,
      kneeFront: 0.58,
      legBack: -0.55,
      kneeBack: 0.5,
      wa: REST,
      wl: W,
      ...o,
    });

  // ---- idle (4 frames breathing, weapon bobbing) ----
  push(
    'idle',
    [0, 1, 2, 3].map((i) => {
      const b = Math.sin((i / 4) * TAU);
      return base({
        hipY: H * (0.5 + b * 0.004),
        lean: 0.06 + b * 0.01,
        armFront: 0.5 + b * 0.04,
        wa: REST + b * 0.05,
        headY: b * 0.6,
      });
    }),
    [0, 1, 2, 3]
  );

  // ---- walk (6 frames) ----
  push(
    'walk',
    [0, 1, 2, 3, 4, 5].map((i) => {
      const t = (i / 6) * TAU;
      const swing = Math.sin(t) * 0.55;
      const bob = Math.abs(Math.cos(t)) * H * 0.012;
      return base({
        hipY: H * 0.5 - bob,
        lean: 0.1 + Math.abs(Math.sin(t)) * 0.02,
        legFront: 0.14 + swing,
        kneeFront: 0.32 - swing * 0.55,
        legBack: -0.16 - swing,
        kneeBack: 0.28 + swing * 0.5,
        armFront: 0.5 - swing * 0.45,
        armBack: 0.12 + swing * 0.5,
        wa: REST + Math.sin(t) * 0.06,
        headY: -bob * 0.4,
        action: 'walk',
      });
    }),
    [0, 1, 2, 3, 4, 5]
  );

  // ---- run (dash) 4 frames, big strides ----
  push(
    'run',
    [0, 1, 2, 3].map((i) => {
      const t = (i / 4) * TAU;
      const swing = Math.sin(t) * 0.95;
      return base({
        hipY: H * 0.47,
        lean: 0.32,
        legFront: 0.55 + swing,
        kneeFront: 0.4 - swing * 0.4,
        legBack: -0.45 - swing,
        kneeBack: 0.55 + swing * 0.3,
        armFront: 0.9 - swing * 0.5,
        armBack: 0.4 + swing * 0.55,
        wa: REST - 0.25,
        action: 'walk',
      });
    })
  );

  // ---- jump (3 frames: crouch, rise, apex/fall) ----
  push('jump', [
    base({ hipY: H * 0.4, legFront: 0.5, kneeFront: 0.9, legBack: -0.2, kneeBack: 0.8, lean: 0.25, action: 'air' }),
    base({ hipY: H * 0.52, legFront: 0.7, kneeFront: 0.85, legBack: -0.35, kneeBack: 0.6, lean: 0.12, armFront: 1.4, armBack: 0.9, action: 'air' }),
    base({ hipY: H * 0.5, legFront: 0.35, kneeFront: 0.5, legBack: -0.3, kneeBack: 0.65, lean: 0.05, armFront: 0.9, armBack: 0.5, wa: REST - 0.3, action: 'air' }),
  ]);

  // ================= unarmed (fist) move set =================
  // Arcade heroes fight bare-handed on foot; only when mounted do they draw a
  // polearm. These poses read as punches / kicks, not "swinging a stick".
  const FIST = chars.weapon === 'fist';
  if (FIST) {
    // punch 1 - lead jab, rear fist chambered
    push('attack1', [
      base({ lean: -0.06, armFront: 1.9, elbowFront: 1.15, armBack: 0.9, elbowBack: 1.0, legFront: 0.3, legBack: -0.34, action: 'attack' }),
      base({ lean: 0.16, armFront: 1.62, elbowFront: 0.2, armBack: 0.35, elbowBack: 1.25, hipX: H * 0.03, legFront: 0.42, legBack: -0.42, action: 'attack' }),
      base({ lean: 0.24, armFront: 1.5, elbowFront: 0.02, armBack: 0.2, elbowBack: 1.35, hipX: H * 0.05, legFront: 0.5, legBack: -0.46, action: 'attack' }),
      base({ lean: 0.18, armFront: 1.35, elbowFront: 0.3, armBack: 0.3, elbowBack: 1.2, hipX: H * 0.04, legFront: 0.45, legBack: -0.42, action: 'attack' }),
    ]);
    // punch 2 - rear cross, torso twisting through
    push('attack2', [
      base({ lean: 0.05, armFront: 0.7, elbowFront: 1.3, armBack: 1.85, elbowBack: 0.85, hipX: -H * 0.02, legFront: 0.28, legBack: -0.36, action: 'attack' }),
      base({ lean: 0.26, armFront: 0.35, elbowFront: 1.25, armBack: 1.55, elbowBack: 0.2, hipX: H * 0.05, legFront: 0.46, legBack: -0.48, action: 'attack' }),
      base({ lean: 0.38, armFront: 0.25, elbowFront: 1.2, armBack: 1.42, elbowBack: 0.02, hipX: H * 0.08, legFront: 0.56, legBack: -0.54, kneeBack: 0.35, action: 'attack' }),
      base({ lean: 0.3, armFront: 0.3, elbowFront: 1.15, armBack: 1.3, elbowBack: 0.25, hipX: H * 0.06, legFront: 0.5, legBack: -0.5, action: 'attack' }),
    ]);
    // kick 3 - roundhouse. Arms stay tight in a guard: the extension is the leg.
    push('attack3', [
      base({ lean: -0.05, hipY: H * 0.53, armFront: 1.75, elbowFront: 1.15, armBack: 1.1, elbowBack: 1.25, legFront: 0.7, kneeFront: 1.2, legBack: -0.2, action: 'attack' }),
      base({ lean: 0.12, hipY: H * 0.55, armFront: 1.55, elbowFront: 1.3, armBack: 0.9, elbowBack: 1.3, legFront: 1.55, kneeFront: 0.06, legBack: -0.12, action: 'attack' }),
      base({ lean: 0.2, hipY: H * 0.56, armFront: 1.45, elbowFront: 1.35, armBack: 0.75, elbowBack: 1.35, legFront: 1.72, kneeFront: 0.02, legBack: -0.08, action: 'attack' }),
      base({ lean: 0.1, hipY: H * 0.52, armFront: 1.7, elbowFront: 1.2, armBack: 1.0, elbowBack: 1.2, legFront: 0.9, kneeFront: 0.9, legBack: -0.25, action: 'attack' }),
    ]);
    // finisher - spinning backfist into a descending hammer blow
    push('finisher', [
      base({ lean: -0.2, armFront: 2.6, elbowFront: 1.1, armBack: 2.2, elbowBack: 0.9, hipY: H * 0.52, legFront: 0.3, legBack: -0.34, action: 'attack' }),
      base({ lean: 0.1, armFront: 1.2, elbowFront: 1.4, armBack: 1.0, elbowBack: 1.2, hipY: H * 0.54, legFront: 0.45, legBack: -0.45, action: 'attack' }),
      base({ lean: 0.45, armFront: 0.1, elbowFront: 0.05, armBack: 0.4, elbowBack: 0.4, hipX: H * 0.09, hipY: H * 0.47, legFront: 0.62, legBack: -0.6, kneeBack: 0.5, action: 'attack' }),
      base({ lean: 0.4, armFront: 0.2, elbowFront: 0.12, armBack: 0.5, elbowBack: 0.5, hipX: H * 0.08, hipY: H * 0.48, legFront: 0.58, legBack: -0.56, action: 'attack' }),
    ]);
    // jump attack - flying side kick, the arcade signature
    push('jumpattack', [
      base({ hipY: H * 0.58, lean: 0.15, armFront: 1.4, elbowFront: 1.2, armBack: 0.8, elbowBack: 1.1, legFront: 0.8, kneeFront: 1.1, legBack: -0.3, action: 'air' }),
      base({ hipY: H * 0.52, lean: 0.3, armFront: 1.2, elbowFront: 1.3, armBack: 0.6, elbowBack: 1.2, legFront: 1.35, kneeFront: 0.15, legBack: -0.2, action: 'air' }),
      base({ hipY: H * 0.46, lean: 0.38, armFront: 1.0, elbowFront: 1.35, armBack: 0.5, elbowBack: 1.25, legFront: 1.55, kneeFront: 0.03, legBack: -0.1, action: 'air' }),
    ]);
    // special - spinning double kick
    push('special', [
      base({ hipY: H * 0.55, lean: 0, armFront: 2.4, elbowFront: 0.7, armBack: 2.2, elbowBack: 0.7, legFront: 1.5, kneeFront: 0.1, legBack: -0.9, action: 'attack' }),
      base({ hipY: H * 0.58, lean: 0.1, armFront: 2.6, elbowFront: 0.6, armBack: 2.4, elbowBack: 0.6, legFront: 1.7, kneeFront: 0.02, legBack: -1.2, action: 'attack' }),
      base({ hipY: H * 0.5, lean: 0.2, armFront: 2.0, elbowFront: 0.8, armBack: 1.8, elbowBack: 0.8, legFront: 0.9, kneeFront: 0.9, legBack: -0.5, action: 'attack' }),
    ]);
  }

  if (!FIST) {
  // ---- attack1: horizontal slash ----
  push('attack1', [
    base({ lean: -0.12, armFront: 2.6, elbowFront: 0.5, wa: -2.3, legFront: 0.25, legBack: -0.3, action: 'attack' }),
    base({ lean: 0.18, armFront: 1.5, elbowFront: 0.15, wa: 0.06, hipX: H * 0.03, legFront: 0.4, legBack: -0.4, action: 'attack' }),
    base({ lean: 0.34, armFront: 0.62, elbowFront: 0.05, wa: -0.16, hipX: H * 0.06, legFront: 0.55, legBack: -0.5, kneeBack: 0.4, action: 'attack' }),
    base({ lean: 0.3, armFront: 0.35, elbowFront: 0.2, wa: -0.4, hipX: H * 0.05, legFront: 0.5, legBack: -0.45, action: 'attack' }),
  ]);
  }

  if (!FIST) {
  // ---- attack2: overhead chop ----
  push('attack2', [
    base({ lean: -0.2, armFront: 3.0, elbowFront: 0.55, wa: -2.6, headY: -1, action: 'attack' }),
    base({ lean: 0.1, armFront: 2.1, elbowFront: 0.2, wa: -1.45, headY: -0.5, action: 'attack' }),
    base({ lean: 0.42, armFront: 0.95, elbowFront: 0.05, wa: -0.55, hipX: H * 0.04, legFront: 0.55, legBack: -0.55, kneeBack: 0.45, action: 'attack' }),
    base({ lean: 0.45, armFront: 0.7, elbowFront: 0.2, wa: -0.35, hipX: H * 0.04, legFront: 0.55, legBack: -0.5, action: 'attack' }),
  ]);
  }

  if (!FIST) {
  // ---- attack3: rising spinning cut ----
  push('attack3', [
    base({ lean: 0.2, armFront: -0.5, elbowFront: 0.4, wa: 1.4, legFront: 0.35, legBack: -0.35, action: 'attack' }),
    base({ lean: -0.1, armFront: -1.2, elbowFront: 0.3, wa: 2.4, legFront: 0.2, legBack: -0.3, action: 'attack' }),
    base({ lean: -0.3, armFront: 2.9, elbowFront: 0.35, wa: -2.35, hipY: H * 0.52, action: 'attack' }),
    base({ lean: -0.1, armFront: 2.4, elbowFront: 0.4, wa: -1.9, action: 'attack' }),
  ]);
  }

  if (!FIST) {
  // ---- finisher: big two-step smash ----
  push('finisher', [
    base({ lean: -0.3, armFront: 3.3, elbowFront: 0.5, wa: -2.9, headY: -1.5, action: 'attack' }),
    base({ lean: 0.2, armFront: 2.2, elbowFront: 0.15, wa: -1.3, headY: -1, action: 'attack' }),
    base({ lean: 0.55, armFront: 1.0, elbowFront: 0.02, wa: -0.5, hipX: H * 0.07, hipY: H * 0.47, legFront: 0.7, legBack: -0.62, kneeBack: 0.5, action: 'attack' }),
    base({ lean: 0.5, armFront: 0.8, elbowFront: 0.15, wa: -0.42, hipX: H * 0.06, hipY: H * 0.47, legFront: 0.65, legBack: -0.6, action: 'attack' }),
  ]);
  }

  if (!FIST) {
  // ---- jump attack: diving strike ----
  push('jumpattack', [
    base({ hipY: H * 0.56, lean: 0.4, armFront: 2.9, elbowFront: 0.4, wa: -2.5, legFront: 0.6, kneeFront: 0.8, legBack: -0.4, action: 'air' }),
    base({ hipY: H * 0.5, lean: 0.5, armFront: 2.0, elbowFront: 0.1, wa: -1.5, legFront: 0.8, kneeFront: 0.7, legBack: -0.3, action: 'air' }),
    base({ hipY: H * 0.46, lean: 0.55, armFront: 1.2, elbowFront: 0.05, wa: -0.85, legFront: 0.9, kneeFront: 0.6, legBack: -0.25, action: 'air' }),
  ]);
  }

  // ---- dash attack: lunging thrust ----
  push('dashattack', [
    base({ lean: 0.15, armFront: 2.4, elbowFront: 0.7, wa: -2.0, legFront: 0.5, legBack: -0.5, action: 'attack' }),
    base({ lean: 0.5, armFront: 1.45, elbowFront: 0.0, wa: 0.0, hipX: H * 0.05, legFront: 0.75, legBack: -0.7, kneeBack: 0.5, action: 'attack' }),
    base({ lean: 0.45, armFront: 1.3, elbowFront: 0.05, wa: -0.05, hipX: H * 0.04, legFront: 0.7, legBack: -0.65, action: 'attack' }),
  ]);

  // ---- hurt (2 frames) ----
  push('hurt', [
    base({ lean: -0.28, headY: 2, armFront: 0.05, elbowFront: 1.2, armBack: -0.5, wa: REST + 0.5, legFront: 0.1, legBack: -0.1, action: 'hurt' }),
    base({ lean: -0.22, headY: 1, armFront: 0.15, elbowFront: 1.0, armBack: -0.4, wa: REST + 0.4, action: 'hurt' }),
  ]);

  // ---- down / getup ----
  push('down', [
    makePose(H, {
      hipY: H * 0.12,
      lean: 1.42,
      armFront: 1.9,
      elbowFront: 0.2,
      armBack: 1.4,
      elbowBack: 0.4,
      legFront: 0.6,
      kneeFront: 0.7,
      legBack: 1.1,
      kneeBack: 0.4,
      wa: REST + 1.3,
      wl: W,
      action: 'down',
    }),
  ]);
  push('getup', [
    makePose(H, { hipY: H * 0.24, lean: 0.75, armFront: 0.9, elbowFront: 1.3, armBack: 0.3, elbowBack: 1.1, legFront: 0.9, kneeFront: 1.5, legBack: 0.2, kneeBack: 1.4, wa: REST, wl: W, action: 'guard' }),
    base({ hipY: H * 0.4, lean: 0.35, legFront: 0.5, kneeFront: 0.7, legBack: -0.1, kneeBack: 0.5 }),
    base({ hipY: H * 0.47, lean: 0.2 }),
  ]);

  // ---- guard ----
  push('guard', [
    base({ lean: -0.06, armFront: 2.35, elbowFront: 0.85, armBack: 2.0, elbowBack: 1.0, wa: -2.7, legFront: 0.3, legBack: -0.35, action: 'guard' }),
  ]);

  // ---- special (whirlwind spin, 6 frames rotating weapon around body) ----
  push(
    'special',
    [0, 1, 2, 3, 4, 5].map((i) => {
      const t = (i / 6) * TAU;
      return base({
        hipY: H * 0.5,
        lean: 0.12,
        armFront: 1.5 + Math.sin(t) * 0.4,
        elbowFront: 0.15,
        wa: t,
        hipX: Math.cos(t) * H * 0.02,
        legFront: 0.3,
        legBack: -0.35,
        action: 'attack',
      });
    }),
    [0, 1, 2, 3, 4, 5]
  );

  // ---- musou (rage: 8 frames of flailing power) ----
  push(
    'musou',
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const t = (i / 8) * TAU;
      return base({
        hipY: H * 0.5,
        lean: 0.05 + Math.sin(t * 2) * 0.1,
        armFront: 1.6 + Math.sin(t) * 0.9,
        elbowFront: 0.2,
        armBack: 1.0 + Math.cos(t) * 0.9,
        wa: -1.6 + Math.sin(t * 2) * 1.5,
        legFront: 0.35,
        legBack: -0.4,
        headY: Math.sin(t * 2) * 1,
        action: 'attack',
      });
    })
  );

  // ---- grab hold ----
  push('grab', [
    base({ lean: 0.2, armFront: 1.5, elbowFront: 0.35, armBack: 1.3, elbowBack: 0.5, wa: REST, legFront: 0.35, legBack: -0.4, action: 'guard' }),
  ]);

  // ---- throw ----
  push('throw', [
    base({ lean: -0.3, armFront: 3.0, elbowFront: 0.3, armBack: 2.7, elbowBack: 0.4, wa: REST, action: 'attack' }),
    base({ lean: 0.4, armFront: 1.1, elbowFront: 0.05, armBack: 0.9, elbowBack: 0.1, wa: REST, hipX: H * 0.05, legFront: 0.5, legBack: -0.5, action: 'attack' }),
  ]);

  // ---- victory pose ----
  push('victory', [
    base({ lean: -0.1, armFront: 2.9, elbowFront: 0.2, wa: -2.8, headY: -1, action: 'guard' }),
    base({ lean: -0.14, armFront: 3.05, elbowFront: 0.15, wa: -2.95, headY: -2, action: 'guard' }),
  ]);

  // ---- mounting (one-shot hop onto horse) ----
  push('mount', [
    base({ hipY: H * 0.58, legFront: 1.0, kneeFront: 0.9, legBack: 0.2, kneeBack: 0.5, armFront: 1.9, action: 'air' }),
    base({ hipY: H * 0.5, legFront: 1.3, kneeFront: 1.3, legBack: 0.9, kneeBack: 0.9, armFront: 1.4, action: 'air' }),
  ]);

  // Fill in any missing animation with idle so the runtime never crashes.
  const names: AnimName[] = ['idle', 'walk', 'run', 'jump', 'attack1', 'attack2', 'attack3', 'finisher', 'jumpattack', 'dash', 'dashattack', 'hurt', 'down', 'getup', 'guard', 'special', 'musou', 'grab', 'throw', 'victory', 'mount'];
  for (const n of names) {
    if (!anims[n]) {
      anims[n] = anims.idle;
      flip[n] = flip.idle;
    }
  }
  if (!anims.dash) {
    anims.dash = anims.run;
    flip.dash = flip.run;
  }

  const scale = opts.scale ?? 1;
  if (scale !== 1) {
    for (const n of names) {
      anims[n] = anims[n].map((f) => scalePainter(f, scale));
      flip[n] = flip[n].map((f) => scalePainter(f, scale));
    }
  }

  // Frame metrics must be whole pixels: fractional cell sizes corrupt the atlas.
  return {
    anims,
    flip,
    frameW: Math.round(FRAME_W * scale),
    frameH: Math.round(FRAME_H * scale),
    groundY: Math.round(GROUND_Y * scale),
    centerX: Math.round(CENTER_X * scale),
  };
}

export function scalePainter(p: Painter, s: number): Painter {
  const out = new Painter(Math.round(p.w * s), Math.round(p.h * s));
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const i = (Math.floor(y / s) * p.w + Math.floor(x / s)) * 4;
      const j = (y * out.w + x) * 4;
      out.data[j] = p.data[i];
      out.data[j + 1] = p.data[i + 1];
      out.data[j + 2] = p.data[i + 2];
      out.data[j + 3] = p.data[i + 3];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  Ridden horse + rider                                               *
 * ------------------------------------------------------------------ */

export interface RiderSprites {
  anims: Record<'idle' | 'run' | 'attack' | 'charge', Painter[]>;
  flip: Record<'idle' | 'run' | 'attack' | 'charge', Painter[]>;
  frameW: number;
  frameH: number;
  groundY: number;
  centerX: number;
}

export function buildRiderSheet(chars: Chars): RiderSprites {
  const H = chars.height;
  const W = WEAPON_LEN[chars.weapon] ?? 0.85;
  const REST = WEAPON_REST[chars.weapon] ?? -0.9;
  const frameW = 150;
  // The rider sits 46px above the horse's ground line, so the cell has to be
  // tall enough for both: the horse is drawn further down instead of the rider
  // being blitted at a negative offset (which is silently clipped).
  const RIDE_RISE = 46;
  const frameH = 112 + RIDE_RISE;
  const groundY = 104 + RIDE_RISE;
  const centerX = 74;

  const draw = (legPhase: number, bodyBob: number, armFront: number, elbow: number, wa: number): Painter => {
    const p = new Painter(frameW, frameH);
    // rider sits at saddle height
    const pose = makePose(H, {
      hipY: H * 0.42,
      lean: 0.14,
      armFront,
      elbowFront: elbow,
      armBack: 0.4,
      elbowBack: 0.6,
      legFront: 1.25,
      kneeFront: 1.15,
      legBack: 1.05,
      kneeBack: 1.2,
      wa,
      wl: W,
      action: 'ride',
    });
    // Rider feet land on the saddle, i.e. RIDE_RISE above the horse's hooves.
    const rider = drawWarrior(chars, poseToDraw(pose), {
      frameW,
      frameH: frameH - RIDE_RISE,
      groundY: 104 - bodyBob,
      centerX,
      phase: legPhase,
      action: 'ride',
    });
    // ink the horse separately, then composite the rider on top
    drawHorse(p, centerX - 4, groundY, legPhase, bodyBob, chars.palette.armorDark, false);
    p.blit(rider, 0, RIDE_RISE - 22);
    p.outline(0x0b0810);
    return p;
  };

  const anims = {
    idle: [draw(0, 0, 0.9, 0.5, REST), draw(0.6, 1, 0.95, 0.5, REST + 0.05)],
    run: [0, 1, 2, 3].map((i) => draw((i / 4) * TAU, Math.abs(Math.sin((i / 4) * TAU)) * 2, 1.0, 0.4, REST - 0.2)),
    attack: [
      draw(0, 0, 2.4, 0.5, -2.2),
      draw(0, 0, 1.4, 0.05, 0.05),
      draw(0, 0, 1.2, 0.1, -0.1),
    ],
    charge: [0, 1].map((i) => draw(i * 0.8, 1, 1.1, 0.3, -0.2)),
  };

  const flip = {
    idle: anims.idle.map((f) => f.mirrorX()),
    run: anims.run.map((f) => f.mirrorX()),
    attack: anims.attack.map((f) => f.mirrorX()),
    charge: anims.charge.map((f) => f.mirrorX()),
  };

  return { anims, flip, frameW, frameH, groundY, centerX };
}

export function drawHorse(p: Painter, cx: number, gy: number, legPhase: number, bob: number, caparison: number, outline = false): void {
  const bodyY = gy - 30 - bob;
  const gallop = Math.sin(legPhase) * 5;
  const gallop2 = Math.sin(legPhase + Math.PI) * 5;

  const leg = (x: number, dir: number, dark: boolean) => {
    const c = dark ? 0x3d271d : 0x6b4231;
    const kneeX = x + dir * 3;
    const footX = x + dir * 5;
    p.stroke(x, gy - 26 - bob, kneeX, gy - 13, 4, c);
    p.stroke(kneeX, gy - 13, footX, gy - 1, 3.4, c);
    p.rect(footX - 2, gy - 3, 5, 3, 0x120c0c);
  };

  // far legs
  leg(cx - 12, -1 + gallop * 0.15, true);
  leg(cx + 12, 1 + gallop2 * 0.15, true);

  // torso
  p.ellipse(cx, bodyY, 25, 12, 0x6b4231);
  p.ellipse(cx, bodyY - 3, 24, 8, 0x8a5638);
  p.ellipse(cx + 4, bodyY - 6, 18, 4, 0xa06a44);

  // neck + head
  p.poly(
    [
      [cx + 18, bodyY - 6],
      [cx + 29, gy - 58 - bob],
      [cx + 37, gy - 56 - bob],
      [cx + 24, bodyY - 1],
    ],
    0x7a4c33
  );
  p.ellipse(cx + 33, gy - 58 - bob, 7, 5, 0x8a5638);
  p.poly(
    [
      [cx + 36, gy - 63 - bob],
      [cx + 43, gy - 57 - bob],
      [cx + 40, gy - 52 - bob],
      [cx + 33, gy - 55 - bob],
    ],
    0x8a5638
  );
  // ear
  p.poly([
    [cx + 30, gy - 62 - bob],
    [cx + 32, gy - 68 - bob],
    [cx + 34, gy - 61 - bob],
  ], 0x5a3827);
  p.rect(cx + 38, gy - 59 - bob, 1, 1, 0x120c0c);

  // mane
  p.poly(
    [
      [cx + 18, bodyY - 8],
      [cx + 24, gy - 60 - bob],
      [cx + 30, gy - 60 - bob],
      [cx + 24, bodyY - 2],
    ],
    0x2a1a14
  );

  // caparison / saddle blanket with trim
  p.poly(
    [
      [cx - 16, bodyY - 8],
      [cx + 10, bodyY - 9],
      [cx + 13, bodyY + 9],
      [cx - 20, bodyY + 10],
    ],
    caparison
  );
  p.rect(cx - 17, bodyY + 6, 30, 2, P.gold);
  p.rect(cx - 8, bodyY - 12, 16, 5, 0x8a2f28);
  p.rect(cx - 8, bodyY - 12, 16, 1, P.gold);
  // saddle horn
  p.rect(cx + 7, bodyY - 14, 3, 4, 0x5a3a22);

  // tail
  p.poly(
    [
      [cx - 24, bodyY - 6],
      [cx - 35, bodyY + 4],
      [cx - 31, bodyY + 12],
      [cx - 22, bodyY + 2],
    ],
    0x2a1a14
  );

  // near legs
  leg(cx - 14, -1 + gallop2 * 0.2, false);
  leg(cx + 14, 1 + gallop * 0.2, false);

  if (outline) p.outline(0x0a0a10);
}
