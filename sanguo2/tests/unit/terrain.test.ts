import { describe, expect, it } from 'vitest';
import { TERRAIN_ORDER, terrainLegend, terrainPainting } from '@render/terrain';
import type { FieldTerrain } from '@core/types';

describe('战场地形底纹', () => {
  it('七种地形各有独立底纹', () => {
    const images = new Set(TERRAIN_ORDER.map((t) => terrainPainting(t).image));
    expect(TERRAIN_ORDER).toHaveLength(7);
    expect(images.size).toBe(7);
  });

  it('水有波纹、林有树影、山有棱线，且层数与 size 对齐', () => {
    const water = terrainPainting('water');
    expect(water.label).toBe('水');
    expect(water.image).toContain('repeating-linear-gradient');
    expect(water.size.split(',').length).toBe(water.image.split(/\),\s*(?=[a-z])/).length);

    expect(terrainPainting('forest').image).toContain('radial-gradient');
    expect(terrainPainting('hill').image).toContain('45deg');
  });

  it('图例按固定顺序覆盖全部地形，未知地形退化为平地', () => {
    const legend = terrainLegend();
    expect(legend.map((p) => p.label)).toEqual([
      '平地',
      '森林',
      '山地',
      '水',
      '城',
      '道路',
      '沙地',
    ]);
    expect(terrainPainting('void' as FieldTerrain).label).toBe('平地');
  });
});
