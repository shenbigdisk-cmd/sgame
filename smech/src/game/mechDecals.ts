import * as THREE from 'three';

export type HullDecalId =
  | 'gundam_efsf'
  | 'gundam_rx78'
  | 'gundam_shield'
  | 'warden_04'
  | 'pyre_09'
  | 'glacier_07'
  | 'tank_61'
  | 'stryker_88'
  | 'zeon_06'
  | 'zeon_09'
  | 'hostile_hvy';

interface DecalSpec {
  code: string;
  sub: string;
  primary: string;
  accent: string;
  badge: 'chevron' | 'star' | 'hazard' | 'diamond' | 'zeon' | 'skull';
}

const DECAL_SPECS: Record<HullDecalId, DecalSpec> = {
  gundam_efsf: {
    code: 'WB 102',
    sub: 'E.F.S.F. // UNIT 01',
    primary: '#c9262c',
    accent: '#283648',
    badge: 'star',
  },
  gundam_rx78: {
    code: 'RX-78',
    sub: '02 // VERNIER',
    primary: '#1f2e42',
    accent: '#d92b32',
    badge: 'chevron',
  },
  gundam_shield: {
    code: 'EFSF',
    sub: 'AMURO // 01',
    primary: '#f8fafc',
    accent: '#facc15',
    badge: 'star',
  },
  warden_04: {
    code: 'WD-04',
    sub: 'AEGIS // VANGUARD',
    primary: '#f1f5f9',
    accent: '#f59e0b',
    badge: 'chevron',
  },
  pyre_09: {
    code: 'PY-09',
    sub: 'IGNIS // SIEGE',
    primary: '#fff7ed',
    accent: '#fb923c',
    badge: 'hazard',
  },
  glacier_07: {
    code: 'GL-07',
    sub: 'CRYO // RECON',
    primary: '#ecfeff',
    accent: '#38bdf8',
    badge: 'diamond',
  },
  tank_61: {
    code: '61',
    sub: 'EFGF // HV-ARMOR',
    primary: '#f8fafc',
    accent: '#eab308',
    badge: 'chevron',
  },
  stryker_88: {
    code: '88',
    sub: 'CAV // RECON IFV',
    primary: '#f8fafc',
    accent: '#4ade80',
    badge: 'chevron',
  },
  zeon_06: {
    code: 'MS-06',
    sub: 'PRINCIPALITY // 06',
    primary: '#fde047',
    accent: '#ef4444',
    badge: 'zeon',
  },
  zeon_09: {
    code: 'MS-09',
    sub: 'BLACK TRI-STAR',
    primary: '#facc15',
    accent: '#ec4899',
    badge: 'zeon',
  },
  hostile_hvy: {
    code: 'HVY-1',
    sub: 'IRON PACT // DANGER',
    primary: '#fca5a5',
    accent: '#f97316',
    badge: 'skull',
  },
};

const texCache = new Map<HullDecalId, THREE.Texture>();
const planeGeoCache = new Map<string, THREE.PlaneGeometry>();
let fallbackDataTex: THREE.DataTexture | null = null;

function getFallbackTexture(): THREE.DataTexture {
  if (fallbackDataTex) return fallbackDataTex;
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    data[i * 4] = 240;
    data[i * 4 + 1] = 200;
    data[i * 4 + 2] = 90;
    data[i * 4 + 3] = i % 2 === 0 ? 220 : 0;
  }
  const tex = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
  tex.userData.shared = true;
  tex.needsUpdate = true;
  fallbackDataTex = tex;
  return tex;
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  badge: DecalSpec['badge'],
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;

  if (badge === 'star') {
    // 4-pointed Earth Federation star cross
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.24, cy - r * 0.24);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx + r * 0.24, cy + r * 0.24);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.24, cy + r * 0.24);
    ctx.lineTo(cx - r, cy);
    ctx.lineTo(cx - r * 0.24, cy - r * 0.24);
    ctx.closePath();
    ctx.fill();
  } else if (badge === 'chevron') {
    // NATO / Armored Cavalry double tactical chevron
    for (const dy of [-5, 5]) {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.72, cy + dy + r * 0.28);
      ctx.lineTo(cx, cy + dy - r * 0.42);
      ctx.lineTo(cx + r * 0.72, cy + dy + r * 0.28);
      ctx.stroke();
    }
  } else if (badge === 'hazard') {
    // Diagonal siege hazard chevrons
    ctx.beginPath();
    ctx.rect(cx - r * 0.85, cy - r * 0.65, r * 1.7, r * 1.3);
    ctx.clip();
    for (let x = -r * 2; x < r * 2; x += 11) {
      ctx.beginPath();
      ctx.moveTo(cx + x, cy + r);
      ctx.lineTo(cx + x + 6, cy + r);
      ctx.lineTo(cx + x + 16, cy - r);
      ctx.lineTo(cx + x + 10, cy - r);
      ctx.closePath();
      ctx.fill();
    }
  } else if (badge === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.88);
    ctx.lineTo(cx + r * 0.72, cy);
    ctx.lineTo(cx, cy + r * 0.88);
    ctx.lineTo(cx - r * 0.72, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (badge === 'zeon') {
    // Stylized winged Principality crest
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.95);
    ctx.lineTo(cx + r * 0.22, cy - r * 0.15);
    ctx.lineTo(cx + r * 0.92, cy - r * 0.45);
    ctx.lineTo(cx + r * 0.55, cy + r * 0.45);
    ctx.lineTo(cx, cy + r * 0.88);
    ctx.lineTo(cx - r * 0.55, cy + r * 0.45);
    ctx.lineTo(cx - r * 0.92, cy - r * 0.45);
    ctx.lineTo(cx - r * 0.22, cy - r * 0.15);
    ctx.closePath();
    ctx.fill();
  } else {
    // Hostile heavy armor warning triangle
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.85);
    ctx.lineTo(cx + r * 0.85, cy + r * 0.7);
    ctx.lineTo(cx - r * 0.85, cy + r * 0.7);
    ctx.closePath();
    ctx.stroke();
    ctx.fillRect(cx - 2.2, cy - r * 0.3, 4.4, r * 0.52);
    ctx.fillRect(cx - 2.2, cy + r * 0.34, 4.4, 4.4);
  }

  ctx.restore();
}

