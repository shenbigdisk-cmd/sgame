import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { animateMechRig, buildMech, disposeMech, getMechRig, type MechPaintId } from '../game/mechModels';
import type { ComponentSlot } from '../game/forge';

interface Props {
  equipped: Partial<Record<ComponentSlot, string>>;
  paint?: MechPaintId;
  accent: string;
  label: string;
  /** Highlight a specific slot angle when editing in the Forge */
  focusSlot?: ComponentSlot;
  /** Compact hangar hero mode vs full Forge workstation mode */
  variant?: 'forge' | 'hangar';
}

const SLOT_CAMERA: Partial<Record<ComponentSlot, { yaw: number; pitch: number; zoom: number; lookY: number }>> = {
  frame: { yaw: 0.54, pitch: 0.12, zoom: 0.96, lookY: 3.08 },
  armour: { yaw: 0.28, pitch: 0.1, zoom: 0.82, lookY: 3.65 },
  primary: { yaw: 0.78, pitch: 0.08, zoom: 0.82, lookY: 3.45 },
  secondary: { yaw: -0.78, pitch: 0.08, zoom: 0.82, lookY: 3.45 },
  specialQ: { yaw: 0.68, pitch: 0.24, zoom: 0.82, lookY: 4.35 },
  specialE: { yaw: -0.68, pitch: 0.24, zoom: 0.82, lookY: 4.35 },
  reactor: { yaw: 2.58, pitch: 0.14, zoom: 0.84, lookY: 3.85 },
  drive: { yaw: 0.58, pitch: -0.04, zoom: 0.86, lookY: 1.75 },
};

function createStudioEnvMap(renderer: THREE.WebGLRenderer, accentColor: THREE.Color): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0d1519);

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x1b2b34, side: THREE.BackSide }),
    );
    envScene.add(skyDome);

    // Overhead softbox strips for crisp metallic specular highlights
    const stripGeo = new THREE.PlaneGeometry(14, 3.2);
    const keyStrip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: 0xeaf6ff, side: THREE.DoubleSide }));
    keyStrip.position.set(4, 11, 6);
    keyStrip.lookAt(0, 2.5, 0);
    envScene.add(keyStrip);

    const rimStrip = new THREE.Mesh(
      stripGeo,
      new THREE.MeshBasicMaterial({ color: accentColor.clone().lerp(new THREE.Color(0xffffff), 0.35), side: THREE.DoubleSide }),
    );
    rimStrip.position.set(-7, 7, -6);
    rimStrip.lookAt(0, 2.5, 0);
    envScene.add(rimStrip);

    const warmStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 2.4),
      new THREE.MeshBasicMaterial({ color: 0xffb978, side: THREE.DoubleSide }),
    );
    warmStrip.position.set(-5, 2.5, 7);
    warmStrip.lookAt(0, 2.5, 0);
    envScene.add(warmStrip);

    const rt = pmrem.fromScene(envScene, 0.035);
    skyDome.geometry.dispose();
    (skyDome.material as THREE.Material).dispose();
    stripGeo.dispose();
    (keyStrip.material as THREE.Material).dispose();
    (rimStrip.material as THREE.Material).dispose();
    warmStrip.geometry.dispose();
    (warmStrip.material as THREE.Material).dispose();
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}

/**
 * THE FACTORY FLOOR & HANGAR BAY.
 *
 * A live, interactive 3D turntable showcasing the player's actual assembled mech:
 * drag to orbit 360 degrees around the chassis, scroll to zoom, and watch every
 * Forge weapon, armour plate, reactor core, and leg drive bolt onto the rig live.
 */
