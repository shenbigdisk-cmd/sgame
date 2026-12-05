/**
 * The living world.
 *
 * Owns the current map, every creature, the party, ground items, doors and
 * triggers, and advances them one fixed step at a time. The renderer is a
 * pure view over this state; the UI sends intents (move, attack, cast, talk)
 * and the world resolves them, emitting a stream of events for the log, the
 * journal and the floating combat text.
 */
import { Dice } from "./dice";
import {
  acAgainst,
  addItem,
  attackInterval,
  computeAc,
  effectiveMods,
  equip,
  hasEffect,
  levelUp,
  removeItem,
  seedProficiencies,
  weaponItem,
} from "./character";
import { attack as resolveAttackRoll, applyDamage, type CombatEvent } from "./combat";
import {
  findPath,
  fromAscii,
  hasLineOfSight,
  nearestWalkable,
  coverBonus,
  TileMap,
  TILE,
  type Point,
} from "./grid";
import {
  addEffect,
  canCast,
  consumeSpell,
  resolveCast,
  tickEffects,
} from "./spellcasting";
import {
  LEGEND,
  MAPS,
  type MapDef,
  type ObjectDef,
  type SpawnDef,
  type TriggerDef,
} from "./data/maps";
import { MONSTERS_BY_ID, NPCS_BY_ID, spawnMonster, spawnNpc } from "./data/monsters";
import { SPELLS_BY_ID } from "./data/spells";
import { emptyJournal, applyJournalEntry, type JournalState } from "./data/journal";
import { itemDef } from "./data/items";
import { rollLoot } from "./loot";
import type {
  Creature,
  EnemyAiProfile,
  GameMapObject,
  GroundItem,
  InventoryItem,
  PartyMemberSnapshot,
} from "./types";
import { uid } from "./character";

/** Debuffs a monster will not recast while they are still in force. */
const CONTROL_BUFFS = new Set(["hold", "sleep", "stun", "entangle", "slow", "fear", "charm", "confusion", "blind", "silence"]);

export interface WorldEvent extends CombatEvent {
  /** Game-clock time the event happened. */
  t: number;
}

export interface ObjectState extends GameMapObject {
  def: ObjectDef;
}

export interface CombatantSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  team: Creature["team"];
  level: number;
  ac: number;
  statuses: string[];
  caster?: boolean;
  dead: boolean;
}

export type LogKind = "combat" | "story" | "system" | "good" | "bad" | "dialogue";

export interface LogEntry {
  id: number;
  t: number;
  text: string;
  kind: LogKind;
}

export interface WorldOptions {
  seed?: number;
  difficulty?: number;
  mapId?: string;
  party: Creature[];
  flags?: Record<string, boolean>;
  journal?: JournalState;
}

export interface FxRequest {
  kind: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  duration: number;
}

export class World {
  dice: Dice;
  mapId: string;
  mapDef: MapDef;
  grid: TileMap;
  party: Creature[];
  creatures: Creature[];
  objects: ObjectState[];
  ground: GroundItem[] = [];
  triggers: TriggerDef[];
  flags: Record<string, boolean>;
  journal: JournalState;
  /** Seconds of simulated time since the map loaded. */
  time = 0;
  /** Total campaign time. */
  campaignTime = 0;
  paused = true;
  events: WorldEvent[] = [];
  logEntries: LogEntry[] = [];
  fx: Array<FxRequest & { t: number }> = [];
  /** Party order queued from clicks; the last click is the "formation anchor". */
  selection = new Set<string>();
  difficulty: number;
  /** Id of a creature the party is currently talking to. */
  dialogueNpc: string | null = null;
  /** Which encounter/area the party came from, for the world map. */
  visited = new Set<string>();
  combatActive = false;
  private logId = 1;
  /** Called when the world wants the UI to open a dialogue. */
  onDialogue: ((tree: string, npcId: string) => void) | null = null;
  onJournal: (() => void) | null = null;
  onLevelUp: ((c: Creature) => void) | null = null;
  onChapter: ((title: string, subtitle: string) => void) | null = null;
  onTravel: ((map: string, x: number, y: number) => void) | null = null;

  constructor(opts: WorldOptions) {
    this.dice = new Dice(opts.seed ?? 0xba11);
    this.party = opts.party;
    this.difficulty = opts.difficulty ?? 1;
    this.flags = opts.flags ?? {};
    this.journal = opts.journal ?? emptyJournal();
    this.creatures = [];
    this.objects = [];
    this.triggers = [];
    this.mapDef = MAPS[opts.mapId ?? "inn"];
    this.mapId = this.mapDef.id;
    this.grid = new TileMap(1, 1);
    this.loadMap(this.mapId, this.mapDef.entry.x, this.mapDef.entry.y, true);
  }

  /* ------------------------------------------------------------- map setup */

  loadMap(mapId: string, x: number, y: number, keepParty = true): void {
    const def = MAPS[mapId];
    if (!def) return;
    this.mapId = mapId;
    this.mapDef = def;
    this.grid = fromAscii(def.rows, LEGEND);
    this.creatures = [];
    this.spellBudget.clear();
    this.objects = def.objects.map((o) => ({ ...o, open: false, used: false, def: o }));
    this.triggers = def.triggers;
    this.ground = [];
    this.time = 0;
    this.events = [];
    this.fx = [];
    this.visited.add(mapId);
    // spawn creatures
    for (const s of def.spawns) this.spawnFromDef(s);
    // place the party
    const anchors = formation(x, y, this.party.length);
    this.party.forEach((c, i) => {
      if (c.dead && keepParty) {
        // revived at 1hp when changing area, like the classics
        c.hp = 1;
        c.dead = false;
      }
      if (c.hp <= 0) {
        c.hp = 1;
        c.dead = false;
      }
      const a = anchors[i] ?? { x, y };
      const spot = nearestWalkable(this.grid, a.x, a.y) ?? { x, y };
      c.x = spot.x;
      c.y = spot.y;
      c.path = undefined;
      c.dest = undefined;
      c.action = undefined;
      c.effects = [];
      c.nextAttackAt = 0;
    });
    this.selection = new Set(this.party.filter((c) => !c.dead).map((c) => c.id));
    this.log(`Entered ${def.name}.`, "system");
    this.paused = true;
    this.combatActive = false;
  }

