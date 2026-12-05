/**
 * Game session: the seam between the simulation, the renderer and React.
 *
 * Owns the World and the Renderer, drains world events into visual/audio
 * feedback, runs the dialogue state machine, shops, level-ups, saving and the
 * pause/time controls. React subscribes to it and renders the HUD.
 */
import { World, type WorldSave } from "./world";
import { DIALOGUES, type DialogueChoice, type DialogueNode, type DialogueTree } from "./data/dialogue";
import { createCreature, addItem, equip, seedProficiencies, computeAc, levelUp, removeItem, carryWeight } from "./character";
import { CLASSES } from "./data/classes";
import { STARTING_SPELLS, SPELLS_BY_ID } from "./data/spells";
import { memoriseAll } from "./spellcasting";
import { NPCS_BY_ID } from "./data/monsters";
import { ITEMS, SHOP_STOCK, itemDef } from "./data/items";
import { abilityCheck } from "./data/dialogue";
import { MAPS } from "./data/maps";
import type { Creature, ClassId, RaceId, Alignment, AbilityScores, InventoryItem } from "./types";
import type { Renderer } from "../engine/renderer";
import type { JournalState } from "./data/journal";

export type ScreenId =
  | "menu"
  | "creation"
  | "game"
  | "inventory"
  | "sheet"
  | "journal"
  | "spellbook"
  | "map"
  | "options"
  | "levelup"
  | "gameover"
  | "shop";

export interface Toast {
  id: number;
  text: string;
  kind: "good" | "bad" | "info";
  at: number;
}

export interface DialogueState {
  tree: DialogueTree;
  node: DialogueNode;
  npcId: string;
  speakerName: string;
  /** Party member doing the talking (for ability checks). */
  speaker: Creature;
  history: string[];
}

export interface ShopState {
  npcId: string;
  stock: Array<{ defId: string; price: number }>;
  buyback: InventoryItem[];
}

export interface CreationDraft {
  name: string;
  race: RaceId;
  cls: ClassId;
  alignment: Alignment;
  abilities: AbilityScores;
  portrait: string;
}

export interface SessionSnapshot {
  screen: ScreenId;
  paused: boolean;
  timeScale: number;
  party: Creature[];
  selection: string[];
  mapName: string;
  mapId: string;
  log: World["logEntries"];
  toasts: Toast[];
  dialogue: DialogueState | null;
  shop: ShopState | null;
  xp: number;
  gold: number;
  levelUpFor: Creature | null;
  chapter: { title: string; subtitle: string } | null;
  fps: number;
  selectedCreature: Creature | null;
  hoverTooltip: { title: string; lines: string[]; x: number; y: number } | null;
  flagsVersion: number;
  combatActive: boolean;
  journal: JournalState;
  worldTime: number;
}

let toastId = 1;

export class GameSession {
  world: World;
  renderer: Renderer | null = null;
  screen: ScreenId = "menu";
  prevScreen: ScreenId = "game";
  paused = true;
  timeScale = 1;
  toasts: Toast[] = [];
  dialogue: DialogueState | null = null;
  shop: ShopState | null = null;
  levelUpFor: Creature | null = null;
  chapter: { title: string; subtitle: string } | null = null;
  selectedCreature: Creature | null = null;
  hoverTooltip: SessionSnapshot["hoverTooltip"] = null;
  flagsVersion = 0;
  private listeners = new Set<() => void>();
  private lastFrame = 0;
  private accumulator = 0;
  private pendingTargetedSpell: { casterId: string; spellId: string; itemUid?: string } | null = null;
  private raf = 0;
  private started = false;
  private snapshotCache: SessionSnapshot | null = null;
  private snapshotDirty = true;
  private autosaveAt = 0;
  private clockScale = 1;
  onSfx: ((id: string) => void) | null = null;

  constructor(seed = Date.now() & 0xffffff) {
    // start with an empty world; the party is built in character creation
    this.world = new World({ seed, party: [], mapId: "inn" });
    this.wireWorld();
  }

