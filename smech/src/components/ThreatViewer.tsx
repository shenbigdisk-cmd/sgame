import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createEnemyMesh, type MechMesh } from '../game/enemyMeshes';
import { disposeMech } from '../game/mechModels';
import type { EnemyKind } from '../game/types';

interface Props {
  kind: EnemyKind;
  name: string;
  role: string;
}

const THREAT_FRAMING: Record<EnemyKind, { dist: number; lookY: number; hoverY?: number }> = {
  mech: { dist: 12.2, lookY: 2.85 },
  heavy: { dist: 19.5, lookY: 4.8 },
  jackal: { dist: 11.8, lookY: 2.65 },
  mender: { dist: 12.6, lookY: 3.0 },
  tank: { dist: 13.8, lookY: 1.45 },
  bastion: { dist: 14.4, lookY: 1.5 },
  sniper: { dist: 15.6, lookY: 1.85 },
  sapper: { dist: 9.8, lookY: 0.95 },
  skimmer: { dist: 11.4, lookY: 1.85, hoverY: 1.65 },
  zaku: { dist: 12.6, lookY: 2.95 },
  dom: { dist: 14.2, lookY: 3.35 },
  mammoth: { dist: 16.0, lookY: 1.75 },
  apc: { dist: 13.8, lookY: 1.6 },
  mlrs: { dist: 14.4, lookY: 1.75 },
};

