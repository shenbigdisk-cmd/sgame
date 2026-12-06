// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { render } from 'preact';
import { App } from '@ui/App';
import {
  activeBattle,
  battleAutoResolve,
  game,
  issueCommand,
  playerMarch,
  selectedCityId,
  selectedDetailId,
  showRank,
  showHelp,
  startNewGame,
} from '@client/store';
import { cityGenerals } from '@core/selectors';
import type { FactionId } from '@core/types';

it('UI 可渲染主界面、城池面板与帮助弹窗', () => {
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.textContent).toContain('霸王的大陆');

  const mine = game.value.cities.find((c) => c.ownerId === game.value.factions.find((f) => f.isPlayer)!.id)!;
  selectedCityId.value = mine.id;
  render(<App />, host);
  expect(host.querySelector('.city-head')).not.toBeNull();
  expect(host.querySelectorAll('.officers li').length).toBeGreaterThan(0);

  showHelp.value = true;
  render(<App />, host);
  expect(host.querySelector('.modal')).not.toBeNull();
  showHelp.value = false;
});

it('从界面发出开发命令会提升产业并消耗命令书', () => {
  startNewGame(0 as FactionId, 1234);
  const mine = game.value.cities.find((c) => c.ownerId === game.value.factions.find((f) => f.isPlayer)!.id)!;
  selectedCityId.value = mine.id;
  const g = cityGenerals(game.value, mine.id)[0]!;
  const before = mine.industry;
  const r = issueCommand({ type: 'develop', cityId: mine.id, generalId: g.id, kind: 'industry' });
  expect(r.ok).toBe(true);
  expect(game.value.cities[mine.id]!.industry).toBeGreaterThan(before);
});

it('结束回合后进入下个月', () => {
  startNewGame(3 as FactionId, 4321);
  const d0 = { ...game.value.date };
  const r = issueCommand({ type: 'endTurn' });
  expect(r.ok).toBe(true);
  const d1 = game.value.date;
  expect(d1.month !== d0.month || d1.year !== d0.year).toBe(true);
});

it('出征后进入战场界面并可逐日推进', () => {
  startNewGame(0 as FactionId, 777);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const from = game.value.factions[pf.id]!.capitalId;
  const gens = cityGenerals(game.value, from);
  selectedCityId.value = from;
  const target = 5; // 咸阳
  const r = playerMarch(from, target as never, gens.map((g) => g.id), 1500, 0);
  expect(r.ok).toBe(true);
  expect(activeBattle.value).not.toBeNull();

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.querySelector('.battle-overlay')).not.toBeNull();
  expect(host.querySelectorAll('.cell').length).toBeGreaterThan(10);

  battleAutoResolve();
  expect(activeBattle.value).toBeNull();
});

it('连续 14 个月：AI 行动、玩家战斗自动结算、势力此消彼长', () => {
  startNewGame(0 as FactionId, 2024);
  for (let m = 0; m < 14; m++) {
    const r = issueCommand({ type: 'endTurn' });
    expect(r.ok).toBe(true);
    let guard = 0;
    while (activeBattle.value && guard++ < 5) {
      battleAutoResolve();
    }
    if (game.value.phase === 'over') break;
  }
  const totalCities = game.value.cities.filter((c) => c.ownerId !== undefined).length;
  expect(totalCities).toBeLessThanOrEqual(30);
  expect(game.value.factions.filter((f) => f.alive).length).toBeGreaterThan(0);
});

it('势力一览与武将详情可打开', () => {
  startNewGame(3 as FactionId, 4321);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  showRank.value = true;
  render(<App />, host);
  expect(host.querySelector('.rank-table')).not.toBeNull();
  expect(host.querySelectorAll('.rank-table tbody tr').length).toBeGreaterThanOrEqual(4);
  showRank.value = false;

  selectedDetailId.value = game.value.generals.find((g) => g.status === 'active')!.id;
  render(<App />, host);
  expect(host.querySelector('.detail-bars')).not.toBeNull();
  expect(host.textContent).toContain('经验');
  selectedDetailId.value = null;
});
