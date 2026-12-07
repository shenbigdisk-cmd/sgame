import { describe, expect, it } from 'vitest';
import { createInitialState, loadStaticContent, START_SCENARIO } from '@content/load';
import { dispatch, forecastCommand, consumesBook } from '@core/commands';
import type { Command } from '@core/commands';
import { cityGenerals, factionCities, factionGenerals } from '@core/selectors';
import { startMonth } from '@core/turn/pipeline';
import type { CityId, FactionId, GeneralId } from '@core/types';

function setup(seed = 189, faction: FactionId = 0 as FactionId) {
  const s = createInitialState(START_SCENARIO, seed, faction, 1);
  startMonth(s, []);
  const pf = s.factions.find((f) => f.isPlayer)!;
  const city = factionCities(s, pf.id)[0]!;
  const gens = cityGenerals(s, city.id).filter((g) => g.factionId === pf.id);
  return { s, pf, city, gens };
}

describe('命令校验', () => {
  it('命令书用尽后只剩不耗书的指令可用', () => {
    const { s, pf, city, gens } = setup();
    pf.commandBooksLeft = 0;
    const g = gens[0]!;
    const develop = dispatch(s, {
      type: 'develop',
      cityId: city.id,
      generalId: g.id,
      kind: 'land',
    });
    expect(develop.result).toEqual({ ok: false, reason: 'No command books left' });

    const appoint = dispatch(s, {
      type: 'appointGovernor',
      cityId: city.id,
      generalId: g.id,
      governorId: g.id,
    });
    expect(appoint.result.ok).toBe(true);
    expect(consumesBook({ type: 'endTurn' })).toBe(false);
    expect(consumesBook({ type: 'develop', cityId: city.id, generalId: g.id, kind: 'land' })).toBe(
      true,
    );
  });

  it('同月不能重复行动，月初会重置', () => {
    const { s, city, gens } = setup(190);
    const g = gens[0]!;
    expect(dispatch(s, { type: 'search', cityId: city.id, generalId: g.id }).result.ok).toBe(true);
    const again = dispatch(s, { type: 'search', cityId: city.id, generalId: g.id });
    expect(again.result).toEqual({ ok: false, reason: 'General already acted this month' });
    startMonth(s, []);
    expect(g.usedThisMonth).toBe(false);
  });

  it('非法参数被拒绝且不改变状态', () => {
    const { s, city, gens } = setup(191);
    const g = gens[0]!;
    const bad: Command[] = [
      { type: 'conscript', cityId: city.id, generalId: g.id, amount: -100 },
      { type: 'conscript', cityId: city.id, generalId: g.id, amount: 999999 },
      { type: 'conscript', cityId: city.id, generalId: g.id, amount: 1.5 },
      { type: 'buyRice', cityId: city.id, generalId: g.id, rice: -50 },
      { type: 'sellRice', cityId: city.id, generalId: g.id, rice: 0 },
      { type: 'sellTreasure', cityId: city.id, generalId: g.id, amount: -1 },
    ];
    for (const cmd of bad) {
      const copy = structuredClone(s);
      const r = dispatch(copy, cmd);
      expect(r.result.ok).toBe(false);
      expect(copy.cities[city.id]!.gold).toBe(city.gold);
    }
    // 非法城/将 ID
    expect(dispatch(s, { type: 'search', cityId: 99 as CityId, generalId: g.id }).result.ok).toBe(
      false,
    );
    expect(
      dispatch(s, { type: 'search', cityId: city.id, generalId: 999 as GeneralId }).result.ok,
    ).toBe(false);
    // 合法指令会正常改变
    const before = city.land;
    const ok = dispatch(s, { type: 'develop', cityId: city.id, generalId: g.id, kind: 'land' });
    expect(ok.result.ok).toBe(true);
    expect(city.land).toBeGreaterThanOrEqual(before);
  });

  it('每个指令都有可读的预估文本', () => {
    const { s, city, gens } = setup(192);
    const g = gens[0]!;
    const cmds: Command[] = [
      { type: 'develop', cityId: city.id, generalId: g.id, kind: 'industry' },
      { type: 'floodControl', cityId: city.id, generalId: g.id },
      { type: 'search', cityId: city.id, generalId: g.id },
      { type: 'conscript', cityId: city.id, generalId: g.id, amount: 200 },
      { type: 'appease', cityId: city.id, generalId: g.id, gold: 50, rice: 50 },
      { type: 'buyRice', cityId: city.id, generalId: g.id, rice: 200 },
      { type: 'sellRice', cityId: city.id, generalId: g.id, rice: 200 },
    ];
    for (const cmd of cmds) {
      const f = forecastCommand(s, cmd);
      expect(f.summary.length).toBeGreaterThan(0);
      expect(typeof f.odds).toBe('number');
      expect(Number.isFinite(f.cost)).toBe(true);
    }
  });

  it('非本方城池 / 非本方武将一律拒绝', () => {
    const { s, gens } = setup(193, 1 as FactionId);
    const enemyCity = s.cities.find((c) => c.ownerId !== undefined && c.ownerId !== 1)!;
    const r = dispatch(s, { type: 'search', cityId: enemyCity.id, generalId: gens[0]!.id });
    expect(r.result.ok).toBe(false);

    const otherFactionGeneral = s.generals.find(
      (g) => g.status === 'active' && g.factionId !== undefined && g.factionId !== 1,
    )!;
    const pf = s.factions.find((f) => f.isPlayer)!;
    const ownCity = factionCities(s, pf.id)[0]!;
    const r2 = dispatch(s, {
      type: 'develop',
      cityId: ownCity.id,
      generalId: otherFactionGeneral.id,
      kind: 'land',
    });
    expect(r2.result.ok).toBe(false);
    expect(factionGenerals(s, 1 as FactionId).length).toBeGreaterThan(0);
  });
});