export default function ThreatViewer({ kind, name, role }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [bossMode, setBossMode] = useState(false);
  const [patrol, setPatrol] = useState(true);
  const [autoSpin, setAutoSpin] = useState(true);

  const patrolRef = useRef(patrol);
  const spinRef = useRef(autoSpin);
  const kindRef = useRef(kind);
  useEffect(() => {
    patrolRef.current = patrol;
  }, [patrol]);
  useEffect(() => {
    spinRef.current = autoSpin;
  }, [autoSpin]);
  useEffect(() => {
    kindRef.current = kind;
  }, [kind]);

  const modelRef = useRef<{
    group: THREE.Group;
    turret: THREE.Group | null;
    torso: THREE.Group | null;
    baseTorsoY: number;
    legs: THREE.Object3D[];
    hoverBaseY: number;
  } | null>(null);

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    ringMat: THREE.MeshBasicMaterial;
    rimLight: THREE.DirectionalLight;
  } | null>(null);

  const orbit = useRef({
    yaw: 0.58,
    pitch: 0.16,
    zoom: 1.0,
    targetZoom: 1.0,
    lookY: 2.8,
    targetLookY: 2.8,
    dist: 12.5,
    targetDist: 12.5,
    dragging: false,
    lastX: 0,
    lastY: 0,
    walkPhase: 0,
  });

  // Renderer creation probes an external browser capability; show an explicit
  // fallback if that probe or the graphics context fails.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const canvas = canvasRef.current;
    // React StrictMode replays effects on the same canvas; don't lose the
    // context between cleanup and its immediate replacement renderer.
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 140);

    // Studio PMREM environment map for crisp metallic reflections on hostile armor
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0f1216);
      const stripGeo = new THREE.PlaneGeometry(14, 3.2);
      const keyStrip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: 0xedf6ff, side: THREE.DoubleSide }));
      keyStrip.position.set(5, 11, 6);
      keyStrip.lookAt(0, 2.5, 0);
      envScene.add(keyStrip);
      const rimStrip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: 0xff6e54, side: THREE.DoubleSide }));
      rimStrip.position.set(-7, 7, -6);
      rimStrip.lookAt(0, 2.5, 0);
      envScene.add(rimStrip);
      envTarget = pmrem.fromScene(envScene, 0.035);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.85;
      stripGeo.dispose();
      (keyStrip.material as THREE.Material).dispose();
      (rimStrip.material as THREE.Material).dispose();
      pmrem.dispose();
    } catch {
      // Fallback if PMREM unavailable
    }

    scene.add(new THREE.HemisphereLight(0xc4dff0, 0x1a1618, 1.25));

    const key = new THREE.DirectionalLight(0xfff5eb, 2.5);
    key.position.set(7, 12, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0006;
    scene.add(key);

    const rimLight = new THREE.DirectionalLight(0xff5242, 2.6);
    rimLight.position.set(-8, 6, -7);
    scene.add(rimLight);

    const fill = new THREE.DirectionalLight(0x7ac6ff, 1.2);
    fill.position.set(-6, 3.5, 6);
    scene.add(fill);

    // Tactical threat holotable dais
    const dais = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.95, 0.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x15191d, roughness: 0.65, metalness: 0.72 }),
    );
    deck.position.y = -0.1;
    deck.receiveShadow = true;
    dais.add(deck);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5a42,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(4.32, 4.46, 64), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.012;
    dais.add(outerRing);

    const grid = new THREE.GridHelper(18, 36, 0x482224, 0x1c2226);
    grid.position.y = -0.19;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    scene.add(grid);
    scene.add(dais);

    sceneRef.current = { renderer, scene, camera, ringMat, rimLight };

    const resize = () => {
      const parent = canvas.parentElement;
      const w = Math.max(1, parent?.clientWidth ?? 420);
      const h = Math.max(1, parent?.clientHeight ?? 290);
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

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.1);
      elapsed += dt;
      const s = orbit.current;

      if (!s.dragging && spinRef.current) {
        s.yaw += dt * 0.34;
      }

      const damp = Math.min(1, dt * 8);
      s.zoom += (s.targetZoom - s.zoom) * damp;
      s.dist += (s.targetDist - s.dist) * damp;
      s.lookY += (s.targetLookY - s.lookY) * damp;

      const m = modelRef.current;
      if (m) {
        const activePatrol = patrolRef.current;
        if (activePatrol) {
          s.walkPhase += dt * 4.8;
        }
        const scanYaw = Math.sin(elapsed * 0.95) * 0.28;
        if (m.turret) {
          m.turret.rotation.y = scanYaw;
        }
        if (m.torso) {
          m.torso.rotation.y = scanYaw;
          m.torso.position.y =
            m.baseTorsoY + (activePatrol ? Math.abs(Math.sin(s.walkPhase)) * 0.12 : 0);
        }
        if (m.hoverBaseY > 0) {
          m.group.position.y = m.hoverBaseY + Math.sin(elapsed * 2.4) * 0.18;
          m.group.rotation.z = Math.sin(elapsed * 1.7) * 0.05;
        }
        if (m.legs.length > 0) {
          const isHoverSuit = kindRef.current === 'dom';
          const amp = activePatrol ? (isHoverSuit ? 0.09 : 0.42) : 0.025;
          m.legs.forEach((leg, li) => {
            if (typeof leg.userData.restHipX !== 'number') {
              leg.userData.restHipX = leg.rotation.x || -0.06;
            }
            const restHipX = leg.userData.restHipX as number;
            const ph = s.walkPhase + (li ? Math.PI : 0);
            const sVal = Math.sin(ph);
            const lift = Math.max(0, Math.cos(ph)) * (activePatrol && !isHoverSuit ? 1 : 0);
            leg.rotation.x = restHipX - sVal * amp;
            const knee = leg.userData.knee as THREE.Object3D | undefined;
            const ankle = leg.userData.ankle as THREE.Object3D | undefined;
            if (knee) {
              if (typeof knee.userData.restKneeX !== 'number') {
                knee.userData.restKneeX = knee.rotation.x || 0.12;
              }
              knee.rotation.x = (knee.userData.restKneeX as number) + lift * 0.48;
            }
            if (ankle) ankle.rotation.x = -(leg.rotation.x + (knee?.rotation.x ?? 0)) + lift * 0.14;
          });
        }
      }

      const d = s.dist * s.zoom;
      const camY = Math.max(0.65, s.lookY + Math.sin(s.pitch) * d * 0.72 + 0.5);
      const horiz = Math.cos(s.pitch) * d;
      camera.position.set(Math.sin(s.yaw) * horiz, camY, Math.cos(s.yaw) * horiz);
      camera.lookAt(0, s.lookY, 0);

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      if (modelRef.current) {
        scene.remove(modelRef.current.group);
        disposeMech(modelRef.current.group);
        modelRef.current = null;
      }
      deck.geometry.dispose();
      (deck.material as THREE.Material).dispose();
      outerRing.geometry.dispose();
      ringMat.dispose();
      grid.geometry.dispose();
      const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
      gridMaterials.forEach((material) => material.dispose());
      envTarget?.dispose();
      // `dispose()` frees the render lists but not the WebGL context itself:
      // browsers cap live contexts (~16), and this preview screen is mounted
      // every time the bay is opened, so the old context has to be released
      // explicitly or it eventually evicts the game's own context.
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.dispose();
      releaseTimerRef.current = setTimeout(() => {
        renderer.forceContextLoss();
        releaseTimerRef.current = null;
      }, 0);
      sceneRef.current = null;
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const ctx = sceneRef.current;
    const framing = THREAT_FRAMING[kind] ?? THREAT_FRAMING.mech;
    const bossScale = bossMode ? 1.32 : 1.0;
    orbit.current.targetDist = framing.dist * bossScale;
    orbit.current.targetLookY = framing.lookY * bossScale + (framing.hoverY ?? 0) * 0.65;
    orbit.current.targetZoom = 1.0;

    if (!ctx) return;
    if (modelRef.current) {
      ctx.scene.remove(modelRef.current.group);
      disposeMech(modelRef.current.group);
      modelRef.current = null;
    }

    const built = createEnemyMesh(kind, { boss: bossMode });
    const hoverBaseY = framing.hoverY ?? 0;
    built.group.position.set(0, hoverBaseY, 0);
    ctx.scene.add(built.group);

    ctx.ringMat.color.setHex(bossMode ? 0xff2968 : 0xff6b3d);
    ctx.rimLight.color.setHex(bossMode ? 0xff2968 : 0xff6b3d);

    const turret = 'turret' in built ? built.turret : null;
    const torso = 'torso' in built ? built.torso : null;
    const legs = 'legs' in built ? (built as MechMesh).legs : [];

    modelRef.current = {
      group: built.group,
      turret,
      torso,
      baseTorsoY: torso ? torso.position.y : 0,
      legs,
      hoverBaseY,
    };
  }, [kind, bossMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const s = orbit.current;
    const down = (e: PointerEvent) => {
      s.dragging = true;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      if (typeof canvas.setPointerCapture === 'function') {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
    };
    const move = (e: PointerEvent) => {
      if (!s.dragging) return;
      s.yaw -= (e.clientX - s.lastX) * 0.011;
      s.pitch = Math.max(-0.18, Math.min(0.62, s.pitch + (e.clientY - s.lastY) * 0.006));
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
      s.targetZoom = Math.max(0.58, Math.min(1.45, s.targetZoom + e.deltaY * 0.0009));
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

  return (
    <div className={`op-threat-stage${bossMode ? ' is-boss' : ''}`}>
      <canvas
        ref={canvasRef}
        className="op-threat-canvas"
        aria-label={`3D reconnaissance feed of ${name}`}
        role="img"
        style={unavailable ? { visibility: 'hidden' } : undefined}
      />
      {unavailable && (
        <div className="op-threat-unavailable" role="status">
          <strong>3D RECON FEED UNAVAILABLE</strong>
          <span>Enemy dossiers remain available below.</span>
        </div>
      )}
      <div className="op-threat-hud-tl">
        <span className="op-threat-tag">
          <i /> RECON HOLOTABLE // {bossMode ? 'WARLORD DREADNOUGHT' : 'STANDARD HOSTILE'}
        </span>
        <h4>{bossMode ? `WARLORD ${name.toUpperCase()}` : name}</h4>
        <small>{role}</small>
      </div>
      {!unavailable && <div className="op-threat-controls" aria-label="Threat holotable controls">
        <button
          type="button"
          className={bossMode ? 'is-boss-active' : undefined}
          onClick={() => setBossMode((v) => !v)}
          title="Preview Warlord Boss armor & dorsal regalia"
        >
          WARLORD
        </button>
        <button
          type="button"
          className={patrol ? 'is-active' : undefined}
          onClick={() => setPatrol((v) => !v)}
          title="Toggle live patrol animation & turret scan"
        >
          PATROL
        </button>
        <button
          type="button"
          className={autoSpin ? 'is-active' : undefined}
          onClick={() => setAutoSpin((v) => !v)}
          title="Toggle 360° holotable rotation"
        >
          SPIN
        </button>
      </div>}
      {!unavailable && <div className="op-threat-caption">
        <span>SELECT ANY THREAT DOSSIER CARD BELOW TO INSPECT CHASSIS</span>
        <em>DRAG TO ORBIT · SCROLL TO ZOOM</em>
      </div>}
    </div>
  );
}
