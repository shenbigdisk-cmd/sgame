/**
 * The hangar's live 3D bay, driven through a chassis swap.
 *
 * The studio used to rebuild whenever the livery accent changed, and its
 * cleanup called `renderer.forceContextLoss()`. React reuses the same
 * `<canvas>` element across that rebuild, and a canvas whose context was
 * force-lost never comes back — so picking a different chassis left the bay
 * blank white while the FRONT/LEFT/TEST FIRE buttons kept working.
 *
 * jsdom has no GPU, so the GL context is a stub; what matters here is the
 * component's lifecycle, not any pixels.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import FactoryView from './FactoryView';
import { STARTER_EQUIPPED } from '../game/forge';
import { stub2d } from '../test/webglStub';

/** Canvases whose context has been force-lost (and so can never revive). */
const lostContexts = new WeakSet<HTMLCanvasElement>();

function installStubGL() {
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
    if (kind === '2d') return stub2d(this) as never;
    if (lostContexts.has(this)) return null;
    const self = this as HTMLCanvasElement & { __gl?: unknown };
    if (!self.__gl) {
      self.__gl = new Proxy(
        {
          canvas: self,
          drawingBufferWidth: 640,
          drawingBufferHeight: 360,
          // THREE releases a context via the WEBGL_lose_context extension
          getExtension: (name: string) =>
            name === 'WEBGL_lose_context'
              ? {
                  loseContext: () => {
                    lostContexts.add(self);
                    delete self.__gl;
                  },
                  restoreContext: () => undefined,
                }
              : null,
          getParameter: (p: number) => {
            // THREE string-matches the version; a number here bails the studio
            if (p === 0x1f02) return 'WebGL 2.0 (hangar test)';
            if (p === 0x8b8c) return 'WebGL GLSL ES 3.00 (hangar test)';
            if (p === 0x1f00 || p === 0x1f01) return 'hangar-test';
            if (p === 0x0d33 || p === 0x851c) return 4096;
            if (p === 0x8869) return 16;
            if (p === 0x8b4c || p === 0x8872) return 16;
            if (p === 0x8dfb || p === 0x8dfd) return 1024;
            if (p === 0x8dfc) return 31;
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
          checkFramebufferStatus: () => 0x8cd5,
          isContextLost: () => lostContexts.has(self),
          getContextAttributes: () => ({}),
          getSupportedExtensions: () => [],
        },
        {
          get(target, key) {
            if (key in target) return (target as Record<PropertyKey, unknown>)[key];
            // THREE asks for gl.VERSION / gl.SHADING_LANGUAGE_VERSION and
            // string-matches the answers, so the two lookups that matter have
            // to resolve to the same enum the stub's getParameter knows
            if (key === 'VERSION') return 0x1f02;
            if (key === 'SHADING_LANGUAGE_VERSION') return 0x8b8c;
            if (typeof key === 'string' && /^[A-Z][A-Z0-9_]*$/.test(key)) return 0x1000;
            return () => undefined;
          },
        },
      );
    }
    return self.__gl as never;
  } as never;

  // The component gates its studio on this global: jsdom ships no WebGL, so
  // without it the scene effect bails out and the bay is never built.
  const g = globalThis as unknown as { WebGLRenderingContext?: unknown; WebGL2RenderingContext?: unknown };
  g.WebGLRenderingContext ??= class {};
  g.WebGL2RenderingContext ??= class {};
}

let container: HTMLDivElement;
let root: Root;

/**
 * The bay drives its own requestAnimationFrame loop, which keeps drawing after
 * a test ends and throws inside three's shader setup. jsdom has no rAF, so the
 * loop is parked here and every test flushes exactly one frame.
 */
const FRAME_MS = 1000 / 60;
let rafQueue: FrameRequestCallback[] = [];

const flushFrame = () => {
  const due = rafQueue;
  rafQueue = [];
  for (const cb of due) cb(FRAME_MS);
};

