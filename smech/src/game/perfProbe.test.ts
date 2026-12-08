/**
 * Headless frame-budget probe.
 *
 * The game loop is split in two halves: simulation (`update`, pure CPU) and
 * submission (`composer.render` -> GPU). This probe boots the *real* Game on a
 * stub WebGL context and times the CPU half of a mid-fight frame: 10 hostiles,
 * live return fire, burning wrecks, craters, particles and the HUD snapshot.
 * It also reports what the sector costs to submit: live draws, shadow casters
 * and the mesh count the renderer would walk.
 *
 * Run it with
 *
 *   PERF_PROBE=1 npx vitest run src/game/perfProbe.test.ts
 *
 * Without the flag it is skipped so the quality gate stays fast.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Game } from './engine';
import { heightAt as terrainAt } from './layout';
import { DEFAULT_SETTINGS } from './settings';
import type { EnemyKind } from './types';

const enabled = process.env.PERF_PROBE === '1';

/** The only GL constants whose numeric value THREE actually inspects. */
const GL_CONSTANTS: Record<string, number> = {
  VERSION: 0x1f02,
  SHADING_LANGUAGE_VERSION: 0x8b8c,
  VENDOR: 0x1f00,
  RENDERER: 0x1f01,
  MAX_TEXTURE_SIZE: 0x0d33,
  MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
};

function hashConstant(key: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = (h ^ key.charCodeAt(i)) * 0x01000193;
  return h & 0x7fffffff;
}

/** jsdom has no 2d context; the sector painter only needs an API to talk to. */
function stub2d(canvas: HTMLCanvasElement) {
  const result = () => ({ addColorStop() {}, width: 10 });
  return new Proxy({ canvas } as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : () => result()),
    set: (t, k, v) => { t[k as string] = v; return true; },
  });
}

/** A JSDOM canvas with just enough of the WebGL2 API for THREE's pipelines. */
function stubCanvas(width = 1280, height = 720) {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: width });
  Object.defineProperty(canvas, 'clientHeight', { value: height });
  Object.defineProperty(canvas, 'width', { value: width, writable: true });
  Object.defineProperty(canvas, 'height', { value: height, writable: true });

  const gl = new Proxy(
    {
      canvas,
      drawingBufferWidth: width,
      drawingBufferHeight: height,
      getExtension: () => null,
      getParameter: (p: number) => {
        if (p === 0x1f02) return 'WebGL 2.0 (perf probe)';
        if (p === 0x1f01) return 'perf-probe';
        if (p === 0x1f00) return 'Perf Probe';
        if (p === 0x8b8c) return 'WebGL GLSL ES 3.00';
        if (p === 0x8b8d) return 'WebKit';
        if (p === 0x0d33) return 4096;        // MAX_TEXTURE_SIZE
        if (p === 0x851c) return 4096;        // MAX_CUBE_MAP_TEXTURE_SIZE
        if (p === 0x8869) return 16;          // MAX_VERTEX_ATTRIBS
        if (p === 0x8872) return 16;          // MAX_TEXTURE_IMAGE_UNITS
        if (p === 0x8b4c) return 16;          // MAX_VERTEX_TEXTURE_IMAGE_UNITS
        if (p === 0x8b4d) return 32;          // MAX_COMBINED_TEXTURE_IMAGE_UNITS
        if (p === 0x8dfb) return 1024;        // MAX_VERTEX_UNIFORM_VECTORS
        if (p === 0x8dfc) return 31;          // MAX_VARYING_VECTORS
        if (p === 0x8dfd) return 1024;        // MAX_FRAGMENT_UNIFORM_VECTORS
        if (p === 0x8d57) return 4;           // MAX_SAMPLES
        if (p === 0x88ff) return 256;         // MAX_ARRAY_TEXTURE_LAYERS
        if (p === 0x8073) return 256;         // MAX_3D_TEXTURE_SIZE
        if (p === 0x8824) return 8;           // MAX_DRAW_BUFFERS
        if (p === 0x8cdf) return 8;           // MAX_COLOR_ATTACHMENTS
        if (p === 0x84e8) return 4096;        // MAX_RENDERBUFFER_SIZE
        return 1;
      },
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
      getProgramParameter: () => true,
      getShaderParameter: () => true,
      getProgramInfoLog: () => '',
      getShaderInfoLog: () => '',
      getAttribLocation: () => -1,
      getUniformLocation: () => null,
      getActiveUniform: () => ({ name: 'u', type: 0x1406, size: 1 }),
      getActiveAttrib: () => ({ name: 'a', type: 0x1406, size: 1 }),
      createTexture: () => ({}),
      createProgram: () => ({}),
      createShader: () => ({}),
      createBuffer: () => ({}),
      createFramebuffer: () => ({}),
      createRenderbuffer: () => ({}),
      createVertexArray: () => ({}),
      createSampler: () => ({}),
      createQuery: () => ({}),
      checkFramebufferStatus: () => 0x8cd5,
      isContextLost: () => false,
      getContextAttributes: () => ({ alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }),
      getSupportedExtensions: () => [],
    },
    {
      get(target, key) {
        if (key in target) return (target as Record<PropertyKey, unknown>)[key];
        // GL constants are plain numbers; drawing calls become no-ops. Nothing
        // here measures the GPU, only the simulation half of the frame.
        if (typeof key === 'string' && /^[A-Z][A-Z0-9_]*$/.test(key)) {
          return GL_CONSTANTS[key] ?? (hashConstant(key) | 0);
        }
        return () => undefined;
      },
    },
  );

  return { canvas, gl };
}