  private spawnFromDef(s: SpawnDef): Creature | null {
    if (s.ifFlag && !this.flags[s.ifFlag]) return null;
    if (s.unlessFlag && this.flags[s.unlessFlag]) return null;
    if (s.setFlag && this.flags[s.setFlag]) return null;
    const spot = nearestWalkable(this.grid, s.x, s.y);
    if (!spot) return null;
    let c: Creature | null = null;
    if (MONSTERS_BY_ID[s.id]) {
      const def = MONSTERS_BY_ID[s.id];
      c = spawnMonster(def, spot.x, spot.y, this.dice, {
        elite: s.elite,
        name: s.name ?? def.name,
        team: s.team === "neutral" ? "neutral" : "enemy",
      });
    } else if (NPCS_BY_ID[s.id]) {
      c = spawnNpc(NPCS_BY_ID[s.id], spot.x, spot.y, this.dice);
      if (s.dialogue) c.dialogue = s.dialogue;
      if (s.team) c.team = s.team;
    } else if (s.id === "patron_drunk" || s.id === "patron_hooded" || s.id === "civilian_a" || s.id === "civilian_b" || s.id === "acolyte") {
      c = this.makeCivilian(s.name ?? "Townsfolk", s.id, spot.x, spot.y);
    }
    if (c) {
      if (s.name) c.name = s.name;
      if (s.facing !== undefined) c.facing = s.facing;
      this.creatures.push(c);
      if (s.setFlag) this.flags[s.setFlag] = true;
    }
    return c;
  }

  private makeCivilian(name: string, id: string, x: number, y: number): Creature {
    const base = spawnNpc(
      {
        id,
        name,
        title: "Townsfolk",
        cls: "fighter",
        race: "human",
        level: 1,
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        alignment: "true neutral",
        model: "civilian",
        blurb: "",
      },
      x,
      y,
      this.dice,
    );
    base.team = "neutral";
    base.morale = 8;
    base.speed = 0;
    return base;
  }

  /* -------------------------------------------------------------- helpers */

  allCreatures(): Creature[] {
    return [...this.party, ...this.creatures];
  }

  creatureById(id: string): Creature | undefined {
    return this.allCreatures().find((c) => c.id === id);
  }

  aliveParty(): Creature[] {
    return this.party.filter((c) => !c.dead);
  }

  aliveEnemies(): Creature[] {
    return this.creatures.filter((c) => c.team === "enemy" && !c.dead);
  }

  selected(): Creature[] {
    return this.party.filter((c) => this.selection.has(c.id));
  }

  select(ids: string[]): void {
    this.selection = new Set(ids.filter((id) => this.party.some((p) => p.id === id && !p.dead)));
  }

  log(text: string, kind: LogKind = "story"): void {
    const entry: LogEntry = { id: this.logId++, t: this.campaignTime, text, kind };
    this.logEntries.push(entry);
    if (this.logEntries.length > 400) this.logEntries.shift();
  }

  emit(e: CombatEvent): void {
    this.events.push({ ...e, t: this.campaignTime });
    if (e.kind === "miss" || e.kind === "attackRoll" || e.kind === "damage" || e.kind === "heal" || e.kind === "save" || e.kind === "death") {
      this.log(e.text, e.kind === "heal" ? "good" : e.kind === "death" ? "bad" : "combat");
    } else if (e.kind === "text" || e.kind === "effect") {
      this.log(e.text, "combat");
    }
  }

  /* --------------------------------------------------------------- intents */

  /** Move the current selection to a world point, keeping a loose formation. */
  orderMove(tx: number, ty: number): void {
    const sel = this.selected();
    if (!sel.length) return;
    const spots = formation(tx, ty, sel.length);
    sel.forEach((c, i) => {
      const target = spots[i];
      c.action = { type: "move" };
      c.queuedPath = undefined;
      this.setDestination(c, target.x, target.y);
      c.selected = true;
    });
  }

  /**
   * Single-creature move (used by drag formations and AI).
   *
   * `keepAction` lets combat and scripting move a creature without clobbering
   * the attack/cast order it is currently executing.
   */
  setDestination(c: Creature, tx: number, ty: number, keepAction = false): void {
    const blocked = (x: number, y: number) => this.blockedFor(c, x, y);
    // goal cells occupied by another creature are unreachable, so path to the
    // nearest free cell around the goal instead
    let goal = nearestWalkable(this.grid, Math.round(tx), Math.round(ty), blocked) ?? { x: Math.round(tx), y: Math.round(ty) };
    if (Math.hypot(goal.x - tx, goal.y - ty) > 2.2) {
      const alt = nearestWalkable(this.grid, Math.round(c.x + (tx - c.x) * 0.5), Math.round(c.y + (ty - c.y) * 0.5), blocked);
      if (alt) goal = alt;
    }
    const path = findPath(this.grid, { x: c.x, y: c.y }, goal, { blocked });
    c.dest = { x: goal.x, y: goal.y };
    c.path = path.length ? path : undefined;
    if (!keepAction) c.action = { type: "move" };
  }

  private blockedFor(mover: Creature, x: number, y: number): boolean {
    // occupied by another living creature
    for (const c of this.allCreatures()) {
      if (c === mover || c.dead) continue;
      if (Math.round(c.x) === x && Math.round(c.y) === y) return true;
    }
    // closed doors
    for (const o of this.objects) {
      if (o.kind !== "door" || o.open) continue;
      if (Math.round(o.x) === x && Math.round(o.y) === y) return true;
    }
    return false;
  }

  /** Attack a creature with the selection. */
  orderAttack(targetId: string): void {
    const target = this.creatureById(targetId);
    if (!target || target.dead) return;
    for (const c of this.selected()) {
      if (c.action?.type === "attack" && c.action.targetId === targetId) continue;
      c.action = { type: "attack", targetId };
      if (c.path && Math.hypot((c.dest?.x ?? 0) - target.x, (c.dest?.y ?? 0) - target.y) > 3) c.path = undefined;
    }
  }

