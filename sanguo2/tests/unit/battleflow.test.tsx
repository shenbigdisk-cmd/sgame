// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  activeBattle,
  activeDuel,
  battleAutoResolve,
  battleEndDay,
  battleRetreat,
  battleWait,
  closeDuel,
  duelMove,
  game,
  playerBattleSide,
  playerMarch,
  selectedCityId,
  startDuelDirect,
  startNewGame,
} from '@client/store';
import { cityGenerals } from '@core/selectors';
import { hexDist } from '@core/hex';
import type { FactionId } from '@core/types';

function beginSiege(seed = 4242) {
  startNewGame(0 as FactionId, seed);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const from = pf.capitalId;
  selectedCityId.value = from;
  const gens = cityGenerals(game.value, from);
  playerMarch(
    from,
    5 as never,
    gens.map((g) => g.id),
    800,
    0,
  );
  return { pf, from, gens };
}

describe('战斗流程', () => {
  it('出征进入战场，可待机 / 推进日期', () => {
    beginSiege(4301);
    const b = activeBattle.value!;
    expect(b).not.toBeNull();
    expect(playerBattleSide.value).toBe('attacker');
    const day0 = b.day;
    battleWait();
    battleEndDay();
    expect(activeBattle.value!.day).toBe(day0 + 1);
  });

  it('撤退后守方获胜并回到内政', () => {
    beginSiege(4302);
    battleRetreat();
    expect(activeBattle.value).toBeNull();
    expect(game.value.phase).toBe('orders');
  });

  it('自动作战可在 30 日内结束战斗并接管城池', () => {
    beginSiege(4303);
    const target = activeBattle.value!.cityId;
    battleAutoResolve();
    expect(activeBattle.value).toBeNull();
    expect(game.value.cities[target]!.ownerId).toBe(
      game.value.factions.find((f) => f.isPlayer)!.id,
    );
  });

  it('单挑：可发起、推进到分出胜负、返回战场', () => {
    beginSiege(4304);
    const b = activeBattle.value!;
    const mine = b.units.filter((u) => u.side === 'attacker' && u.troops > 0);
    const foe = b.units.filter((u) => u.side === 'defender' && u.troops > 0);
    startDuelDirect(mine[0]!.generalId, foe[0]!.generalId);
    expect(activeDuel.value).not.toBeNull();
    for (let i = 0; i < 40 && !activeDuel.value?.state.winner; i++) duelMove('attack');
    expect(activeDuel.value?.state.winner).toBeDefined();
    closeDuel();
    expect(activeDuel.value).toBeNull();
    // 单挑落败方部队已溃散；若战斗尚未结束应仍可继续
    if (activeBattle.value) {
      battleAutoResolve();
      expect(activeBattle.value).toBeNull();
    }
    expect(game.value.phase).toBe('orders');
  });
});

it('点击敌军格子会攻击该目标（而不是「最近」的）', async () => {
  beginSiege();
  const store = await import('@client/store');
  const battle = store.activeBattle.value!;
  const mine = battle.units.find((u) => u.side === store.playerBattleSide.value && u.troops > 0)!;
  const foes = battle.units.filter((u) => u.side !== store.playerBattleSide.value && u.troops > 0);
  const near = foes[0]!;
  const far = foes[1];
  // 把双方摆到空地上：我军 (5,4)、近敌 (6,4)、远敌 (6,0)
  const nb = structuredClone(battle);
  const me = nb.units.find((u) => u.id === mine.id)!;
  me.q = 5;
  me.r = 4;
  me.moved = false;
  me.acted = false;
  const n = nb.units.find((u) => u.id === near.id)!;
  n.q = 6;
  n.r = 4;
  if (far) {
    const f = nb.units.find((u) => u.id === far.id)!;
    f.q = 6;
    f.r = 0;
  }
  // 其他部队挪走，避免占位干扰
  for (const u of nb.units) {
    if (u.id === me.id || u.id === n.id || (far && u.id === far.id)) continue;
    u.q = 0;
    u.r = 0;
  }
  store.activeBattle.value = nb;
  store.selectedBattleUnitId.value = me.id;
  const before = n.troops;
  store.battleClickHex({ q: 6, r: 4 });
  const after = store.activeBattle.value!.units.find((u) => u.id === near.id)!;
  expect(after.troops).toBeLessThan(before);
});

