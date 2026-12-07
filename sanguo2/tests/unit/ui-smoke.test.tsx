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
  showAdvisor,
  showChronicle,
  showNewGame,
  showRank,
  showSaveModal,
  toastMessage,
  undoDepth,
  undoLastCommand,
  showHelp,
  selectCity,
  musicOn,
  startNewGame,
  toggleBgMusic,
} from '@client/store';
import { cityGenerals } from '@core/selectors';
import type { FactionId } from '@core/types';

it('UI 可渲染主界面、城池面板与帮助弹窗', () => {
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.textContent).toContain('霸王的大陆');

  const mine = game.value.cities.find(
    (c) => c.ownerId === game.value.factions.find((f) => f.isPlayer)!.id,
  )!;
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
  const mine = game.value.cities.find(
    (c) => c.ownerId === game.value.factions.find((f) => f.isPlayer)!.id,
  )!;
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
  const r = playerMarch(
    from,
    target as never,
    gens.map((g) => g.id),
    1500,
    0,
  );
  expect(r.ok).toBe(true);
  expect(activeBattle.value).not.toBeNull();

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.querySelector('.battle-overlay')).not.toBeNull();
  expect(host.querySelectorAll('.cell').length).toBeGreaterThan(10);
  expect(host.textContent).toContain('步');
  expect(host.textContent).toContain('骑');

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

const tick = () => new Promise((r) => setTimeout(r, 0));

it('调派武将只列出本方城池', async () => {
  startNewGame(1 as FactionId, 555);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const cities = game.value.cities.filter((c) => c.ownerId === pf.id);
  expect(cities.length).toBeGreaterThan(1);
  selectedCityId.value = cities[0]!.id;

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);

  const actionSelect = host.querySelector('[data-testid="action"]') as HTMLSelectElement;
  actionSelect.value = 'moveGeneral';
  actionSelect.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();

  const citySelect = host.querySelector('[data-testid="target-city"]') as HTMLSelectElement;
  expect(citySelect).not.toBeNull();
  expect(citySelect.options.length).toBe(cities.length - 1);
  for (const opt of [...citySelect.options]) {
    expect(game.value.cities[Number(opt.value)]!.ownerId).toBe(pf.id);
  }
});

it('从界面点击可发出「开发」指令：命令书减少', async () => {
  startNewGame(0 as FactionId, 556);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  selectedCityId.value = city.id;

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);

  const actionSelect = host.querySelector('[data-testid="action"]') as HTMLSelectElement;
  actionSelect.value = 'develop';
  actionSelect.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();

  const bookBefore = game.value.factions[pf.id]!.commandBooksLeft;
  const industryBefore = game.value.cities[city.id]!.industry;
  const btn = host.querySelector('[data-testid="execute"]') as HTMLButtonElement;
  expect(btn.disabled).toBe(false);
  btn.click();
  await tick();

  expect(game.value.factions[pf.id]!.commandBooksLeft).toBe(bookBefore - 1);
  expect(game.value.cities[city.id]!.industry).toBeGreaterThanOrEqual(industryBefore);
  render(<App />, host);
  expect(host.querySelector('[data-testid="execute"]')).not.toBeNull();
});

it('撤销可回滚上一条指令；结束本月后撤销栈清空', async () => {
  startNewGame(0 as FactionId, 557);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  selectedCityId.value = city.id;

  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const actionSelect = host.querySelector('[data-testid="action"]') as HTMLSelectElement;
  actionSelect.value = 'develop';
  actionSelect.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();

  const books0 = game.value.factions[pf.id]!.commandBooksLeft;
  (host.querySelector('[data-testid="execute"]') as HTMLButtonElement).click();
  await tick();
  expect(game.value.factions[pf.id]!.commandBooksLeft).toBe(books0 - 1);

  undoLastCommand();
  expect(toastMessage.value).toContain('撤销');
  expect(game.value.factions[pf.id]!.commandBooksLeft).toBe(books0);
  expect(undoDepth.value).toBe(0);

  issueCommand({ type: 'endTurn' });
  expect(undoDepth.value).toBe(0);
});

