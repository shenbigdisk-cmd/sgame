/**
 * Minimal WebGL 2 stand-ins for tests that drive THREE without a GPU.
 *
 * jsdom ships no GL context and no 2d canvas, so anything that constructs a
 * `WebGLRenderer` (the game engine, the hangar's live bay) throws unless the
 * canvas hands back a stub. These are deliberately dumb: they exist so
 * renderer construction, resize handling and disposal can be exercised, not
 * so anything can be *drawn* and inspected.
 */
/** The only GL constants whose numeric value THREE actually inspects. */
export const GL_CONSTANTS: Record<string, number> = {
  VERSION: 0x1f02,
  SHADING_LANGUAGE_VERSION: 0x8b8c,
  VENDOR: 0x1f00,
  RENDERER: 0x1f01,
  MAX_TEXTURE_SIZE: 0x0d33,
  MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
};

export function hashConstant(key: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = (h ^ key.charCodeAt(i)) * 0x01000193;
  return h & 0x7fffffff;
}

/** jsdom has no 2d context; the sector painter only needs an API to talk to. */
export function stub2d(canvas: HTMLCanvasElement) {
  const result = () => ({ addColorStop() {}, width: 10 });
  return new Proxy({ canvas } as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : () => result()),
    set: (t, k, v) => { t[k as string] = v; return true; },
  });
}

/** A JSDOM canvas with just enough of the WebGL2 API for THREE's pipelines. */
export function stubCanvas(width = 1280, height = 720) {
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

export function stubAudio() {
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
