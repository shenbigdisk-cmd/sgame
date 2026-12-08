/**
 * The victory gesture.
 *
 * A stage clear used to be a HUD line and a noise: the arena kept running for
 * ~2.8 seconds with the mech standing exactly as it was, holding the same aim
 * it used to kill the last hostile. This module is the pose that fills that
 * beat — arms driven up, chest open, head lifted — expressed as a single
 * scalar the rig already understands, so it costs nothing per frame and can be
 * tested without a renderer.
 */

/** How long the gesture takes to build, at full strength. */
export const CHAMPION_RISE = 0.55;
/** How long it holds before easing back into combat stance. */
export const CHAMPION_HOLD = 1.9;
/** Ease-out after the hold, ending with the draft on screen. */
export const CHAMPION_FALL = 0.7;

/**
 * 0..1 strength of the victory gesture.
 *
 * Rises quickly with a slight overshoot (a fist punched up, not a slow
 * stretch), holds while the player is reading "stage cleared", then sinks back.
 * Fed `victoryCountdown`, which counts down from STAGE_CLEAR_DELAY.
 */
export function championGesture(elapsed: number): number {
  if (elapsed <= 0) return 0;
  if (elapsed < CHAMPION_RISE) {
    // ease-out with a small overshoot, clamped so the arms never hyperextend
    const t = elapsed / CHAMPION_RISE;
    const eased = 1 - (1 - t) * (1 - t) * (1 - t);
    const overshoot = Math.sin(t * Math.PI) * 0.12;
    return Math.min(1.08, eased + overshoot);
  }
  if (elapsed < CHAMPION_RISE + CHAMPION_HOLD) return 1.08;
  const t = Math.min(1, (elapsed - CHAMPION_RISE - CHAMPION_HOLD) / CHAMPION_FALL);
  // ease-in-out back to the ready stance
  const eased = t * t * (3 - 2 * t);
  return 1.08 * (1 - eased);
}

/**
 * Strength of the raised-arm pose, from the countdown the HUD already carries.
 *
 * `victoryCountdown` ticks down from a known delay; elapsed is what the pose
 * needs. Kept here so the engine does not have to remember the arithmetic.
 */
export function championGestureFromCountdown(countdown: number, total: number): number {
  if (countdown <= 0) return 0;
  return championGesture(Math.max(0, total - countdown));
}