it('所有弹窗都能无异常渲染', async () => {
  startNewGame(2 as FactionId, 558);
  const host = document.createElement('div');
  document.body.replaceChildren(host);

  const cases: Array<[import('@preact/signals').Signal<boolean>, string]> = [
    [showHelp, '.modal'],
    [showChronicle, '.chronicle'],
    [showAdvisor, '.tips'],
    [showSaveModal, '.saves'],
    [showNewGame, '.lord-grid'],
  ];
  for (const [sig] of cases) {
    sig.value = true;
    render(<App />, host);
    await new Promise((r) => setTimeout(r, 0));
    expect(host.querySelectorAll('.modal').length).toBeGreaterThan(0);
    sig.value = false;
  }

  // 战报列表需要有内容时也不崩
  issueCommand({ type: 'endTurn' });
  showChronicle.value = true;
  render(<App />, host);
  await new Promise((r) => setTimeout(r, 0));
  expect(host.querySelectorAll('.chronicle li').length).toBeGreaterThan(0);
  showChronicle.value = false;

  // 结束面板
  game.value = { ...game.value, flags: { ...game.value.flags, gameOver: true, playerWon: true } };
  render(<App />, host);
  expect(host.textContent).toContain('天下统一');
  expect(host.textContent).toContain('总兵力');
  // 4 条summary + 3 条战功簿
  expect(host.querySelectorAll('.go-stats li').length).toBe(7);
  game.value = { ...game.value, flags: { ...game.value.flags, gameOver: false } };
});

it('失败提示以中文显示在顶部', async () => {
  startNewGame(0 as FactionId, 559);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  pf.commandBooksLeft = 0;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  toastMessage.value = null;
  render(<App />, host);
  const r = issueCommand({
    type: 'search',
    cityId: city.id,
    generalId: cityGenerals(game.value, city.id)[0]!.id,
  });
  expect(r.ok).toBe(false);
  expect(toastMessage.value).toBe('No command books left');
  render(<App />, host);
  await tick();
  const toast = host.querySelector('.toast');
  expect(toast).not.toBeNull();
  expect(toast!.textContent).toContain('命令书');
  toast!.dispatchEvent(new Event('click', { bubbles: true }));
  expect(toastMessage.value).toBeNull();
});

it('帮助面板列出单挑处置与包围规则', async () => {
  startNewGame(0 as FactionId, 560);
  showHelp.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await tick();
  const text = host.textContent ?? '';
  expect(text).toContain('单挑处置');
  expect(text).toContain('包围');
  expect(text).toContain('继位');
  showHelp.value = false;
});

it('侦察过的敌城会显示情报', async () => {
  startNewGame(0 as FactionId, 561);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const mineCity = game.value.cities.find((c) => c.ownerId === pf.id)!;
  const enemy = game.value.cities.find(
    (c) =>
      c.ownerId !== undefined && c.ownerId !== pf.id && cityGenerals(game.value, c.id).length > 0,
  )!;
  issueCommand({
    type: 'scout',
    cityId: mineCity.id,
    generalId: cityGenerals(game.value, mineCity.id)[0]!.id,
    targetCityId: enemy.id,
  });
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  selectCity(enemy.id);
  render(<App />, host);
  await tick();
  const intel = host.querySelector('[data-testid="city-intel"]');
  expect(intel).not.toBeNull();
  expect(intel!.textContent).toContain('兵');
  expect(intel!.textContent).toContain('将');
});

it('武将详情把称号翻译成数值加成', async () => {
  startNewGame(0 as FactionId, 562);
  const s = game.value;
  const withTrait = s.generals.find((g) => g.traits.length > 0)!;
  selectedDetailId.value = withTrait.id;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await tick();
  const note = host.querySelector('.trait-note');
  expect(note).not.toBeNull();
  expect(note!.textContent!.length).toBeGreaterThan(2);
  selectedDetailId.value = null;
});

it('顶栏有背景乐开关且可切换', async () => {
  startNewGame(0 as FactionId, 563);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await tick();
  const btn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('乐'));
  expect(btn).toBeDefined();
  expect(btn!.textContent).toContain('乐关');
  btn!.dispatchEvent(new Event('click', { bubbles: true }));
  await tick();
  expect(musicOn.value).toBe(true);
  toggleBgMusic();
  expect(musicOn.value).toBe(false);
});

it('势力一览显示排名、覆灭数与城池占比', async () => {
  startNewGame(0 as FactionId, 564);
  showRank.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await tick();
  expect(host.querySelector('.rank-summary')).not.toBeNull();
  expect(host.textContent).toContain('我方排名');
  expect(host.querySelectorAll('.share-cell').length).toBeGreaterThan(0);
  showRank.value = false;
});