  orderCast(casterId: string, spellId: string, targetId?: string, tx?: number, ty?: number): boolean {
    const caster = this.creatureById(casterId);
    if (!caster) return false;
    const check = canCast(caster, spellId);
    if (!check.ok) {
      this.log(check.reason ?? "Cannot cast.", "bad");
      return false;
    }
    caster.action = { type: "cast", spell: spellId, targetId, tx, ty };
    caster.path = undefined;
    return true;
  }

  orderTalk(npcId: string): void {
    const npc = this.creatureById(npcId);
    if (!npc) return;
    const lead = this.selected()[0] ?? this.aliveParty()[0];
    if (!lead) return;
    // walk close enough, then talk
    const dist = Math.hypot(lead.x - npc.x, lead.y - npc.y);
    if (dist > 2.4) {
      this.setDestination(lead, npc.x, npc.y);
      lead.queuedPath = undefined;
      lead.action = { type: "talk", dialogue: npc.dialogue ?? "" };
      // remember who we're walking to
      (lead as Creature & { talkTarget?: string }).talkTarget = npc.id;
      return;
    }
    this.beginDialogue(npc);
  }

  beginDialogue(npc: Creature): void {
    if (!npc.dialogue) {
      this.log(`${npc.name} has nothing to say.`, "story");
      return;
    }
    this.dialogueNpc = npc.id;
    this.paused = true;
    this.onDialogue?.(npc.dialogue, npc.id);
  }

  orderInteract(x: number, y: number): void {
    const obj = this.objectAt(x, y);
    if (!obj) {
      // maybe a ground item
      const g = this.ground.find((it) => Math.hypot(it.x - x, it.y - y) < 1.2);
      if (g) this.pickUp(g.id);
      return;
    }
    const lead = this.selected()[0] ?? this.aliveParty()[0];
    if (!lead) return;
    const dist = Math.hypot(lead.x - obj.x, lead.y - obj.y);
    if (dist > 1.8) {
      this.setDestination(lead, obj.x, obj.y);
      (lead as Creature & { interactTarget?: string }).interactTarget = obj.id;
      return;
    }
    this.activateObject(obj, lead);
  }

  objectAt(x: number, y: number): ObjectState | undefined {
    return this.objects.find((o) => {
      const w = o.w ?? 1;
      const h = o.h ?? 1;
      return x >= o.x - 0.5 && x <= o.x + w - 0.5 && y >= o.y - 0.5 && y <= o.y + h - 0.5;
    });
  }

  activateObject(obj: ObjectState, actor: Creature): void {
    switch (obj.kind) {
      case "door":
      case "stairs": {
        if (obj.locked && obj.locked > 0) {
          this.log(`${obj.name} is locked.`, "bad");
          return;
        }
        if (obj.needsFlag && !this.flags[obj.needsFlag]) {
          this.log(`${obj.name} will not open. Not yet.`, "bad");
          return;
        }
        if (obj.to) {
          this.log(`You pass through ${obj.name}.`, "story");
          if (obj.setsFlag) this.flags[obj.setsFlag] = true;
          this.onTravel?.(obj.to.map, obj.to.x, obj.to.y);
        }
        return;
      }
      case "chest":
      case "container": {
        if (obj.used) {
          this.log(`${obj.name} is empty.`, "system");
          return;
        }
        if (obj.locked && obj.locked > 0) {
          const skill = actor.skills?.["Open Locks"] ?? 0;
          const roll = this.dice.die(100);
          const bonus = obj.locked > 12 ? 0 : 0;
          if (roll <= skill + bonus) {
            this.log(`${actor.name} picks the lock on ${obj.name}.`, "good");
            obj.locked = 0;
          } else {
            this.log(`${actor.name} fails to pick the lock (${roll} vs ${skill}).`, "bad");
            return;
          }
        }
        if (obj.trap && !obj.trap.disarmed) {
          const trap = obj.trap;
          const find = actor.skills?.["Find Traps"] ?? 0;
          if (find > 0 && this.dice.die(100) <= find) {
            this.log(`${actor.name} spots a trap on ${obj.name}.`, "good");
            if (this.dice.die(100) <= (actor.skills?.["Find Traps"] ?? 0)) {
              trap.disarmed = true;
              this.log(`${actor.name} disarms the trap.`, "good");
            } else {
              this.log(`The trap springs!`, "bad");
              for (const p of this.aliveParty()) {
                for (const e of applyDamage(this.dice, p, this.dice.roll(trap.damage).total, "piercing", { save: { kind: trap.save, forHalf: true } })) this.emit(e);
              }
              return;
            }
          }
        }
        obj.used = true;
        for (const id of obj.contents ?? []) {
          if (id.startsWith("gold:")) {
            const amount = this.dice.roll(id.slice(5)).total;
            obj.gold = (obj.gold ?? 0) + amount;
          } else {
            addItem(actor, id, 1, false);
            this.log(`${actor.name} finds ${itemDef(id)?.name ?? id}.`, "good");
          }
        }
        if (obj.gold) {
          const wanted = this.aliveParty();
          const share = Math.floor(obj.gold / Math.max(1, wanted.length));
          for (const p of wanted) p.gold += share;
          this.log(`Found ${obj.gold} gold.`, "good");
        }
        if (!obj.contents?.length && !obj.gold) this.log(`${obj.name} is empty.`, "system");
        return;
      }
      case "lever": {
        obj.used = !obj.used;
        this.log(`${actor.name} pulls ${obj.name}.`, "story");
        return;
      }
      default:
        this.log(`${obj.name}.`, "story");
    }
  }