export default function FactoryView({ equipped, paint, accent, label, focusSlot, variant = 'forge' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  /**
   * The studio only reads the livery accent when it wires its lights, and it
   * must not be rebuilt when that accent changes: `forceContextLoss()` on the
   * cleanup poisons the very canvas React reuses for the next renderer, so a
   * chassis swap used to leave an empty white bay. The accent is applied to
   * materials separately (below) instead of tearing the studio down.
   */
  const accentRef = useRef(accent);
  useEffect(() => {
    accentRef.current = accent;
  }, [accent]);
  const mechRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    envTex: THREE.WebGLRenderTarget | null;
    /** lights and rings that take the active chassis' livery accent */
    tint: {
      accent: THREE.Color;
      rim: THREE.DirectionalLight;
      underGlow: THREE.PointLight;
      rings: THREE.MeshBasicMaterial[];
      motes: THREE.PointsMaterial;
      strips: THREE.MeshBasicMaterial[];
      grid: THREE.GridHelper | null;
      envTex: THREE.WebGLRenderTarget | null;
      renderer: THREE.WebGLRenderer;
    };
  } | null>(null);

  const [autoSpin, setAutoSpin] = useState(variant === 'hangar');
  const autoSpinRef = useRef(autoSpin);
  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  const [striding, setStriding] = useState(false);
  const stridingRef = useRef(striding);
  useEffect(() => {
    stridingRef.current = striding;
  }, [striding]);

  const demoRef = useRef({
    moveBlend: 0,
    walkPhase: 0,
    fireSeq: 0,
    priRecoil: 0,
    secRecoil: 0,
    qRecoil: 0,
    eRecoil: 0,
    lastBurstIdx: -1,
  });

  const orbit = useRef({
    yaw: 0.54,
    pitch: 0.11,
    zoom: variant === 'hangar' ? 0.94 : 0.96,
    lookY: 3.08,
    targetYaw: null as number | null,
    targetPitch: 0.11,
    targetZoom: variant === 'hangar' ? 0.94 : 0.96,
    targetLookY: 3.08,
    dragging: false,
    lastX: 0,
    lastY: 0,
    assemblyPop: 0,
  });

  // Smoothly focus camera on selected Forge slot
  useEffect(() => {
    if (!focusSlot || variant === 'hangar') return;
    const preset = SLOT_CAMERA[focusSlot];
    if (!preset) return;
    const s = orbit.current;
    s.targetYaw = preset.yaw;
    s.targetPitch = preset.pitch;
    s.targetZoom = preset.zoom;
    s.targetLookY = preset.lookY;
  }, [focusSlot, variant]);

  // ---------------------------------------------------------------- scene
  // Renderer creation is an external browser capability check; expose failure
  // immediately rather than leaving an inert, blank canvas.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const canvas = canvasRef.current;
    // StrictMode re-runs effects on the same canvas. Cancel the deferred
    // release before creating a new renderer, or it would lose its context.
    if (releaseTimerRef.current !== null) {
      clearTimeout(releaseTimerRef.current);
      releaseTimerRef.current = null;
    }
    if (!canvas) return;
    if (typeof WebGLRenderingContext === 'undefined') {
      setUnavailable(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setUnavailable(true);
      return;
    }
    setUnavailable(false);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setUnavailable(true);
    };
    const onContextRestored = () => setUnavailable(false);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, variant === 'hangar' ? 1.25 : 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const accentCol = new THREE.Color(accent);
    const scene = new THREE.Scene();
    if (variant === 'forge') {
      scene.fog = new THREE.Fog(0x091114, 15, 34);
    }

    const envTex = createStudioEnvMap(renderer, accentCol);
    if (envTex) {
      scene.environment = envTex.texture;
      scene.environmentIntensity = 0.85;
    }

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    camera.position.set(5.4, 3.6, 8.8);

    // Multi-point hangar studio lighting
    scene.add(new THREE.HemisphereLight(0xbbe4f5, 0x182022, 1.25));

    const key = new THREE.DirectionalLight(0xfffaf0, 2.5);
    key.position.set(6.5, 11, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -6.5;
    key.shadow.camera.right = 6.5;
    key.shadow.camera.top = 8.5;
    key.shadow.camera.bottom = -2;
    key.shadow.bias = -0.0006;
    scene.add(key);

    const rim = new THREE.DirectionalLight(accentCol, 2.8);
    rim.position.set(-7.5, 5.5, -6.5);
    scene.add(rim);

    const kick = new THREE.DirectionalLight(0x8bc8ff, 1.35);
    kick.position.set(-6, 3.5, 6);
    scene.add(kick);

    const underGlow = new THREE.PointLight(accentCol, 9, 14, 2);
    underGlow.position.set(0, 0.45, 1.2);
    scene.add(underGlow);

    // Live weapons test-fire muzzle flash light & star
    const muzzleFlashLight = new THREE.PointLight(0xffb866, 0, 12, 2);
    scene.add(muzzleFlashLight);
    const muzzleStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 1),
      new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0 }),
    );
    muzzleStar.visible = false;
    scene.add(muzzleStar);
    const tmpMuzzlePos = new THREE.Vector3();

    // Sculpted hydraulic maintenance turntable gantry
    const turntable = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(3.45, 3.75, 0.18, 48),
      new THREE.MeshStandardMaterial({ color: 0x141d21, roughness: 0.62, metalness: 0.72 }),
    );
    deck.position.y = -0.09;
    deck.receiveShadow = true;
    turntable.add(deck);

    const innerPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65, 2.65, 0.04, 40),
      new THREE.MeshStandardMaterial({ color: 0x1c282e, roughness: 0.48, metalness: 0.8 }),
    );
    innerPlate.position.y = 0.005;
    innerPlate.receiveShadow = true;
    turntable.add(innerPlate);

    const outerGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(3.22, 3.34, 64),
      new THREE.MeshBasicMaterial({
        color: accentCol,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
      }),
    );
    outerGlowRing.rotation.x = -Math.PI / 2;
    outerGlowRing.position.y = 0.012;
    turntable.add(outerGlowRing);

    const innerGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(1.95, 2.01, 48),
      new THREE.MeshBasicMaterial({
        color: accentCol,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    innerGlowRing.rotation.x = -Math.PI / 2;
    innerGlowRing.position.y = 0.028;
    turntable.add(innerGlowRing);

    // 8 hydraulic perimeter locking clamps + amber hazard tabs around the turntable
    const clampMat = new THREE.MeshStandardMaterial({ color: 0x26343c, roughness: 0.38, metalness: 0.82 });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xe6a22e,
      roughness: 0.45,
      metalness: 0.35,
      emissive: 0x3a2204,
      emissiveIntensity: 0.35,
    });
    const clampGeo = new THREE.BoxGeometry(0.42, 0.16, 0.62);
    const tabGeo = new THREE.BoxGeometry(0.32, 0.03, 0.18);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const clampMesh = new THREE.Mesh(clampGeo, clampMat);
      clampMesh.position.set(Math.sin(a) * 3.55, 0.02, Math.cos(a) * 3.55);
      clampMesh.rotation.y = a;
      clampMesh.castShadow = true;
      turntable.add(clampMesh);

      const tabMesh = new THREE.Mesh(tabGeo, hazardMat);
      tabMesh.position.set(Math.sin(a + Math.PI / 8) * 3.05, 0.018, Math.cos(a + Math.PI / 8) * 3.05);
      tabMesh.rotation.y = a + Math.PI / 8;
      turntable.add(tabMesh);
    }

    // Keep the hangar hero view unobstructed; the Forge retains its gantry.
    const gantryStrips: THREE.MeshBasicMaterial[] = [];
    if (variant === 'forge') {
      // Rear maintenance gantry columns & overhead truss framing the chassis
      const gantry = new THREE.Group();
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x162127, roughness: 0.48, metalness: 0.78 });
      const stripMat = new THREE.MeshBasicMaterial({ color: accentCol, transparent: true, opacity: 0.75 });
      gantryStrips.push(stripMat);
      const pillarGeo = new THREE.BoxGeometry(0.46, 8.2, 0.54);
      const stripGeo = new THREE.PlaneGeometry(0.08, 6.4);
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(pillarGeo, pillarMat);
        col.position.set(side * 4.65, 3.9, -3.85);
        col.rotation.y = -side * 0.24;
        col.castShadow = true;
        gantry.add(col);

        const led = new THREE.Mesh(stripGeo, stripMat);
        led.position.set(side * 4.65 + side * -0.08, 4.0, -3.55);
        led.rotation.y = -side * 0.24;
        gantry.add(led);
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.36, 0.44), pillarMat);
      crossBeam.position.set(0, 7.95, -3.85);
      gantry.add(crossBeam);
      scene.add(gantry);

    }

    // Floating volumetric hangar dust motes & welding sparks
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 13;
      motePos[i * 3 + 1] = Math.random() * 8.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 13;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: accentCol.clone().lerp(new THREE.Color(0xffe6c2), 0.45),
      size: 0.065,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    let gridHelper: THREE.GridHelper | null = null;
    if (variant === 'forge') {
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(14, 48),
        new THREE.MeshStandardMaterial({ color: 0x0b1215, roughness: 0.36, metalness: 0.62 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.18;
      floor.receiveShadow = true;
      scene.add(floor);

      const grid = new THREE.GridHelper(22, 44, accentCol, 0x18282c);
      grid.position.y = -0.17;
      const gridMat = grid.material as THREE.Material;
      gridMat.transparent = true;
      gridMat.opacity = 0.32;
      scene.add(grid);
      gridHelper = grid;
    }

    scene.add(turntable);

    const strips = gantryStrips;

    sceneRef.current = {
      renderer,
      scene,
      camera,
      envTex,
      tint: {
        accent: accentCol,
        rim,
        underGlow,
        rings: [outerGlowRing.material as THREE.MeshBasicMaterial, innerGlowRing.material as THREE.MeshBasicMaterial],
        motes: moteMat,
        strips,
        grid: gridHelper,
        envTex,
        renderer,
      },
    };

    const resize = () => {
      const parent = canvas.parentElement;
      const w = Math.max(1, parent?.clientWidth ?? 360);
      const h = Math.max(1, parent?.clientHeight ?? 280);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (observer && canvas.parentElement) observer.observe(canvas.parentElement);

    let raf = 0;
    const clock = new THREE.Clock();
    let elapsed = 0;
    let lastRender = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) { clock.getDelta(); return; }
      // The small, decorative hangar turntable does not need a full 60+ FPS.
      if (variant === 'hangar' && now - lastRender < 1000 / 30) return;
      lastRender = now;
      const dt = Math.min(clock.getDelta(), 0.1);
      elapsed += dt;
      const s = orbit.current;

      if (!s.dragging) {
        if (s.targetYaw !== null) {
          // Shortest angular path toward requested slot inspection angle
          let diff = ((s.targetYaw - s.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          s.yaw += diff * Math.min(1, dt * 6.5);
          if (Math.abs(diff) < 0.004) s.targetYaw = null;
        } else if (autoSpinRef.current) {
          s.yaw += dt * 0.32;
        }
      }

      const damp = Math.min(1, dt * 8);
      s.pitch += (s.targetPitch - s.pitch) * damp;
      s.zoom += (s.targetZoom - s.zoom) * damp;
      s.lookY += (s.targetLookY - s.lookY) * damp;

      const mech = mechRef.current;
      if (mech) {
        // Subtle scale settle when swapping components in the Forge
        if (s.assemblyPop > 0.001) {
          s.assemblyPop *= Math.exp(-dt * 14);
          const settle = 1 - s.assemblyPop * 0.04;
          mech.scale.setScalar(settle);
        } else {
          mech.scale.setScalar(1);
        }

        const rig = getMechRig(mech);
        if (rig) {
          const demo = demoRef.current;
          const targetMove = stridingRef.current ? 0.92 : 0;
          demo.moveBlend += (targetMove - demo.moveBlend) * Math.min(1, dt * 7.5);
          if (demo.moveBlend > 0.01) {
            demo.walkPhase += dt * (4.2 + demo.moveBlend * 4.4);
          }

          // Live test-fire sequence: 3 primary bursts -> secondary blast -> shoulder salvo
          if (demo.fireSeq > 0) {
            const prev = demo.fireSeq;
            demo.fireSeq = Math.max(0, demo.fireSeq - dt);
            const t = 1.45 - demo.fireSeq;
            const burstIdx = t < 0.54 ? Math.floor(t / 0.16) : -1;
            if (burstIdx >= 0 && burstIdx !== demo.lastBurstIdx) {
              demo.lastBurstIdx = burstIdx;
              demo.priRecoil = 1;
              rig.root.updateMatrixWorld(true);
              rig.primaryArm.muzzle.getWorldPosition(tmpMuzzlePos);
              muzzleFlashLight.color.setHex(0xffc978);
              muzzleFlashLight.position.copy(tmpMuzzlePos);
              muzzleFlashLight.intensity = 22;
              muzzleStar.position.copy(tmpMuzzlePos);
              muzzleStar.scale.setScalar(1.1);
              muzzleStar.visible = true;
              (muzzleStar.material as THREE.MeshBasicMaterial).opacity = 0.95;
            }
            if (prev > 0.78 && demo.fireSeq <= 0.78) {
              demo.secRecoil = 1.15;
              rig.root.updateMatrixWorld(true);
              rig.secondaryArm.muzzle.getWorldPosition(tmpMuzzlePos);
              muzzleFlashLight.color.setHex(0x7be8ff);
              muzzleFlashLight.position.copy(tmpMuzzlePos);
              muzzleFlashLight.intensity = 28;
              muzzleStar.position.copy(tmpMuzzlePos);
              muzzleStar.scale.setScalar(1.45);
              muzzleStar.visible = true;
              (muzzleStar.material as THREE.MeshBasicMaterial).opacity = 1;
            }
            if (prev > 0.38 && demo.fireSeq <= 0.38) {
              demo.qRecoil = 1;
              demo.eRecoil = 1;
            }
          }
          demo.priRecoil = Math.max(0, demo.priRecoil * Math.exp(-dt * 12) - dt * 0.2);
          demo.secRecoil = Math.max(0, demo.secRecoil * Math.exp(-dt * 8.5) - dt * 0.15);
          demo.qRecoil = Math.max(0, demo.qRecoil * Math.exp(-dt * 7.5) - dt * 0.15);
          demo.eRecoil = Math.max(0, demo.eRecoil * Math.exp(-dt * 7.5) - dt * 0.15);

          muzzleFlashLight.intensity *= Math.exp(-dt * 18);
          const starMat = muzzleStar.material as THREE.MeshBasicMaterial;
          starMat.opacity *= Math.exp(-dt * 20);
          if (starMat.opacity < 0.03) muzzleStar.visible = false;

          animateMechRig(rig, {
            time: elapsed,
            moveAmount: demo.moveBlend,
            walkPhase: demo.walkPhase,
            aimYawRel: Math.sin(elapsed * 0.85) * 0.12,
            aimPitch: Math.sin(elapsed * 1.1) * 0.04,
            primaryRecoil: demo.priRecoil,
            secondaryRecoil: demo.secRecoil,
            shoulderRecoilQ: demo.qRecoil,
            shoulderRecoilE: demo.eRecoil,
            dt,
            boost: 0.15 + demo.moveBlend * 0.7,
          });
        }
      }

      const baseDist = variant === 'hangar' ? 12.8 : 12.6;
      // Narrow showcase canvases need extra distance to keep the long guns in frame.
      const fit = variant === 'hangar' ? Math.max(1, 1.6 / camera.aspect) : 1;
      const dist = baseDist * s.zoom * fit;
      const camY = Math.max(0.55, s.lookY + Math.sin(s.pitch) * dist * 0.72 + 0.45);
      const horiz = Math.cos(s.pitch) * dist;
      camera.position.set(Math.sin(s.yaw) * horiz, camY, Math.cos(s.yaw) * horiz);
      camera.lookAt(0, s.lookY, 0);

      // Gentle upward convection drift of hangar motes
      const mArr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let my = mArr.getY(i) + dt * (0.22 + (i % 5) * 0.06);
        if (my > 8.5) my -= 8.5;
        mArr.setY(i, my);
      }
      mArr.needsUpdate = true;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      if (mechRef.current) {
        scene.remove(mechRef.current);
        disposeMech(mechRef.current);
        mechRef.current = null;
      }
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        const renderable = object as THREE.Mesh;
        if (renderable.geometry && !renderable.geometry.userData?.shared) geometries.add(renderable.geometry);
        const material = renderable.material;
        if (material) for (const item of Array.isArray(material) ? material : [material]) materials.add(item);
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      envTex?.dispose();
      // `dispose()` frees the render lists but not the WebGL context itself:
      // browsers cap live contexts (~16), and this preview screen is mounted
      // every time the bay is opened, so the old context has to be released
      // explicitly or it eventually evicts the game's own context.
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.dispose();
      // Delay only context loss, not resource disposal: a StrictMode effect
      // replay can then reuse this canvas, while real unmounts still release it.
      releaseTimerRef.current = setTimeout(() => {
        renderer.forceContextLoss();
        releaseTimerRef.current = null;
      }, 0);
      sceneRef.current = null;
    };
    // The accent is deliberately *not* a dependency: it is re-tinted in
    // place by the livery effect below. Rebuilding the studio here would
    // force-context-loss the canvas that React reuses for the next renderer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // ---------------------------------------------------------------- livery
  /**
   * Re-tint the live studio when the active chassis swaps.
   *
   * Everything that reads the accent lives here instead of in the scene
   * effect's dependency list: rebuilding the studio would force-context-loss
   * the canvas, and a lost canvas cannot be revived for the new renderer.
   */
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    const col = new THREE.Color(accent);
    const tint = ctx.tint;
    tint.accent.copy(col);
    tint.rim.color.copy(col);
    tint.underGlow.color.copy(col);
    tint.motes.color.copy(col.clone().lerp(new THREE.Color(0xffe6c2), 0.45));
    for (const ring of tint.rings) ring.color.copy(col);
    for (const strip of tint.strips) strip.color.copy(col);
    if (tint.grid) {
      const gridColours = tint.grid.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (gridColours) {
        // GridHelper bakes its two colours into a vertex attribute
        const mixed = col.clone().lerp(new THREE.Color(0x18282c), 0.5);
        for (let i = 0; i < gridColours.count; i++) {
          const isAccentLine = i % 2 === 0;
          const c = isAccentLine ? col : mixed;
          gridColours.setXYZ(i, c.r, c.g, c.b);
        }
        gridColours.needsUpdate = true;
      }
    }
  }, [accent]);

  // ---------------------------------------------------------------- model
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    if (mechRef.current) {
      ctx.scene.remove(mechRef.current);
      disposeMech(mechRef.current);
      mechRef.current = null;
    }
    const mech = buildMech(equipped, paint);
    mech.position.set(0, 0, 0);
    ctx.scene.add(mech);
    mechRef.current = mech;
    const isVehicleChassis = equipped.frame === 'f_type61' || equipped.frame === 'f_stryker';
    if (!focusSlot || variant === 'hangar') {
      orbit.current.targetLookY = isVehicleChassis ? 1.95 : 3.08;
      orbit.current.targetZoom = isVehicleChassis ? 1.04 : (variant === 'hangar' ? 0.94 : 0.96);
    }
    orbit.current.assemblyPop = 1;
  }, [equipped, paint, focusSlot, variant]);

  // --------------------------------------------------------------- input
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = orbit.current;
    const down = (e: PointerEvent) => {
      s.dragging = true;
      s.targetYaw = null;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      if (typeof canvas.setPointerCapture === 'function') {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore synthetic events */
        }
      }
    };
    const move = (e: PointerEvent) => {
      if (!s.dragging) return;
      s.yaw -= (e.clientX - s.lastX) * 0.011;
      s.targetPitch = Math.max(-0.22, Math.min(0.62, s.targetPitch + (e.clientY - s.lastY) * 0.006));
      s.pitch = s.targetPitch;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
    };
    const up = (e: PointerEvent) => {
      s.dragging = false;
      if (typeof canvas.hasPointerCapture === 'function' && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      s.targetZoom = Math.max(0.55, Math.min(1.45, s.targetZoom + e.deltaY * 0.0009));
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
    };
  }, []);

  const jumpAngle = (yaw: number, pitch = 0.11, zoom = 0.96, lookY = 3.08) => {
    const s = orbit.current;
    s.targetYaw = yaw;
    s.targetPitch = pitch;
    s.targetZoom = zoom;
    s.targetLookY = lookY;
    setAutoSpin(false);
  };

  return (
    <div className={`forge-view forge-view--${variant}`}>
      <canvas
        ref={canvasRef}
        className="forge-view-canvas"
        aria-label={`${label} on the factory floor`}
        role="img"
        style={unavailable ? { visibility: 'hidden' } : undefined}
      />
      {unavailable && (
        <div className="forge-view-unavailable" role="status">
          <strong>3D BAY UNAVAILABLE</strong>
          <span>{variant === 'hangar' ? 'Use CAM to switch to concept art.' : '3D preview could not start. Your build is still available.'}</span>
        </div>
      )}
      {!unavailable && <div className="forge-view-controls" aria-label="Camera angles">
        <button type="button" onClick={() => jumpAngle(0.52, 0.11, 0.96, 3.08)} title="3/4 Front view">
          FRONT
        </button>
        <button type="button" onClick={() => jumpAngle(1.45, 0.08, 0.94, 3.15)} title="Primary weapon profile">
          LEFT
        </button>
        <button type="button" onClick={() => jumpAngle(-1.45, 0.08, 0.94, 3.15)} title="Secondary weapon profile">
          RIGHT
        </button>
        <button type="button" onClick={() => jumpAngle(Math.PI - 0.35, 0.14, 0.96, 3.25)} title="Rear reactor & thrusters">
          REAR
        </button>
        <button
          type="button"
          className={striding ? 'is-active' : undefined}
          onClick={() => setStriding((v) => !v)}
          title="Toggle live bipedal stride gait & thruster boost"
        >
          STRIDE
        </button>
        <button
          type="button"
          className="is-fire-btn"
          onClick={() => {
            demoRef.current.fireSeq = 1.45;
            demoRef.current.lastBurstIdx = -1;
          }}
          title="Test-fire primary, secondary & shoulder hardpoints"
        >
          TEST FIRE
        </button>
        <button
          type="button"
          className={autoSpin ? 'is-active' : undefined}
          onClick={() => {
            orbit.current.targetYaw = null;
            setAutoSpin((v) => !v);
          }}
          title="Toggle turntable auto-rotation"
        >
          SPIN
        </button>
      </div>}
      {variant === 'forge' && !unavailable && (
        <div className="forge-view-caption">
          <span>{label}</span>
          <em>DRAG TO ORBIT · SCROLL TO ZOOM</em>
        </div>
      )}
    </div>
  );
}