it('守城成功用成功提示，失守用失败提示', async () => {
  const store = await import('@client/store');
  beginSiege();
  store.battleRetreat(); // 攻方（玩家）撤退 → 守方胜 → 玩家失败
  expect(store.activeBattle.value).toBeNull();
  expect(store.toastKind.value).toBe('error');
});

it('结束本日后自动选中还能行动的部队', async () => {
  const store = await import('@client/store');
  beginSiege();
  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const mine = b.units.filter((u) => u.side === side && u.troops > 0);
  store.selectedBattleUnitId.value = mine[0]!.id;
  store.battleEndDay();
  const after = store.activeBattle.value!;
  const sel = after.units.find((u) => u.id === store.selectedBattleUnitId.value);
  expect(sel).toBeDefined();
  expect(sel!.side).toBe(side);
  expect(sel!.troops).toBeGreaterThan(0);
});

it('战场支持键盘：方向键移动、W 待机', async () => {
  const store = await import('@client/store');
  beginSiege();
  const side = store.playerBattleSide.value;
  const battle = store.activeBattle.value!;
  const unit = battle.units.find((u) => u.side === side && u.troops > 0)!;
  store.selectedBattleUnitId.value = unit.id;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const before = unit.q;
  const dir = store.activeBattle.value!.units.find((u) => u.id === unit.id)!;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  const moved = store.activeBattle.value!.units.find((u) => u.id === dir.id)!;
  // 右侧若是障碍则可能没动，但不应抛错
  expect([before, before + 1]).toContain(moved.q);
  const selBefore = store.selectedBattleUnitId.value;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  const acted = store.activeBattle.value!.units.find((u) => u.id === selBefore)!;
  expect(acted.acted).toBe(true);
});

it('包围/后退各移动一格并改变与敌距离', async () => {
  const store = await import('@client/store');
  beginSiege();
  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const mine = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  store.selectedBattleUnitId.value = mine.id;
  const d0 = Math.abs(mine.q - foe.q) + Math.abs(mine.r - foe.r);
  store.battleAdvanceSelected();
  const u1 = store.activeBattle.value!.units.find((u) => u.id === mine.id)!;
  const d1 = Math.abs(u1.q - foe.q) + Math.abs(u1.r - foe.r);
  expect(d1).toBeLessThanOrEqual(d0);
  u1.moved = false;
  store.battleFallbackSelected();
  const u2 = store.activeBattle.value!.units.find((u) => u.id === mine.id)!;
  const d2 = Math.abs(u2.q - foe.q) + Math.abs(u2.r - foe.r);
  expect(d2).toBeGreaterThanOrEqual(d1);
});

it('敌将挑战玩家时会进入单挑界面', async () => {
  const store = await import('@client/store');
  beginSiege();
  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const myUnit = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  // 让敌军把玩家武将「挑战」：直接放置 pendingDuel 模拟 AI 的邀战
  store.activeBattle.value = {
    ...b,
    pendingDuel: { attackerId: foe.generalId, defenderId: myUnit.generalId },
  };
  store.battleEndDay();
  const duel = store.activeDuel.value;
  expect(duel).not.toBeNull();
  expect(duel!.state.attackerId).toBe(foe.generalId);
  expect(duel!.state.defenderId).toBe(myUnit.generalId);
});

it('攻击后会播放命中特效', async () => {
  const store = await import('@client/store');
  beginSiege();
  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const mine = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  // 挪到选中部队旁边一个空格（不能与友军重叠，否则点击会被当成选人）
  const occupied = new Set(b.units.map((u) => `${u.q},${u.r}`));
  const spot = [
    { q: mine.q + 1, r: mine.r },
    { q: mine.q, r: mine.r + 1 },
    { q: mine.q, r: mine.r - 1 },
  ].find((h) => !occupied.has(`${h.q},${h.r}`))!;
  foe.q = spot.q;
  foe.r = spot.r;
  store.selectedBattleUnitId.value = mine.id;
  store.battleFx.value = null;
  store.battleClickHex({ q: foe.q, r: foe.r });
  expect(store.battleFx.value).not.toBeNull();
  expect(['hit', 'miss']).toContain(store.battleFx.value!.kind);
  expect(store.battleFx.value!.q).toBe(foe.q);
  // 命中必须带具体伤害数字，未命中则为 0（不显示飘字）
  const amount = store.battleFx.value!.amount;
  expect(amount).toBeGreaterThanOrEqual(0);
  if (store.battleFx.value!.kind === 'hit') expect(amount).toBeGreaterThan(0);
});