  pickUp(groundId: string): void {
    const g = this.ground.find((it) => it.id === groundId);
    if (!g) return;
    const collector = this.selected()[0] ?? this.aliveParty()[0];
    if (!collector) return;
    for (const item of g.items) {
      const def = itemDef(item.defId);
      if (def?.stackable) addItem(collector, item.defId, item.qty, item.identified);
      else collector.inventory.push({ ...item });
      this.log(`${collector.name} picks up ${def?.name ?? item.defId}.`, "good");
    }
    if (g.gold) {
      for (const p of this.aliveParty()) p.gold += Math.floor(g.gold / this.aliveParty().length);
      this.log(`Found ${g.gold} gold.`, "good");
    }
    this.ground = this.ground.filter((it) => it.id !== groundId);
  }

  /** Cast a memorised spell outside combat (buffs, heals) from the HUD. */
  useItem(casterId: string, itemUid: string, targetId?: string): void {
    const caster = this.creatureById(casterId);
    if (!caster) return;
    const inv = caster.inventory.find((i) => i.uid === itemUid);
    if (!inv) return;
    const def = itemDef(inv.defId);
    if (!def) return;
    if (def.useSpell) {
      if (SPELLS_BY_ID[def.useSpell]) {
        const target = (targetId ? this.creatureById(targetId) : caster) ?? caster;
        this.applyItemSpell(caster, def.useSpell, target);
      } else {
        this.applySpecialItem(caster, def.useSpell, targetId);
      }
      if (def.charges !== undefined) {
        inv.charges = (inv.charges ?? def.charges) - 1;
        if ((inv.charges ?? 0) <= 0) removeItem(caster, inv.uid, 1);
      } else {
        removeItem(caster, inv.uid, 1);
      }
      return;
    }
    if (def.kind === "weapon" || def.kind === "armor" || def.slot !== "quick") {
      if (equip(caster, inv.uid)) {
        caster.ac = computeAc(caster).total;
        this.log(`${caster.name} equips ${def.name}.`, "system");
      }
    }
  }

  private applyItemSpell(caster: Creature, spellId: string, target: Creature): void {
    const spell = SPELLS_BY_ID[spellId];
    if (!spell) return;
    const saved = caster.casting;
    caster.casting = { spell: spellId, remaining: 0 };
    const result = resolveCast({
      dice: this.dice,
      caster,
      targets: [target],
      tx: target.x,
      ty: target.y,
      all: this.allCreatures(),
    });
    caster.casting = saved;
    for (const e of result.events) this.emit(e);
    if (result.fx) this.fx.push({ ...result.fx, t: this.time });
  }

  private applySpecialItem(caster: Creature, effect: string, targetId?: string): void {
    const target = targetId ? this.creatureById(targetId) ?? caster : caster;
    switch (effect) {
      case "potionStrength":
        addEffect(target, "strength", 60, 1, caster.id);
        this.log(`${target.name}'s muscles swell with giant strength.`, "good");
        break;
      case "fireResist":
        addEffect(target, "fireResist", 60, 1, caster.id);
        this.log(`${target.name} is warded against fire.`, "good");
        break;
      case "haste":
        addEffect(target, "haste", 20, 1, caster.id);
        this.log(`${target.name} moves with unnatural speed.`, "good");
        break;
      case "neutralizePoison":
        target.effects = target.effects.filter((e) => e.id !== "poison");
        this.log(`${target.name} is cured of poison.`, "good");
        break;
      case "identify":
        for (const item of caster.inventory) item.identified = true;
        this.log(`${caster.name} identifies the party's gear.`, "good");
        break;
      default:
        this.log(`${caster.name} uses the item.`, "system");
    }
  }

  /* --------------------------------------------------------------- update */

  /** Advance the world by dt seconds. */
  update(dt: number): void {
    if (this.paused) return;
    // clamp huge frames (tab switches)
    const step = Math.min(0.1, dt);
    this.time += step;
    this.campaignTime += step;
    let anyCombat = false;
    // a wiped party freezes the battlefield: nobody left to fight
    const partyUp = this.aliveParty().length > 0;
    for (const c of this.allCreatures()) {
      if (c.dead) continue;
      if (partyUp) this.updateCreature(c, step);
      if (c.flash) c.flash = Math.max(0, c.flash - step);
      const expired = tickEffects(c, step);
      for (const id of expired) {
        if (c.team === "party") this.log(`${c.name}'s ${id} wears off.`, "system");
      }
      // passive regeneration from items
      if (hasEffect(c, "regeneration") && c.hp < c.hpMax) c.hp = Math.min(c.hpMax, c.hp + step * 0.25);
      // poison / bleed tick
      const poison = c.effects.find((e) => e.id === "poison");
      if (poison && Math.floor(poison.remaining * 2) !== Math.floor((poison.remaining - step) * 2)) {
        for (const e of applyDamage(this.dice, c, this.dice.roll("1d2").total, "poison", { text: `${c.name} suffers from poison.` })) this.emit(e);
      }
      // terrain hazards: shallow water, brambles and rubble take their toll
      this.tickTerrainHazard(c, step);
      // salt troll regeneration
      if (c.regenerates && c.hp < c.hpMax && c.hp > 0 && Math.floor(this.time) % 6 === 0) c.hp = Math.min(c.hpMax, c.hp + 1);
    }
    if (partyUp && this.aliveEnemies().length) anyCombat = true;
    if (this.combatActive && !anyCombat && !partyUp) {
      this.log("The last of the party falls. The rain keeps falling.", "bad");
      this.paused = true;
    }
    this.combatActive = anyCombat;
    this.checkTriggers();
    this.cleanupDead();
    this.fx = this.fx.filter((f) => this.time - f.t < f.duration);
  }

  /** Terrain that damages whoever lingers in it. */
  private tickTerrainHazard(c: Creature, step: number): void {
    if (c.dead || c.team !== "party") return;
    const t = this.grid.tile(Math.round(c.x), Math.round(c.y));
    const now = Math.floor(this.time);
    const key = `hz_${c.id}`;
    const last = this.hazardTick.get(key) ?? -1;
    if (t === TILE.bramble && now !== last) {
      this.hazardTick.set(key, now);
      for (const e of applyDamage(this.dice, c, 1, "piercing", { text: `${c.name} is torn by the brambles.` })) this.emit(e);
    }
    void step;
  }

