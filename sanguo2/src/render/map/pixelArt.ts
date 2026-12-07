import { Texture } from 'pixi.js';

function createPixelCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

/**
 * Generates a vibrant 1992-FC-style pixel-art China map backdrop (scaled 4x from 375x240 -> 1500x960)
 * with coastline, ocean waves, rivers, mountain ranges, and forest clusters.
 */
export function createChinaMapTexture(): Texture {
  const W = 375;
  const H = 240;
  const [canvas, ctx] = createPixelCanvas(W, H);

  // 1. Base ocean（FC 深蓝，带一格暗纹）
  ctx.fillStyle = '#0a1a86';
  ctx.fillRect(0, 0, W, H);

  // Ocean pixel wave pattern
  ctx.fillStyle = '#000a48';
  for (let y = 0; y < H; y += 6) {
    for (let x = y % 12 === 0 ? 0 : 4; x < W; x += 10) {
      ctx.fillRect(x, y, 4, 1);
    }
  }

  // 2. Mainland China landmass polygon (in 375x240 coords)
  const coast: [number, number][] = [
    [0, 0],
    [325, 0],
    [310, 22],
    [285, 36], // Liaodong / Bohai
    [262, 46],
    [260, 62],
    [292, 68], // Shandong peninsula
    [304, 78],
    [282, 92],
    [296, 118],
    [325, 148], // Yangtze delta / Wu
    [332, 168],
    [312, 195],
    [280, 218], // Lingnan coast
    [235, 226],
    [195, 240],
    [0, 240],
  ];

  // Coastal foam outline
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  coast.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x + 2, y + 2) : ctx.lineTo(x + 2, y + 2)));
  ctx.closePath();
  ctx.fill();

  // Main land fill —— FC 版《霸王的大陆》地图是偏暗的草绿，只用 3 色分层
  ctx.fillStyle = '#3a8f2a';
  ctx.beginPath();
  coast.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();

  // Subtle pixel grassland dithering
  ctx.fillStyle = '#2c6f1d';
  for (let y = 8; y < H - 8; y += 5) {
    for (let x = 8; x < 310; x += 7) {
      if ((x * 7 + y * 13) % 5 === 0) {
        ctx.fillRect(x, y, 2, 1);
      }
    }
  }

  // Arid northwest steppe tint (Xiliang / Liangzhou)
  ctx.fillStyle = '#c46a12';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(65, 0);
  ctx.lineTo(50, 20);
  ctx.lineTo(68, 38);
  ctx.lineTo(50, 57);
  ctx.lineTo(42, 80);
  ctx.lineTo(24, 99);
  ctx.lineTo(0, 105);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#080800';
  for (let y = 4; y < 116; y += 4) {
    for (let x = 4; x < Math.max(0, 62 - y * 0.42); x += 6) {
      if ((x + y) % 3 === 0) ctx.fillRect(x, y, 3, 2);
    }
  }

  // 3. Pixel Rivers (Yellow River & Yangtze River)
  const drawRiver = (pts: [number, number][], width: number) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#001050';
    ctx.lineWidth = width + 2;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = '#0025d5';
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = '#264bff';
    ctx.lineWidth = Math.max(1, width - 2);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  };

  // Yellow River
  drawRiver(
    [
      [40, 78],
      [95, 70],
      [135, 92],
      [182, 92],
      [230, 82],
      [278, 70],
    ],
    4,
  );

  // Yangtze River
  drawRiver(
    [
      [55, 180],
      [125, 192],
      [196, 178],
      [246, 160],
      [295, 152],
      [325, 154],
    ],
    5,
  );

  // 4. Pixel Mountain Ranges
  const drawMountain = (mx: number, my: number, big = false) => {
    const h = big ? 9 : 6;
    ctx.fillStyle = '#000000';
    for (let dy = 0; dy < h; dy++) {
      ctx.fillRect(mx - dy, my + dy, dy * 2 + 1, 1);
    }
    // Highlight left slope
    ctx.fillStyle = '#123f08';
    for (let dy = 1; dy < h; dy++) {
      ctx.fillRect(mx - dy + 1, my + dy, Math.max(1, dy - 1), 1);
    }
    // Snow / rocky peak
    ctx.fillStyle = big ? '#4f9a2c' : '#2f6a18';
    ctx.fillRect(mx, my, 1, 2);
    if (big) ctx.fillRect(mx - 1, my + 2, 3, 1);
  };

  const mountains: [number, number, boolean][] = [
    // Western & Liangzhou mountains
    [35, 45, true],
    [48, 52, false],
    [25, 65, true],
    [58, 86, false],
    // Qinling / Hanzhong mountains
    [102, 118, true],
    [116, 124, true],
    [130, 120, false],
    [92, 134, true],
    [106, 142, false],
    [80, 150, true],
    [72, 165, false],
    // Taihang / Jinyang mountains
    [172, 48, true],
    [186, 56, false],
    [164, 66, true],
    [192, 38, false],
    // Yanshan north
    [225, 22, false],
    [242, 18, true],
    [260, 22, false],
    // Southern hills
    [208, 206, false],
    [224, 200, false],
    [252, 195, false],
    [272, 190, false],
  ];
  for (const [mx, my, big] of mountains) {
    drawMountain(mx, my, big);
  }

  // 5. Pixel Forest clusters
  const drawTree = (tx: number, ty: number) => {
    ctx.fillStyle = '#001900';
    ctx.fillRect(tx - 2, ty, 5, 3);
    ctx.fillRect(tx - 1, ty - 2, 3, 2);
    ctx.fillStyle = '#138000';
    ctx.fillRect(tx - 1, ty - 1, 2, 2);
  };
  const trees: [number, number][] = [
    [155, 145],
    [162, 150],
    [148, 154],
    [232, 125],
    [240, 130],
    [226, 133],
    [292, 178],
    [300, 182],
    [285, 186],
    [195, 122],
    [202, 126],
  ];
  for (const [tx, ty] of trees) {
    drawTree(tx, ty);
  }

  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/** 城的建筑外观：大城 / 小城 / 关隘 / 水城 */