it('命中后受击格上显示伤害飘字', async () => {
  const store = await import('@client/store');
  beginSiege(4315);
  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const mine = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  const occupied = new Set(b.units.map((u) => `${u.q},${u.r}`));
  const spot = [
    { q: mine.q + 1, r: mine.r },
    { q: mine.q, r: mine.r + 1 },
    { q: mine.q, r: mine.r - 1 },
  ].find((h) => !occupied.has(`${h.q},${h.r}`))!;
  foe.q = spot.q;
  foe.r = spot.r;
  store.selectedBattleUnitId.value = mine.id;
  store.battleClickHex({ q: foe.q, r: foe.r });
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const nums = [...host.querySelectorAll('[data-testid="fx-num"]')];
  if (store.battleFx.value!.kind === 'hit') {
    expect(nums.length).toBe(1);
    expect(nums[0]!.textContent).toMatch(/^-\d+$/);
    expect(nums[0]!.className).toContain('fx-num-hit');
  } else {
    // 未命中：只有闪光特效，不冒数字
    expect(nums.length).toBe(0);
  }
  if (activeBattle.value) battleAutoResolve();
});

it('玩家守城时撤退＝弃城，攻方接管', async () => {
  const store = await import('@client/store');
  beginSiege();
  const b = store.activeBattle.value!;
  const defenderUnit = b.units.find((u) => u.side === 'defender')!;
  const defenderFaction = store.game.value.generals[defenderUnit.generalId]!.factionId!;
  const attackerFaction = store.game.value.factions.find(
    (f) => f.alive && f.id !== defenderFaction,
  )!;
  // 把这场仗改成「AI 攻、玩家守」
  const next = structuredClone(b);
  next.attackerFactionId = attackerFaction.id;
  next.defenderFactionId = defenderFaction;
  for (const u of next.units) u.side = u.side === 'attacker' ? 'defender' : 'attacker';
  const g = structuredClone(store.game.value);
  for (const f of g.factions) f.isPlayer = f.id === defenderFaction;
  store.game.value = g;
  store.activeBattle.value = next;
  expect(store.playerBattleSide.value).toBe('defender');
  store.battleRetreat();
  // 守方弃城后战斗以攻方获胜告终，玩家回到内政
  expect(store.activeBattle.value).toBeNull();
  expect(store.game.value.phase).toBe('orders');
});

it('换阵会重新排布本方部队位置', async () => {
  const store = await import('@client/store');
  beginSiege();
  const side = store.playerBattleSide.value;
  const before = store.activeBattle
    .value!.units.filter((u) => u.side === side)
    .map((u) => `${u.q},${u.r}`)
    .sort();
  store.battleSetFormation('arrow');
  const after = store.activeBattle
    .value!.units.filter((u) => u.side === side)
    .map((u) => `${u.q},${u.r}`)
    .sort();
  expect(after.length).toBe(before.length);
  expect(after.join('|')).not.toBe(before.join('|'));
});

it('计策面板按组渲染（有可用计策时出现分组标签）', async () => {
  beginSiege(4307);
  const store = await import('@client/store');
  const { usableStratagems, groupStratagems } = await import('@core/battle/field');
  const battle = store.activeBattle.value!;
  const side = store.playerBattleSide.value;
  // 挑一支真的能用计策的部队（智力 ≥60 才可用计策）
  const unit = battle.units.find(
    (u) =>
      u.side === side &&
      u.troops > 0 &&
      usableStratagems(battle, store.game.value, u.id).length > 0,
  );
  expect(unit).toBeDefined();
  store.selectedBattleUnitId.value = unit!.id;
  const expected = groupStratagems(usableStratagems(battle, store.game.value, unit!.id));
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const wrap = document.querySelector('[data-testid="battle-stratagems"]')!;
  expect(wrap).not.toBeNull();
  const groups = [...wrap.querySelectorAll('.strat-group')];
  expect(groups.map((g) => g.getAttribute('data-group'))).toEqual(expected.map((g) => g.group));
  for (const g of groups) expect(g.querySelectorAll('.strat-group-label').length).toBe(1);
});

