import { get, keys, set, del } from 'idb-keyval';
import type { GameState } from '@core/types';
import { factionCities } from '@core/selectors';

export const SAVE_SCHEMA = 4;

export interface SaveSummary {
  slot: string;
  savedAt: number;
  year: number;
  month: number;
  playerFactionKey: string;
  cityCount: number;
}

export interface SaveRecord {
  schema: number;
  summary: SaveSummary;
  json: string;
}

export function migrateSave(raw: unknown): GameState {
  const s = raw as GameState;
  if (!s || typeof s !== 'object' || typeof s.schema !== 'number') {
    throw new Error('存档无效');
  }
  if (s.schema !== SAVE_SCHEMA) {
    throw new Error('存档版本不兼容');
  }
  return s;
}

function summarize(slot: string, s: GameState): SaveSummary {
  const pf = s.factions.find((f) => f.isPlayer);
  return {
    slot,
    savedAt: Date.now(),
    year: s.date.year,
    month: s.date.month,
    playerFactionKey: pf?.key ?? 'unknown',
    cityCount: pf ? factionCities(s, pf.id).length : 0,
  };
}

/** 无 IndexedDB（隐私模式 / 测试）时的内存兜底 */
const memory = new Map<string, SaveRecord>();
const hasIdb = (): boolean => typeof indexedDB !== 'undefined';

export async function saveToSlot(slot: string, s: GameState): Promise<SaveSummary> {
  const summary = summarize(slot, s);
  const record: SaveRecord = { schema: s.schema, summary, json: JSON.stringify(s) };
  if (hasIdb()) {
    try {
      await set(`save:${slot}`, record);
      return summary;
    } catch {
      /* 落到内存 */
    }
  }
  memory.set(`save:${slot}`, record);
  return summary;
}

export async function loadFromSlot(slot: string): Promise<GameState | null> {
  let rec: SaveRecord | undefined;
  if (hasIdb()) {
    try {
      rec = await get<SaveRecord>(`save:${slot}`);
    } catch {
      rec = undefined;
    }
  }
  rec ??= memory.get(`save:${slot}`);
  if (!rec) return null;
  return migrateSave(JSON.parse(rec.json));
}

export async function listSaves(): Promise<SaveSummary[]> {
  const out: SaveSummary[] = [];
  if (hasIdb()) {
    try {
      const allKeys = await keys();
      for (const k of allKeys) {
        if (typeof k === 'string' && k.startsWith('save:')) {
          const rec = await get<SaveRecord>(k);
          if (rec?.summary) out.push(rec.summary);
        }
      }
    } catch {
      /* 忽略 */
    }
  }
  for (const rec of memory.values()) {
    if (!out.some((s) => s.slot === rec.summary.slot)) out.push(rec.summary);
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteSaveSlot(slot: string): Promise<void> {
  memory.delete(`save:${slot}`);
  if (!hasIdb()) return;
  try {
    await del(`save:${slot}`);
  } catch {
    /* 忽略 */
  }
}

export function exportSaveString(s: GameState): string {
  return JSON.stringify(s, null, 2);
}

export function importSaveString(raw: string): GameState {
  return migrateSave(JSON.parse(raw));
}
