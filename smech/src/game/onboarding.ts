/**
 * First-run onboarding.
 *
 * The game ships 64 upgrades, 63 forge components, 95 campaign stages and 15
 * hostile kinds, and none of it is discoverable from a cockpit view. Rather
 * than a tutorial screen players click through, the first run is a short
 * scripted sortie and the hints appear *in* the cockpit, one at a time, tied
 * to the mechanic they describe.
 *
 * Everything here is pure state so it can be tested without a renderer.
 */

export const ONBOARDING_STORAGE_KEY = 'steel-horizon:onboarding:v1';

/** How many waves the guided first run lasts before it hands over. */
export const TRAINING_WAVES = 3;

export type TipId =
  | 'move'
  | 'fire'
  | 'ordnance'
  | 'rearm'
  | 'forge'
  | 'campaign';

export interface Tip {
  id: TipId;
  /** short imperative headline */
  title: string;
  /** one sentence, kept under a cockpit line */
  detail: string;
  /** which control the tip is teaching, for the key hint */
  keys?: string;
}

export const TIPS: Record<TipId, Tip> = {
  move: {
    id: 'move',
    title: 'MOVE',
    detail: 'WASD drives, mouse aims. Hold SHIFT to boost.',
    keys: 'WASD',
  },
  fire: {
    id: 'fire',
    title: 'FIRE',
    detail: 'Left click fires the primary. Right click is the heavy secondary.',
    keys: 'LMB',
  },
  ordnance: {
    id: 'ordnance',
    title: 'ORDNANCE',
    detail: 'Q and E are limited-charge weapons. Spend them — they do not bank.',
    keys: 'Q / E',
  },
  rearm: {
    id: 'rearm',
    title: 'REARM',
    detail: 'Field crates and each new stage refill Q and E. Watch for the drop.',
  },
  forge: {
    id: 'forge',
    title: 'THE FORGE',
    detail: 'The hangar builds mechs part by part, and sells them for credits.',
  },
  campaign: {
    id: 'campaign',
    title: 'THE CAMPAIGN',
    detail: 'The campaign is 95 hand-built stages with objectives, not just waves.',
  },
};

export interface OnboardingState {
  /** the guided first run has not been played yet */
  pending: boolean;
  /** scratch flags for tips that are not tied to a wave number */
  seen: Partial<Record<TipId, boolean>>;
}

export const FRESH_ONBOARDING: OnboardingState = { pending: true, seen: {} };

export function loadOnboarding(): OnboardingState {
  if (typeof localStorage === 'undefined') return { ...FRESH_ONBOARDING };
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return { ...FRESH_ONBOARDING };
    const parsed = JSON.parse(raw) as Partial<OnboardingState> | null;
    if (!parsed || typeof parsed !== 'object') return { ...FRESH_ONBOARDING };
    return {
      pending: parsed.pending !== false,
      seen: parsed.seen && typeof parsed.seen === 'object' ? { ...parsed.seen } : {},
    };
  } catch {
    return { ...FRESH_ONBOARDING };
  }
}

export function saveOnboarding(state: OnboardingState) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage may be unavailable (private mode / embedded webviews) */
  }
}

/** The first run is over; never offer it again. */
export function completeOnboarding(state: OnboardingState): OnboardingState {
  return { ...state, pending: false };
}

/**
 * Which tip to show, given the state of the run.
 *
 * Ordered by what a new player needs *now*: control the mech, shoot something,
 * then learn that Q/E are finite. Returns null when nothing is due, so the
 * cockpit stays clean.
 */
export function tipFor(input: {
  /** waves cleared so far in the training run */
  wave: number;
  /** the mech has moved at least once */
  hasMoved: boolean;
  /** the primary weapon has been fired at least once */
  hasFired: boolean;
  /** the player has fired a Q/E charge */
  hasUsedOrdnance: boolean;
  /** a rearm crate is on the field */
  crateInbound: boolean;
  seen: Partial<Record<TipId, boolean>>;
}): TipId | null {
  const due = (id: TipId) => !input.seen[id];
  if (due('move') && !input.hasMoved) return 'move';
  if (due('fire') && input.hasMoved && !input.hasFired) return 'fire';
  if (due('ordnance') && input.hasFired && !input.hasUsedOrdnance && input.wave >= 1) return 'ordnance';
  if (due('rearm') && input.hasUsedOrdnance && input.crateInbound) return 'rearm';
  return null;
}

/** Hints shown on the menu once the training run is finished. */
export function menuNudges(completedTraining: boolean, hasCampaignProgress: boolean, hasForgeBuild: boolean): TipId[] {
  if (!completedTraining) return [];
  const out: TipId[] = [];
  if (!hasCampaignProgress) out.push('campaign');
  if (!hasForgeBuild) out.push('forge');
  return out;
}