  private wireWorld(): void {
    this.world.onDialogue = (treeId) => this.openDialogue(treeId);
    this.world.onJournal = () => {
      this.flagsVersion++;
      this.update();
    };
    this.world.onLevelUp = (c) => {
      this.levelUpFor = c;
      this.openScreen("levelup");
      this.toast(`${c.name} advances to level ${c.level}!`, "good");
    };
    this.world.onChapter = (title, subtitle) => {
      this.chapter = { title, subtitle };
      setTimeout(() => {
        this.chapter = null;
        this.update();
      }, 4200);
    };
    this.world.onTravel = (map, x, y) => this.travel(map, x, y);
  }

  /* -------------------------------------------------------------- lifecycle */

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private update(): void {
    this.snapshotDirty = true;
    for (const l of this.listeners) l();
  }

  attachRenderer(r: Renderer): void {
    this.renderer = r;
    r.loadArea();
    this.centreCameraOnParty();
    if (!this.started) {
      this.started = true;
      this.lastFrame = performance.now();
      const loop = (now: number) => {
        this.frame(now);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }
  }

  detachRenderer(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.renderer = null;
    this.started = false;
  }

  frame(now: number): void {
    const rawDt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.renderer) return;
    // fixed-step simulation, scaled by pause/space. The world carries its own
    // pause flag (auto-pause on sighting), so mirror the session's into it.
    this.world.paused = this.paused;
    if (!this.paused && this.screen === "game") {
      this.accumulator += rawDt * this.timeScale * this.clockScale;
      let steps = 0;
      while (this.accumulator > 1 / 30 && steps < 4) {
        this.world.update(1 / 30);
        this.accumulator -= 1 / 30;
        steps++;
      }
    }
    this.drainEvents();
    this.renderer.render(rawDt);
    this.autosaveAt += rawDt;
    if (this.autosaveAt > 25) {
      this.autosaveAt = 0;
      this.save(true);
    }
    // toasts expire
    if (this.toasts.length) {
      const cutoff = Date.now() - 4200;
      const filtered = this.toasts.filter((t) => t.at > cutoff);
      if (filtered.length !== this.toasts.length) {
        this.toasts = filtered;
        this.update();
      }
    }
  }

  private drainEvents(): void {
    if (!this.renderer) return;
    const events = this.world.events;
    if (!events.length) return;
    for (const e of events) {
      if (e.float) {
        const target = this.world.creatureById(e.float.targetId);
        if (target) {
          if (e.float.style === "miss") this.renderer.spawnText(target.x, target.y, "miss", "#c8c8d0");
          else if (e.float.style === "heal") this.renderer.spawnText(target.x, target.y, `+${e.float.value}`, "#8fe3a0");
          else if (e.float.style === "crit") this.renderer.spawnText(target.x, target.y, `${e.float.value}!`, "#ffd24a");
          else this.renderer.spawnText(target.x, target.y, `-${e.float.value}`, "#ff8a6a");
          if (e.float.style !== "miss") this.renderer.spawnHit(target.x, target.y, e.float.style === "heal" ? "#8fe3a0" : "#ff8a5a", e.float.style === "heal" ? 6 : 9);
        }
      }
      if (e.kind === "death") {
        const t = e.targetId ? this.world.creatureById(e.targetId) : undefined;
        if (t) this.renderer.spawnHit(t.x, t.y, "#b04a3a", 14);
        this.onSfx?.(t?.team === "party" ? "death_party" : "death");
      } else if (e.kind === "attackRoll" || e.kind === "damage") {
        this.onSfx?.("hit");
      } else if (e.kind === "miss") {
        this.onSfx?.("miss");
      } else if (e.kind === "save") {
        this.onSfx?.("save");
      }
    }
    this.world.events.length = 0;
    this.snapshotDirty = true;
  }

  /* ---------------------------------------------------------------- screens */

  openScreen(s: ScreenId): void {
    if (this.screen === "game" && s !== "game") {
      this.prevScreen = "game";
      this.showCasePanel(s);
    }
    this.screen = s;
    this.update();
  }

  closeScreen(): void {
    this.screen = "game";
    this.update();
  }

