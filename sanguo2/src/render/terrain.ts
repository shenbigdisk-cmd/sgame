import type { FieldTerrain } from '@core/types';

/**
 * 战场格子底纹（第十八批）。
 *
 * 原版战场的每一格都靠底纹区分地形：水有波纹、林有树影、山有棱线。
 * 这里全部用 CSS 渐变程序化生成（不引入任何美术素材），随地形给格子铺一层半透明纹理，
 * 压在 `.cell.t-*` 的底色之上，所以部队站上去仍然看得清。
 */
export interface TerrainPainting {
  /** 中文地形名，用于悬停时的小标签 */
  label: string;
  /** CSS `background-image` 值（层叠顺序：先写的在上层） */
  image: string;
  /** 对应的 `background-size`，与 image 的层数一一对应 */
  size: string;
}

const INK = 'rgba(0,0,0,.22)';
const LIGHT = 'rgba(255,255,255,.18)';

const PAINT: Record<FieldTerrain, TerrainPainting> = {
  plain: {
    label: '平地',
    // 稀疏草叶：横向短线
    image: `repeating-linear-gradient(90deg, ${INK} 0 1px, transparent 1px 7px)`,
    size: '7px 7px',
  },
  forest: {
    label: '森林',
    // 树冠阴影：两簇错位圆点，像俯视的树影
    image: `radial-gradient(circle at 30% 30%, rgba(0,0,0,.42) 0 3px, transparent 4px), radial-gradient(circle at 72% 68%, rgba(0,0,0,.34) 0 3px, transparent 4px)`,
    size: '11px 11px, 11px 11px',
  },
  hill: {
    label: '山地',
    // 山棱：45° 斜线台阶
    image: `repeating-linear-gradient(45deg, ${INK} 0 2px, transparent 2px 7px)`,
    size: '10px 10px',
  },
  water: {
    label: '水',
    // 水波：两层错位的浅色横纹，起伏感来自不同周期
    image: `repeating-linear-gradient(0deg, ${LIGHT} 0 1px, transparent 1px 5px), repeating-linear-gradient(90deg, rgba(255,255,255,.10) 0 1px, transparent 1px 9px)`,
    size: '100% 5px, 9px 100%',
  },
  city: {
    label: '城',
    // 砖缝：横竖石块
    image: `repeating-linear-gradient(0deg, ${INK} 0 1px, transparent 1px 8px), repeating-linear-gradient(90deg, ${INK} 0 1px, transparent 1px 16px)`,
    size: '100% 8px, 16px 100%',
  },
  road: {
    label: '道路',
    // 车辙：中间两条淡色压痕
    image: `repeating-linear-gradient(90deg, rgba(0,0,0,.16) 0 4px, transparent 4px 10px)`,
    size: '10px 100%',
  },
  desert: {
    label: '沙地',
    // 沙丘：细密点阵
    image: `radial-gradient(circle at 50% 50%, rgba(0,0,0,.16) 0 1px, transparent 2px)`,
    size: '6px 6px',
  },
};

/** 取某种地形的地面底纹；未知地形退化为平地 */
export function terrainPainting(t: FieldTerrain): TerrainPainting {
  return PAINT[t] ?? PAINT.plain;
}

/** 全部地形按固定顺序列出（供测试与图例核对） */
export const TERRAIN_ORDER: FieldTerrain[] = [
  'plain',
  'forest',
  'hill',
  'water',
  'city',
  'road',
  'desert',
];

/** 战场图例：地形名 + 底纹，按 TERRAIN_ORDER 顺序 */
export function terrainLegend(): TerrainPainting[] {
  return TERRAIN_ORDER.map((t) => PAINT[t]);
}