function stubAudio() {
  const noop = () => undefined;
  return new Proxy({
    isMusicOn: () => false,
    setVolume: noop,
    setMusicVolume: noop,
    setMusicIntensity: noop,
    resume: noop,
  }, {
    get: (t: Record<PropertyKey, unknown>, k: PropertyKey) =>
      (typeof k === 'string' && k in t ? t[k] : noop),
  });
}

describe.skipIf(!enabled)('frame budget probe', () => {
  it('times the CPU half of a mid-fight frame', () => {
    const { canvas, gl: glStub } = stubCanvas();
    // the terrain painter draws into 2d canvases; jsdom has no such context
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
      if (kind === '2d') return stub2d(this) as never;
      return glStub as never;
    } as never;
    // @ts-expect-error partial WebGL context
    globalThis.WebGL2RenderingContext ??= class {};

    let hudBuilds = 0;
    const game = new Game({
      canvas,
      vehicle: 'warden',
      seed: 'IRON-9',
      audio: stubAudio() as never,
      settings: { ...DEFAULT_SETTINGS, quality: 'low', weather: false },
      onHud: () => {
        hudBuilds++;
      },
      onGameOver: () => undefined,
      onPause: () => undefined,
    });
    game.start();

    const g = game as unknown as {
      pos: THREE.Vector3;
      time: number;
      update: (dt: number) => void;
      enemies: unknown[];
      buildHud: () => unknown;
      fire: { emit: (p: Record<string, number | number[]>) => void };
      smoke: { emit: (p: Record<string, number | number[]>) => void };
    };

    // stage a fight: ten hostiles closing in from the flanks
    const kinds: EnemyKind[] = ['tank', 'tank', 'mech', 'mech', 'jackal', 'bastion', 'sniper', 'mender', 'skimmer', 'heavy'];
    for (let i = 0; i < kinds.length; i++) {
      const a = (i / kinds.length) * Math.PI * 2;
      game.spawnTacticalEnemy(kinds[i], Math.sin(a) * 70, Math.cos(a) * 70);
    }
    // a pile of debris so particles and wreck bookkeeping are live
    for (let i = 0; i < 30; i++) {
      g.fire.emit({ x: 0, y: 3, z: 0, vx: 1, vy: 2, vz: 1, life: 30, size0: 1, size1: 2, c0: [1, 1, 1], c1: [1, 1, 1], grav: 0, drag: 0, alpha: 1 });
      g.smoke.emit({ x: 0, y: 3, z: 0, vx: 1, vy: 2, vz: 1, life: 30, size0: 1, size1: 2, c0: [1, 1, 1], c1: [1, 1, 1], grav: 0, drag: 0, alpha: 1 });
    }

    const frame = (dt: number) => {
      const t0 = performance.now();
      g.update(dt);
      return performance.now() - t0;
    };
    // warm up the JIT
    for (let i = 0; i < 60; i++) frame(1 / 60);

    const solo = (name: string, fn: () => void) => {
      for (let i = 0; i < 10; i++) fn();
      const t0 = performance.now();
      for (let i = 0; i < 200; i++) fn();
      return `${name} ${((performance.now() - t0) / 200).toFixed(3)}ms`;
    };
    const soloRow = [
      solo('terrain×40', () => { for (let i = 0; i < 40; i++) terrainAt(Math.random() * 300, Math.random() * 300); }),
      solo('pitchAssist', () => (game as unknown as { updatePitchAssist: (dt: number) => void }).updatePitchAssist(1 / 60)),
      solo('los', () => (game as unknown as { hasLOS: (a: THREE.Vector3, b: THREE.Vector3, x: number, y: number) => boolean }).hasLOS(g.pos, (g.enemies[0] as { pos: THREE.Vector3 }).pos, 0, 2)),
    ].join(' · ');

    const samples: number[] = [];
    for (let i = 0; i < 240; i++) {
      g.time += 1 / 60;
      samples.push(frame(1 / 60));
    }
    samples.sort((a, b) => a - b);
    const pick = (q: number) => samples[Math.min(samples.length - 1, Math.floor(q * samples.length))];
    const mean = samples.reduce((s, v) => s + v, 0) / samples.length;

    // the HUD is throttled to 15 Hz in the real loop
    let hudMs = 0;
    for (let i = 0; i < 30; i++) {
      const t0 = performance.now();
      g.buildHud();
      hudMs += performance.now() - t0;
    }

    let meshes = 0, instanced = 0, casters = 0, hidden = 0, welded = 0, drawn = 0;
    (game as unknown as { scene: THREE.Scene }).scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      if ((m as THREE.InstancedMesh).isInstancedMesh) instanced++;
      if (!m.visible) { hidden++; return; }
      drawn++;
      if (m.castShadow) casters++;
      if (m.name === 'welded-static') welded++;
    });

    // eslint-disable-next-line no-console
    console.log([
      `update   mean ${mean.toFixed(2)} ms  p50 ${pick(0.5).toFixed(2)}  p90 ${pick(0.9).toFixed(2)}  p99 ${pick(0.99).toFixed(2)}  max ${samples[samples.length - 1].toFixed(2)}`,
      `hud      mean ${(hudMs / 30).toFixed(2)} ms per build (${hudBuilds} builds during frames)`,
      `scene    ${meshes} meshes, ${drawn} drawn (${instanced} instanced, ${welded} welded) · ${casters} shadow casters · ${hidden} welded away`,
      `enemies  ${g.enemies.length}`,
      `solo     ${soloRow}`,
    ].join('\n'));

    expect(samples.length).toBe(240);
    game.dispose();
  }, 120000);
});