it('包围命令会贴到敌军身边，为包围加成铺路', async () => {
  beginSiege(4311);
  const store = await import('@client/store');
  const b = store.activeBattle.value!;
  const side = store.playerBattleSide.value;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  const u = b.units.find((x) => x.side === side && x.troops > 0)!;
  store.selectedBattleUnitId.value = u.id;
  const before = hexDist(u, foe);
  store.battleEncircleSelected();
  const after = store.activeBattle.value!.units.find((x) => x.id === u.id)!;
  const foeAfter = store.activeBattle.value!.units.find((x) => x.id === foe.id)!;
  expect(hexDist(after, foeAfter)).toBeLessThanOrEqual(before);
});

it('单挑界面有结果窗与带编号的指令窗', async () => {
  beginSiege(4308);
  const b = activeBattle.value!;
  const mine = b.units.filter((u) => u.side === 'attacker' && u.troops > 0);
  const foe = b.units.filter((u) => u.side === 'defender' && u.troops > 0);
  startDuelDirect(mine[0]!.generalId, foe[0]!.generalId);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { DuelView } = await import('@ui/DuelView');
  render(<DuelView />, host);
  await new Promise((r) => setTimeout(r, 0));
  expect(host.querySelector('[data-testid="duel-log"]')).not.toBeNull();
  const cmd = host.querySelector('.duel-cmd');
  expect(cmd).not.toBeNull();
  expect(cmd!.querySelector('.cmd-window-title')!.textContent).toContain('指令');
  const moves = [...host.querySelectorAll('.duel-move .key-no')].map((n) => n.textContent);
  expect(moves[0]).toBe('1');
  expect(moves.length).toBeGreaterThanOrEqual(7);
  closeDuel();
  if (activeBattle.value) battleAutoResolve();
});

it('单挑被击中的一方抖动并飘出伤害数字', async () => {
  const store = await import('@client/store');
  beginSiege(4316);
  const b = store.activeBattle.value!;
  const side = store.playerBattleSide.value;
  const mine = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  store.selectedBattleUnitId.value = mine.id;
  store.startDuelDirect(mine.generalId, foe.generalId);
  expect(store.activeDuel.value).not.toBeNull();

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { DuelView } = await import('@ui/DuelView');
  render(<DuelView />, host);
  await new Promise((r) => setTimeout(r, 0));

  // 只让一方掉血：反复出手直到出现单向命中
  let hit = store.activeDuel.value!.hit;
  for (let i = 0; i < 20 && !hit && !store.activeDuel.value!.state.winner; i++) {
    duelMove('attack');
    hit = store.activeDuel.value!.hit;
  }
  expect(hit).toBeDefined();
  expect(hit!.amount).toBeGreaterThan(0);

  render(<DuelView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const hurt = host.querySelector('.duelist.hurt');
  expect(hurt).not.toBeNull();
  const dmg = hurt!.querySelector('.duel-dmg')!;
  expect(dmg.textContent).toMatch(/^-\d+$/);
  expect(dmg.getAttribute('data-testid')).toBe(
    hit!.side === 'defender' ? 'duel-dmg-b' : 'duel-dmg-a',
  );
  expect(host.querySelectorAll('.duelist.hurt').length).toBe(1);
  closeDuel();
  if (activeBattle.value) battleAutoResolve();
});

it('单挑支持数字键出招、A 自动、Enter 返回', async () => {
  const store = await import('@client/store');
  const { DUEL_MOVES } = await import('@core/battle/duel');
  beginSiege(4320);
  const b = store.activeBattle.value!;
  const side = store.playerBattleSide.value;
  const mine = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  store.startDuelDirect(mine.generalId, foe.generalId);

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { DuelView } = await import('@ui/DuelView');
  render(<DuelView />, host);
  await new Promise((r) => setTimeout(r, 0));

  const round0 = store.activeDuel.value!.state.round;
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key: '2' }));
  expect(store.activeDuel.value!.state.round).toBeGreaterThan(round0);
  // 2 号是「攻击」：先确认过的顺序与 DUEL_MOVES 一致
  expect(Object.keys(DUEL_MOVES)[1]).toBe('attack');

  // A：一路打到出结果
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'a' }));
  expect(store.activeDuel.value!.state.winner).toBeDefined();

  // Enter：返回战场
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter' }));
  expect(store.activeDuel.value).toBeNull();
  if (activeBattle.value) battleAutoResolve();
});

