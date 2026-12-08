import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FRESH_ONBOARDING,
  ONBOARDING_STORAGE_KEY,
  TIPS,
  TRAINING_WAVES,
  completeOnboarding,
  loadOnboarding,
  menuNudges,
  saveOnboarding,
  tipFor,
} from './onboarding';

const base = {
  wave: 1,
  hasMoved: false,
  hasFired: false,
  hasUsedOrdnance: false,
  crateInbound: false,
  seen: {},
};

describe('first-run onboarding', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts pending on a fresh profile', () => {
    const state = loadOnboarding();
    expect(state.pending).toBe(true);
    expect(state.seen).toEqual({});
  });

  it('survives a round trip and stays retired once completed', () => {
    saveOnboarding(completeOnboarding(FRESH_ONBOARDING));
    expect(loadOnboarding().pending).toBe(false);
  });

  it('ignores malformed storage instead of throwing', () => {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '{"pending":');
    expect(loadOnboarding()).toEqual({ ...FRESH_ONBOARDING });
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '"nonsense"');
    expect(loadOnboarding().pending).toBe(true);
  });

  it('teaches in the order a pilot actually needs', () => {
    // nothing yet: how to move
    expect(tipFor(base)).toBe('move');
    // moving, not shooting
    expect(tipFor({ ...base, hasMoved: true })).toBe('fire');
    // shooting, but the ordnance racks are still untouched
    expect(tipFor({ ...base, hasMoved: true, hasFired: true })).toBe('ordnance');
    // ordnance spent and a crate is on the field
    expect(
      tipFor({ ...base, hasMoved: true, hasFired: true, hasUsedOrdnance: true, crateInbound: true }),
    ).toBe('rearm');
  });

  it('never repeats a tip it has already shown', () => {
    // `fire` waits for movement, so the seen-flag alone must not unlock it
    expect(tipFor({ ...base, seen: { move: true } })).toBe(null);
    expect(tipFor({ ...base, hasMoved: true, seen: { move: true } })).toBe('fire');
    expect(
      tipFor({ ...base, hasMoved: true, hasFired: true, seen: { move: true, fire: true } }),
    ).toBe('ordnance');
  });

  it('stays quiet once the basics are covered', () => {
    expect(
      tipFor({ ...base, hasMoved: true, hasFired: true, hasUsedOrdnance: true }),
    ).toBe(null);
  });

  it('every tip has a short, actionable body', () => {
    for (const tip of Object.values(TIPS)) {
      expect(tip.title.length).toBeGreaterThan(0);
      expect(tip.detail.length).toBeLessThan(110);
      expect(tip.detail.endsWith('.')).toBe(true);
    }
  });

  it('nudges at the deeper systems only after the guided run', () => {
    expect(menuNudges(false, false, false)).toEqual([]);
    expect(menuNudges(true, false, false)).toEqual(['campaign', 'forge']);
    expect(menuNudges(true, true, true)).toEqual([]);
  });

  it('the guided run is short enough to finish', () => {
    expect(TRAINING_WAVES).toBeGreaterThanOrEqual(2);
    expect(TRAINING_WAVES).toBeLessThanOrEqual(5);
  });
});

describe('boot screen', () => {
  /**
   * The game is one inlined multi-megabyte bundle, so the boot screen has to
   * be static markup that paints before any script runs. If it ever moves into
   * React it stops doing its job.
   */
  it('ships inside index.html, styled from the head', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    // the element lives in the body
    expect(html.indexOf('id="boot"')).toBeGreaterThan(html.indexOf('<body'));
    // its styles must be in the head: a stylesheet fetched later would let the
    // boot screen flash unstyled before it could cover anything
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain('#boot');
    // the module that boots the app must be deferred and in the body, so it
    // cannot block the boot screen from being parsed and painted
    const body = html.slice(html.indexOf('<body'));
    expect(body).toContain('src="/src/main.tsx"');
    expect(head).not.toContain('src="/src/main.tsx"');
    // and it is self-contained: no external stylesheet or font may be required
    const bootBlock = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
    expect(bootBlock).not.toContain('@import');
  });

  it('is dismissed by the app once React has painted', () => {
    const main = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8');
    expect(main).toContain("getElementById('boot')");
    expect(main).toContain('is-done');
  });
});