  showCasePanel(_s: ScreenId): void {
    this.onSfx?.("panel");
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.world.paused = p;
    this.update();
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.world.paused = this.paused;
    this.onSfx?.(this.paused ? "pause" : "unpause");
    this.update();
  }

  setTimeScale(s: number): void {
    this.timeScale = s;
    this.update();
  }

  toast(text: string, kind: Toast["kind"] = "info"): void {
    this.toasts.push({ id: toastId++, text, kind, at: Date.now() });
    if (this.toasts.length > 6) this.toasts.shift();
    this.update();
  }

  /* -------------------------------------------------------------- character */

  startNewGame(draft: CreationDraft): void {
    const hero = this.buildHero(draft);
    const companions = this.buildCompanions();
    const party = [hero, ...companions];
    this.world = new World({ seed: (Date.now() & 0xffffff) ^ 0x51a7, party, mapId: "inn" });
    this.wireWorld();
    this.renderer?.setWorld(this.world);
    this.world.log("Chapter I — The Drowned Town", "story");
    this.world.log(`${hero.name} steps off the morning barge into the rain.`, "story");
    this.paused = true;
    this.screen = "game";
    this.chapter = { title: "CHAPTER I", subtitle: "The Drowned Town" };
    setTimeout(() => {
      this.chapter = null;
      this.update();
    }, 4200);
    this.selectedCreature = hero;
    if (this.renderer) {
      this.renderer.loadArea();
      this.centreCameraOnParty();
    }
    this.save(false);
    this.update();
  }

  buildHero(d: CreationDraft): Creature {
    const cls = CLASSES[d.cls];
    const hero = createCreature({
      name: d.name || "The Wanderer",
      cls: d.cls,
      race: d.race,
      abilities: d.abilities,
      alignment: d.alignment,
      level: 1,
      team: "party",
      portrait: d.portrait,
      model: d.portrait,
    });
    seedProficiencies(hero);
    hero.known = [...(STARTING_SPELLS[d.cls] ?? [])];
    if (cls.slots) {
      hero.slots.max = cls.slots[0].slice();
      hero.slots.used = hero.slots.max.map(() => 0);
      memoriseAll(hero);
    }
    // starting kit: equip the main weapon and armour
    for (const inv of hero.inventory) {
      const def = itemDef(inv.defId);
      if (!def) continue;
      if (def.kind === "weapon" && !hero.equipment.weapon) equip(hero, inv.uid);
      if (def.kind === "armor" && !hero.equipment.armor) equip(hero, inv.uid);
      if (def.kind === "shield" && !hero.equipment.shield) equip(hero, inv.uid);
    }
    hero.gold = cls.startingGold;
    hero.hp = hero.hpMax;
    return hero;
  }

  private buildCompanions(): Creature[] {
    const specs: Array<Partial<CreationDraft> & { name: string; cls: ClassId; race: RaceId; abilities: AbilityScores }> = [
      {
        name: "Sir Aldric",
        cls: "fighter",
        race: "human",
        abilities: { str: 17, dex: 13, con: 16, int: 10, wis: 11, cha: 13 },
        alignment: "lawful good",
      },
      {
        name: "Sister Maren",
        cls: "cleric",
        race: "halfElf",
        abilities: { str: 12, dex: 10, con: 14, int: 12, wis: 17, cha: 14 },
        alignment: "neutral good",
      },
    ];
    return specs.map((s) => {
      const c = createCreature({
        name: s.name,
        cls: s.cls,
        race: s.race,
        abilities: s.abilities!,
        alignment: s.alignment,
        level: 2,
        team: "party",
        portrait: `${s.race}_${s.cls}`,
        model: `${s.race}_${s.cls}`,
      });
      seedProficiencies(c);
      c.known = [...(STARTING_SPELLS[s.cls] ?? [])];
      const cls = CLASSES[s.cls];
      if (cls.slots) {
        c.slots.max = cls.slots[1].slice();
        c.slots.used = c.slots.max.map(() => 0);
        memoriseAll(c);
      }
      for (const inv of c.inventory) {
        const def = itemDef(inv.defId);
        if (!def) continue;
        if (def.kind === "weapon" && !c.equipment.weapon) equip(c, inv.uid);
        if (def.kind === "armor" && !c.equipment.armor) equip(c, inv.uid);
        if (def.kind === "shield" && !c.equipment.shield) equip(c, inv.uid);
      }
      c.gold = 40;
      c.hp = c.hpMax;
      return c;
    });
  }