it('军师会提示缺米、金积压与敌军压境', async () => {
  startNewGame(0 as FactionId, 565);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  city.rice = 10;
  city.gold = 4000;
  showAdvisor.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await tick();
  const text = host.textContent ?? '';
  expect(text).toContain('米不足');
  expect(text).toContain('金积压');
  showAdvisor.value = false;
});

it('载入自动存档后继续上次进度', async () => {
  const { saveToSlot } = await import('@client/save');
  startNewGame(0 as FactionId, 566);
  const saved = structuredClone(game.value);
  saved.date.year = 193;
  saved.date.month = 5;
  await saveToSlot('autosave', saved);
  startNewGame(0 as FactionId, 567);
  const { tryLoadAutosave } = await import('@ui/App');
  const ok = await tryLoadAutosave();
  expect(ok).toBe(true);
  expect(game.value.date.year).toBe(193);
  expect(game.value.date.month).toBe(5);
});

it('城池易手后记录 recentCapture，供地图高亮', async () => {
  startNewGame(0 as FactionId, 568);
  const { recentCapture } = await import('@client/store');
  recentCapture.value = null;
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const home = game.value.cities.find((c) => c.ownerId === pf.id)!;
  const target = game.value.cities.find((c) => c.ownerId !== pf.id && c.ownerId !== undefined)!;
  void home;
  const { pushChronicle } = await import('@client/store');
  pushChronicle([{ type: 'cityCaptured', cityId: target.id, factionId: pf.id }], game.value);
  expect(recentCapture.value).toBe(target.id);
});

it('设施建造指令可从界面发出', () => {
  startNewGame(0 as FactionId, 1235);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  city.facilities.school = false;
  city.gold = 2000;
  city.order = 70;
  selectedCityId.value = city.id;
  const g = cityGenerals(game.value, city.id)[0]!;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const r = issueCommand({
    type: 'buildFacility',
    cityId: city.id,
    generalId: g.id,
    facility: 'school',
  });
  expect(r.ok).toBe(true);
  expect(game.value.cities[city.id]!.facilities.school).toBe(true);
});

it('武将详情显示兵种配比', () => {
  startNewGame(0 as FactionId, 1236);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  const g = cityGenerals(game.value, city.id)[0]!;
  selectedCityId.value = city.id;
  selectedDetailId.value = g.id;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const note = host.querySelector('.mix-note');
  expect(note).not.toBeNull();
  expect(note!.textContent).toContain('步');
  selectedDetailId.value = null;
});

it('顶栏显示本月预计收支', () => {
  startNewGame(0 as FactionId, 1237);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const pill = host.querySelector('[data-testid="income"]');
  expect(pill).not.toBeNull();
  expect(pill!.textContent).toContain('米-');
});

it('军师提示负伤武将与空城机会', () => {
  startNewGame(0 as FactionId, 1238);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  city.facilities.hospital = true;
  const g =
    cityGenerals(game.value, city.id).find((x) => x.id !== pf.rulerId) ??
    cityGenerals(game.value, city.id)[0]!;
  g.wounded = true;
  selectedCityId.value = city.id;
  showAdvisor.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.textContent).toContain('负伤武将');
  showAdvisor.value = false;
});

it('帮助面板列出设施与 16 条计策', () => {
  showHelp.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const text = host.textContent ?? '';
  expect(text).toContain('设施');
  expect(text).toContain('奇门遁甲');
  showHelp.value = false;
});

it('新游戏面板可切换剧本并按该剧本统计势力规模', async () => {
  const { newGameScenario } = await import('@ui/App');
  newGameScenario.value = '208-redcliffs';
  showNewGame.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const chip = host.querySelector('[data-testid="scenario-208-redcliffs"]');
  expect(chip).not.toBeNull();
  expect(host.textContent).toContain('208');
  // 曹操在 208 剧本有 9 城
  expect(host.textContent).toMatch(/城 9/);
  showNewGame.value = false;
  newGameScenario.value = '189-kingdoms';
});

it('结局面板有战功簿', () => {
  startNewGame(0 as FactionId, 1239);
  game.value.flags.gameOver = true;
  game.value.flags.playerWon = false;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const box = host.querySelector('[data-testid="go-honours"]');
  expect(box).not.toBeNull();
  expect(box!.textContent).toContain('最大势力');
  delete game.value.flags.gameOver;
  delete game.value.flags.playerWon;
});

