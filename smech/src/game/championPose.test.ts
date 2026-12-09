import { describe, expect, it } from 'vitest';
import {
  CHAMPION_FALL,
  CHAMPION_HOLD,
  CHAMPION_RISE,
  championGesture,
  championGestureFromCountdown,
} from './championPose';

describe('victory gesture', () => {
  it('is still at the moment of the kill and rises right after', () => {
    expect(championGesture(0)).toBe(0);
    const early = championGesture(CHAMPION_RISE * 0.4);
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(1);
  });

  it('holds the raised pose through the stage-clear beat', () => {
    for (const t of [CHAMPION_RISE, CHAMPION_RISE + 0.4, CHAMPION_RISE + CHAMPION_HOLD - 0.01]) {
      expect(championGesture(t)).toBeCloseTo(1.08, 2);
    }
  });

  it('settles fully back to the combat stance before the draft', () => {
    expect(championGesture(CHAMPION_RISE + CHAMPION_HOLD + CHAMPION_FALL)).toBeCloseTo(0, 5);
    expect(championGesture(10)).toBe(0);
  });

  it('never overshoots enough to break the arms', () => {
    for (let t = 0; t < 4; t += 0.01) {
      const g = championGesture(t);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1.08);
    }
  });

  it('derives elapsed time from the HUD countdown the engine already has', () => {
    const total = CHAMPION_RISE + CHAMPION_HOLD + CHAMPION_FALL;
    expect(championGestureFromCountdown(0, total)).toBe(0);
    // the moment the clear lands, elapsed is zero
    expect(championGestureFromCountdown(total, total)).toBe(0);
    // at the end of the rise the arms are just about fully up (the overshoot
    // itself happens in the middle of the rise and has decayed by then)
    expect(championGestureFromCountdown(total - CHAMPION_RISE, total)).toBeCloseTo(1, 2);
    // no countdown, no gesture, even if the caller passes nonsense
    expect(championGestureFromCountdown(-1, total)).toBe(0);
  });
});
