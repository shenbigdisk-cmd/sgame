import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Two places used to say the same thing at the same moment: the cockpit's
 * Notice line ("Stage clear · draft in 3s") and the champion banner. The banner
 * carries the countdown's meaning now, so this pins that the HUD keeps the
 * beat quiet and leaves the announcement to the overlay — otherwise the player
 * gets the same sentence twice, in two fonts, over a victory gesture.
 */
describe('stage-clear announcement', () => {
  const hud = readFileSync(`${process.cwd()}/src/components/HUD.tsx`, 'utf8');

  it('does not repeat the clear countdown the champion banner shows', () => {
    expect(hud).not.toMatch(/Stage clear · draft in/);
  });

  it('still names the extraction window, which the banner never shows', () => {
    // salvage windows are a different, actionable beat: the player can leave
    expect(hud).toMatch(/Extract ↵/);
  });
});