export type CastleVariant = 'large' | 'small' | 'pass' | 'water';

/** 按地形与人口决定城堡外观（关隘优先，其次水城，再按人口大小） */
export function castleVariant(terrain: string, pop: number): CastleVariant {
  if (terrain === 'pass') return 'pass';
  if (terrain === 'water') return 'water';
  return pop >= 50000 ? 'large' : 'small';
}

export interface CastleBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

/**
 * 城堡像素块布局（纯函数，便于测试）：同一套 24x24 画布上，
 * 大城有金色重檐、小城灰瓦、关隘双阙楼、水城木桩加浪花。
 */
export function castleLayout(factionColor: number, variant: CastleVariant): CastleBlock[] {
  const hexColor = `#${factionColor.toString(16).padStart(6, '0')}`;
  const blocks: CastleBlock[] = [];
  const add = (x: number, y: number, w: number, h: number, color: string) =>
    blocks.push({ x, y, w, h, color });

  // 投影
  add(3, 19, 18, 3, 'rgba(0,0,0,0.45)');

  if (variant === 'water') {
    // 水面与浪花
    add(2, 18, 20, 3, '#1c4f9c');
    add(2, 18, 20, 1, '#4f8fd6');
    add(4, 17, 3, 1, '#cfe6ff');
    add(15, 17, 4, 1, '#cfe6ff');
    // 木桩平台
    add(5, 15, 14, 3, '#8a5a2b');
    add(7, 15, 2, 3, '#5f3b1a');
    add(15, 15, 2, 3, '#5f3b1a');
    // 白墙楼阁
    add(6, 10, 12, 5, '#e9e2d0');
    add(8, 12, 2, 3, '#2f2a24');
    add(14, 12, 2, 3, '#2f2a24');
    add(6, 8, 12, 2, '#4b6c93');
    add(8, 6, 8, 2, '#4b6c93');
  } else if (variant === 'pass') {
    // 石砌关墙与两侧阙楼
    add(3, 10, 18, 9, '#a89a86');
    add(3, 15, 18, 4, '#75695a');
    add(3, 7, 5, 6, '#c4b7a2');
    add(16, 7, 5, 6, '#c4b7a2');
    add(4, 5, 3, 2, '#8f8474');
    add(17, 5, 3, 2, '#8f8474');
    // 中门
    add(10, 13, 4, 6, '#241a12');
    // 女墙
    for (let x = 4; x < 20; x += 3) add(x, 9, 2, 1, '#e0d6c0');
  } else {
    const large = variant === 'large';
    // 石墙与垛口
    add(4, 12, 16, 8, '#c8bfa8');
    add(4, 16, 16, 4, '#9b9178');
    for (let x = 4; x < 20; x += 3) add(x, 10, 2, 2, '#e8e0cc');
    // 城门
    add(10, 15, 4, 5, '#2a1c12');
    // 楼顶
    add(6, 7, 12, 3, large ? '#d9a441' : '#58687a');
    add(8, 5, 8, 2, large ? '#d9a441' : '#58687a');
    if (large) {
      // 大城重檐金瓦与红柱
      add(5, 9, 14, 1, '#b3821f');
      add(7, 12, 1, 4, '#8c2b1e');
      add(16, 12, 1, 4, '#8c2b1e');
    }
  }

  // 旗杆与势力旗
  add(17, 1, 1, 9, '#f3e6c4');
  add(18, 1, 5, 4, hexColor);
  add(19, 2, 2, 2, '#ffffff');

  return blocks;
}

/**
 * Generates an 8-bit FC Chinese castle sprite tinted with the faction color.
 */
export function createCastleTexture(factionColor: number, variant: CastleVariant): Texture {
  const S = 24;
  const [canvas, ctx] = createPixelCanvas(S, S);
  for (const b of castleLayout(factionColor, variant)) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }

  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/**
 * Generates an 8-bit army banner sprite for marching armies on the map.
 */
export function createArmyTexture(factionColor: number): Texture {
  const S = 16;
  const [canvas, ctx] = createPixelCanvas(S, S);
  const hexColor = `#${factionColor.toString(16).padStart(6, '0')}`;

  // Flag pole
  ctx.fillStyle = '#f5ebd6';
  ctx.fillRect(4, 2, 1, 12);
  // Banner
  ctx.fillStyle = hexColor;
  ctx.fillRect(5, 2, 8, 6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 2.5, 7, 5);
  // Soldier helmet & body
  ctx.fillStyle = '#d6c7ad';
  ctx.fillRect(6, 9, 4, 3);
  ctx.fillStyle = hexColor;
  ctx.fillRect(5, 12, 6, 3);

  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return texture;
}
