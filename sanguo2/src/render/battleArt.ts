/**
 * 战场装饰：城郭立绘（守方城墙）与水纹。全部程序绘制，纯函数描述布局便于测试。
 */
import type { SpriteBlock } from './units';

export interface Castle3D {
  /** 城墙主体宽度（格数） */
  walls: number;
  /** 城门所在格的行号 */
  gateRow: number;
  /** 城楼高度（格） */
  towers: number;
  /** 是否带护城河 */
  moat: boolean;
}

/**
 * 由战场地形推出城郭外形 [推定]：
 * 城墙格在右侧两列（攻城战），门开在中间行；临水城加护城河。
 */
export function castleShape(
  terrain: string[][],
  opts: { moat?: boolean } = {},
): Castle3D | undefined {
  const rows = terrain.length;
  const cols = terrain[0]?.length ?? 0;
  let firstCityCol = -1;
  let lastCityCol = -1;
  for (let q = 0; q < cols; q++) {
    const any = terrain.some((row) => row[q] === 'city');
    if (any) {
      if (firstCityCol < 0) firstCityCol = q;
      lastCityCol = q;
    }
  }
  if (firstCityCol < 0) return undefined;
  const walls = lastCityCol - firstCityCol + 1;
  return {
    walls,
    gateRow: Math.floor(rows / 2),
    towers: walls >= 2 ? 2 : 1,
    moat: opts.moat ?? false,
  };
}

/** 城郭的像素块（32×40 画布，砖墙 + 城门洞 + 两侧城楼 + 旗） */
export function castleSpriteLayout(factionColor: number, shape: Castle3D): SpriteBlock[] {
  const flag = `#${factionColor.toString(16).padStart(6, '0')}`;
  const out: SpriteBlock[] = [];
  const add = (x: number, y: number, w: number, h: number, color: string) =>
    out.push({ x, y, w, h, color });

  // 城墙基座与砖缝
  add(2, 18, 28, 18, '#b9b3a2');
  add(2, 30, 28, 6, '#8d8779');
  for (let y = 21; y < 36; y += 4) add(3, y, 26, 1, '#8d8779');
  // 垛口
  for (let x = 3; x < 29; x += 4) add(x, 15, 2, 3, '#d6d0be');
  // 城门洞（圆拱：两阶）
  add(13, 25, 7, 11, '#241a12');
  add(14, 23, 5, 2, '#241a12');
  // 城门包边
  add(12, 24, 1, 12, '#6f695a');
  add(20, 24, 1, 12, '#6f695a');
  // 城楼
  const towerX = shape.towers >= 2 ? [1, 25] : [23];
  for (const tx of towerX) {
    add(tx, 8, 6, 10, '#a8a291');
    add(tx, 6, 6, 2, '#5c5a50');
    add(tx + 1, 4, 4, 2, flag);
  }
  // 旗杆与大旗
  add(15, 0, 1, 15, '#f3e6c4');
  add(16, 1, 8, 5, flag);
  add(17, 2, 2, 2, '#ffffff');
  // 护城河
  if (shape.moat) {
    add(0, 37, 32, 3, '#1f4a78');
    add(2, 37, 6, 1, '#4f8fd6');
    add(18, 38, 8, 1, '#4f8fd6');
  }
  return out;
}

const castleCache = new Map<string, string>();

/** 生成城郭 data URL（同 shape 缓存；无 DOM 时返回空串） */
export function getCastleArtUrl(factionColor: number, shape: Castle3D): string {
  const key = `${factionColor}:${shape.walls}:${shape.towers}:${shape.moat ? 1 : 0}`;
  const hit = castleCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 40;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  for (const b of castleSpriteLayout(factionColor, shape)) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  const url = canvas.toDataURL();
  castleCache.set(key, url);
  return url;
}