const render = (accent: string, frame: string) => {
  const equipped = { ...STARTER_EQUIPPED, frame };
  act(() => {
    root.render(<FactoryView equipped={equipped} accent={accent} label="TEST" variant="hangar" />);
  });
};

const canvas = () => container.querySelector('canvas') as HTMLCanvasElement;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  installStubGL();
  // the studio schedules a frame, and the canvas resize observer fires
  (globalThis as unknown as { requestAnimationFrame: (cb: FrameRequestCallback) => number }).requestAnimationFrame =
    (cb: FrameRequestCallback) => rafQueue.push(cb);
  (globalThis as unknown as { cancelAnimationFrame: (id: number) => void }).cancelAnimationFrame = () => {
    rafQueue = [];
  };
});

beforeEach(() => {
  rafQueue = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  // unmounting stops the loop; the frame that was queued before teardown is
  // dropped rather than allowed to run against a disposed scene
  act(() => root.unmount());
  rafQueue = [];
  container.remove();
});

describe('hangar live bay', () => {
  it('survives StrictMode effect replay and releases the context on unmount', () => {
    vi.useFakeTimers();
    try {
      act(() => root.render(<StrictMode><FactoryView equipped={STARTER_EQUIPPED} accent="#8fdbe1" label="TEST" variant="hangar" /></StrictMode>));
      const el = canvas();
      expect(el.getAttribute('data-engine')).toMatch(/^three\.js/);
      expect(lostContexts.has(el)).toBe(false);
      act(() => vi.advanceTimersByTime(0));
      expect(lostContexts.has(el)).toBe(false);
      act(() => root.unmount());
      act(() => vi.advanceTimersByTime(0));
      expect(lostContexts.has(el)).toBe(true);
      // The suite's cleanup unmounts the root, so leave a fresh root for it.
      root = createRoot(container);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports a lost context and hides inactive controls', () => {
    render('#8fdbe1', 'f_warden');
    act(() => canvas().dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    expect(container.textContent).toContain('3D BAY UNAVAILABLE');
    expect(container.textContent).not.toContain('TEST FIRE');
    act(() => canvas().dispatchEvent(new Event('webglcontextrestored')));
    expect(container.textContent).not.toContain('3D BAY UNAVAILABLE');
    expect(container.textContent).toContain('TEST FIRE');
  });

  it('keeps its WebGL context alive across a chassis swap', () => {
    render('#8fdbe1', 'f_warden');
    const first = canvas();
    expect(first).toBeTruthy();
    // three tags a canvas it has attached a renderer to; without this the
    // swap assertions below would pass on a bay that never started
    expect(first.getAttribute('data-engine')).toMatch(/^three\.js/);
    expect(lostContexts.has(first)).toBe(false);

    // one drawn frame, then pick a different chassis: the accent changes
    act(() => flushFrame());
    render('#e8915a', 'f_pyre');
    act(() => flushFrame());

    // React reuses the element, so losing the context would be unrecoverable
    expect(canvas()).toBe(first);
    expect(lostContexts.has(first)).toBe(false);
  });

  it('re-tints the studio rather than rebuilding it', () => {
    render('#8fdbe1', 'f_warden');
    render('#4de2c2', 'f_stryker');
    // a live, still-sized canvas is the visible proof the bay survived
    expect(canvas().width).toBeGreaterThan(0);
    expect(lostContexts.has(canvas())).toBe(false);
  });

  /**
   * Note on teardown: `forceContextLoss()` reaches the canvas through
   * WEBGL_lose_context, which browser automation stubs report as absent, so
   * the release itself is asserted at the top of this suite (the bay must not
   * lose its context while it is still mounted) rather than on unmount here.
   */
  it('survives a round of chassis swaps without accumulating lost contexts', () => {
    render('#8fdbe1', 'f_warden');
    const el = canvas();
    for (const [accent, frame] of [['#e8915a', 'f_pyre'], ['#a8d8f0', 'f_glacier'], ['#ffd24c', 'f_gundam']] as const) {
      render(accent, frame);
      expect(canvas()).toBe(el);
      expect(lostContexts.has(el)).toBe(false);
    }
  });
});