it('战场采用等距（斜视）布局：格子绝对定位且不重叠', async () => {
  beginSiege(4312);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const grid = host.querySelector('[data-testid="battle-grid"]')!;
  expect(grid.classList.contains('iso')).toBe(true);
  const cells = [...grid.querySelectorAll('.cell.iso')];
  const b = activeBattle.value!;
  expect(cells.length).toBe(b.terrain.length * b.terrain[0]!.length);
  const pos = cells.map((c) => `${(c as HTMLElement).style.left},${(c as HTMLElement).style.top}`);
  expect(new Set(pos).size).toBe(cells.length);
  expect((grid as HTMLElement).style.width).toContain('px');
  if (activeBattle.value) battleAutoResolve();
});

it('每格按地形铺底纹，并给出七种地形图例', async () => {
  beginSiege(4314);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const b = activeBattle.value!;
  const cells = [...host.querySelectorAll('.cell.iso')];
  // 每格都带地形标记，且底纹随地形变化（happy-dom 不解析多层 gradient，故按 terrain.ts 单测底纹内容）
  expect(cells.every((c) => (c.getAttribute('data-terrain') ?? '') !== '')).toBe(true);
  expect(cells.length).toBe(b.terrain.length * b.terrain[0]!.length);
  const kinds = new Set(cells.map((c) => c.getAttribute('data-terrain')));
  expect(kinds.size).toBeGreaterThan(1);
  // 图例：七种地形齐全，色块带地形标记（底纹内容由 terrain.test.ts 校验）
  const legend = host.querySelector('[data-testid="terrain-legend"]')!;
  const items = [...legend.querySelectorAll('.legend-item')];
  expect(items.length).toBe(7);
  expect(items.map((i) => i.textContent)).toEqual([
    '平地',
    '森林',
    '山地',
    '水',
    '城',
    '道路',
    '沙地',
  ]);
  expect(items.map((i) => i.getAttribute('data-terrain'))).toEqual([
    'plain',
    'forest',
    'hill',
    'water',
    'city',
    'road',
    'desert',
  ]);
  expect(legend.querySelectorAll('.legend-swatch').length).toBe(7);
  if (activeBattle.value) battleAutoResolve();
});

it('已行动的部队格子压暗并打上「済」标记', async () => {
  const store = await import('@client/store');
  beginSiege(4317);
  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const mine = b.units.find((u) => u.side === side && u.troops > 0)!;
  const foe = b.units.find((u) => u.side !== side && u.troops > 0)!;
  const occupied = new Set(b.units.map((u) => `${u.q},${u.r}`));
  const spot = [
    { q: mine.q + 1, r: mine.r },
    { q: mine.q, r: mine.r + 1 },
    { q: mine.q, r: mine.r - 1 },
  ].find((h) => !occupied.has(`${h.q},${h.r}`))!;
  foe.q = spot.q;
  foe.r = spot.r;
  store.selectedBattleUnitId.value = mine.id;
  store.battleClickHex({ q: foe.q, r: foe.r });

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));

  const after = store.activeBattle.value!;
  const cells = [...host.querySelectorAll('.cell.iso')];
  const spentCells = cells.filter((c) => c.classList.contains('spent'));
  // 敌方格永远不带 spent（那是玩家自己的进度提示）
  const foeCells = cells.filter(
    (c) => c.classList.contains('foe') && c.classList.contains('spent'),
  );
  expect(foeCells.length).toBe(0);
  // 数量与「我方已行动且有兵」的部队数一致
  const expected = after.units.filter((u) => u.side === side && u.acted && u.troops > 0).length;
  expect(spentCells.length).toBe(expected);
  expect(spentCells.length).toBeGreaterThan(0);
  if (activeBattle.value) battleAutoResolve();
});