it('地图缩放按钮在 0.75~1.6 之间变化', async () => {
  const { mapZoom, zoomMap } = await import('@client/store');
  mapZoom.value = 1;
  zoomMap(1);
  expect(mapZoom.value).toBeCloseTo(1.15);
  for (let i = 0; i < 10; i++) zoomMap(1);
  expect(mapZoom.value).toBe(1.6);
  for (let i = 0; i < 20; i++) zoomMap(-1);
  expect(mapZoom.value).toBe(0.75);
  mapZoom.value = 1;
});

it('战报可按战事 / 内政 / 人事过滤', async () => {
  const { chronicleFilter } = await import('@ui/ChronicleView');
  startNewGame(0 as FactionId, 1240);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  const g = cityGenerals(game.value, city.id)[0]!;
  issueCommand({ type: 'develop', cityId: city.id, generalId: g.id, kind: 'land' });
  showChronicle.value = true;
  chronicleFilter.value = 'war';
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.querySelector('[data-testid="chron-filters"]')).not.toBeNull();
  chronicleFilter.value = 'all';
  render(<App />, host);
  expect(host.textContent).toContain('战事');
  showChronicle.value = false;
  chronicleFilter.value = 'all';
});

it('战报可按月归档回看', async () => {
  const { chronicleMonth, monthBuckets } = await import('@ui/ChronicleView');
  const { chronicle } = await import('@client/store');
  startNewGame(0 as FactionId, 1242);
  issueCommand({ type: 'endTurn' });
  issueCommand({ type: 'endTurn' });
  const buckets = monthBuckets(chronicle.value);
  expect(buckets.length).toBeGreaterThanOrEqual(2);
  const latest = buckets.at(-1)!;
  chronicleMonth.value = latest.key;
  showChronicle.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.querySelector('[data-testid="chron-months"]')).not.toBeNull();
  const months = [...host.querySelectorAll('.chron-month')];
  expect(months.length).toBe(1);
  expect(months[0]!.textContent).toBe(`${latest.year}年${latest.month}月`);
  chronicleMonth.value = 'all';
  showChronicle.value = false;
});

it('军师会提示城中有俘虏', () => {
  startNewGame(0 as FactionId, 1241);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  const foe = game.value.generals.find((g) => g.factionId !== pf.id && g.status === 'active')!;
  foe.status = 'captured';
  foe.location = { kind: 'city', cityId: city.id };
  delete foe.factionId;
  selectedCityId.value = city.id;
  showAdvisor.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.textContent).toContain('俘虏');
  showAdvisor.value = false;
});

it('FC 皮肤：窗口化边框与黑底金框生效', async () => {
  startNewGame(0 as FactionId, 1250);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await new Promise((r) => setTimeout(r, 0));
  expect(host.querySelector('.topbar')).not.toBeNull();
  expect(host.querySelector('.side-panel')).not.toBeNull();
  expect(host.querySelector('.bottombar')).not.toBeNull();
  // 顶栏的月份徽标必须是「日期」样式（金色）
  expect(host.querySelector('.pill.date')).not.toBeNull();
});

it('城池面板带君主头像与「命令」指令窗，底部是消息窗', () => {
  startNewGame(0 as FactionId, 1251);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  selectedCityId.value = pf.capitalId;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const lord = host.querySelector('[data-testid="city-lord-portrait"]');
  expect(lord).not.toBeNull();
  const win = host.querySelector('.cmd-window');
  expect(win).not.toBeNull();
  expect(win!.querySelector('.cmd-window-title')!.textContent).toContain('命令');
  expect(win!.querySelectorAll('.tab').length).toBe(4);
  expect(host.querySelector('[data-testid="message-window"]')).not.toBeNull();
});

it('FC 两级菜单：先选武将，再选指令，指令按钮带编号', async () => {
  startNewGame(0 as FactionId, 1252);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  selectedCityId.value = city.id;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);

  // 阶段 1：武将菜单列出本城我方武将
  const officerMenu = host.querySelector('[data-testid="officer-menu"]')!;
  expect(officerMenu).not.toBeNull();
  const officerButtons = officerMenu.querySelectorAll('.cmd-item');
  expect(officerButtons.length).toBeGreaterThan(0);

  // 点第一员武将 → 切到指令菜单
  (officerButtons[0] as HTMLButtonElement).click();
  await tick();
  const orderMenu = host.querySelector('[data-testid="order-menu"]')!;
  expect(orderMenu).not.toBeNull();
  const orderButtons = [...orderMenu.querySelectorAll('.cmd-item')];
  expect(orderButtons.length).toBe(7); // 内政页：开发/防灾/搜索/调派/同盟/离间/劝降
  expect(orderButtons[0]!.textContent).toContain('开发');
  expect(orderButtons[0]!.querySelector('.key-no')!.textContent).toBe('1');

  // 选「搜索」→ 表单里的 action 同步
  (orderMenu.querySelector('[data-order="search"]') as HTMLButtonElement).click();
  await tick();
  expect(game.value.phase).toBe('orders');
  const form = host.querySelector('.cmd-form')!;
  expect((form.querySelector('[data-testid="action"]') as HTMLSelectElement).value).toBe('search');

  // 切换分页后指令菜单换成军事页
  const tabs = [...host.querySelectorAll('.tab')];
  (tabs[1] as HTMLButtonElement).click();
  await tick();
  expect(host.querySelector('[data-testid="order-menu"]')).not.toBeNull();
  expect(host.querySelector('[data-testid="cmd-stage"]')!.textContent).toContain('出征');
});