describe('买装备真正生效', () => {
  it('扣金、装上武器并写入战报', async () => {
    const s = createInitialState(START_SCENARIO, 7001, 0 as never, 1);
    const pf = s.factions.find((f) => f.isPlayer)!;
    const city = s.cities[pf.capitalId]!;
    city.facilities.weaponShop = true;
    city.facilities.weaponTier = 2;
    city.gold = 5000;
    const items = loadStaticContent().items;
    const sword = items.find((i) => i.key === 'dazhan' || i.key === 'dajian')!;
    const buyer = cityGenerals(s, city.id)[0]!;
    const target = cityGenerals(s, city.id)[1] ?? buyer;
    const goldBefore = city.gold;
    const { result, events } = dispatch(s, {
      type: 'buyWeapon',
      cityId: city.id,
      generalId: buyer.id,
      targetId: target.id,
      itemId: sword.id,
    });
    expect(result.ok).toBe(true);
    expect(city.gold).toBe(goldBefore - sword.price);
    const updated = s.generals[target.id]!;
    expect(sword.kind === 'weapon' ? updated.weaponId : updated.armorId).toBe(sword.id);
    expect(events.some((e) => e.type === 'taskDone' && e.kind === 'equip')).toBe(true);
  });

  it('买不起时拒绝并不改状态', async () => {
    const s = createInitialState(START_SCENARIO, 7002, 0 as never, 1);
    const pf = s.factions.find((f) => f.isPlayer)!;
    const city = s.cities[pf.capitalId]!;
    city.facilities.weaponShop = true;
    city.facilities.weaponTier = 2;
    city.gold = 0;
    const items = loadStaticContent().items;
    const item = items.find((i) => i.price > 100 && i.price < 999)!;
    const buyer = cityGenerals(s, city.id)[0]!;
    const { result } = dispatch(s, {
      type: 'buyWeapon',
      cityId: city.id,
      generalId: buyer.id,
      targetId: buyer.id,
      itemId: item.id,
    });
    expect(result.ok).toBe(false);
    expect(city.gold).toBe(0);
  });
});