  private hazardTick = new Map<string, number>();
  private coverNoted = new Set<string>();
  /** Per-monster spell budget for a fight (control spells, heals). */
  private spellBudget = new Map<string, number>();

  private updateCreature(c: Creature, dt: number): void {
    // stagger: slowed creatures act half as often
    if (hasEffect(c, "slow") && Math.floor(this.time * 10) % 2 === 0) return;
    if (hasEffect(c, "stun") || hasEffect(c, "hold") || hasEffect(c, "sleep") || hasEffect(c, "entangle")) return;
    if (c.casting && c.casting.remaining > 0) {
      c.casting.remaining -= dt;
      if (c.casting.remaining <= 999) {
        // finish casting when the timer crosses zero
      }
      return;
    }
    const action = c.action;
    if (c.team === "enemy") this.updateEnemyAi(c, dt);
    if (action?.type === "attack" && c.action?.type === "attack") {
      this.doAttackAction(c, dt);
    } else if (c.action?.type === "cast") {
      this.doCastAction(c);
    } else if (c.action?.type === "talk") {
      const npcId = (c as Creature & { talkTarget?: string }).talkTarget;
      const npc = npcId ? this.creatureById(npcId) : undefined;
      if (npc && Math.hypot(c.x - npc.x, c.y - npc.y) < 2.4) {
        c.action = undefined;
        this.beginDialogue(npc);
      }
    } else if (c.action?.type === "use") {
      // handled instantly elsewhere
    }
    this.followPath(c, dt);
  }

  private followPath(c: Creature, dt: number): void {
    if (!c.path || !c.path.length) {
      if (c.action?.type === "move") c.action = undefined;
      return;
    }
    const next = c.path[0];
    const tx = next.x;
    const ty = next.y;
    const dx = tx - c.x;
    const dy = ty - c.y;
    const dist = Math.hypot(dx, dy);
    const speed = c.speed * (hasEffect(c, "haste") ? 2 : 1) * (hasEffect(c, "slow") ? 0.5 : 1);
    if (dist < 0.08) {
      c.x = tx;
      c.y = ty;
      c.path.shift();
      return;
    }
    const stepLen = Math.min(dist, speed * dt);
    // stop short if the next cell is occupied by a creature
    const blocked = this.blockedFor(c, Math.round(tx), Math.round(ty));
    if (blocked && dist < 1.1) {
      c.path.shift();
      if (!c.path.length) c.action = undefined;
      return;
    }
    c.x += (dx / dist) * stepLen;
    c.y += (dy / dist) * stepLen;
    c.facing = Math.atan2(dy, dx);
  }

  private doAttackAction(c: Creature, _dt: number): void {
    const action = c.action;
    if (action?.type !== "attack") return;
    const target = this.creatureById(action.targetId);
    if (!target || target.dead) {
      c.action = undefined;
      return;
    }
    const weapon = weaponItem(c)?.def.weapon;
    const natural = c.monsterAttacks?.[0];
    const reach = natural?.range && natural.range > 1 ? 1.6 : weapon?.kind === "ranged" || weapon?.kind === "thrown" ? 1.6 : 1.45;
    const dist = Math.hypot(target.x - c.x, target.y - c.y);
    if (dist > reach) {
      // Move into reach. The destination counts as good only if it is actually
      // adjacent to the target — a stale waypoint near (but not on) the target
      // used to deadlock the attacker in place.
      const destGood = !!c.dest && Math.hypot(c.dest.x - target.x, c.dest.y - target.y) <= reach;
      if (!destGood || !c.path?.length) this.setDestination(c, target.x, target.y, true);
      return;
    }
    if (!hasLineOfSight(this.grid, c.x, c.y, target.x, target.y)) {
      this.setDestination(c, target.x, target.y, true);
      return;
    }
    if (c.nextAttackAt > this.time) return;
    c.nextAttackAt = this.time + attackInterval(c);
    // hidden attacker strikes from stealth once
    const backstab = (c.effects.some((e) => e.id === "invisibility") || c.hidden) && !!c.skills && (c.skills["Move Silently"] ?? 0) > 0;
    const cover = coverBonus(c.x, c.y, target.x, target.y, this.grid);
    if (cover > 0 && !this.coverNoted.has(`${c.id}>${target.id}`)) {
      this.coverNoted.add(`${c.id}>${target.id}`);
      this.log(`${target.name} has cover (+${cover} AC) from ${c.name}.`, "system");
    }
    // monsters with several natural attacks (claw/claw/bite) strike with each
    const swings = c.monsterAttacks?.length ?? 0;
    const count = swings > 1 ? swings : 1;
    let anyHit = false;
    for (let i = 0; i < count; i++) {
      const outcome = resolveAttackRoll(this.dice, c, target, { backstab, acMod: cover, naturalIndex: i });
      for (const e of outcome.events) this.emit(e);
      if (outcome.hit) {
        anyHit = true;
        const special = c.monsterAttacks?.[i]?.special;
        if (special && !target.dead) this.applyMonsterSpecial(c, target, special);
      }
      if (target.dead) break;
    }
    if (anyHit && target.team !== "party") this.alertEnemies(c, target);
  }

  /** On-hit specials of natural attacks: paralysis, poison, life drain. */
  private applyMonsterSpecial(c: Creature, target: Creature, special: string): void {
    switch (special) {
      case "paralysis":
        if (!hasEffect(target, "hold") && this.dice.chance(30)) {
          addEffect(target, "hold", 4, 1, c.id);
          this.log(`${target.name} is paralysed by ${c.name}'s touch.`, "bad");
        }
        break;
      case "poison":
        if (!hasEffect(target, "poison")) {
          addEffect(target, "poison", 20, 1, c.id);
          this.log(`${c.name}'s bite poisons ${target.name}.`, "bad");
        }
        break;
      case "drain": {
        const drained = Math.min(4, Math.round(c.hpMax - c.hp));
        if (drained > 0) {
          c.hp = Math.min(c.hpMax, c.hp + drained);
          this.log(`${c.name} drinks ${target.name}'s warmth.`, "bad");
        }
        break;
      }
      case "disease":
        if (!hasEffect(target, "disease")) addEffect(target, "disease", 120, 1, c.id);
        break;
      case "burn":
        if (!hasEffect(target, "poison")) addEffect(target, "poison", 6, 1, c.id);
        break;
      default:
        break;
    }
  }