  recruitNpc(npcId: string): void {
    const def = NPCS_BY_ID[npcId];
    if (!def) return;
    if (this.world.party.some((p) => p.tag === npcId)) return;
    const existing = this.world.creatures.find((c) => c.tag === npcId);
    const c = createCreature({
      name: def.name,
      title: def.title,
      cls: def.cls,
      race: def.race,
      abilities: { ...def.abilities },
      alignment: def.alignment,
      level: def.level,
      team: "party",
      portrait: def.model,
      model: def.model,
    });
    c.tag = npcId;
    seedProficiencies(c);
    c.known = [...(STARTING_SPELLS[def.cls] ?? [])];
    const cls = CLASSES[def.cls];
    if (cls.slots) {
      c.slots.max = cls.slots[Math.min(cls.slots.length - 1, def.level - 1)].slice();
      c.slots.used = c.slots.max.map(() => 0);
      memoriseAll(c);
    }
    for (const inv of c.inventory) {
      const d2 = itemDef(inv.defId);
      if (d2 && d2.kind === "weapon" && !c.equipment.weapon) equip(c, inv.uid);
    }
    // position next to the lead
    const lead = this.world.aliveParty()[0] ?? this.world.party[0];
    c.x = lead?.x ?? 0;
    c.y = lead?.y ?? 0;
    this.world.party.push(c);
    if (existing) existing.hidden = true;
    this.toast(`${c.name} joins the party.`, "good");
    this.update();
  }

  /* ----------------------------------------------------------------- combat */

  handleLeftClick(clientX: number, clientY: number, shift: boolean): void {
    if (!this.renderer) return;
    const w = this.renderer.pickWorld(clientX, clientY);
    const tile = { x: Math.round(w.x), y: Math.round(w.y) };
    // targeted spell / item?
    if (this.pendingTargetedSpell) {
      const { casterId, spellId, itemUid } = this.pendingTargetedSpell;
      this.pendingTargetedSpell = null;
      if (itemUid) {
        const target = this.world.creatureById(this.creatureAt(w.x, w.y)?.id ?? casterId);
        this.world.useItem(casterId, itemUid, target?.id);
      } else {
        const target = this.creatureAt(w.x, w.y);
        this.world.orderCast(casterId, spellId, target?.id, w.x, w.y);
      }
      this.onSfx?.("cast");
      this.update();
      return;
    }
    // NPC under the cursor -> talk
    const npc = this.creatureAt(w.x, w.y);
    if (npc) {
      if (npc.team === "enemy") {
        this.world.orderAttack(npc.id);
        this.onSfx?.("order_attack");
      } else if (npc.team === "neutral" && npc.dialogue) {
        this.world.orderTalk(npc.id);
        this.onSfx?.("order_talk");
      } else if (npc.team === "party") {
        this.world.select([npc.id]);
        this.selectedCreature = npc;
        this.onSfx?.("select");
      }
      this.update();
      return;
    }
    // container / door under the cursor -> interact
    const obj = this.world.objectAt(tile.x, tile.y);
    if (obj) {
      this.world.orderInteract(tile.x, tile.y);
      this.onSfx?.("order_interact");
      this.update();
      return;
    }
    this.world.orderMove(w.x, w.y);
    if (!shift) this.onSfx?.("order_move");
    this.update();
  }

  handleRightClick(clientX: number, clientY: number): void {
    if (!this.renderer) return;
    if (this.pendingTargetedSpell) {
      this.pendingTargetedSpell = null;
      this.update();
      return;
    }
    const w = this.renderer.pickWorld(clientX, clientY);
    const c = this.creatureAt(w.x, w.y);
    if (c && c.team === "party") {
      this.selectedCreature = c;
      this.openScreen("inventory");
    }
  }

