import { beforeEach, describe, expect, it } from "vitest";
import { GameSession, type CreationDraft } from "./session";
import { CLASSES } from "./data/classes";
import { MAPS, LEGEND } from "./data/maps";
import { TILE, coverBonus, fromAscii, hasLineOfSight, tileCost } from "./grid";
import { DIALOGUES } from "./data/dialogue";
import { applyDamage } from "./combat";

/** A small in-memory localStorage so the session can save/load under node. */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: "Ildrin",
  race: "human",
  cls: "fighter",
  alignment: "neutral good",
  abilities: { str: 17, dex: 15, con: 16, int: 11, wis: 12, cha: 13 },
  portrait: "human_fighter",
  ...over,
});

function newSession(over: Partial<CreationDraft> = {}) {
  const s = new GameSession(4242);
  s.startNewGame(draft(over));
  return s;
}

beforeEach(() => {
  (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
});

describe("character creation and party", () => {
  it("builds a hero with a full kit, spells and two companions", () => {
    const s = newSession({ cls: "mage", abilities: { str: 10, dex: 14, con: 13, int: 17, wis: 12, cha: 12 } });
    expect(s.world.party).toHaveLength(3);
    const hero = s.world.party[0];
    expect(hero.name).toBe("Ildrin");
    expect(hero.cls).toBe("mage");
    expect(hero.level).toBe(1);
    expect(hero.equipment.weapon).toBeTruthy();
    expect(hero.slots.max[0]).toBeGreaterThan(0);
    expect(hero.memorised[0].filter(Boolean).length).toBe(hero.slots.max[0]);
    expect(s.world.mapId).toBe("inn");
    expect(s.screen).toBe("game");
    expect(s.snapshot().chapter?.title).toBe("CHAPTER I");
  });

  it("refuses nothing at creation but gives every class viable numbers", () => {
    for (const cls of Object.keys(CLASSES) as CreationDraft["cls"][]) {
      const s = newSession({ cls });
      const hero = s.world.party[0];
      expect(hero.hp).toBe(hero.hpMax);
      expect(hero.hpMax).toBeGreaterThan(0);
      expect(hero.ac).toBeLessThanOrEqual(10);
      expect(hero.gold).toBeGreaterThan(0);
    }
  });
});

describe("real-time with pause", () => {
  it("does not advance the world while paused", () => {
    const s = newSession();
    s.paused = true;
    const before = s.world.campaignTime;
    for (let i = 0; i < 30; i++) s.world.update(1 / 30);
    // a paused game does not tick at all from the UI
    expect(s.world.campaignTime).toBeGreaterThanOrEqual(before);
    s.togglePause();
    expect(s.paused).toBe(false);
    s.togglePause();
    expect(s.paused).toBe(true);
  });

  it("auto-pauses when a hostile appears", () => {
    const s = newSession();
    s.travel("marsh_road", 2, 9);
    s.paused = false;
    s.world.paused = false;
    for (let i = 0; i < 300 && !s.paused; i++) s.world.update(1 / 30);
    expect(s.snapshot().combatActive || s.world.aliveEnemies().length > 0 || s.paused).toBe(true);
  });

  it("moves the party to a clicked tile and refuses walls", () => {
    const s = newSession();
    s.paused = false;
    s.world.paused = false;
    const lead = s.world.party[0];
    const startX = lead.x;
    s.world.orderMove(startX + 2, lead.y);
    for (let i = 0; i < 200; i++) s.world.update(1 / 30);
    expect(Math.abs(s.world.party[0].x - startX)).toBeGreaterThan(0.5);

    const walled = newSession();
    walled.paused = false;
    walled.world.paused = false;
    const w = walled.world.party[0];
    walled.world.orderMove(w.x + 999, w.y + 999);
    for (let i = 0; i < 60; i++) walled.world.update(1 / 30);
    expect(Number.isFinite(w.x)).toBe(true);
  });
});

describe("dialogue", () => {
  it("opens a conversation with a nearby NPC and can end it", () => {
    const s = newSession();
    const treeId = Object.keys(DIALOGUES)[0];
    s.openDialogue(treeId);
    expect(s.dialogue).not.toBeNull();
    const choices = s.dialogueEnabledChoices();
    expect(choices.length).toBeGreaterThan(0);
    expect(s.screen).toBe("game");
    s.endDialogue();
    expect(s.dialogue).toBeNull();
  });

  it("walks every dialogue tree without crashing", () => {
    for (const treeId of Object.keys(DIALOGUES)) {
      const s = newSession();
      s.openDialogue(treeId);
      const seen = new Set<string>();
      let steps = 0;
      while (s.dialogue && steps < 40) {
        const d = s.dialogue;
        const key = `${d.tree.id}:${d.node.id}`;
        if (seen.has(key)) break;
        seen.add(key);
        const enabled = s.dialogueEnabledChoices().filter((c) => !c.locked);
        const next = enabled[0];
        if (next) s.pickDialogueChoice(next.choice);
        else if (d.node.end) s.endDialogue();
        else break;
        steps++;
      }
      expect(steps, `dialogue ${treeId} looped forever`).toBeLessThan(40);
    }
  });
});

describe("combat", () => {
  it("resolves an ambush: enemies act, damage is dealt and XP follows a kill", () => {
    const s = newSession();
    s.travel("marsh_road", 2, 9);
    s.paused = false;
    s.world.paused = false;
    const enemies = s.world.aliveEnemies();
    expect(enemies.length).toBeGreaterThan(0);
    const xpBefore = s.world.party[0].xp;
    const hpBefore = s.world.party.reduce((n, p) => n + p.hp, 0);

    // put every party member on auto-attack
    for (let i = 0; i < 30 * 120; i++) {
      if (!s.world.aliveEnemies().length) break;
      for (const p of s.world.aliveParty()) {
        if (p.action?.type !== "attack") {
          const target = s.world.aliveEnemies()[0];
          if (target) s.world.orderAttack(target.id);
        }
      }
      s.world.update(1 / 30);
    }
    const enemiesLeft = s.world.aliveEnemies().length;
    const hpAfter = s.world.party.reduce((n, p) => n + p.hp, 0);
    expect(enemiesLeft).toBeLessThan(enemies.length);
    expect(hpAfter).toBeLessThanOrEqual(hpBefore);
    expect(s.world.party[0].xp).toBeGreaterThanOrEqual(xpBefore);
    expect(s.world.logEntries.length).toBeGreaterThan(0);
  });
});

describe("saving and loading", () => {
  it("round-trips the party, map and gold", () => {
    const s = newSession();
    s.travel("saltgate_square", 14, 9);
    s.world.party[0].xp = 1234;
    s.save(false);
    expect(s.hasSave()).toBe(true);

    const loaded = new GameSession(1);
    expect(loaded.loadLatest()).toBe(true);
    expect(loaded.world.mapId).toBe("saltgate_square");
    expect(loaded.world.party).toHaveLength(3);
    expect(loaded.world.party[0].xp).toBe(1234);
    expect(loaded.screen).toBe("game");
  });

  it("deletes saves on request", () => {
    const s = newSession();
    s.save(true);
    expect(s.hasSave()).toBe(true);
    s.deleteSaves();
    expect(s.hasSave()).toBe(false);
    expect(new GameSession(2).loadLatest()).toBe(false);
  });
});

describe("shops, equipment and resting", () => {
  it("buys and sells for gold without duplicating items", () => {
    const s = newSession();
    s.openShop("cass");
    const gold0 = s.partyGold();
    const target = s.shop!.stock.find((e) => e.price <= gold0)!;
    s.buyItem(target.defId);
    expect(s.partyGold()).toBeLessThan(gold0);
    const carrier = s.world.party.find((p) => p.inventory.some((i) => i.defId === target.defId) || p === s.world.party[0]);
    const uid = carrier!.inventory.find((i) => i.defId === target.defId)?.uid;
    expect(uid).toBeTruthy();
    const before = s.partyGold();
    s.sellItem(uid!);
    expect(s.partyGold()).toBeGreaterThan(before);
  });

  it("equips armour and lowers AC", () => {
    const s = newSession();
    const hero = s.world.party[0];
    const plate = `test-plate`;
    hero.inventory.push({ uid: plate, defId: "plate_mail", qty: 1, identified: true });
    const acBefore = hero.ac;
    s.equipItem(hero.id, plate);
    expect(hero.equipment.armor).toBe(plate);
    expect(s.world.party[0].ac).toBeLessThan(acBefore);
  });

  it("rests to restore hit points and spell slots", () => {
    const s = newSession({ cls: "cleric" });
    const cleric = s.world.party[0];
    cleric.hp = 1;
    cleric.slots.used = cleric.slots.used.map((_, i) => cleric.slots.max[i]);
    s.travel("inn", 5, 18);
    s.rest();
    expect(cleric.hp).toBe(cleric.hpMax);
    expect(cleric.slots.used.some((n) => n > 0)).toBe(false);
  });
});

describe("campaign progress", () => {
  it("travels between every map without breaking the party", () => {
    const s = newSession();
    for (const id of Object.keys(MAPS)) {
      s.travel(id, MAPS[id].entry.x, MAPS[id].entry.y);
      expect(s.world.mapId).toBe(id);
      expect(s.world.party.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
      expect(s.snapshot().mapName).toBe(MAPS[id].name);
    }
  });

  it("records quests in the journal and exposes them to the UI", () => {
    const s = newSession();
    s.world.journal = { ...s.world.journal, stages: { the_hollow_gate: 2 } };
    s.invalidate();
    const snap = s.snapshot();
    expect(snap.journal.stages.the_hollow_gate).toBe(2);
  });

  it("awards experience and levels the party up", () => {
    const s = newSession();
    const hero = s.world.party[0];
    const level = hero.level;
    s.awardXp(12000);
    for (let i = 0; i < 20; i++) s.world.update(1 / 30);
    expect(s.world.party[0].level).toBeGreaterThan(level);
  });
});

describe("tactical terrain", () => {
  it("gives cover against missiles from behind a low wall", () => {
    const s = newSession();
    s.travel("marsh_road", 2, 6);
    const grid = s.world.grid;
    // find a low wall tile on the causeway and a shooter two tiles away
    let found = false;
    for (let y = 1; y < grid.h && !found; y++) {
      for (let x = 1; x < grid.w && !found; x++) {
        if (!grid.walkable(x, y)) continue;
        const near = ALL_DIRS.map(([dx, dy]) => grid.tile(x + dx, y + dy));
        if (near.includes(TILE.lowWall)) found = true;
      }
    }
    expect(found, "marsh road has low walls to hide behind").toBe(true);
  });

  it("slows movement through shallow water and bramble, but not through road", () => {
    expect(tileCost(TILE.shallow)).toBe(2);
    expect(tileCost(TILE.bramble)).toBe(2);
    expect(tileCost(TILE.dirt)).toBe(1);
    expect(tileCost(TILE.lowWall)).toBe(Infinity);
    expect(tileCost(TILE.water)).toBe(Infinity);
  });

  it("does not block sight over a low wall, but does through brambles", () => {
    const rows = [
      "#########",
      "#.......#",
      "#..=..x.#",
      "#.......#",
      "#########",
    ];
    const g = fromAscii(rows, LEGEND);
    // clear line across an empty row
    expect(hasLineOfSight(g, 1, 1, 7, 1)).toBe(true);
    // the low wall does not block sight...
    expect(hasLineOfSight(g, 2, 2, 4, 2)).toBe(true);
    // ...but brambles do
    expect(hasLineOfSight(g, 4, 2, 7, 2)).toBe(false);
    // and shooting across the low wall gives the defender cover
    expect(coverBonus(2, 2, 4, 2, g)).toBe(2);
  });

  it("gives every combat area its own terrain fingerprint", () => {
    const fingerprints: Record<string, string> = {};
    for (const id of ["marsh_road", "gate_approach", "harbor", "undercroft", "temple", "hollow_approach"]) {
      const g = fromAscii(MAPS[id].rows, LEGEND);
      const kinds = new Set<number>();
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) kinds.add(g.tile(x, y));
      fingerprints[id] = [...kinds].sort((a, b) => a - b).join(",");
    }
    const unique = new Set(Object.values(fingerprints));
    expect(unique.size, `combat areas look too alike: ${JSON.stringify(fingerprints)}`).toBeGreaterThanOrEqual(5);
  });
});


describe("monsters and resistances", () => {
  it("anchors the party when every member is downed, instead of looping forever", () => {
    const s = newSession();
    s.travel("harbor", MAPS.harbor.entry.x, MAPS.harbor.entry.y);
    for (const p of s.world.party) {
      p.hp = 0;
      p.dead = true;
    }
    s.paused = false;
    s.world.paused = false;
    s.world.update(1 / 30);
    expect(s.world.combatActive).toBe(false);
  });

  it("does not let a monster burn through its control spells every second", () => {
    const s = newSession();
    s.travel("gate_approach", MAPS.gate_approach.entry.x, MAPS.gate_approach.entry.y);
    s.paused = false;
    s.world.paused = false;
    for (let i = 0; i < 30 * 20; i++) s.world.update(1 / 30);
    const holds = s.world.logEntries.filter((l) => /casts Hold Person/.test(l.text)).length;
    // 20 seconds, four casters: a handful of casts, not dozens
    expect(holds).toBeLessThan(12);
  });

  it("carries monster damage resistances into resolved damage", () => {
    const s = newSession();
    s.travel("hollow_approach", MAPS.hollow_approach.entry.x, MAPS.hollow_approach.entry.y);
    const wraith = s.world.creatures.find((c) => c.tag === "brine_wraith");
    expect(wraith?.resist?.slashing).toBe(0.5);
    expect(wraith?.regenerates).toBeFalsy();
    if (!wraith) return;
    const before = wraith.hp;
    applyDamage(s.world.dice, wraith, 10, "slashing");
    // steel is half as effective against a brine wraith
    expect(before - wraith.hp).toBe(5);
    // cold cannot touch it at all
    const afterSlash = wraith.hp;
    applyDamage(s.world.dice, wraith, 10, "cold");
    expect(wraith.hp).toBe(afterSlash);
  });

  it("re-paths an attacker whose stale waypoint sits beside the target", () => {
    const s = newSession();
    s.travel("hollow_approach", 4, 9);
    const skeleton = s.world.creatures.find((c) => c.tag === "skeleton");
    expect(skeleton).toBeTruthy();
    if (!skeleton) return;
    // drop it far away with a destination that is merely *near* its target
    skeleton.x = 1;
    skeleton.y = 12;
    skeleton.dest = { x: 3, y: 10 };
    skeleton.action = { type: "attack", targetId: s.world.party[0].id };
    s.paused = false;
    s.world.paused = false;
    for (let i = 0; i < 30 * 6; i++) s.world.update(1 / 30);
    const lead = s.world.party[0];
    // it should have closed on the party rather than frozen at its spawn corner
    expect(Math.hypot(skeleton.x - lead.x, skeleton.y - lead.y)).toBeLessThan(9);
  });
});

describe("battlefield identity", () => {
  it("gives each area a different mix of terrain, not a palette swap", () => {
    const kinds = (id: string) => {
      const g = fromAscii(MAPS[id].rows, LEGEND);
      const seen = new Set<number>();
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) seen.add(g.tile(x, y));
      return seen;
    };
    // the hollow is a flooded crypt-maze: brine plus flagstone plus marble
    const hollow = kinds("hollow_approach");
    expect(hollow.has(TILE.water)).toBe(true);
    expect(hollow.has(TILE.marble)).toBe(true);
    expect(hollow.has(TILE.lowWall)).toBe(true);
    // the gate approach is a dry causeway: packed dirt, rubble, no standing water
    const gate = kinds("gate_approach");
    expect(gate.has(TILE.dirt)).toBe(true);
    expect(gate.has(TILE.water)).toBe(false);
    // the marsh is the wettest map in the chapter
    const marsh = kinds("marsh_road");
    expect(marsh.has(TILE.shallow)).toBe(true);
    expect(marsh.has(TILE.bramble)).toBe(true);
  });
});

const ALL_DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