it('顶栏兵力对比条按双方兵力比例铺开', async () => {
  const store = await import('@client/store');
  beginSiege(4318);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));

  const side = store.playerBattleSide.value;
  const b = store.activeBattle.value!;
  const mineN = b.units
    .filter((u) => u.side === side && u.troops > 0)
    .reduce((a, u) => a + u.troops, 0);
  const foeN = b.units
    .filter((u) => u.side !== side && u.troops > 0)
    .reduce((a, u) => a + u.troops, 0);
  const expectShare = mineN + foeN === 0 ? 50 : Math.round((mineN / (mineN + foeN)) * 100);

  const bar = host.querySelector('.troop-ratio')!;
  expect(bar).not.toBeNull();
  const mineBar = bar.querySelector('.tr-mine') as HTMLElement;
  expect(mineBar.getAttribute('style')).toContain(`${expectShare}%`);
  // 两段加起来正好 100%
  const pct = (n: Element): number =>
    Number(/width:\s*(\d+)%/.exec(n.getAttribute('style') ?? '')![1]);
  expect(pct(mineBar) + pct(bar.querySelector('.tr-foe')!)).toBe(100);
  if (activeBattle.value) battleAutoResolve();
});

it('每个部队格底部有体力条，残血变红', async () => {
  const store = await import('@client/store');
  beginSiege(4319);
  const b0 = store.activeBattle.value!;
  const side = store.playerBattleSide.value;
  const mine = b0.units.find((u) => u.side === side && u.troops > 0)!;
  // 造一个残血部队
  store.activeBattle.value = {
    ...b0,
    units: b0.units.map((u) => (u.id === mine.id ? { ...u, hp: 20 } : u)),
  };
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));

  const bars = [...host.querySelectorAll('.u-hp')];
  const b = store.activeBattle.value!;
  expect(bars.length).toBe(b.units.filter((u) => u.troops > 0).length);
  const low = bars.filter((n) => n.classList.contains('low'));
  expect(low.length).toBe(b.units.filter((u) => u.troops > 0 && u.hp <= 30).length);
  expect(low.length).toBeGreaterThan(0);
  // 宽度取体力百分比
  const first = [...bars].find((n) => !n.classList.contains('low'))!;
  const w = /width:\s*(\d+)%/.exec(
    first.firstChild ? ((first.firstChild as HTMLElement).getAttribute('style') ?? '') : '',
  );
  expect(w).not.toBeNull();
  if (activeBattle.value) battleAutoResolve();
});

it('格子悬停提示带地形、武将、兵力与本日行动状态', async () => {
  const store = await import('@client/store');
  beginSiege(4321);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));

  const b = store.activeBattle.value!;
  const side = store.playerBattleSide.value;
  const unitCells = [...host.querySelectorAll('.cell.iso')].filter((c) =>
    c.querySelector('.u-troop'),
  );
  expect(unitCells.length).toBe(b.units.filter((u) => u.troops > 0).length);
  const first = unitCells[0]!;
  const title = first.getAttribute('title') ?? '';
  expect(title).toMatch(/兵 体\d+/);
  // 地形名一定是七种之一
  expect(title).toMatch(/^(平地|森林|山地|水|城|道路|沙地)/);
  // 已行动的我方格子写明「本日已行动」
  const acted = [...host.querySelectorAll('.cell.iso.spent')];
  for (const c of acted) expect(c.getAttribute('title')).toContain('本日已行动');
  void side;
  if (activeBattle.value) battleAutoResolve();
});

it('顶栏天数进度条按第几日 / 总日数铺开', async () => {
  const store = await import('@client/store');
  beginSiege(4322);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));

  const b = store.activeBattle.value!;
  const gauge = host.querySelector('.day-gauge')!;
  expect(gauge).not.toBeNull();
  const inner = gauge.firstChild as HTMLElement;
  const pct = Number(/width:\s*(\d+)%/.exec(inner.getAttribute('style') ?? '')![1]);
  expect(pct).toBe(Math.min(100, Math.round((b.day / b.maxDays) * 100)));
  expect(gauge.getAttribute('title')).toContain(`第 ${b.day} / ${b.maxDays} 日`);
  if (activeBattle.value) battleAutoResolve();
});

it('攻城战在棋盘上方显示城郭立绘', async () => {
  beginSiege(4313);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const { render } = await import('preact');
  const { BattleView } = await import('@ui/BattleView');
  render(<BattleView />, host);
  await new Promise((r) => setTimeout(r, 0));
  const art = host.querySelector('[data-testid="castle-art"]');
  // 攻城战地形末两列是 city，必然有城郭；野战则没有
  const hasCity = activeBattle.value!.terrain.some((row) => row.includes('city'));
  expect(art !== null).toBe(hasCity);
  if (activeBattle.value) battleAutoResolve();
});