  creatureAt(x: number, y: number): Creature | undefined {
    const all = this.world.allCreatures().filter((c) => !c.hidden && !c.dead);
    return all
      .map((c) => ({ c, d: Math.hypot(c.x - x, c.y - y) }))
      .filter((e) => e.d < 0.75)
      .sort((a, b) => a.d - b.d)[0]?.c;
  }

  beginTargetedSpell(casterId: string, spellId: string): void {
    this.pendingTargetedSpell = { casterId, spellId };
    this.toast("Select a target.", "info");
    this.update();
  }

  beginTargetedItem(casterId: string, itemUid: string): void {
    this.pendingTargetedSpell = { casterId, spellId: "", itemUid };
    this.update();
  }

  cancelTargeting(): void {
    this.pendingTargetedSpell = null;
    this.update();
  }

  get targeting(): boolean {
    return !!this.pendingTargetedSpell;
  }

  /* --------------------------------------------------------------- dialogue */

  openDialogue(treeId: string): void {
    const tree = DIALOGUES[treeId];
    if (!tree) return;
    const node = tree.nodes.find((n) => n.id === tree.start);
    if (!node) return;
    const speaker = this.world.aliveParty()[0] ?? this.world.party[0];
    this.dialogue = {
      tree,
      node,
      npcId: treeId,
      speakerName: node.speaker,
      speaker,
      history: [],
    };
    this.screen = "game";
    this.paused = true;
    const npc = this.world.dialogueNpc ? this.world.creatureById(this.world.dialogueNpc) : undefined;
    if (npc && node.portrait) npc.portrait = node.portrait;
    this.onSfx?.("dialogue");
    this.update();
  }

  dialogueEnabledChoices(): Array<{ choice: DialogueChoice; index: number; locked?: string }> {
    const d = this.dialogue;
    if (!d) return [];
    return d.node.choices.map((choice, index) => {
      let locked: string | undefined;
      if (choice.requiresFlag && !this.world.flags[choice.requiresFlag]) locked = "hidden";
      for (const req of choice.requiresFlag ? [choice.requiresFlag] : []) void req;
      if (locked === "hidden") return { choice, index, locked };
      if (choice.unlessFlag && this.world.flags[choice.unlessFlag]) return { choice, index, locked: "hidden" };
      if (choice.requiresGold !== undefined) {
        const gold = this.partyGold();
        if (gold < choice.requiresGold) return { choice, index, locked: `Needs ${choice.requiresGold} gold` };
      }
      if (choice.requiresMember && !this.world.party.some((p) => p.name === choice.requiresMember || p.tag === choice.requiresMember)) {
        return { choice, index, locked: "hidden" };
      }
      return { choice, index };
    });
  }

  pickDialogueChoice(choice: DialogueChoice): void {
    const d = this.dialogue;
    if (!d) return;
    if (choice.requiresGold !== undefined && this.partyGold() < choice.requiresGold) return;
    if (choice.check) {
      const roll = this.world.dice.die(20);
      const score = this.bestAbility(choice.check.ability);
      const total = roll + Math.floor((score - 10) / 2);
      this.toast(`Ability check: ${roll} + ${Math.floor((score - 10) / 2)} = ${total} vs ${choice.check.dc}`, total >= choice.check.dc ? "good" : "bad");
      void abilityCheck;
      if (total < choice.check.dc) {
        if (choice.failTo) {
          this.gotoDialogueNode(choice.failTo);
          return;
        }
        this.gotoDialogueNode("bye");
        return;
      }
    }
    if (!this.applyDialogueEffects(choice, d)) return;
    if (choice.to) this.gotoDialogueNode(choice.to);
    else this.endDialogue();
  }

  bestAbility(key: "str" | "dex" | "con" | "int" | "wis" | "cha"): number {
    const party = this.world.aliveParty();
    return Math.max(...party.map((c) => c.abilities[key]), 10);
  }

