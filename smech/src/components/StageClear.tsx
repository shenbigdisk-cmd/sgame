import type { CSSProperties } from 'react';
import { Icon } from './Icons';

interface Props {
  /** stage number that was just won */
  wave: number;
  /** chassis short name, e.g. "WARDEN" */
  champion: string;
  /** points banked for the clear */
  bonus: number;
  accent: string;
}

/**
 * Glory paid per cleared stage. Mirrors the engine's `wave * 250` clear bonus;
 * the HUD does not carry the payout separately, and a stale number would be
 * worse than a rule stated once, here.
 */
export function stageClearBonus(wave: number): number {
  return Math.max(0, Math.round(wave)) * 250;
}

/**
 * The champion stage.
 *
 * Between the last kill and the reward draft there is a ~3 second beat where
 * the player has nothing to do but watch. This is what fills it: the chassis
 * named, the round banked, and a countdown to the draft, laid over the arena so
 * the victory gesture on the mech stays visible underneath.
 */
export default function StageClear({ wave, champion, bonus, accent }: Props) {
  return (
    <div className="stage-clear" aria-live="polite" style={{ '--clear-accent': accent } as CSSProperties}>
      <div className="stage-clear-frame">
        <span className="stage-clear-kicker">THE IRON COLOSSEUM</span>
        <h2 className="stage-clear-title">
          <span>{champion}</span> PREVAILS
        </h2>
        <p className="stage-clear-sub">
          STAGE {String(wave).padStart(2, '0')} CLEARED
        </p>
        <div className="stage-clear-score">
          <Icon name="coin" size={16} />
          <strong>+{bonus.toLocaleString()}</strong>
          <span>GLORY</span>
        </div>
        <span className="stage-clear-next">
          {/* the countdown the cockpit already shows is the same one this
              banner rides on; naming the draft here tells the player what the
              beat is FOR instead of just that it is happening */}
          DRAFT OPENS WHEN THE ARENA SETTLES
        </span>
      </div>
    </div>
  );
}
