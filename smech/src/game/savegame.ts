/**
 * Save-file management.
 *
 * The game keeps five independent saves (settings, garage, campaign, records
 * and the first-run flag) with no shared registry, and every one of them is
 * written defensively but never removable. A player who spends themselves into
 * a dead end — no credits, no mechs, a campaign setback already committed to
 * storage — had no escape short of clearing browser data for the whole site.
 *
 * This module owns the list of keys so a reset cannot miss one, and a new save
 * type added later has one obvious place to register itself.
 */
import { CAMPAIGN_STORAGE_KEY } from './campaign';
import { GARAGE_STORAGE_KEY, LEGACY_GARAGE_STORAGE_KEY } from './garage';
import { ONBOARDING_STORAGE_KEY } from './onboarding';
import { RECORDS_STORAGE_KEY } from './records';

/**
 * Everything a reset clears: campaign, garage (both formats), records and the
 * first-run flag.
 *
 * Settings are deliberately absent. A player who resets because a save went bad
 * should not also lose their FOV, volume and quality — those are preferences,
 * not progress, and the settings panel has its own "restore defaults" button
 * for when they are the thing that needs replacing.
 */
export const SAVE_KEYS: readonly string[] = [
  CAMPAIGN_STORAGE_KEY,
  GARAGE_STORAGE_KEY,
  LEGACY_GARAGE_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  RECORDS_STORAGE_KEY,
];


export function resetAllProgress(): { cleared: number; failed: boolean } {
  if (typeof localStorage === 'undefined') return { cleared: 0, failed: false };
  let cleared = 0;
  let failed = false;
  for (const key of SAVE_KEYS) {
    try {
      if (localStorage.getItem(key) !== null) cleared++;
      localStorage.removeItem(key);
    } catch {
      failed = true;
    }
  }
  return { cleared, failed };
}
