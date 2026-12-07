const portraitCache = new Map<string, string>();

/**
 * FC 调色板（红白机 4 色一组）：头像只用这 16 色，避免现代渐变感。
 * 取自 FC《霸王的大陆》常见配色：黑、深棕、肤色三档、红、金、绿、蓝、灰、白。
 */
export const FC_PALETTE = [
  '#000000',
  '#241a12',
  '#5c3a24',
  '#8a5a3a',
  '#c98a5c',
  '#f0c49a',
  '#f7e0c0',
  '#8c1f22',
  '#c8382c',
  '#d9a441',
  '#f2d97a',
  '#1f4d2a',
  '#2f7a3a',
  '#16355e',
  '#2f5f9c',
  '#e8e4d8',
] as const;

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '').slice(0, 6);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** 把任意颜色吸附到 FC 调色板里最接近的一格（纯函数，便于测试） */
export function nearestFcColor(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  let best = FC_PALETTE[0] as string;
  let bestD = Infinity;
  for (const c of FC_PALETTE) {
    const [cr, cg, cb] = hexToRgb(c);
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

interface PortraitStyle {
  bg: string;
  skin: string;
  robe: string;
  trim: string;
  hair: string;
  beard: 'none' | 'short' | 'long' | 'full';
  hat: 'crown' | 'lunjin' | 'helmet' | 'cap' | 'pheasant' | 'none';
  fierce?: boolean;
}

const SPECIFIC_STYLES: Record<string, Partial<PortraitStyle>> = {
  caocao:     { bg: '#1e3a6e', skin: '#f0c49a', robe: '#2b4f9c', trim: '#ffd166', beard: 'short', hat: 'crown' },
  liubei:     { bg: '#1d4d2e', skin: '#f2c8a0', robe: '#2b7a44', trim: '#f2c94c', beard: 'short', hat: 'crown' },
  guanyu:     { bg: '#1d4d2e', skin: '#d85c42', robe: '#216e3a', trim: '#e0b044', beard: 'long',  hat: 'cap' },
  zhangfei:   { bg: '#223322', skin: '#c48f65', robe: '#2a3b47', trim: '#c87b3a', beard: 'full',  hat: 'none', fierce: true },
  zhugeliang: { bg: '#1b3648', skin: '#f7d8b8', robe: '#e8e4d8', trim: '#4b86b4', beard: 'short', hat: 'lunjin' },
  sunjian:    { bg: '#5c1d1d', skin: '#e8b48a', robe: '#a82c2c', trim: '#f2c94c', beard: 'short', hat: 'helmet' },
  sunce:      { bg: '#6e2121', skin: '#f2c49c', robe: '#c43535', trim: '#ffd166', beard: 'none',  hat: 'helmet' },
  zhouyu:     { bg: '#5c1d28', skin: '#f7d4b2', robe: '#b83232', trim: '#f5ebd6', beard: 'none',  hat: 'cap' },
  lvbu:       { bg: '#3e1b47', skin: '#ecc098', robe: '#8c2238', trim: '#ffd166', beard: 'none',  hat: 'pheasant', fierce: true },
  dongzhuo:   { bg: '#3d1c1c', skin: '#deb088', robe: '#3a2a38', trim: '#a83838', beard: 'full',  hat: 'crown', fierce: true },
  yuanshao:   { bg: '#4f3d16', skin: '#f0c49a', robe: '#c4962c', trim: '#fff3c4', beard: 'short', hat: 'crown' },
  xiahoudun:  { bg: '#1e3a6e', skin: '#e0ad82', robe: '#2c4878', trim: '#c8bfa8', beard: 'short', hat: 'helmet', fierce: true },
  xunyu:      { bg: '#1d3258', skin: '#f5d2b0', robe: '#2a4a7f', trim: '#e8e0cc', beard: 'short', hat: 'cap' },
  zhaoyun:    { bg: '#1b4740', skin: '#f4ccb0', robe: '#d8e0e8', trim: '#4682b4', beard: 'none',  hat: 'helmet' },
  huangzhong: { bg: '#384220', skin: '#e0ae84', robe: '#5c6e32', trim: '#e8e0cc', beard: 'long',  hat: 'helmet', hair: '#d8d8d8' },
  zhangliao:  { bg: '#1e3a6e', skin: '#e8b890', robe: '#305088', trim: '#ffd166', beard: 'short', hat: 'helmet' },
  machao:     { bg: '#334224', skin: '#f0c49a', robe: '#d8d4c8', trim: '#b89446', beard: 'none',  hat: 'helmet' },
  guojia:     { bg: '#1d3258', skin: '#f7d8b8', robe: '#335894', trim: '#c8d6e8', beard: 'none',  hat: 'cap' },
};

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveStyle(key: string): PortraitStyle {
  const h = hashStr(key);
  const bgs = ['#1e3a6e', '#264632', '#522222', '#3c2e4a', '#4a3a1e'];
  const robes = ['#2b4f9c', '#2c6b42', '#9c2d2d', '#6e3c82', '#947428'];
  const hats: PortraitStyle['hat'][] = ['helmet', 'cap', 'crown', 'none'];
  const beards: PortraitStyle['beard'][] = ['none', 'short', 'full'];

  const base: PortraitStyle = {
    bg: bgs[h % bgs.length]!,
    skin: '#ebc096',
    robe: robes[(h >> 3) % robes.length]!,
    trim: '#e0c070',
    hair: '#1c1816',
    beard: beards[(h >> 6) % beards.length]!,
    hat: hats[(h >> 8) % hats.length]!,
  };

  return { ...base, ...SPECIFIC_STYLES[key] };
}

/**
 * Renders a crisp 24x24 pixel-art officer portrait onto a data URL (cached).
 */
export function getPortraitUrl(generalKey: string): string {
  const cached = portraitCache.get(generalKey);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  const S = 24;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  const stRaw = resolveStyle(generalKey);
  const st: PortraitStyle = {
    ...stRaw,
    bg: nearestFcColor(stRaw.bg),
    skin: nearestFcColor(stRaw.skin),
    robe: nearestFcColor(stRaw.robe),
    trim: nearestFcColor(stRaw.trim),
    hair: nearestFcColor(stRaw.hair),
  };

  // Background + subtle diagonal pixel texture
  ctx.fillStyle = st.bg;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < S; y += 2) {
    ctx.fillRect((y * 3) % S, y, 2, 1);
  }

  // Shoulders & Robe / Armor
  ctx.fillStyle = st.robe;
  ctx.fillRect(3, 17, 18, 7);
  ctx.fillRect(5, 16, 14, 2);
  // Collar / trim
  ctx.fillStyle = st.trim;
  ctx.fillRect(8, 16, 8, 2);
  ctx.fillRect(10, 18, 4, 6);

  // Neck
  ctx.fillStyle = st.skin;
  ctx.fillRect(10, 14, 4, 3);

  // Head
  ctx.fillStyle = st.skin;
  ctx.fillRect(7, 6, 10, 9);
  ctx.fillRect(8, 5, 8, 1);
  // Ears
  ctx.fillRect(6, 9, 1, 3);
  ctx.fillRect(17, 9, 1, 3);

  // Hair sideburns
  ctx.fillStyle = st.hair;
  ctx.fillRect(7, 7, 1, 4);
  ctx.fillRect(16, 7, 1, 4);
  ctx.fillRect(8, 5, 8, 2);

  // Eyes & Brows
  ctx.fillStyle = '#141010';
  if (st.fierce) {
    // Angled fierce brows
    ctx.fillRect(8, 8, 3, 1);
    ctx.fillRect(13, 8, 3, 1);
    ctx.fillRect(9, 10, 2, 2);
    ctx.fillRect(13, 10, 2, 2);
  } else {
    ctx.fillRect(8, 9, 3, 1);
    ctx.fillRect(13, 9, 3, 1);
    ctx.fillRect(9, 10, 2, 1);
    ctx.fillRect(13, 10, 2, 1);
  }

  // Nose & Mouth
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(11, 11, 2, 2);
  ctx.fillStyle = '#7a3b32';
  ctx.fillRect(10, 14, 4, 1);

  // Beard
  ctx.fillStyle = st.hair;
  if (st.beard === 'short') {
    ctx.fillRect(10, 15, 4, 2);
  } else if (st.beard === 'full') {
    ctx.fillRect(8, 13, 8, 4);
    ctx.fillRect(9, 17, 6, 2);
  } else if (st.beard === 'long') {
    ctx.fillRect(9, 15, 6, 3);
    ctx.fillRect(10, 18, 4, 4);
    ctx.fillRect(11, 22, 2, 2);
  }

  // Headgear
  if (st.hat === 'crown') {
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(7, 3, 10, 3);
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(9, 2, 6, 1);
    ctx.fillStyle = '#c83838';
    ctx.fillRect(11, 4, 2, 1);
  } else if (st.hat === 'helmet') {
    ctx.fillStyle = '#9aa8b8';
    ctx.fillRect(6, 4, 12, 3);
    ctx.fillRect(8, 2, 8, 2);
    ctx.fillStyle = '#d9483b';
    ctx.fillRect(11, 1, 2, 2);
  } else if (st.hat === 'lunjin') {
    ctx.fillStyle = '#2d4b6e';
    ctx.fillRect(7, 2, 10, 4);
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(8, 4, 8, 1);
  } else if (st.hat === 'cap') {
    ctx.fillStyle = st.robe;
    ctx.fillRect(7, 3, 10, 3);
    ctx.fillStyle = st.trim;
    ctx.fillRect(8, 5, 8, 1);
  } else if (st.hat === 'pheasant') {
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(7, 4, 10, 2);
    // Twin pheasant feathers
    ctx.fillStyle = '#e04838';
    ctx.fillRect(5, 1, 2, 3);
    ctx.fillRect(17, 1, 2, 3);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(4, 0, 1, 2);
    ctx.fillRect(19, 0, 1, 2);
  }

  const url = canvas.toDataURL();
  portraitCache.set(generalKey, url);
  return url;
}