  private doCastAction(c: Creature): void {
    const action = c.action;
    if (action?.type !== "cast") return;
    const spell = SPELLS_BY_ID[action.spell];
    if (!spell) {
      c.action = undefined;
      return;
    }
    if (c.team === "party") {
      const check = canCast(c, action.spell);
      if (!check.ok) {
        this.log(check.reason ?? "Cannot cast.", "bad");
        c.action = undefined;
        return;
      }
    }
    const target = action.targetId ? this.creatureById(action.targetId) : undefined;
    const tx = action.tx ?? target?.x ?? c.x;
    const ty = action.ty ?? target?.y ?? c.y;
    if (spell.range > 1 && Math.hypot(tx - c.x, ty - c.y) > spell.range) {
      this.setDestination(c, tx, ty, true);
      return;
    }
    // finish the cast after the cast time
    c.action = undefined;
    if (c.team === "party") consumeSpell(c, action.spell);
    c.nextCastAt = this.time + Math.max(3, (spell.castTime ?? 1) + 2.5);
    const targets = this.pickSpellTargets(c, spell.id, target, tx, ty);
    c.casting = { spell: spell.id, remaining: 0 };
    const result = resolveCast({
      dice: this.dice,
      caster: c,
      targets,
      tx,
      ty,
      all: this.allCreatures(),
    });
    c.casting = undefined;
    for (const e of result.events) this.emit(e);
    if (result.fx) this.fx.push({ ...result.fx, t: this.time });
    if (result.spawn) {
      for (const id of result.spawn) {
        const def = MONSTERS_BY_ID[id] ?? MONSTERS_BY_ID["skeleton"];
        const spot = nearestWalkable(this.grid, tx + 1, ty) ?? { x: tx, y: ty };
        const servant = spawnMonster(def, spot.x, spot.y, this.dice, { name: `${c.name}'s Servant`, team: c.team });
        servant.ai = { kind: "melee", aggression: 1, preferredRange: 0 };
        this.creatures.push(servant);
      }
    }
    if (target && target.team !== c.team && target.team === "party") {
      // hostile spell on party: alert everyone nearby
      this.alertEnemies(c, target);
    }
  }

