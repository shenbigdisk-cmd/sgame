import { describe, expect, it } from 'vitest';
import {
  SAVE_SCHEMA,
  deleteSaveSlot,
  exportSaveString,
  importSaveString,
  listSaves,
  loadFromSlot,
  migrateSave,
  saveToSlot,
} from '@client/save';
import { createInitialState, START_SCENARIO } from '@content/load';
import type { FactionId } from '@core/types';

describe('存档', () => {
  it('存/读往返保持状态一致', async () => {
    const s = createInitialState(START_SCENARIO, 777, 1 as FactionId, 2);
    const summary = await saveToSlot('unit-slot', s);
    expect(summary.year).toBe(s.date.year);
    expect(summary.month).toBe(s.date.month);
    expect(summary.cityCount).toBeGreaterThan(0);

    const loaded = await loadFromSlot('unit-slot');
    expect(loaded).not.toBeNull();
    expect(loaded!.seed).toBe(s.seed);
    expect(loaded!.cities.length).toBe(30);
    expect(loaded!.factions.find((f) => f.isPlayer)!.key).toBe('caocao');
    await deleteSaveSlot('unit-slot');
    expect(await loadFromSlot('unit-slot')).toBeNull();
  });

  it('列表按时间倒序并带摘要', async () => {
    const a = createInitialState(START_SCENARIO, 1, 0 as FactionId, 1);
    const b = createInitialState(START_SCENARIO, 2, 2 as FactionId, 1);
    await saveToSlot('slot-a', a);
    await new Promise((r) => setTimeout(r, 2));
    await saveToSlot('slot-b', b);
    const list = await listSaves();
    const mine = list.filter((x) => x.slot.startsWith('slot-'));
    expect(mine.length).toBeGreaterThanOrEqual(2);
    expect(mine[0]!.savedAt).toBeGreaterThanOrEqual(mine[mine.length - 1]!.savedAt);
    await deleteSaveSlot('slot-a');
    await deleteSaveSlot('slot-b');
  });

  it('导出 / 导入 JSON 字符串', () => {
    const s = createInitialState(START_SCENARIO, 31, 3 as FactionId, 1);
    const text = exportSaveString(s);
    expect(text).toContain('"schema"');
    const back = importSaveString(text);
    expect(back.seed).toBe(s.seed);
    expect(back.date).toEqual(s.date);
  });

  it('拒绝不兼容或损坏的存档', () => {
    expect(() => migrateSave(null)).toThrow();
    expect(() => migrateSave({})).toThrow();
    expect(() => migrateSave({ schema: SAVE_SCHEMA + 1 })).toThrow(/版本/);
    expect(() => importSaveString('not json')).toThrow();
  });
});

it('自动存档可被读取并继续进度（日期一致）', async () => {
  const { saveToSlot, loadFromSlot } = await import('@client/save');
  const { createInitialState, START_SCENARIO } = await import('@content/load');
  const s = createInitialState(START_SCENARIO, 8801);
  s.date.year = 195;
  s.date.month = 7;
  await saveToSlot('autosave', s);
  const back = await loadFromSlot('autosave');
  expect(back).not.toBeNull();
  expect(back!.date.year).toBe(195);
  expect(back!.date.month).toBe(7);
});

it('208 剧本的存档可往返（剧本 ID 与年份保留）', async () => {
  const { createInitialState } = await import('@content/load');
  const { exportSaveString, importSaveString } = await import('@client/save');
  const s = createInitialState('208-redcliffs', 777, 0 as never, 2);
  const back = importSaveString(exportSaveString(s));
  expect(back.scenarioId).toBe('208-redcliffs');
  expect(back.date.year).toBe(208);
  expect(back.difficulty).toBe(2);
});