describe('设施建造', () => {
  it('花金建校，建成后不能重复建', () => {
    const { s, city, gens } = setup(311);
    city.facilities.school = false;
    city.facilities.shop = false;
    city.gold = 2000;
    city.order = 70;
    const g = gens[0]!;
    const c: Command = {
      type: 'buildFacility',
      cityId: city.id,
      generalId: g.id,
      facility: 'school',
    };
    const r = dispatch(s, c);
    expect(r.result.ok).toBe(true);
    expect(s.cities[city.id]!.facilities.school).toBe(true);
    expect(s.cities[city.id]!.gold).toBeLessThan(2000);
    const again = dispatch(s, {
      type: 'buildFacility',
      cityId: city.id,
      generalId: gens[1]?.id ?? g.id,
      facility: 'school',
    });
    expect(again.result).toEqual({ ok: false, reason: 'Facility already built' });
  });

  it('统治度太低或无钱时不能建造', () => {
    const { s, city, gens } = setup(312);
    city.facilities.hospital = false;
    city.order = 10;
    city.gold = 5000;
    const g = gens[0]!;
    expect(
      dispatch(s, {
        type: 'buildFacility',
        cityId: city.id,
        generalId: g.id,
        facility: 'hospital',
      }).result,
    ).toEqual({ ok: false, reason: 'Order is too low to build' });
    city.order = 60;
    city.gold = 10;
    expect(
      dispatch(s, {
        type: 'buildFacility',
        cityId: city.id,
        generalId: g.id,
        facility: 'hospital',
      }).result,
    ).toEqual({ ok: false, reason: 'Insufficient gold' });
  });

  it('武库可升级到 2 级后封顶', () => {
    const { s, city, gens } = setup(313);
    city.facilities.weaponShop = true;
    city.facilities.weaponTier = 0;
    city.gold = 9000;
    city.order = 80;
    const g = gens[0]!;
    const up = (gid: GeneralId) =>
      dispatch(s, {
        type: 'buildFacility',
        cityId: city.id,
        generalId: gid,
        facility: 'weaponUpgrade',
      });
    expect(up(g.id).result.ok).toBe(true);
    expect(s.cities[city.id]!.facilities.weaponTier).toBe(1);
    const g2 = gens[1] ?? g;
    g2.usedThisMonth = false;
    expect(up(g2.id).result.ok).toBe(true);
    expect(s.cities[city.id]!.facilities.weaponTier).toBe(2);
    const g3 = gens[2] ?? g2;
    g3.usedThisMonth = false;
    expect(up(g3.id).result).toEqual({ ok: false, reason: 'Armory is already max tier' });
  });
});

describe('赏赐宝物与没收装备', () => {
  it('赏宝消耗一件宝物并大幅提忠', () => {
    const { s, city, gens } = setup(321);
    city.treasure = 2;
    const g = gens[0]!;
    const t = gens.find(
      (x) => x.id !== g.id && x.id !== s.factions.find((f) => f.isPlayer)!.rulerId,
    )!;
    t.loyalty = 40;
    const before = t.loyalty;
    const r = dispatch(s, {
      type: 'grantTreasure',
      cityId: city.id,
      generalId: g.id,
      targetId: t.id,
    });
    expect(r.result.ok).toBe(true);
    expect(s.cities[city.id]!.treasure).toBe(1);
    expect(s.generals[t.id]!.loyalty).toBeGreaterThan(before);
  });

  it('没有宝物时不能赏宝', () => {
    const { s, city, gens } = setup(322);
    city.treasure = 0;
    const r = dispatch(s, {
      type: 'grantTreasure',
      cityId: city.id,
      generalId: gens[0]!.id,
      targetId: gens[1]!.id,
    });
    expect(r.result).toEqual({ ok: false, reason: 'Insufficient treasure' });
  });

  it('没收装备需要武库，且目标必须带着装备', () => {
    const { s, city, gens } = setup(323);
    const g = gens[0]!;
    const t = gens[1]!;
    city.facilities.weaponShop = false;
    t.weaponId = 2;
    expect(
      dispatch(s, { type: 'seizeGear', cityId: city.id, generalId: g.id, targetId: t.id }).result,
    ).toEqual({ ok: false, reason: 'No armory in this city' });

    city.facilities.weaponShop = true;
    delete t.weaponId;
    delete t.armorId;
    expect(
      dispatch(s, { type: 'seizeGear', cityId: city.id, generalId: g.id, targetId: t.id }).result,
    ).toEqual({ ok: false, reason: 'Target has no gear' });

    t.weaponId = 4;
    t.loyalty = 70;
    const r = dispatch(s, { type: 'seizeGear', cityId: city.id, generalId: g.id, targetId: t.id });
    expect(r.result.ok).toBe(true);
    expect(s.generals[t.id]!.weaponId).toBeUndefined();
    expect(s.generals[t.id]!.loyalty).toBe(62);
  });
});

describe('探索宝物', () => {
  it('多次探索中会出现名马或兵书（10% 分支）', () => {
    const { s, city, gens } = setup(321);
    const g = gens[0]!;
    let found = 0;
    for (let m = 0; m < 240 && found === 0; m++) {
      g.usedThisMonth = false;
      const r = dispatch(s, { type: 'search', cityId: city.id, generalId: g.id });
      if (r.result.ok) {
        const hit = r.events.find((e) => e.type === 'search' && e.found === 'item');
        if (hit) {
          found += 1;
          expect(g.horseId !== undefined || g.bookId !== undefined).toBe(true);
        }
      }
      startMonth(s, []);
    }
    expect(found).toBe(1);
  });
});