  private pickSpellTargets(caster: Creature, spellId: string, primary: Creature | undefined, tx: number, ty: number): Creature[] {
    const spell = SPELLS_BY_ID[spellId];
    if (!spell) return [];
    const friendly = ["bless", "prayer", "haste", "cureLightWounds", "cureSeriousWounds", "cureCriticalWounds", "barkskin", "stoneskin", "protectionFromEvil", "mirrorImage", "blur", "shield", "freedom", "lightningBolt", "fireball", "iceStorm", "cloudkill", "burningHands", "sleep", "holdPerson", "silence", "slow", "entangle", "flameStrike", "magicMissile", "acidArrow", "spiritualHammer", "dispelMagic", "animateDead"];
    void friendly;
    const isBuff = ["bless", "prayer", "haste"].includes(spellId);
    const all = this.allCreatures().filter((c) => !c.dead);
    if (isBuff) return all.filter((c) => c.team === caster.team);
    if (spell.targeting === "self" || spellId === "shield") return [caster];
    if (spell.targeting === "ally") return [primary ?? caster];
    if (spell.targeting === "single" || spell.targeting === "ray") {
      const hostile = all.filter((c) => c.team !== caster.team);
      if (primary && primary.team !== caster.team) return [primary];
      const nearest = hostile.sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))[0];
      return nearest ? [nearest] : [];
    }
    if (spell.targeting === "area") {
      const r = spell.radius ?? 3;
      return all.filter((c) => c.team !== caster.team && Math.hypot(c.x - tx, c.y - ty) <= r + c.radius);
    }
    return primary ? [primary] : [];
  }

  /* ------------------------------------------------------------------- AI */

  private updateEnemyAi(c: Creature, _dt: number): void {
    if (c.team !== "enemy" || !c.ai) return;
    // find target: nearest party member with line of sight, or the last attacker
    const party = this.aliveParty();
    if (!party.length) return;
    const aggroRange = c.ai.kind === "caster" ? 12 : 10;
    let target = party.find((p) => hasLineOfSight(this.grid, c.x, c.y, p.x, p.y) && Math.hypot(p.x - c.x, p.y - c.y) < aggroRange);
    if (!target) {
      // stay put (idle) but face the closest party member
      if (this.combatActive) target = party.slice().sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
    }
    if (!target) {
      c.action = undefined;
      c.path = undefined;
      return;
    }
    const distToTarget = Math.hypot(target.x - c.x, target.y - c.y);
    const preferred = c.ai.preferredRange;
    // Spell choice: heal > self-buff > control (only if not already in force) >
    // damage. A caster with nothing useful to cast closes to melee instead.
    if (c.ai.spells?.length && c.nextCastAt <= this.time && distToTarget <= 14 && hasLineOfSight(this.grid, c.x, c.y, target.x, target.y)) {
      const pick = this.chooseMonsterSpell(c, distToTarget, party);
      if (pick) {
        const selfTarget = pick.targeting === "self" || pick.targeting === "ally";
        c.action = {
          type: "cast",
          spell: pick.id,
          targetId: selfTarget ? c.id : target.id,
          tx: selfTarget ? c.x : target.x,
          ty: selfTarget ? c.y : target.y,
        };
        c.nextCastAt = this.time + Math.max(3, (pick.castTime ?? 1) + 2.5);
        return;
      }
    }
    const meleeReach = 1.45;
    if (c.ai.kind === "ranged" || c.ai.kind === "caster") {
      if (distToTarget < preferred - 1) {
        // back away
        const spot = nearestWalkable(this.grid, Math.round(c.x + (c.x - target.x)), Math.round(c.y + (c.y - target.y)));
        if (spot) this.setDestination(c, spot.x, spot.y, true);
        c.action = undefined;
        return;
      }
      if (distToTarget > (c.ai.kind === "ranged" ? 12 : 9)) {
        this.setDestination(c, target.x, target.y, true);
        return;
      }
      c.action = { type: "attack", targetId: target.id };
      return;
    }
    // melee, brute, skirmisher
    if (distToTarget <= meleeReach) {
      c.action = { type: "attack", targetId: target.id };
      return;
    }
    // occasionally gang up: pick a random living party member if already in combat
    const chosen = this.dice.chance(25) && this.combatActive ? this.dice.pick(party) : target;
    if (!c.path?.length || !c.dest || Math.hypot(c.dest.x - chosen.x, c.dest.y - chosen.y) > 1.6) {
      this.setDestination(c, chosen.x, chosen.y, true);
    }
    c.action = { type: "attack", targetId: chosen.id };
  }

  /** Pick the one spell a monster should use right now, or undefined. */
  private chooseMonsterSpell(
    c: Creature,
    dist: number,
    party: Creature[],
  ): (typeof SPELLS_BY_ID)[string] | undefined {
    const known = (c.ai?.spells ?? []).map((id) => SPELLS_BY_ID[id]).filter(Boolean);
    const ready = known.filter((sp) => (sp.range ?? 0) + 1 >= dist || sp.targeting === "self" || sp.targeting === "ally");
    if (!ready.length) return undefined;
    const hurt = c.hp / c.hpMax;
    const heals = this.spellBudget.get(`heal_${c.id}`) ?? 0;
    if (hurt < 0.6 && heals < (c.tag === "tide_priest" ? 3 : 1)) {
      const heal = ready.find((sp) => /^cure/.test(sp.id));
      if (heal) {
        this.spellBudget.set(`heal_${c.id}`, heals + 1);
        return heal;
      }
    }
    const warded = c.effects.some((e) => ["stoneskin", "mirrorImage", "protectionFromEvil", "shield", "blur", "barkskin"].includes(e.id));
    if (!warded) {
      const ward = ready.find((sp) => ["stoneskin", "mirrorImage", "protectionFromEvil", "shield", "blur", "barkskin"].includes(sp.buff ?? ""));
      if (ward) return ward;
    }
    const control = ready.filter((sp) => sp.buff && CONTROL_BUFFS.has(sp.buff));
    const fresh = control.filter((sp) =>
      party.some((p) => !hasEffect(p, sp.buff as never) && Math.hypot(p.x - c.x, p.y - c.y) <= (sp.radius ?? 1) + 4),
    );
    // Keep one or two control spells in reserve rather than chaining them.
    const key = `ctl_${c.id}`;
    const used = this.spellBudget.get(key) ?? 0;
    const cap = c.tag === "warlock_hollow" || c.tag === "tide_priest" ? 3 : 2;
    if (fresh.length && used < cap) {
      this.spellBudget.set(key, used + 1);
      return this.dice.pick(fresh);
    }
    const damage = ready.filter((sp) => sp.damage);
    if (damage.length && this.dice.chance(70)) return this.dice.pick(damage);
    return undefined;
  }

  private alertEnemies(attacker: Creature, target: Creature): void {
    for (const c of this.creatures) {
      if (c.team !== "enemy" || c.dead) continue;
      if (Math.hypot(c.x - target.x, c.y - target.y) < 10) {
        if (c.action?.type !== "attack" && c.action?.type !== "cast") {
          c.action = { type: "attack", targetId: target.id };
        }
      }
    }
    void attacker;
  }

  /* ------------------------------------------------------------- triggers */

  private checkTriggers(): void {
    for (const t of this.triggers) {
      if (this.flags[`trig:${t.id}`] && t.once !== false) continue;
      if (t.ifFlags && !t.ifFlags.every((f) => this.flags[f])) continue;
      if (t.unlessFlags && t.unlessFlags.some((f) => this.flags[f])) continue;
      if (t.requiresMember && !this.party.some((p) => p.tag === t.requiresMember)) continue;
      const inside = this.aliveParty().some((p) => Math.hypot(p.x - t.x, p.y - t.y) <= t.radius);
      if (!inside) continue;
      if (t.once !== false) this.flags[`trig:${t.id}`] = true;
      if (t.setFlag) this.flags[t.setFlag] = true;
      if (t.text) this.log(t.text, "story");
      if (t.journal) {
        this.journal = applyJournalEntry(this.journal, {
          quest: t.journal.quest,
          stage: t.journal.stage,
          text: t.journal.text,
          title: t.journal.title,
        });
        this.onJournal?.();
      }
      if (t.spawn) for (const s of t.spawn) this.spawnMidGame(s);
      if (t.dialogue) {
        const npc = this.creatures.find((c) => c.dialogue === t.dialogue) ?? this.creatures.find((c) => NPCS_BY_ID[c.tag ?? ""]?.dialogue === t.dialogue);
        if (npc) this.beginDialogue(npc);
        else {
          this.dialogueNpc = null;
          this.paused = true;
          this.onDialogue?.(t.dialogue, t.dialogue);
        }
      }
      if (t.chapter) this.onChapter?.(t.chapter.title, t.chapter.subtitle);
    }
  }

  spawnMidGame(s: SpawnDef): Creature | null {
    const c = this.spawnFromDef(s);
    if (c && c.team === "enemy") {
      this.log(`${c.name} appears!`, "bad");
    }
    return c;
  }

  private cleanupDead(): void {
    for (const c of this.creatures) {
      if (c.dead && c.vanishOnDeath) c.hidden = true;
    }
    // award XP the moment an enemy dies (once)
    for (const c of this.creatures) {
      if (c.dead && !(c as Creature & { xpAwarded?: boolean }).xpAwarded && c.team === "enemy") {
        (c as Creature & { xpAwarded?: boolean }).xpAwarded = true;
        this.awardXp(c);
        this.dropLoot(c);
      }
    }
  }

  private awardXp(c: Creature): void {
    const xp = Math.max(1, Math.round((c.xpValue ?? 25) * this.difficulty));
    const alive = this.aliveParty();
    if (!alive.length) return;
    const share = Math.max(1, Math.floor(xp / alive.length));
    for (const p of alive) {
      p.xp += share;
      const before = p.level;
      levelUp(p);
      if (p.level > before) {
        this.log(`${p.name} reaches level ${p.level}!`, "good");
        this.onLevelUp?.(p);
      }
    }
    this.log(`The party gains ${xp} experience.`, "good");
  }

  private dropLoot(c: Creature): void {
    const items: InventoryItem[] = [];
    if (c.ai) {
      const def = MONSTERS_BY_ID[c.tag ?? ""];
      if (def) {
        const loot = rollLoot(this.dice, def);
        for (const l of loot) {
          if (l.gold) {
            this.ground.push({ id: uid("g"), x: c.x, y: c.y, items: [], gold: l.gold });
            continue;
          }
          if (l.itemId) items.push({ uid: uid("loot"), defId: l.itemId, qty: 1, identified: false });
        }
      }
    }
    if (items.length) this.ground.push({ id: uid("g"), x: c.x, y: c.y, items });
    // creature's own inventory and purse
    const carried = c.inventory.filter((i) => itemDef(i.defId)?.kind !== "misc" || ["spellbook", "lute", "thieves_tools", "holy_symbol"].includes(i.defId));
    if (carried.length || c.gold > 0) {
      this.ground.push({ id: uid("g"), x: c.x, y: c.y, items: carried, gold: c.gold });
    }
  }

  /* ---------------------------------------------------------------- views */

  partySnapshots(): PartyMemberSnapshot[] {
    return this.party.map((c) => ({
      id: c.id,
      name: c.name,
      hp: c.hp,
      hpMax: c.hpMax,
      portrait: c.portrait,
      level: c.level,
      cls: c.cls,
      effects: c.effects.map((e) => e.id),
      dead: !!c.dead,
    }));
  }

  combatants(): CombatantSnapshot[] {
    return this.creatures
      .filter((c) => !c.hidden)
      .map((c) => ({
        id: c.id,
        name: c.name,
        x: c.x,
        y: c.y,
        hp: c.hp,
        hpMax: c.hpMax,
        team: c.team,
        level: c.level,
        ac: c.ac,
        statuses: c.effects.map((e) => e.id),
        caster: !!c.ai?.spells?.length,
        dead: !!c.dead,
      }));
  }

  /** Nearest enemy in a click, used for attack targeting. */
  enemyAt(x: number, y: number, maxDist = 0.8): Creature | undefined {
    return this.aliveEnemies().find((c) => Math.hypot(c.x - x, c.y - y) <= maxDist + c.radius);
  }

  hostileNpcAt(x: number, y: number, maxDist = 0.8): Creature | undefined {
    return this.creatures.find((c) => c.team === "neutral" && !c.dead && Math.hypot(c.x - x, c.y - y) <= maxDist + c.radius);
  }

  /** Rest: only works when no enemies are within 12 tiles and the party is not in combat. */
  canRest(): { ok: boolean; reason?: string } {
    if (this.combatActive) return { ok: false, reason: "You cannot rest with enemies in sight." };
    if (this.aliveEnemies().some((e) => Math.hypot(e.x - this.party[0].x, e.y - this.party[0].y) < 12)) {
      return { ok: false, reason: "There are enemies nearby." };
    }
    return { ok: true };
  }

  rest(): void {
    const check = this.canRest();
    if (!check.ok) {
      this.log(check.reason ?? "Cannot rest.", "bad");
      return;
    }
    for (const c of this.party) {
      if (c.dead) continue;
      c.hp = c.hpMax;
      c.slots.used = c.slots.max.map(() => 0);
      c.effects = [];
    }
    this.log("The party rests and recovers.", "good");
    this.paused = true;
  }

  /** Save-friendly state. */
  serialize(): WorldSave {
    return {
      version: 1,
      mapId: this.mapId,
      party: this.party,
      creatures: this.creatures,
      objects: this.objects,
      ground: this.ground,
      flags: this.flags,
      journal: this.journal,
      campaignTime: this.campaignTime,
      visited: [...this.visited],
      difficulty: this.difficulty,
    };
  }

  /** Restore a party from a save (the map is reloaded fresh). */
  static fromSave(save: WorldSave, diceSeed = 0xba11): World {
    const world = new World({
      seed: diceSeed,
      party: save.party,
      difficulty: save.difficulty,
      mapId: save.mapId,
      flags: save.flags,
      journal: save.journal,
    });
    world.campaignTime = save.campaignTime;
    world.visited = new Set(save.visited);
    for (const c of world.party) seedProficiencies(c);
    return world;
  }
}

