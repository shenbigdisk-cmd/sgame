import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import StageClear, { stageClearBonus } from './StageClear';

let root: Root | null = null;
let host: HTMLDivElement | null = null;

beforeAll(() => {
  // @ts-expect-error React act environment flag
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

async function render(wave = 3) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<StageClear wave={wave} champion="WARDEN" bonus={stageClearBonus(wave)} accent="#8fdbe1" />));
  return host;
}

describe('champion stage banner', () => {
  it('names the chassis, the stage and the payout', async () => {
    const el = await render(3);
    expect(el.querySelector('.stage-clear-title')?.textContent).toContain('PREVAILS');
    expect(el.querySelector('.stage-clear-sub')?.textContent).toContain('STAGE 03 CLEARED');
    expect(el.querySelector('.stage-clear-score')?.textContent).toContain('+750');
  });

  it('is announced to assistive technology without stealing focus', async () => {
    const el = await render();
    const banner = el.querySelector('.stage-clear')!;
    expect(banner.getAttribute('aria-live')).toBe('polite');
    // it overlays a live arena, so it must not intercept the mouse and must
    // not offer anything clickable that would need it
    expect(el.querySelector('button')).toBeNull();
    const css = readFileSync(`${process.cwd()}/src/components/console.css`, 'utf8');
    const rule = css.slice(css.indexOf('.stage-clear {'), css.indexOf('.stage-clear-frame {'));
    expect(rule).toContain('pointer-events: none');
  });

  it('pays the same clear bonus the engine awards', () => {
    expect(stageClearBonus(1)).toBe(250);
    expect(stageClearBonus(7)).toBe(1750);
    expect(stageClearBonus(0)).toBe(0);
    expect(stageClearBonus(-3)).toBe(0);
  });
});