  private applyDialogueEffects(choice: DialogueChoice, _d: DialogueState): boolean {
    const fx = choice.effects;
    if (!fx) return true;
    if (fx.gold !== undefined) {
      if (fx.gold < 0 && this.partyGold() < -fx.gold) {
        this.toast("Not enough gold.", "bad");
        return false;
      }
      this.spendGold(-fx.gold);
    }
    if (fx.setFlag) this.world.flags[fx.setFlag] = true;
    if (fx.clearFlag) delete this.world.flags[fx.clearFlag];
    if (fx.giveItem) {
      const lead = this.world.aliveParty()[0] ?? this.world.party[0];
      addItem(lead, fx.giveItem, 1, true);
      this.toast(`Received ${itemDef(fx.giveItem)?.name ?? fx.giveItem}.`, "good");
    }
    if (fx.takeItem) {
      const lead = this.world.aliveParty()[0] ?? this.world.party[0];
      const inv = lead.inventory.find((i) => i.defId === fx.takeItem);
      if (inv) removeItem(lead, inv.uid, 1);
    }
    if (fx.recruit) this.recruitNpc(fx.recruit);
    if (fx.xp) this.awardXp(fx.xp);
    if (fx.rest) {
      for (const c of this.world.party) {
        if (c.dead) continue;
        c.hp = c.hpMax;
        c.slots.used = c.slots.max.map(() => 0);
      }
      this.toast("The party rests and recovers.", "good");
    }
    if (fx.openShop) this.openShop("merchant");
    if (fx.journal) {
      this.world.journal = {
        ...this.world.journal,
        stages: { ...this.world.journal.stages, [fx.journal.quest]: Math.max(this.world.journal.stages[fx.journal.quest] ?? 0, fx.journal.stage) },
      };
      this.toast("Journal updated.", "info");
    }
    if (fx.travel) this.travel(fx.travel.map, fx.travel.x, fx.travel.y);
    if (fx.combat) {
      const c = this.world.creatures.find((cr) => cr.tag === fx.combat);
      if (c) c.team = "enemy";
    }
    this.flagsVersion++;
    return true;
  }

  gotoDialogueNode(id: string): void {
    const d = this.dialogue;
    if (!d) return;
    const node = d.tree.nodes.find((n) => n.id === id);
    if (!node) {
      this.endDialogue();
      return;
    }
    d.history.push(d.node.id);
    d.node = node;
    d.speakerName = node.speaker;
    this.onSfx?.("dialogue_advance");
    this.update();
  }

  endDialogue(): void {
    this.dialogue = null;
    this.world.dialogueNpc = null;
    this.paused = false;
    this.update();
  }

  /* ------------------------------------------------------------------- shop */

  openShop(npcId: string): void {
    const stock = SHOP_STOCK.map((id) => ({
      defId: id,
      price: Math.round((ITEMS[id]?.value ?? 1) * (1 + Math.random() * 0.35)),
    }));
    this.shop = { npcId, stock, buyback: [] };
    this.screen = "shop";
    this.update();
  }

  buyItem(defId: string): void {
    const s = this.shop;
    if (!s) return;
    const entry = s.stock.find((e) => e.defId === defId);
    if (!entry) return;
    if (this.partyGold() < entry.price) {
      this.toast("Not enough gold.", "bad");
      return;
    }
    this.spendGold(entry.price);
    const lead = this.selectedCreature && this.world.party.includes(this.selectedCreature) ? this.selectedCreature : this.world.party[0];
    addItem(lead, defId, 1, true);
    this.toast(`Bought ${itemDef(defId)?.name}.`, "good");
    this.onSfx?.("coin");
    this.update();
  }

  sellItem(uid: string): void {
    const s = this.shop;
    if (!s) return;
    const c = this.selectedCreature ?? this.world.party[0];
    const inv = c.inventory.find((i) => i.uid === uid);
    if (!inv) return;
    const def = itemDef(inv.defId);
    const value = Math.max(1, Math.round((def?.value ?? 1) * 0.5 * inv.qty));
    this.spendGold(-value);
    s.buyback.push({ ...inv, qty: 1 });
    removeItem(c, uid, 1);
    this.toast(`Sold ${def?.name} for ${value} gold.`, "good");
    this.onSfx?.("coin");
    this.update();
  }

  partyGold(): number {
    return this.world.party.reduce((sum, c) => sum + c.gold, 0);
  }