export interface WorldSave {
  version: 1;
  mapId: string;
  party: Creature[];
  creatures: Creature[];
  objects: ObjectState[];
  ground: GroundItem[];
  flags: Record<string, boolean>;
  journal: JournalState;
  campaignTime: number;
  visited: string[];
  difficulty: number;
}

/** Formation offsets (world units) for n creatures around a click point. */
export function formation(tx: number, ty: number, n: number): Point[] {
  if (n <= 1) return [{ x: tx, y: ty }];
  const out: Point[] = [];
  const spacing = 0.9;
  let placed = 0;
  let ring = 0;
  while (placed < n) {
    if (ring === 0) {
      out.push({ x: tx, y: ty });
      placed++;
    } else {
      const count = ring * 6;
      for (let i = 0; i < count && placed < n; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.4;
        out.push({ x: tx + Math.cos(a) * ring * spacing, y: ty + Math.sin(a) * ring * spacing });
        placed++;
      }
    }
    ring++;
    if (ring > 6) break;
  }
  return out;
}

export function snapshotAc(c: Creature, dmgType = "slashing"): number {
  return acAgainst(c, dmgType);
}

export function partyThac0(c: Creature): number {
  return c.thac0;
}

export function creatureMods(c: Creature) {
  return effectiveMods(c);
}

export { TILE };
export type { EnemyAiProfile };
