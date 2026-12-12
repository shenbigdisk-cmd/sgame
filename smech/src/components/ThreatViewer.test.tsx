import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ThreatViewer from './ThreatViewer';

const rendererState = vi.hoisted(() => ({ lost: new WeakSet<HTMLCanvasElement>(), renders: 0 }));
vi.mock('three', async (importOriginal) => {
  const THREE = await importOriginal<typeof import('three')>();
  class Renderer {
    canvas: HTMLCanvasElement;
    shadowMap = { enabled: false, type: 0 };
    toneMapping = 0;
    toneMappingExposure = 1;
    constructor({ canvas }: { canvas: HTMLCanvasElement }) {
      if (rendererState.lost.has(canvas)) throw new Error('lost context');
      this.canvas = canvas;
      canvas.setAttribute('data-engine', 'test-renderer');
    }
    setPixelRatio() {}
    setSize() {}
    render() { rendererState.renders++; }
    dispose() {}
    forceContextLoss() { rendererState.lost.add(this.canvas); }
  }
  class PMREM { constructor() { throw new Error('no PMREM in unit test'); } }
  return { ...THREE, WebGLRenderer: Renderer, PMREMGenerator: PMREM };
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebGLRenderingContext', class {});
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  rendererState.renders = 0;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('enemy reconnaissance viewer', () => {
  it('survives StrictMode replay, enemy and boss swaps, then releases the context on unmount', () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const render = (kind: 'jackal' | 'bastion') => root.render(
      <StrictMode><ThreatViewer kind={kind} name={kind} role="TEST" /></StrictMode>,
    );
    act(() => render('jackal'));
    const canvas = host.querySelector('canvas')!;
    expect(canvas.dataset.engine).toBe('test-renderer');
    expect(rendererState.renders).toBeGreaterThan(1);
    act(() => vi.advanceTimersByTime(0));
    expect(rendererState.lost.has(canvas)).toBe(false);
    act(() => render('bastion'));
    act(() => host.querySelector<HTMLButtonElement>('[title^="Preview Warlord"]')!.click());
    expect(host.textContent).toContain('WARLORD BASTION');
    expect(rendererState.lost.has(canvas)).toBe(false);
    act(() => root.unmount());
    act(() => vi.advanceTimersByTime(0));
    expect(rendererState.lost.has(canvas)).toBe(true);
  });

  it('shows a useful fallback after context loss and restores controls on recovery', () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(<ThreatViewer kind="jackal" name="Jackal" role="TEST" />));
    const canvas = host.querySelector('canvas')!;
    act(() => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    expect(host.textContent).toContain('3D RECON FEED UNAVAILABLE');
    expect(host.textContent).not.toContain('PATROL');
    act(() => canvas.dispatchEvent(new Event('webglcontextrestored')));
    expect(host.textContent).not.toContain('3D RECON FEED UNAVAILABLE');
    expect(host.textContent).toContain('PATROL');
    act(() => root.unmount());
    act(() => vi.advanceTimersByTime(0));
  });
});