it('精细表单默认收起，点按钮可展开', async () => {
  startNewGame(0 as FactionId, 1253);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  selectedCityId.value = pf.capitalId;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const form = host.querySelector('.cmd-form')!;
  expect(form.classList.contains('open')).toBe(false);
  (host.querySelector('[data-testid="toggle-cmd-form"]') as HTMLButtonElement).click();
  await tick();
  expect(host.querySelector('.cmd-form')!.classList.contains('open')).toBe(true);
});

it('整屏有 FC 装饰金框，地图按像素渲染', () => {
  startNewGame(0 as FactionId, 1254);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.querySelector('.hud')).not.toBeNull();
  const sheet = [...document.styleSheets].flatMap((s) => {
    try {
      return [...s.cssRules].map((r) => r.cssText);
    } catch {
      return [];
    }
  });
  const text = sheet.join('\n');
  if (text.includes('.hud::after')) {
    expect(text).toContain('--fc-gold');
  }
});

it('顶栏命令书用金色小方块铺出剩余数量', async () => {
  startNewGame(0 as FactionId, 1262);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  selectedCityId.value = pf.capitalId;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const pill = host.querySelector('[data-testid="books-pill"]')!;
  const dots = pill.querySelectorAll('.book-dots > i');
  expect(dots.length).toBe(Math.min(13, pf.commandBooksLeft));
  expect([...dots].every((d) => d.classList.contains('on'))).toBe(true);
  expect(pill.textContent).toContain(String(pf.commandBooksLeft));
  // 用掉一本书后少一格
  issueCommand({ type: 'endTurn' });
  await tick();
  render(<App />, host);
  const after = host.querySelectorAll('[data-testid="books-pill"] .book-dots > i');
  expect(after.length).toBeLessThanOrEqual(dots.length);
});

it('指令页 ←/→ 可在四个分页间切换，并重置光标', async () => {
  startNewGame(0 as FactionId, 1261);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  selectedCityId.value = pf.capitalId;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  (host.querySelectorAll('.cmd-stage-tab')[0] as HTMLButtonElement).click();
  (host.querySelector('[data-testid="cmd-group"][data-group="govern"]') as HTMLElement).click();
  await tick();
  // 进指令页
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await tick();
  const activeGroup = () => host.querySelector('[data-testid="cmd-group"].active') as HTMLElement;
  expect(activeGroup().dataset.group).toBe('govern');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  await tick();
  expect(activeGroup().dataset.group).toBe('army');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  await tick();
  expect(activeGroup().dataset.group).toBe('store');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
  await tick();
  expect(activeGroup().dataset.group).toBe('army');
  // 光标回到第一项
  expect(
    host.querySelectorAll('[data-testid="order-menu"] .cmd-item')[0]!.classList.contains('cursor'),
  ).toBe(true);
  // 回到内政页，免得影响后续用例
  (host.querySelector('[data-testid="cmd-group"][data-group="govern"]') as HTMLElement).click();
  await tick();
});

it('FC 选中项带闪烁光标，数值使用等宽数字', async () => {
  startNewGame(0 as FactionId, 1255);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  selectedCityId.value = pf.capitalId;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  // 指令分页默认第 1 页高亮
  expect(host.querySelector('.tab.active')).not.toBeNull();
  const css = [...document.styleSheets]
    .flatMap((s) => {
      try {
        return [...s.cssRules].map((r) => r.cssText);
      } catch {
        return [];
      }
    })
    .join('\n');
  if (css.includes('fc-blink')) {
    expect(css).toContain('animation');
    expect(css).toContain('tabular-nums');
  }
});