  spendGold(amount: number): void {
    if (amount === 0) return;
    const party = this.world.party;
    if (amount > 0) {
      let left = amount;
      // draw from the purse in order
      for (const c of party) {
        const take = Math.min(c.gold, left);
        c.gold -= take;
        left -= take;
        if (left <= 0) break;
      }
    } else {
      party[0].gold += -amount;
    }
  }

  awardXp(xp: number): void {
    const alive = this.world.aliveParty();
    const share = Math.max(1, Math.floor(xp / Math.max(1, alive.length)));
    for (const c of alive) {
      c.xp += share;
      const before = c.level;
      levelUp(c);
      if (c.level > before) {
        this.levelUpFor = c;
        this.openScreen("levelup");
      }
    }
    this.toast(`+${xp} experience.`, "good");
    this.update();
  }

  /* ------------------------------------------------------------------ items */

  useItem(casterId: string, itemUid: string, targetId?: string): void {
    this.world.useItem(casterId, itemUid, targetId);
    this.onSfx?.("potion");
    this.update();
  }

  equipItem(casterId: string, itemUid: string): void {
    const c = this.world.creatureById(casterId);
    if (!c) return;
    if (equip(c, itemUid)) {
      this.toast(`${itemDef(c.inventory.find((i) => i.uid === itemUid)?.defId ?? "")?.name ?? "Item"} equipped.`, "info");
      this.onSfx?.("equip");
    } else {
      this.toast("You cannot use that.", "bad");
    }
    c.ac = computeAc(c).total;
    this.update();
  }

  dropItem(casterId: string, itemUid: string): void {
    const c = this.world.creatureById(casterId);
    if (!c) return;
    const inv = c.inventory.find((i) => i.uid === itemUid);
    if (!inv) return;
    this.world.ground.push({ id: `g-${itemUid}`, x: c.x, y: c.y, items: [{ ...inv }] });
    removeItem(c, itemUid, inv.qty);
    this.toast("Item dropped.", "info");
    this.update();
  }

  memorise(casterId: string, spellId: string): void {
    const c = this.world.creatureById(casterId);
    if (!c) return;
    const spell = SPELLS_BY_ID[spellId];
    if (!spell) return;
    while (c.memorised.length < 5) c.memorised.push([]);
    const slots = c.slots.max[spell.level - 1] ?? 0;
    const mem = c.memorised[spell.level - 1];
    if (mem.length >= slots) {
      this.toast(`No level ${spell.level} slots free.`, "bad");
      return;
    }
    mem.push(spellId);
    this.onSfx?.("page");
    this.update();
  }

  unmemorise(casterId: string, spellId: string): void {
    const c = this.world.creatureById(casterId);
    if (!c) return;
    const spell = SPELLS_BY_ID[spellId];
    if (!spell) return;
    const mem = c.memorised[spell.level - 1] ?? [];
    const idx = mem.lastIndexOf(spellId);
    if (idx >= 0) mem.splice(idx, 1);
    this.onSfx?.("page");
    this.update();
  }

  rest(): void {
    const check = this.world.canRest();
    if (!check.ok) {
      this.toast(check.reason ?? "You cannot rest here.", "bad");
      this.onSfx?.("error");
      return;
    }
    for (const c of this.world.party) {
      if (c.dead) continue;
      c.hp = c.hpMax;
      c.slots.used = c.slots.max.map(() => 0);
      c.effects = [];
    }
    this.world.log("The party makes camp and rests.", "good");
    this.toast("The party rests. Spells and wounds are restored.", "good");
    this.onSfx?.("rest");
    this.paused = true;
    this.update();
  }

  /* --------------------------------------------------------------- movement */

  travel(mapId: string, x: number, y: number): void {
    if (!MAPS[mapId]) return;
    this.world.loadMap(mapId, x, y);
    if (this.renderer) {
      this.renderer.loadArea();
      this.centreCameraOnParty();
    }
    this.screen = "game";
    this.paused = true;
    this.onSfx?.("door");
    this.update();
  }