export function getHullDecalTexture(id: HullDecalId): THREE.Texture {
  const cached = texCache.get(id);
  if (cached) return cached;

  if (
    typeof document === 'undefined' ||
    typeof WebGLRenderingContext === 'undefined' ||
    /jsdom/i.test(globalThis.navigator?.userAgent ?? '')
  ) {
    const fb = getFallbackTexture();
    texCache.set(id, fb);
    return fb;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  let ctx: CanvasRenderingContext2D | null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) {
    const fb = getFallbackTexture();
    texCache.set(id, fb);
    return fb;
  }

  const spec = DECAL_SPECS[id];
  ctx.clearRect(0, 0, 256, 128);

  // Crisp Katoki corner registration brackets
  ctx.strokeStyle = spec.accent;
  ctx.lineWidth = 3;
  const m = 8;
  const bl = 16;
  ctx.beginPath();
  ctx.moveTo(m, m + bl);
  ctx.lineTo(m, m);
  ctx.lineTo(m + bl, m);
  ctx.moveTo(256 - m - bl, m);
  ctx.lineTo(256 - m, m);
  ctx.lineTo(256 - m, m + bl);
  ctx.moveTo(m, 128 - m - bl);
  ctx.lineTo(m, 128 - m);
  ctx.lineTo(m + bl, 128 - m);
  ctx.moveTo(256 - m - bl, 128 - m);
  ctx.lineTo(256 - m, 128 - m);
  ctx.lineTo(256 - m, 128 - m - bl);
  ctx.stroke();

  // Left faction / tactical emblem
  drawBadge(ctx, spec.badge, 46, 56, 24, spec.accent);

  // Bold unit designation numeral / code
  const isShortNum = spec.code.length <= 3;
  ctx.fillStyle = spec.primary;
  ctx.font = `900 ${isShortNum ? 56 : 40}px Impact, "Arial Black", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.code, 84, 50);

  //Accent underline bar + micro caution ticks
  ctx.fillStyle = spec.accent;
  ctx.fillRect(84, 80, 152, 4);
  for (let tx = 84; tx < 236; tx += 14) {
    ctx.fillRect(tx, 87, 6, 2.5);
  }

  // Micro-stencil sub-caption
  ctx.fillStyle = spec.primary;
  ctx.globalAlpha = 0.88;
  ctx.font = '700 13px monospace';
  ctx.fillText(spec.sub, 84, 104);
  ctx.globalAlpha = 1;

  // Subtle combat paint-chipping scratches (erasing tiny flecks for realistic painted-on look)
  ctx.globalCompositeOperation = 'destination-out';
  let s = id.charCodeAt(0) * 131 + id.charCodeAt(id.length - 1) * 37;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.35 + nextRand() * 0.5})`;
    ctx.fillRect(nextRand() * 256, nextRand() * 128, 1.5 + nextRand() * 5, 1 + nextRand() * 2.2);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  texCache.set(id, tex);
  return tex;
}

function getSharedDecalPlane(w: number, h: number): THREE.PlaneGeometry {
  const key = `${w.toFixed(3)}_${h.toFixed(3)}`;
  let geo = planeGeoCache.get(key);
  if (!geo) {
    geo = new THREE.PlaneGeometry(w, h);
    geo.userData.shared = true;
    planeGeoCache.set(key, geo);
  }
  return geo;
}

/**
 * Create a flush, polygon-offset hull stencil / insignia mesh ready to attach to any armor part.
 */
export function makeHullDecalMesh(id: HullDecalId, width: number, height: number): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: getHullDecalTexture(id),
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    roughness: 0.46,
    metalness: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(getSharedDecalPlane(width, height), mat);
  mesh.name = `hull-decal-${id}`;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