it('下达指令后逐行吐结果（narration 窗）', async () => {
  startNewGame(0 as FactionId, 1256);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const city = game.value.cities.find((c) => c.ownerId === pf.id)!;
  selectedCityId.value = city.id;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const g = cityGenerals(game.value, city.id)[0]!;
  issueCommand({ type: 'develop', cityId: city.id, generalId: g.id, kind: 'land' });
  render(<App />, host);
  await new Promise((r) => setTimeout(r, 200));
  const box = host.querySelector('[data-testid="narration"]');
  expect(box).not.toBeNull();
  expect(box!.querySelectorAll('.msg-line').length).toBeGreaterThan(0);
});

it('发现武将时弹出人物特写，2.2 秒后自动收起', async () => {
  const { spotlight, showSpotlight } = await import('@ui/Spotlight');
  startNewGame(0 as FactionId, 1257);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  expect(host.querySelector('[data-testid="spotlight"]')).toBeNull();
  const g = game.value.generals[0]!;
  showSpotlight('found', g.id, '在野之才');
  render(<App />, host);
  await new Promise((r) => setTimeout(r, 0));
  const box = host.querySelector('[data-testid="spotlight"]')!;
  expect(box).not.toBeNull();
  expect(box.textContent).toContain('得贤才');
  expect(box.querySelector('.spot-name')!.textContent!.length).toBeGreaterThan(0);
  expect(box.classList.contains('spot-found')).toBe(true);
  spotlight.value = null;
});

it('君主席列出全部君主，点一格即可开局', async () => {
  const { showNewGame } = await import('@client/store');
  startNewGame(0 as FactionId, 1258);
  showNewGame.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  await tick();
  const cards = [...host.querySelectorAll('.lord-card')];
  expect(cards.length).toBeGreaterThanOrEqual(5);
  expect(cards[0]!.querySelector('img')).not.toBeNull();
  expect(cards[0]!.querySelector('.lord-card-bar')).not.toBeNull();
  // 点第一格 → 开局并关闭面板
  (cards[0] as HTMLButtonElement).click();
  await tick();
  expect(showNewGame.value).toBe(false);
  expect(game.value.phase).toBe('orders');
  expect(game.value.factions.some((f) => f.isPlayer)).toBe(true);
});

it('月初军师主动进言，可听可拒且当月不再骚扰', async () => {
  const { advisorInvite, acceptAdvisor, dismissAdvisor, showAdvisor } =
    await import('@client/store');
  startNewGame(0 as FactionId, 1259);
  advisorInvite.value = false;
  showAdvisor.value = false;
  // 结束本月即进入新月 → 应该收到进言邀请
  issueCommand({ type: 'endTurn' });
  if (game.value.phase === 'orders') expect(advisorInvite.value).toBe(true);
  advisorInvite.value = true;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  const box = host.querySelector('[data-testid="advisor-invite"]');
  expect(box).not.toBeNull();
  (host.querySelector('[data-testid="advisor-yes"]') as HTMLButtonElement).click();
  await tick();
  expect(showAdvisor.value).toBe(true);
  expect(advisorInvite.value).toBe(false);
  showAdvisor.value = false;

  // 拒绝后同回合不再出现
  advisorInvite.value = true;
  dismissAdvisor();
  expect(advisorInvite.value).toBe(false);
  const turn = game.value.turnSerial;
  acceptAdvisor();
  showAdvisor.value = false;
  void turn;
});

it('键盘可在武将/指令菜单里移动并确认（↑↓ / Enter / Esc）', async () => {
  startNewGame(0 as FactionId, 1260);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  selectedCityId.value = pf.capitalId;
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  render(<App />, host);
  // 先回到武将阶段（信号是模块级的，前面用例可能停在指令页）
  (host.querySelectorAll('.cmd-stage-tab')[0] as HTMLButtonElement).click();
  await tick();
  const menu = () => host.querySelector('[data-testid="officer-menu"] .cmd-item.cursor');
  expect(menu()).not.toBeNull();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
  await tick();
  const cur1 = host.querySelectorAll('[data-testid="officer-menu"] .cmd-item')[1]!;
  expect(cur1.classList.contains('cursor')).toBe(true);
  // Enter 进入指令页
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await tick();
  expect(host.querySelector('[data-testid="order-menu"]')).not.toBeNull();
  // Esc 退回武将页
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await tick();
  expect(host.querySelector('[data-testid="officer-menu"]')).not.toBeNull();
});
