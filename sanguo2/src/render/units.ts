/**
 * 战场「部队」小图：按兵种（步 / 弓 / 骑）与阵营色程序绘制 16×16 点阵小人。
 * 布局用纯函数描述，便于单测；渲染只负责把方块画到 canvas。
 */

export type UnitBranch = 'inf' | 'archer' | 'cav';

export interface SpriteBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

/** 兵种主色与点缀：步兵持盾、弓兵持弓、骑兵有马 */
const BRANCH_COLORS: Record<UnitBranch, { body: string; accent: string; skin: string }> = {
  inf: { body: '#c8bfa8', accent: '#7d8ba0', skin: '#f0c49a' },
  archer: { body: '#4f7f5a', accent: '#d9b26a', skin: '#f0c49a' },
  cav: { body: '#8b6b3f', accent: '#e8c15c', skin: '#f0c49a' },
};

function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/** 纯函数：16×16 画布上的像素块（含阵营色旗帜与阴影） */
export function unitSpriteLayout(
  branch: UnitBranch,
  factionColor: number,
  facing: 'left' | 'right' = 'right',
): SpriteBlock[] {
  const c = BRANCH_COLORS[branch];
  const flag = hex(factionColor);
  const out: SpriteBlock[] = [];
  const add = (x: number, y: number, w: number, h: number, color: string) =>
    out.push({ x, y, w, h, color });

  // 脚下阴影
  add(2, 14, 12, 2, 'rgba(0,0,0,0.45)');

  if (branch === 'cav') {
    // 马身 + 马头 + 四蹄
    add(2, 9, 11, 4, c.body);
    add(12, 6, 3, 4, c.body);
    add(13, 5, 2, 2, c.body);
    add(3, 13, 1, 2, '#4a3722');
    add(6, 13, 1, 2, '#4a3722');
    add(10, 13, 1, 2, '#4a3722');
    add(12, 13, 1, 2, '#4a3722');
    // 骑手
    add(6, 4, 4, 4, c.skin);
    add(5, 3, 6, 2, flag);
    add(6, 8, 4, 2, c.accent);
  } else {
    // 身体与腿
    add(6, 7, 5, 6, c.body);
    add(6, 13, 2, 2, '#3a2a1a');
    add(9, 13, 2, 2, '#3a2a1a');
    // 头
    add(7, 2, 4, 4, c.skin);
    add(6, 1, 6, 2, flag); // 头巾用阵营色
    // 兵种道具
    if (branch === 'inf') {
      add(3, 6, 2, 7, c.accent); // 盾
      add(11, 5, 1, 8, '#e8e0cc'); // 枪
    } else {
      add(11, 4, 1, 9, '#6b4a2a'); // 弓身
      add(11, 3, 1, 1, c.accent);
      add(11, 12, 1, 1, c.accent);
    }
  }

  // 阵营小旗（画布右上角）
  add(14, 0, 1, 5, '#f3e6c4');
  add(14, 0, 2, 3, flag);

  if (facing === 'left') {
    return out.map((b) => ({ ...b, x: 15 - b.x - (b.w - 1) }));
  }
  return out;
}

const cache = new Map<string, string>();

/** 生成 data URL（同 key 缓存；无 DOM 环境返回空串） */
export function getUnitSpriteUrl(branch: UnitBranch, factionColor: number): string {
  const key = `${branch}:${factionColor}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const S = 16;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  for (const b of unitSpriteLayout(branch, factionColor)) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  const url = canvas.toDataURL();
  cache.set(key, url);
  return url;
}

/** 由兵种配比推主力兵种（弓 / 骑 需过半才算，其余算步兵） */
export function dominantBranch(mix: { inf: number; archer: number; cav: number }): UnitBranch {
  const total = mix.inf + mix.archer + mix.cav || 1;
  if (mix.cav * 2 >= total && mix.cav > 0) return 'cav';
  if (mix.archer * 2 >= total && mix.archer > 0) return 'archer';
  return 'inf';
}