  centreCameraOnParty(): void {
    if (!this.renderer) return;
    const lead = this.world.aliveParty()[0] ?? this.world.party[0];
    if (!lead) return;
    this.renderer.centreOn(lead.x, lead.y);
  }

  selectPortrait(id: string, additive = false): void {
    if (!additive) this.world.select([id]);
    else {
      const next = new Set(this.world.selection);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      this.world.select([...next]);
    }
    this.selectedCreature = this.world.creatureById(id) ?? null;
    this.onSfx?.("select");
    this.update();
  }

  /* ------------------------------------------------------------------- save */

  save(auto = false): void {
    if (!this.world.party.length) return;
    try {
      const data = this.world.serialize();
      const payload = JSON.stringify({
        save: data,
        party: this.world.party,
        world: {
          mapId: this.world.mapId,
          flags: this.world.flags,
          journal: this.world.journal,
          campaignTime: this.world.campaignTime,
          visited: [...this.world.visited],
        },
      });
      localStorage.setItem(auto ? "saltgate-autosave" : "saltgate-save", payload);
      if (!auto) this.toast("Game saved.", "good");
    } catch {
      if (!auto) this.toast("Could not save (storage full).", "bad");
    }
  }

  hasSave(): boolean {
    try {
      return !!localStorage.getItem("saltgate-save") || !!localStorage.getItem("saltgate-autosave");
    } catch {
      return false;
    }
  }

  loadLatest(): boolean {
    try {
      const raw = localStorage.getItem("saltgate-save") ?? localStorage.getItem("saltgate-autosave");
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {
        party: Creature[];
        world: { mapId: string; flags: Record<string, boolean>; journal: World["journal"]; campaignTime: number; visited: string[] };
      };
      const world0 = new World({ party: parsed.party, mapId: parsed.world.mapId, flags: parsed.world.flags, journal: parsed.world.journal });
      world0.campaignTime = parsed.world.campaignTime;
      world0.visited = new Set(parsed.world.visited);
      this.world = world0;
      this.wireWorld();
      this.renderer?.setWorld(this.world);
      for (const c of this.world.party) {
        seedProficiencies(c);
        c.slots.used = (c.slots.used ?? []).map(() => 0);
      }
      const load = parsed as unknown as { save?: WorldSave };
      void load;
      this.screen = "game";
      this.paused = true;
      this.selectedCreature = this.world.party[0] ?? null;
      if (this.renderer) {
        this.renderer.loadArea();
        this.centreCameraOnParty();
      }
      this.toast("Game loaded.", "info");
      this.update();
      return true;
    } catch {
      this.toast("Save data is corrupt.", "bad");
      return false;
    }
  }

  deleteSaves(): void {
    try {
      localStorage.removeItem("saltgate-save");
      localStorage.removeItem("saltgate-autosave");
      this.toast("Saves deleted.", "info");
    } catch {
      /* ignore */
    }
  }

  /* -------------------------------------------------------------- snapshots */

  snapshot(): SessionSnapshot {
    if (!this.snapshotDirty && this.snapshotCache) return this.snapshotCache;
    const snap: SessionSnapshot = {
      screen: this.screen,
      paused: this.paused,
      timeScale: this.timeScale,
      party: this.world.party,
      selection: [...this.world.selection],
      mapName: this.world.mapDef.name,
      mapId: this.world.mapId,
      log: this.world.logEntries,
      toasts: this.toasts,
      dialogue: this.dialogue,
      shop: this.shop,
      xp: this.world.party.reduce((s, c) => s + c.xp, 0),
      gold: this.partyGold(),
      levelUpFor: this.levelUpFor,
      chapter: this.chapter,
      fps: this.renderer?.fps ?? 60,
      selectedCreature: this.selectedCreature,
      hoverTooltip: this.hoverTooltip,
      flagsVersion: this.flagsVersion,
      combatActive: this.world.combatActive,
      journal: this.world.journal,
      worldTime: this.world.campaignTime,
    };
    this.snapshotCache = snap;
    this.snapshotDirty = false;
    return snap;
  }

  invalidate(): void {
    this.snapshotDirty = true;
  }

  carryWeight(c: Creature): number {
    return carryWeight(c);
  }
}
