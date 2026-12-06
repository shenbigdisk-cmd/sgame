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

  // 1. Base ocean
  ctx.fillStyle = '#0010b8';
  ctx.fillRect(0, 0, W, H);

  // Ocean pixel wave pattern
  ctx.fillStyle = '#000060';
  for (let y = 0; y < H; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 4); x < W; x += 10) {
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

  // Main land fill (rich FC olive-green)
  ctx.fillStyle = '#60e520';
  ctx.beginPath();
  coast.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();

  // Subtle pixel grassland dithering
  ctx.fillStyle = '#27a510';
  for (let y = 8; y < H - 8; y += 5) {
    for (let x = 8; x < 310; x += 7) {
      if ((x * 7 + y * 13) % 5 === 0) {
        ctx.fillRect(x, y, 2, 1);
      }
    }
  }

  // Arid northwest steppe tint (Xiliang / Liangzhou)
  ctx.fillStyle = '#e87810';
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
    ctx.fillStyle = '#197700';
    for (let dy = 1; dy < h; dy++) {
      ctx.fillRect(mx - dy + 1, my + dy, Math.max(1, dy - 1), 1);
    }
    // Snow / rocky peak
    ctx.fillStyle = big ? '#50d51c' : '#269f0b';
    ctx.fillRect(mx, my, 1, 2);
    if (big) ctx.fillRect(mx - 1, my + 2, 3, 1);
  };

  const mountains: [number, number, boolean][] = [
    // Western & Liangzhou mountains
    [35, 45, true], [48, 52, false], [25, 65, true], [58, 86, false],
    // Qinling / Hanzhong mountains
    [102, 118, true], [116, 124, true], [130, 120, false], [92, 134, true],
    [106, 142, false], [80, 150, true], [72, 165, false],
    // Taihang / Jinyang mountains
    [172, 48, true], [186, 56, false], [164, 66, true], [192, 38, false],
    // Yanshan north
    [225, 22, false], [242, 18, true], [260, 22, false],
    // Southern hills
    [208, 206, false], [224, 200, false], [252, 195, false], [272, 190, false],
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
    [155, 145], [162, 150], [148, 154],
    [232, 125], [240, 130], [226, 133],
    [292, 178], [300, 182], [285, 186],
    [195, 122], [202, 126],
  ];
  for (const [tx, ty] of trees) {
    drawTree(tx, ty);
  }

  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  return texture;
}

/**
 * Generates an 8-bit FC Chinese castle sprite tinted with the faction color.
 */
export function createCastleTexture(factionColor: number, isLarge: boolean): Texture {
  const S = 24;
  const [canvas, ctx] = createPixelCanvas(S, S);
  const hexColor = `#${factionColor.toString(16).padStart(6, '0')}`;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(3, 19, 18, 3);

  // Stone wall base
  ctx.fillStyle = '#c8bfa8';
  ctx.fillRect(4, 12, 16, 8);
  ctx.fillStyle = '#9b9178';
  ctx.fillRect(4, 16, 16, 4);

  // Crenellations
  ctx.fillStyle = '#e8e0cc';
  for (let x = 4; x < 20; x += 3) {
    ctx.fillRect(x, 10, 2, 2);
  }

  // Gate arch
  ctx.fillStyle = '#2a1c12';
  ctx.fillRect(10, 15, 4, 5);

  // Pagoda keep roof
  ctx.fillStyle = isLarge ? '#d9a441' : '#58687a';
  ctx.fillRect(6, 7, 12, 3);
  ctx.fillRect(8, 5, 8, 2);

  // Faction flag pole & banner
  ctx.fillStyle = '#f3e6c4';
  ctx.fillRect(17, 1, 1, 9);
  ctx.fillStyle = hexColor;
  ctx.fillRect(18, 1, 5, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(19, 2, 2, 2);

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
