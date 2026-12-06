import { get, keys, set, del } from 'idb-keyval';
import type { GameState } from '@core/types';
import { factionCities } from '@core/selectors';

export const SAVE_SCHEMA = 3;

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
    throw new Error('Invalid save file');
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

export async function saveToSlot(slot: string, s: GameState): Promise<SaveSummary> {
  const summary = summarize(slot, s);
  const record: SaveRecord = {
    schema: s.schema,
    summary,
    json: JSON.stringify(s),
  };
  await set(`save:${slot}`, record);
  return summary;
}

export async function loadFromSlot(slot: string): Promise<GameState | null> {
  const rec = await get<SaveRecord>(`save:${slot}`);
  if (!rec) return null;
  return migrateSave(JSON.parse(rec.json));
}

export async function listSaves(): Promise<SaveSummary[]> {
  const allKeys = await keys();
  const out: SaveSummary[] = [];
  for (const k of allKeys) {
    if (typeof k === 'string' && k.startsWith('save:')) {
      const rec = await get<SaveRecord>(k);
      if (rec?.summary) out.push(rec.summary);
    }
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteSaveSlot(slot: string): Promise<void> {
  await del(`save:${slot}`);
}

export function exportSaveString(s: GameState): string {
  return JSON.stringify(s, null, 2);
}

export function importSaveString(raw: string): GameState {
  return migrateSave(JSON.parse(raw));
}
