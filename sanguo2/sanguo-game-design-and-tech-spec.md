# 三国策略 — Modernized Three Kingdoms Strategy Game
## Research, Design Spec & Technical Implementation Guide
**Stack:** TypeScript · PixiJS v8 · Vite · Vitest  |  **Target:** Web (desktop + mobile), offline-capable PWA
**Inspiration:** 《三国志 中原の覇者》(1988) → 《三国志II 霸王の大陸》(1992), plus Koei's 《三國志》 series

> **How to read this doc.** Claims are tagged:
> **[V]** = verified from a source during research (URLs in Appendix E).
> **[R]** = my recollection / design analysis; verify against the original before relying on it.
> **[D]** = a design decision/proposal for *your* game (not a fact about the originals).
> Numeric constants in formulas are **starting placeholders**; calibrate them with the simulation harness in §12.

---

## Table of Contents
1. Research: what these games actually are
2. Why they work (design pillars)
3. Where the originals are weak (modernization opportunities)
4. Product vision & feature list (prioritized)
5. Game design spec (systems + formulas)
6. Data model & content schemas
7. Technical architecture
8. Project setup (Vite / TS / lint / test)
9. Core engine implementation (pure TS)
10. PixiJS rendering implementation
11. UI layer
12. Testing, balancing & simulation harness
13. Persistence, PWA, performance budgets
14. Roadmap with milestones & acceptance criteria
15. Working with an AI coding assistant (CLAUDE.md template)
16. IP / legal notes
17. Risks
- Appendices: A glossary, B command catalog, C event DSL example, D UI wireframes, E sources

---

# 1. Research: what these games actually are

## 1.1 Naming correction (important)
- **霸王的大陆 is *not* Koei's.** It is the Chinese name of **《三国志II 霸王の大陸》 (San Goku Shi II: Haou no Tairiku)**, the 1992 Famicom sequel to **《三国志 中原の覇者》 (Chuugen no Hasha, 1988)**. **[V]** Both are **Namco** (Namcot) titles; developer credit is TOSE on the 1988 game. **[V]**
- Koei's own 《三國志》 (Romance of the Three Kingdoms) started in 1985 and is a different, longer-running series. **[V]**
- 《Bandit Kings of Ancient China》 is Koei's *Water Margin* (水滸伝) game: a different setting. **[V]** (An earlier prompt in this chat mislabeled it; ignore that label.)
- A Chinese localization of 中原の覇者 by Waixing exists on Famicom (iNES mapper 252), which is a big part of why this lineage is a nostalgia touchstone for Chinese players. **[V]**

## 1.2 Lineage table
| Game | Year | Maker | Notes |
|---|---|---|---|
| 三国志 (Sangokushi I) | 1985 | Koei | First of Koei's series; numeric stat management on a China map **[V]** |
| 三国志 中原の覇者 | 1988 | Namco / TOSE | FC; 4-icon command UI; one instruction per region **[V]** |
| 三国志II (Koei) | 1989 | Koei | Multi-scenario, up to 8 players hotseat **[V]** |
| 三国志II 霸王の大陸 | 1992 | Namco | FC sequel to Chuugen no Hasha **[V]** |
| 中原の覇者 三国将星伝 | 2006 | Namco | PSP remake **[V]** |
| 三国志 VIII Remake / 14 | 2020s | Koei Tecmo | Modern reference for unit battles, org systems **[V]** |

## 1.3 Verified mechanics of 《中原の覇者》(closest verified ancestor of 霸王的大陆)
All **[V]** from StrategyWiki:
- **Start:** a "hero type personality diagnosis" questionnaire assigns you one of **six rulers** with different stats.
- **Command economy:** four icons on screen; you execute **one instruction per region**; **saving counts as an instruction**. Instruction count scales with number of territories owned and chosen difficulty.
- **Castle commands:** view castle status (enemy castles cost an instruction), **move generals** along roads (must always keep ≥1 general per castle), **gather information** (find unaffiliated generals, treasure, gold; officer INT affects result; rulers can't search, nor two officers from one castle), **nation-building** (raise land value, develop industry, develop town; costs gold; INT affects outcome), **path search** (free).
- **Storehouse commands:** give gold (1–99) to raise officer loyalty / popular governance; give weapons; **transport** goods between road-linked castles; **offer gifts** to enemy castles to improve friendship (attack can still come).
- **Military commands:** reconnaissance, **conscription** (20 gold per 100 men; max 1,000 soldiers per officer, extra can be garrisoned), **depart for the front** (20 gold per 100 soldiers). Battle units "organize semi-automatically".
- **Town facilities** (not all towns have all): weapon shop (5 gold/weapon, 1–99), academy (raises INT of officers below 80), hospital (50 gold restores wounded officer stamina), pawnshop (sell treasure).
- **Win:** unify China while holding your existing kingdom.

## 1.4 What I believe 《霸王的大陆》adds **[R — verify by playing/reading a walkthrough]**
- Larger roster and more varied officers, richer **field battle (野战)** on a map with terrain and unit movement, **stratagems/strategist (军师/计略)** options, and the iconic **single combat (单挑)** screen. Chinese descriptions of mobile remakes also list 野战博弈 and 武将单挑 as the headline features. **[V — store listing]**
- Retains the economy of a limited command set per turn.

## 1.5 Modern Koei reference features worth borrowing **[V]**
From Koei Tecmo's official 三国志 14 and VIII Remake pages:
- **Exploration (探索)** finds unaffiliated generals/treasure; traits like "keen eye / connections" shorten search time.
- **Court/organization system (施政):** five departments (战斗/支援/谋略/内政/人事). Placing generals there unlocks commands and policy effects; the ruler's *doctrine (主义)* reshapes the org chart and levels up to expand it.
- **Ranks and offices (爵位·官职):** rank determines which offices you can appoint.
- **Single large map** with varied battle types: **siege** (siege engines) and **naval battles**; **cities visibly expand**.
- **Unit battles** with: formations (阵形), weather (clear/cloud/rain/heavy rain/snow) and wind affecting vision and tactics, **fog of war** (vision radius, shrinks with bad weather), **action order by leadership and unit type** (cavalry > infantry > archers), **tactics (战法) usable once each** gated by **morale (战意)**, **strategy gauge** filled by INT, **reinforcements** arriving days after battle start from allied/adjacent cities, **combo attacks** between officers with high rapport (亲密/相生).
- Unit type, weapon and ship swaps, with tech unlocks.

---

# 2. Why they work (design pillars)
1. **Few commands, real consequences.** The FC games force you to choose *which* city gets this month's single action. Scarcity creates strategy. Keep this discipline.
2. **People are the resource.** Generals/officers (stats, loyalty, rapport, recruitment, betrayal, capture) are the emotional core. Famous names appearing in your roster is the dopamine.
3. **Numbers you can read.** Each city is a small dashboard (gold, food, troops, agriculture, commerce, loyalty, defense). Understandable at a glance, deep when you optimize.
4. **Short loop, long arc.** One turn is quick; the campaign is hours. Perfect for save-anywhere web play.
5. **Fantasy of unification.** Clear goal, visible progress on the map.

**Your game's pillars [D]:**
- **P1 Scarcity with clarity:** limited orders, but every order shows a forecast before you commit.
- **P2 Characters, not columns:** relationships, ambitions, families, rivals drive stories.
- **P3 Readable battles (<2 min), skippable:** tactical, not twitchy; auto-resolve statistically consistent.
- **P4 Session-friendly:** autosave every turn, 15–20 min per in-game year, touch-first controls.
- **P5 Moddable & deterministic:** data-driven content, seeded RNG, replays by command log.

---

# 3. Where the originals are weak (what "better" means)
| Weakness | Modern fix |
|---|---|
| Opaque outcomes ("did that work?") | Forecast tooltips + after-action report each turn |
| Hidden formulas | In-game "why" popovers (breakdown of every number) |
| Semi-automatic battles feel passive | Hex tactical battle with orders, terrain, weather, stratagems + quick-resolve |
| Walls of text menus | Nested radial/tile menu, search, keyboard shortcuts, drag-assign generals |
| Perfect information about enemy | Fog of war with intel freshness per city; spies |
| Save-scumming as core strategy | Seeded RNG + outcome previews + ironman toggle (optional) |
| Thin diplomacy | Rapport/affinity, treaties, hostages, marriage, tribute |
| Static personality of AI rulers | Personality-weighted utility AI with memory of grudges |
| Slow, repetitive late game (many cities) | Governors with delegated policies (auto-develop), advisor suggestions, batch orders |
| No accessibility/localization | zh-Hans, zh-Hant, ja, en; colorblind palettes; UI scale; keyboard + touch |

---

# 4. Product vision & feature list

## 4.1 Feature matrix (MoSCoW)
| # | Feature | Origin | Player value | Cost | Phase |
|---|---|---|---|---|---|
| 1 | Province map with roads, city nodes, ownership colors | FC | Must | M | MVP |
| 2 | City dashboard (stats, generals, forecasts) | FC | Must | M | MVP |
| 3 | Monthly turns, seasons, harvest/tax | FC/Koei | Must | M | MVP |
| 4 | Orders per general (内政/军事/人事/外交) | FC | Must | L | MVP |
| 5 | Generals with 5 stats + loyalty + traits | FC | Must | M | MVP |
| 6 | Recruit (登用), search (探索), reward (赏赐), captives | FC | Must | M | MVP |
| 7 | Conscription, move, march, siege | FC | Must | L | MVP |
| 8 | Quick-resolve battle (deterministic, seeded) | — | Must | M | MVP |
| 9 | Rule-based utility AI per ruler | — | Must | L | MVP |
| 10 | Save/load (IndexedDB), autosave, import/export | — | Must | S | MVP |
| 11 | Hex tactical battle (terrain, morale, tactics) | 霸王/Koei | Should | XL | v1 |
| 12 | 单挑 duel mini-game | 霸王 | Should | M | v1 |
| 13 | Stratagems (火计, 离间, 伏兵, 疑兵) | 霸王/Koei | Should | L | v1 |
| 14 | Random + scripted historical events (DSL) | Koei | Should | L | v1 |
| 15 | Fog of war + intel freshness + spies | Koei | Should | M | v1 |
| 16 | Advisor (军师) suggestions | new | Should | M | v1 |
| 17 | Relationship graph (sworn brothers, rivals, family) | Koei | Should | M | v1 |
| 18 | Ruler "fate questionnaire" start | 中原 | Could | S | v1 |
| 19 | Weather/wind, supply lines (粮道), multi-turn marches | Koei | Could | L | v1.5 |
| 20 | Aging, death, heirs, succession, marriage | Koei | Could | L | v1.5 |
| 21 | Court/offices (施政) with doctrines | Koei 14 | Could | L | v2 |
| 22 | Scenario/mod editor in browser, mod packs | new | Could | XL | v2 |
| 23 | Replays from command log, daily seeded challenge | new | Could | M | v2 |
| 24 | Async/hotseat multiplayer | Koei II | Won't (now) | XL | later |

## 4.2 Scenarios [D]
190 反董卓联军 (hero start), 194 群雄割据, 200 官渡, 208 赤壁, 219 三足鼎立. Roster ≈ 120 named officers in MVP+ (author stats yourself, see §16).

## 4.3 Win/Lose [D]
Win: control all cities (or all except allied vassals) **or** hold the capital + N% territory for X years (campaign "Mandate of Heaven" meter). Lose: lose last city / ruler dies without heir (if enabled) / deadline year reached.

---

# 5. Game design spec

## 5.1 Time
- 1 turn = **1 month**; 12 turns/year; seasons (Spring 1–3 … Winter 10–12).
- Income: gold monthly; **food harvest in month 9** (autumn); disasters seasonal (flood in summer, drought, locusts, plague, blizzard).

## 5.2 Entities
**Faction (势力):** id, ruler general, color, capital city, diplomatic relations map, personality profile (AI), policy settings (tax rate).
**City (城):** `pop, agriculture(0–100), commerce(0–100), order(0–100), defense(0–100), loyalty(0–100), gold, food, troops by type, weapons (horses, crossbows, siege), facilities, generals[], intel[]`.
**General (武将):** `LEA 统率, WAR 武力, INT 智力, POL 政治, CHA 魅力` (1–100) + `loyalty, ambition, duty(义理), affinity(相性 0–149), age, birth/death year, traits[], skills[], relations[]`, status (`free | employed | captured | injured | dead | exiled`), `taskId`, location.
**Army (军):** commander, deputies, troops by type, supplies, morale, position on graph edge (progress 0–1), orders.
**Treasure/Item (名品):** horses (赤兔), weapons (青龙偃月刀), books (兵法), seals; give stat bonuses and prestige.

## 5.3 Orders model [D]
- **Each employed, idle general may execute one task per month.** Tasks may last multiple months (build, march, recruit mission); general is locked until done.
- A city's slots = its idle generals (soft cap 4 shown for UI sanity).
- **Court actions** (ruler only, 2/month): diplomacy, declare war, offer treaty, appoint governor.
- **Governor delegation:** per-city policy `Develop | Balanced | Military | Hoard` lets AI act for the city (player may override). Prevents late-game tedium.
- **Undo within the current turn** (snapshot stack, cleared on End Turn).

### Task catalog (summary; full in Appendix B)
| Category | Task | Actor stat | Effect (placeholder) |
|---|---|---|---|
| 内政 | 开垦 Farmland | POL | +agri |
| | 商业 Market | POL | +commerce |
| | 筑城 Fortify | LEA/POL | +defense |
| | 治水 Flood control | POL | −flood risk |
| | 安民 Pacify | CHA | +loyalty, +order |
| | 建设 Build facility | POL | adds facility (multi-month) |
| 军事 | 征兵 Conscript | LEA | +troops, −loyalty/pop |
| | 训练 Train | LEA | +training |
| | 移动 Transfer | any | move generals/troops/supplies |
| | 出征 March/Attack | LEA | launch army |
| 人事 | 探索 Search | INT/CHA | find officers/treasure/gold |
| | 登用 Recruit | CHA | convert free/enemy officer |
| | 赏赐 Reward | — | loyalty up |
| | 处置 Captive | — | execute / release / recruit |
| 外交 | 结盟/停战/劝降/送礼/离间/流言 | CHA/INT | see §5.8 |

## 5.4 Economy formulas (placeholders)
```ts
// balance.ts — all tunables in one place, versioned, overridable by mods
export const B = {
  goldPerCommerceKPop: 0.25,   // monthly gold = commerce * (pop/1000) * 0.25 * orderFactor * taxRate
  foodPerAgriKPop: 1.5,        // autumn food  = agri * (pop/1000) * 1.5 * weather * orderFactor
  upkeepGoldPerTroop: 0.05,    // per month
  upkeepFoodPerTroop: 0.05,    // per month
  recruitGoldPerTroop: 0.2,    // matches FC ratio: 20 gold / 100 men [V for FC]
  maxConscriptPopFrac: 0.08,
} as const;

export const orderFactor = (order: number) => 0.5 + order / 200;           // 0.5..1.0
export const monthlyGold = (c: City, taxRate: number) =>
  Math.round(c.commerce * (c.pop / 1000) * B.goldPerCommerceKPop * orderFactor(c.order) * taxRate);
export const autumnFood = (c: City, weather: number) =>
  Math.round(c.agriculture * (c.pop / 1000) * B.foodPerAgriKPop * weather * orderFactor(c.order));
```
**Calibration targets [D]:** a city at ~70 development with 60k pop sustains ≈ 8–12k troops indefinitely; over-recruiting causes starvation in ≈ 6 months; capital cities yield ≈ 1.5× average.

**Population:**
```ts
const growth = clamp((order - 50) / 50 * 0.003 + (loyalty - 50) / 50 * 0.002 - famine * 0.01, -0.02, 0.01);
pop = Math.round(pop * (1 + growth));
```

## 5.5 Loyalty, recruitment & betrayal
```ts
// Recruitment success probability (logistic)
score = recruiter.CHA * 0.5
      + affinityBonus(recruiter, target)            // 0..20 from |affinity diff|
      + relationBonus(recruiter, target)            // sworn bro +25, rival −15, family +40
      + giftValue / 10
      - targetLoyaltyToLord * 0.7
      - target.duty * 0.2;
p = 1 / (1 + Math.exp(-(score - 50) / 12));

// Monthly betrayal check for an employed officer
if (g.loyalty < 50) {
  const pull = bestForeignOffer(g);                  // from enemy lords' rapport/gifts/intrigue
  const pBetray = clamp((50 - g.loyalty) / 200 * (g.ambition / 100) + pull, 0, 0.5);
  if (rng() < pBetray) defect(g);
}
```
Loyalty drift: +reward, +rapport with ruler, +appointment/rank, −neglect (no tasks 3 months), −ruler's cruelty events, −captured comrades executed.

## 5.6 Strategic combat (quick-resolve)
Needed even with tactical mode (AI vs AI, auto-resolve, calibration).
```ts
// Troop type triangle: Spear > Cavalry > Crossbow > Spear (Koei-like) [D]
const TYPE_MUL = { spear:{cav:1.25,xbow:0.8}, cav:{xbow:1.25,spear:0.8}, xbow:{spear:1.25,cav:0.8} };

function power(u: Unit, terrain: Terrain, morale: number) {
  const lead = (u.commander.LEA * 0.6 + u.commander.WAR * 0.4) / 100;
  return u.troops * (0.5 + lead) * terrain.mul[u.type] * (0.7 + morale / 300) * (0.8 + u.training / 250);
}

// round-based exchange until rout/capture; each round = "day"
function round(a: Unit, d: Unit, rng: Rng) {
  const pa = power(a) * typeMul(a, d), pd = power(d) * typeMul(d, a);
  const ratio = pa / (pa + pd);
  const dmgToD = Math.round(a.troops * 0.12 * ratio * 2 * rng.range(0.9, 1.1));
  const dmgToA = Math.round(d.troops * 0.12 * (1 - ratio) * 2 * rng.range(0.9, 1.1));
  d.troops -= dmgToD; a.troops -= dmgToA;
  a.morale += ratio > 0.5 ? 2 : -3;  d.morale += ratio < 0.5 ? 2 : -3;
}
// Rout when morale <= 20 or troops <= 10% start; commander may be captured (CHA/INT/WAR contest).
```
Siege: attacker reduces `defense` with siege weapons + troops; defenders get `+defense*0.5%` damage reduction; food clock: if attacker runs out of supplies, morale −5/day.

## 5.7 Tactical battle (hex) [D]
- **Grid:** pointy-top hex, axial coordinates, 14×10 default; siege maps add wall/gate hexes.
- **Terrain:** plain, road, forest (+def, fire-prone), hill (+def, +range), mountain (impassable to cav), river/ford (slow), bridge, marsh, wall, gate, camp.
- **Units:** one per officer. HP = troops. Types: spear / cavalry / crossbow / archer / siege / naval.
- **Initiative:** per day, order by `LEA + speed(type)`; cavalry > infantry > archers. (Pattern verified in Koei VIII-R. **[V]**)
- **Actions:** Move → (Attack | Tactic | Stratagem | Wait). Facing optional (v2).
- **Tactics (战法):** officer skills, each usable once per battle, gated by morale. **[V pattern]**
- **Stratagems (计略):** powered by a strategy gauge from team INT. **[V pattern]** Fire (needs forest/grass + wind), Rumor, Confuse, Ambush, Fake-camp (疑兵), Flood.
- **Fog of war:** vision radius per unit type; bad weather shrinks it. **[V pattern]**
- **Weather & wind:** per battle roll; wind direction matters for fire spread.
- **Reinforcements:** arrive day N from adjacent friendly cities. **[V pattern]**
- **Victory:** rout enemy / kill commander / capture base / survive N days.
- **Quick-resolve parity:** run 10k seeded simulations of tactical AI vs AI to fit quick-resolve coefficients so auto results match average tactical results (§12).

### Damage (tactical)
```ts
const atk = (u.troops ** 0.9) * (0.4 + u.cmd.WAR / 120) * typeMul * terrainAtk * moraleMul;
const def = (t.troops ** 0.85) * (0.4 + t.cmd.LEA / 120) * terrainDef * (t.fortified ? 1.2 : 1);
const dmg = Math.round(clamp(atk / (atk + def), 0.05, 0.95) * u.troops * 0.18 * rng.range(0.9, 1.1));
```

## 5.8 Duel (单挑) mini-game [D]
Triggered when two commanders are adjacent and one challenges (or by event). Deterministic from seed.
- State: `HP = 100 + WAR`, `Stamina = 100`, `Spirit` (builds to enable special).
- Each round both pick **Strike / Guard / Feint** (RPS: Strike > Feint > Guard > Strike).
- Damage base = `WAR * (0.4..0.7)` modulated by stamina & weapon/horse items; INT gives bonus to reading AI patterns (shows hint chance).
- **Special move** when Spirit full (trait-based, e.g. 吕布 "方天画戟·连").
- Outcome: kill, capture, or yield; winner morale +20 / loser morale −30 for the army.
- **Skip option** → auto-resolve by `WAR` contest plus randomness.
- UI: 2 sprites, health bars, rounds ~6–10, 15–30 seconds total.

## 5.9 Diplomacy & intrigue
- **Rapport (友好度)** −100..100 per faction pair; gifts +, border incidents −, betrayals −−, shared enemy +.
- **Treaties:** ceasefire (N months), alliance (calls to arms), vassalage, hostage exchange, marriage.
- **Intrigue:** 离间 (reduce enemy officer loyalty, INT vs INT), 流言 (reduce city order), 劝降 (surrender demand if odds favorable), 暗杀 (high risk, event-only), 火计 sabotage.
- **Spies:** assign officer to a city; yields fresh intel; risk of capture.

## 5.10 Intel & fog [D]
Each city holds `lastScouted[factionId]: { turn, snapshot }`. UI draws stale data with a dim "intel age" badge; stats ± error proportional to age.

## 5.11 Events
- **Random:** famine, flood, plague, bandit uprising, talent appears, merchant caravan, omen.
- **Scripted historical:** 桃园结义, 三顾茅庐, 连环计, 赤壁, 空城计... (see Appendix C DSL).
- Event = `trigger` (date, scenario flags, officer presence, relationships) + `conditions` + `choices` + `effects`.

## 5.12 Advisor (军师) [D]
Reuse AI scoring. For each city, run the same utility evaluation the AI uses, show top 3 suggested orders with "why". Cheap to build, big UX win.

## 5.13 Difficulty [D]
Modifiers rather than cheating: AI income multiplier (≤1.25), AI intel limits, event frequency, ironman. Always display active modifiers.

---

# 6. Data model & content schemas

## 6.1 Principles
- **State is plain JSON-serializable data**: no classes, no `Map`/`Set`, no functions, no cycles. Arrays indexed by numeric ID.
- **Content (static)** is separate from **State (dynamic)**. State references content by ID.
- Branded ID types prevent mixing city/general IDs.

## 6.2 Core TypeScript types
```ts
// core/types.ts
export type Id<T extends string> = number & { readonly __brand: T };
export type CityId = Id<'city'>; export type GeneralId = Id<'general'>;
export type FactionId = Id<'faction'>; export type ArmyId = Id<'army'>;

export type TroopType = 'spear' | 'cav' | 'xbow' | 'archer' | 'siege' | 'navy';
export type Troops = Partial<Record<TroopType, number>>;

export interface Stats { lea: number; war: number; int: number; pol: number; cha: number }

export interface General {
  id: GeneralId; stats: Stats;
  loyalty: number; ambition: number; duty: number; affinity: number;
  birthYear: number; deathYear?: number;
  status: 'free' | 'employed' | 'captured' | 'injured' | 'dead' | 'exiled';
  factionId?: FactionId; cityId: CityId;
  traits: string[]; skills: string[];
  items: number[];
  task?: Task;
  relations: { with: GeneralId; kind: 'sworn' | 'family' | 'rival' | 'friend' | 'mentor' | 'spouse'; weight: number }[];
}

export interface City {
  id: CityId; ownerId?: FactionId;
  pop: number; agriculture: number; commerce: number; order: number; defense: number; loyalty: number;
  gold: number; food: number; troops: Troops; training: number; morale: number;
  weapons: { horse: number; xbow: number; siege: number };
  facilities: { kind: string; level: number; building?: { monthsLeft: number } }[];
  generalIds: GeneralId[];
  policy: 'develop' | 'balanced' | 'military' | 'hoard';
  intel: Record<number, { turn: number; snap: CitySnapshot }>;
}

export interface Faction {
  id: FactionId; rulerId: GeneralId; capitalId: CityId; color: number;
  relations: Record<number, { rapport: number; treaty?: Treaty }>;
  personality: { aggression: number; greed: number; honor: number; caution: number; ambition: number };
  taxRate: number; alive: boolean; isPlayer: boolean;
}

export interface GameState {
  schema: number;                // save version
  seed: number; rngState: number;
  date: { year: number; month: number };
  scenarioId: string;
  cities: City[]; generals: General[]; factions: Faction[]; armies: Army[];
  flags: Record<string, number | boolean>;
  log: LogEntry[];               // capped ring
  turnSerial: number;
}
```

## 6.3 Static content layout
```
/content
  /scenarios/190-dongzhuo.json      // start state: owners, officers, gold/food/troops
  /base/cities.json                 // id, name{zh,ja,en}, pos{x,y}, terrain, region, base values
  /base/roads.json                  // edges: [a,b,lengthDays,terrain]
  /base/generals.json               // identity + base stats + traits (your own authored stats)
  /base/items.json
  /base/skills.json                 // tactics & duel specials
  /base/traits.json
  /base/events.json                 // DSL
  /i18n/zh-Hans.json zh-Hant.json ja.json en.json
```
```jsonc
// cities.json entry
{ "id": 12, "key": "luoyang", "name": { "zh": "洛阳", "ja": "洛陽", "en": "Luoyang" },
  "pos": { "x": 812, "y": 540 }, "terrain": "plain", "region": "sili",
  "base": { "pop": 68000, "agriculture": 70, "commerce": 75, "defense": 80 } }

// generals.json entry (stats are YOUR authored values)
{ "id": 301, "key": "guanyu", "name": { "zh": "关羽", "en": "Guan Yu" },
  "birth": 160, "death": 220, "stats": { "lea": 95, "war": 97, "int": 75, "pol": 62, "cha": 93 },
  "ambition": 30, "duty": 98, "affinity": 12, "traits": ["loyal","martial_saint"], "skills": ["crescent_blade"] }
```

## 6.4 Validation
Validate all content at build time **and** at mod load using **zod** (or valibot for smaller size); derive types with `z.infer`.
```ts
export const CityDef = z.object({ id: z.number().int(), key: z.string(), name: LocalizedName,
  pos: z.object({ x: z.number(), y: z.number() }), terrain: Terrain, region: z.string(),
  base: z.object({ pop: z.number(), agriculture: z.number().min(0).max(100), commerce: z.number().min(0).max(100), defense: z.number().min(0).max(100) }) });
```
Cross-checks: every road endpoint exists, graph connected, each scenario officer exists, exactly one ruler per faction, etc.

---

# 7. Technical architecture

## 7.1 Layering (strict, enforced)
```
┌─────────────────────────────────────────────────────────┐
│ app/      bootstrap, routing between screens, settings  │
├───────────────┬─────────────────────────────────────────┤
│ ui/ (DOM)     │ render/ (PixiJS v8)                     │
│ panels, menus │ map, armies, battle, duel, effects      │
├───────────────┴─────────────────────────────────────────┤
│ client/  view-model, selectors, event bus, input intents │
├─────────────────────────────────────────────────────────┤
│ core/    PURE TS: state, commands, turn, AI, battle,     │
│          duel, events, rng, balance — NO DOM, NO PIXI    │
├─────────────────────────────────────────────────────────┤
│ content/ JSON + zod schemas + loaders                    │
└─────────────────────────────────────────────────────────┘
```
**Rule:** arrows only go downward. `core` must compile with `lib: ["ES2022"]` and `types: []` so any `window`/`document` use is a type error.

## 7.2 Data flow (command-event pattern)
```
UI intent → Command (serializable) → validate() → execute(state, cmd, rng) → GameEvent[]
                                                          │
                          state mutated (on a draft/clone)│
                                                          ▼
                      renderer + UI subscribe to GameEvents (animations, log, toasts)
```
- **Commands** are the only way to mutate state. This gives: undo (snapshot), replay (command log + seed), AI parity (AI issues the same commands), testability, and future multiplayer.
- **Events** are *output only*, for presentation. Never read events to derive state.

## 7.3 Technology choices
| Concern | Choice | Reason |
|---|---|---|
| Language | TypeScript 5.x strict | Safety in a rules-heavy game |
| Renderer | **PixiJS v8** (single `pixi.js` package, async `init`) **[V]** | 2D, WebGL default with opt-in WebGPU **[V]** |
| Build | **Vite** + `vite-plugin-pwa` | Fast dev, ESM, workers, code splitting |
| UI | **Preact + @preact/signals** (3 KB) *or* vanilla TS + templates | DOM text for CJK, accessibility, forms |
| State | Plain object + commands; `structuredClone` snapshots for undo | Simple, serializable |
| Immutability | Optional `immer` for command handlers | Safer mutations if desired |
| AI offload | Web Worker + `comlink` | No UI hitches at end-turn |
| Persistence | IndexedDB via `idb-keyval`; gzip via `CompressionStream` | >5 MB, async |
| Validation | zod/valibot | Content & saves |
| Tests | Vitest (+ fast-check), Playwright | Unit, property, e2e |
| Audio | `@pixi/sound` or Howler; WebAudio chiptune fallback | Small, pixel-era vibe |
| Pathing | Own A*/Dijkstra (binary heap) | Tiny, deterministic |
| Geometry | `d3-delaunay` (optional) | Voronoi province polygons from city points |
| Pixel fonts | Fusion Pixel Font / Zpix (check OFL/licenses), subset with `fonttools`/`glyphhanger` | CJK pixel look, small payload |

> **PixiJS version note [V]:** v8 is a single package with one import root; init is `await app.init()`; `app.view` was renamed `canvas`; renderer defaults to WebGL and WebGPU is opt-in via `preference: 'webgpu'`. At research time the newest release I found was **v8.20.0**, a WebGPU-focused release with one breaking change (`StructsAndGroups.isUniform` → `accessMode`) that only affects custom shader code. Pin an exact version in `package.json` and read the release notes when upgrading.

## 7.4 Repository layout
```
sanguo/
├─ package.json  pnpm-workspace.yaml (optional)  vite.config.ts  vitest.config.ts
├─ tsconfig.base.json  tsconfig.core.json  tsconfig.app.json
├─ CLAUDE.md                      # AI-assistant rules (see §15)
├─ content/                       # JSON content + schemas (see §6.3)
├─ tools/                         # build scripts: map bake, atlas pack, font subset, content lint
├─ src/
│  ├─ core/
│  │  ├─ types.ts  balance.ts  rng.ts  graph.ts  hex.ts
│  │  ├─ commands/ (one file per command + index registry)
│  │  ├─ turn/ (pipeline.ts, economy.ts, disasters.ts, aging.ts, victory.ts)
│  │  ├─ battle/ (quick.ts, tactical/, duel.ts, siege.ts)
│  │  ├─ ai/ (utility.ts, personality.ts, planner.ts, advisor.ts, worker.ts)
│  │  ├─ events/ (dsl.ts, engine.ts)
│  │  └─ index.ts
│  ├─ content/ (schemas.ts, load.ts, i18n.ts)
│  ├─ client/ (store.ts, selectors.ts, bus.ts, intents.ts, save.ts)
│  ├─ render/
│  │  ├─ app.ts  camera.ts  layers.ts  theme.ts  assets.ts
│  │  ├─ map/ (MapView.ts, TerritoryLayer.ts, CityNode.ts, ArmyToken.ts, FogLayer.ts)
│  │  ├─ battle/ (BattleView.ts, HexGrid.ts, UnitSprite.ts, Fx.ts)
│  │  └─ duel/ (DuelView.ts)
│  ├─ ui/ (components/*.tsx, screens/*.tsx, styles/*.css, a11y/)
│  └─ main.ts
├─ public/ (icons, manifest)    ├─ assets/ (aseprite sources, atlases, audio, fonts)
└─ tests/ (unit, property, sim, e2e)
```

---

# 8. Project setup

## 8.1 Scaffolding
```bash
pnpm create vite sanguo --template vanilla-ts
cd sanguo
pnpm add pixi.js preact @preact/signals idb-keyval zod comlink
pnpm add -D typescript vitest @vitest/coverage-v8 fast-check vite-plugin-pwa \
  @preact/preset-vite playwright @playwright/test eslint typescript-eslint \
  prettier rollup-plugin-visualizer
```

## 8.2 `tsconfig.base.json`
```jsonc
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler",
    "strict": true, "noUncheckedIndexedAccess": true, "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true, "verbatimModuleSyntax": true, "isolatedModules": true,
    "skipLibCheck": true, "resolveJsonModule": true,
    "baseUrl": ".", "paths": { "@core/*": ["src/core/*"], "@content/*": ["src/content/*"],
      "@render/*": ["src/render/*"], "@ui/*": ["src/ui/*"], "@client/*": ["src/client/*"] }
  }
}
```
`tsconfig.core.json` (enforces purity):
```jsonc
{ "extends": "./tsconfig.base.json",
  "compilerOptions": { "lib": ["ES2022"], "types": [], "noEmit": true },
  "include": ["src/core/**/*", "tests/unit/**/*"] }
```
Run `tsc -p tsconfig.core.json` in CI: any DOM/Pixi usage in core fails.

## 8.3 `vite.config.ts`
```ts
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';
import { fileURLToPath, URL } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [
    preact(),
    VitePWA({ registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,json,png,webp,woff2,ogg}'] },
      manifest: { name: '三国策略', short_name: '三国', display: 'fullscreen', orientation: 'landscape',
        background_color: '#1b1410', theme_color: '#1b1410', icons: [/* 192/512 */] } }),
    visualizer({ filename: 'dist/stats.html', gzipSize: true }),
  ],
  resolve: { alias: { '@core': r('./src/core'), '@content': r('./src/content'),
    '@render': r('./src/render'), '@ui': r('./src/ui'), '@client': r('./src/client') } },
  build: { target: 'es2022', sourcemap: true,
    rollupOptions: { output: { manualChunks: { pixi: ['pixi.js'], vendor: ['preact', '@preact/signals'] } } } },
  worker: { format: 'es' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
```

## 8.4 Scripts
```jsonc
"scripts": {
  "dev": "vite", "build": "tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.core.json && vite build",
  "preview": "vite preview", "test": "vitest run", "test:watch": "vitest",
  "sim": "tsx tools/sim.ts --games 1000", "content:lint": "tsx tools/content-lint.ts",
  "e2e": "playwright test"
}
```

---

# 9. Core engine implementation (pure TS)

## 9.1 Deterministic RNG (state lives in `GameState`)
```ts
// core/rng.ts
export interface RngHost { rngState: number }
export function nextRandom(g: RngHost): number {          // mulberry32
  g.rngState = (g.rngState + 0x6d2b79f5) | 0;
  let t = g.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rngRange = (g: RngHost, a: number, b: number) => a + (b - a) * nextRandom(g);
export const rngInt   = (g: RngHost, a: number, b: number) => Math.floor(rngRange(g, a, b + 1));
export const rngPick  = <T>(g: RngHost, xs: readonly T[]): T => xs[rngInt(g, 0, xs.length - 1)]!;
```
**Rule:** `Math.random()` is banned in `core` (ESLint `no-restricted-properties`). UI cosmetics may use it in `render/` only.

## 9.2 Command registry
```ts
// core/commands/index.ts
export type Command =
  | { type: 'develop'; cityId: CityId; generalId: GeneralId; kind: 'agri' | 'commerce' | 'defense' | 'flood' | 'pacify' }
  | { type: 'conscript'; cityId: CityId; generalId: GeneralId; amount: number; troopType: TroopType }
  | { type: 'recruit'; cityId: CityId; generalId: GeneralId; targetId: GeneralId; gift: number }
  | { type: 'march'; armyDraft: ArmyDraft; fromId: CityId; toId: CityId }
  | { type: 'search'; cityId: CityId; generalId: GeneralId }
  | { type: 'reward'; generalId: GeneralId; gold: number }
  | { type: 'diplomacy'; actor: FactionId; target: FactionId; action: DiploAction }
  | { type: 'endTurn' };

export type Result = { ok: true } | { ok: false; reason: string /* i18n key */ };
export interface Handler<C extends Command> {
  validate(s: GameState, c: C): Result;
  forecast(s: GameState, c: C): Forecast;                      // powers tooltips + advisor
  execute(s: GameState, c: C, ev: GameEvent[]): void;          // mutates s, pushes events
}
export type Registry = { [K in Command['type']]: Handler<Extract<Command, { type: K }>> };

export function dispatch(s: GameState, c: Command): { events: GameEvent[]; result: Result } {
  const h = registry[c.type] as Handler<Command>;
  const result = h.validate(s, c);
  if (!result.ok) return { events: [], result };
  const events: GameEvent[] = [];
  h.execute(s, c, events);
  return { events, result };
}
```
**Forecast** is mandatory for every handler: returns deltas (`{gold:-40, agri:+3 (±2)}`), success chance, and a `why[]` breakdown. This single requirement delivers pillar P1.

## 9.3 Turn pipeline
```ts
// core/turn/pipeline.ts
export function endTurn(s: GameState): GameEvent[] {
  const ev: GameEvent[] = [];
  runPhase('startOfMonth',  s, ev);   // scripted/random event triggers, aging on Jan
  runPhase('aiOrders',      s, ev);   // each AI faction issues Commands via dispatch()
  runPhase('governors',     s, ev);   // delegated city policies for player cities
  runPhase('tasks',         s, ev);   // resolve general tasks (develop, search, recruit...)
  runPhase('armies',        s, ev);   // advance marches, ambushes, contact → battle
  runPhase('battles',       s, ev);   // auto-resolve or queue tactical battles for the player
  runPhase('economy',       s, ev);   // income, upkeep, harvest (month 9), population
  runPhase('loyaltyDrift',  s, ev);   // betrayal checks, defection
  runPhase('disasters',     s, ev);   // seasonal hazards
  runPhase('victory',       s, ev);   // win/lose evaluation
  advanceDate(s); s.turnSerial++;
  return ev;
}
```
Each phase is a pure function over state with its own tests. The order is documented and snapshot-tested.

## 9.4 Graph & pathfinding
```ts
// core/graph.ts
export interface Edge { to: CityId; days: number; terrain: 'road' | 'mountain' | 'river' | 'pass' }
export function shortestPath(adj: Edge[][], from: CityId, to: CityId,
    cost: (e: Edge) => number = e => e.days): CityId[] { /* Dijkstra with binary heap */ }
```
- Pre-compute all-pairs distances (≈ 40–60 cities) once for AI heuristics.
- Armies on edges track `progress` 0..1 and `speed` (days/turn varies by troop mix, terrain, weather).

## 9.5 Hex utilities (tactical)
```ts
// core/hex.ts — axial coordinates, pointy-top
export interface Hex { q: number; r: number }
export const DIRS: Hex[] = [{q:1,r:0},{q:1,r:-1},{q:0,r:-1},{q:-1,r:0},{q:-1,r:1},{q:0,r:1}];
export const add = (a: Hex, b: Hex): Hex => ({ q: a.q + b.q, r: a.r + b.r });
export const dist = (a: Hex, b: Hex) =>
  (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
export const toPixel = (h: Hex, size: number) => ({
  x: size * (Math.sqrt(3) * h.q + (Math.sqrt(3) / 2) * h.r), y: size * 1.5 * h.r });
export function fromPixel(x: number, y: number, size: number): Hex { /* fractional axial + cube round */ }
export function reachable(start: Hex, budget: number, cost: (h: Hex) => number): Map<string, number> { /* BFS/Dijkstra */ }
```

## 9.6 Utility AI (strategic)
Each AI faction, per turn, per city: generate candidate commands, score, pick best until general slots are used.
```ts
// core/ai/utility.ts
interface Candidate { cmd: Command; score: number; why: string[] }

function scoreCandidates(s: GameState, f: Faction): Candidate[] {
  const p = f.personality;                         // 0..1 each
  const out: Candidate[] = [];
  for (const city of ownedCities(s, f)) {
    const threat = threatAt(s, city, f);           // enemy power within N days / own defense
    const opp    = bestTargetFrom(s, city, f);     // (attackerPower / defenderPower), prox, reward
    // defend
    if (threat > 0.8) out.push(c(conscript(city), 40 * threat * (1 + p.caution), ['threatened']));
    // grow
    out.push(c(develop(city, weakestStat(city)), 20 * (1 - p.aggression) * stability(city), ['growth']));
    // attack
    if (opp && opp.ratio > 1.4 - 0.4 * p.aggression)
      out.push(c(march(city, opp), 60 * (opp.ratio - 1) * (0.5 + p.ambition) * (1 - 0.5 * p.caution), ['opportunity']));
    // talent
    if (hasFreeOfficersNearby(s, city)) out.push(c(search(city), 15 * p.greed, ['talent']));
  }
  return out;
}
```
Design notes:
- **Memory:** `grudge[fromFaction]` raises aggression toward betrayers.
- **Commitment:** campaigns persist N turns (avoid flip-flopping).
- **Fairness:** AI obeys the same fog-of-war via its intel table (use `lastScouted`), with a difficulty slider that grants perfect intel.
- **Performance:** run in a **Worker**; input = serialized state, output = `Command[]`. Deterministic: seed derived from `rngState` + faction id so replays match.
- **Advisor reuse:** `advisor.ts` calls `scoreCandidates` for the player's faction and shows top N with `why`.

## 9.7 Event DSL engine
Events are data. Engine evaluates triggers each month.
```ts
type Cond =
  | { all: Cond[] } | { any: Cond[] } | { not: Cond }
  | { dateAfter: [number, number] } | { flag: string; eq?: number | boolean }
  | { generalInFaction: [string, string] } | { generalInCity: [string, string] }
  | { relation: [string, string, string] } | { stat: [string, 'lea'|'war'|'int'|'pol'|'cha', '>=' | '<=', number] };
type Effect =
  | { setFlag: [string, number | boolean] } | { addLoyalty: [string, number] }
  | { moveGeneral: [string, string] } | { joinFaction: [string, string] }
  | { spawnRelation: [string, string, string] } | { changeStat: [string, string, number] }
  | { gold: [string, number] } | { message: string /* i18n key */ };
```
See Appendix C for a full example.

## 9.8 Save schema & migrations
```ts
export const SAVE_SCHEMA = 3;
const migrations: Record<number, (old: any) => any> = {
  1: s => ({ ...s, schema: 2, flags: s.flags ?? {} }),
  2: s => ({ ...s, schema: 3, turnSerial: s.turnSerial ?? 0 }),
};
export function migrate(raw: any) { while (raw.schema < SAVE_SCHEMA) raw = migrations[raw.schema]!(raw); return raw as GameState; }
```

---

# 10. PixiJS rendering implementation

## 10.1 App bootstrap (v8 API)
```ts
// render/app.ts
import { Application, TextureSource } from 'pixi.js';

export async function createPixi(host: HTMLElement) {
  TextureSource.defaultOptions.scaleMode = 'nearest';     // crisp pixel art
  const app = new Application();
  await app.init({
    resizeTo: host, background: '#1b1410',
    antialias: false, roundPixels: true,
    autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2),
    preference: 'webgl',          // switch to 'webgpu' behind a settings flag once tested
  });
  host.appendChild(app.canvas);   // v8: canvas, not view
  return app;
}
```
**Texture limits:** mobile GPUs commonly cap at 4096² textures. Bake the world map into ≤ 2048² chunks.

## 10.2 Scene graph & layers
```
stage
└─ world (Container; camera transform)
   ├─ terrainLayer    (baked map chunks: Sprites)
   ├─ territoryLayer  (Graphics polygons: owner color @ 0.25 alpha + borders)
   ├─ roadLayer       (Graphics lines; dashed for passes)
   ├─ cityLayer       (CityNode containers: sprite + name label + flag)
   ├─ armyLayer       (ArmyToken: sprite + path line + ETA)
   ├─ fogLayer        (stale-intel / unexplored tint)
   ├─ fxLayer         (floating numbers, banners, particles)
   └─ selectionLayer  (rings, path preview)
(HUD is DOM; Pixi only draws the world.)
```

## 10.3 Camera (pan, wheel/pinch zoom, integer zoom for pixel crispness)
```ts
// render/camera.ts
import { Container, FederatedPointerEvent, Point } from 'pixi.js';

export class Camera {
  zoom = 2; min = 1; max = 4;
  private dragging = false; private last = new Point();
  private pointers = new Map<number, Point>(); private pinchDist = 0;

  constructor(private world: Container, private stage: Container, private bounds: { w: number; h: number },
              private view: () => { w: number; h: number }) {
    stage.eventMode = 'static'; stage.hitArea = { contains: () => true } as any;
    stage.on('pointerdown', e => this.down(e));
    stage.on('pointermove', e => this.move(e));
    stage.on('pointerup', e => this.up(e)); stage.on('pointerupoutside', e => this.up(e));
    stage.on('wheel', e => this.setZoom(this.zoom + (e.deltaY < 0 ? 1 : -1), e.global));
  }
  setZoom(z: number, anchor: Point) {
    const nz = Math.max(this.min, Math.min(this.max, Math.round(z)));   // integer steps = crisp
    const wx = (anchor.x - this.world.x) / this.zoom, wy = (anchor.y - this.world.y) / this.zoom;
    this.zoom = nz; this.world.scale.set(nz);
    this.world.position.set(Math.round(anchor.x - wx * nz), Math.round(anchor.y - wy * nz));
    this.clamp();
  }
  private down(e: FederatedPointerEvent) { this.pointers.set(e.pointerId, e.global.clone()); this.dragging = this.pointers.size === 1; this.last.copyFrom(e.global); }
  private move(e: FederatedPointerEvent) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, e.global.clone());
    if (this.pointers.size === 2) { /* compute pinch delta → setZoom at midpoint (throttle to integer step) */ return; }
    if (this.dragging) {
      this.world.x = Math.round(this.world.x + e.global.x - this.last.x);
      this.world.y = Math.round(this.world.y + e.global.y - this.last.y);
      this.last.copyFrom(e.global); this.clamp();
    }
  }
  private up(e: FederatedPointerEvent) { this.pointers.delete(e.pointerId); this.dragging = false; }
  private clamp() {
    const v = this.view(), mw = this.bounds.w * this.zoom, mh = this.bounds.h * this.zoom;
    this.world.x = Math.min(0, Math.max(v.w - mw, this.world.x));
    this.world.y = Math.min(0, Math.max(v.h - mh, this.world.y));
  }
}
```
Tap vs drag: ignore `pointertap` on a city if pointer moved > 6 px.

## 10.4 Map authoring & baking pipeline
1. Paint terrain in **Tiled** (16×16 tiles, ~128×96 → 2048×1536 px). Export `map.tmj`.
2. `tools/bake-map.ts` (Node, `sharp` or Pixi in headless) composes tiles → PNG chunks (≤ 1024²) + `map.json` manifest.
3. Place cities as an **object layer** → exported to `cities.json` positions (single source of truth).
4. **Territories:** compute Voronoi of city points with `d3-delaunay`, clip with a land-mask polygon, store polygons per city in `territories.json`. Render owner color via `Graphics.poly(...).fill({ color, alpha })` (v8 chain API). Recolor on conquest without re-baking.
5. Roads: edges from `roads.json`; draw with `Graphics.moveTo/lineTo().stroke({ width, color })`; pass/mountain edges dashed via segmented lines.

```ts
// render/map/TerritoryLayer.ts (sketch)
import { Container, Graphics } from 'pixi.js';
export class TerritoryLayer extends Container {
  private g = new Map<number, Graphics>();
  constructor(private polys: Record<number, number[]>) { super(); }
  update(ownerColorByCity: Record<number, number | undefined>) {
    for (const [id, pts] of Object.entries(this.polys)) {
      let gfx = this.g.get(+id); if (!gfx) { gfx = new Graphics(); this.g.set(+id, gfx); this.addChild(gfx); }
      const color = ownerColorByCity[+id];
      gfx.clear();
      if (color !== undefined) gfx.poly(pts).fill({ color, alpha: 0.28 }).stroke({ width: 1, color, alpha: 0.9 });
    }
  }
}
```

## 10.5 City nodes
```ts
export class CityNode extends Container {
  constructor(public cityId: number, tex: Texture, label: string) {
    super();
    this.eventMode = 'static'; this.cursor = 'pointer';
    const s = new Sprite(tex); s.anchor.set(0.5); this.addChild(s);
    const t = new Text({ text: label, style: { fontFamily: 'FusionPixel', fontSize: 12, fill: 0xf3e6c4, stroke: { color: 0x1b1410, width: 3 } } });
    t.anchor.set(0.5, -0.8); this.addChild(t);
    this.cullable = true;
  }
}
```
- City sprite **tier** (hamlet → town → city → fortress) chosen from `pop` + `defense` ⇒ "cities visibly grow". **[V pattern in Koei 14]**
- Flag sprite tinted by faction color.

## 10.6 State → view synchronization
Avoid re-creating objects each turn. Pattern:
```ts
// render/map/MapView.ts
sync(state: GameState) {                       // idempotent; cheap diff keyed by id
  for (const c of state.cities) this.cityNodes[c.id]!.apply(selectCityView(state, c.id));
  this.territory.update(ownerColors(state));
  this.reconcileArmies(state.armies);
}
playEvents(events: GameEvent[]) {              // sequential tween queue for animations
  return events.reduce((p, e) => p.then(() => this.animate(e)), Promise.resolve());
}
```
- **Event animation queue** plays battle banners, floating `+120 gold`, flag changes, army movement; user can **skip** (tap) which fast-forwards to final `sync`.
- Use `app.ticker.add(t => tweens.update(t.deltaMS))` with a tiny tween helper (or `gsap`/`tweedle.js` if you want).

## 10.7 Tactical battle view
- `HexGrid`: draws hex terrain tiles with `Graphics` first (prototype), later atlas sprites. Pre-bake the grid to a `RenderTexture`:
```ts
const rt = RenderTexture.create({ width: W, height: H, scaleMode: 'nearest' });
app.renderer.render({ container: gridContainer, target: rt });
const baked = new Sprite(rt);
```
- Overlays (move range, attack range, danger) are pooled `Graphics`/sprites tinted by state; **never** recreate per frame.
- `UnitSprite`: sprite sheet with idle/walk/attack/hit/death; troop-count badge; morale bar; facing flip.
- **Input state machine:** `Idle → UnitSelected → MoveTargeting → ActionTargeting → Resolving`. Pure-TS state machine in `client/`, view just paints.
- **Fog:** compute visible hex set in core; renderer masks unseen hexes with a darkened overlay and hides enemy sprites there.
- **Fire/weather FX:** `ParticleContainer` (v8 supports tint/alpha inheritance fixes in recent releases **[V]**) for embers/rain; cap particles for mobile.

## 10.8 Duel view
Two big sprites facing each other, three stance buttons (DOM or Pixi), tween-based attack lunges, screen shake via container offset, hit-stop of 60–90 ms. All outcome logic comes from `core/battle/duel.ts`; the view only animates the returned `DuelRound[]` log (deterministic, so replays are identical).

## 10.9 Text & fonts (CJK)
- **Prefer DOM for paragraph/menu text** (IME, selection, accessibility, rich layout).
- In-canvas labels (city names, damage numbers): use Pixi `Text` for few labels; for many, use `BitmapText` with dynamic bitmap fonts (v8 generates atlases for glyphs on demand when the font isn't pre-installed — **verify in current docs**) and only chars you use.
- **Subset fonts** to used glyphs per locale (`glyphhanger`/`pyftsubset`), ship as `woff2`; preload via `<link rel="preload">` and `document.fonts.load()` before creating Text.
- Check each pixel font's license before bundling.

## 10.10 Performance rules
- Draw calls: atlas everything; keep ≤ ~100 batches. Avoid mixed blend modes on hot paths.
- Set `cullable = true` on world children; the app's culler skips off-screen objects (**verify the default culler behavior in your pinned v8 version**).
- Use `Graphics` for dynamic polygons sparingly; bake static things into `RenderTexture` or sprites.
- Don't allocate in `ticker` callbacks; pool tweens, points, filters.
- `app.ticker.maxFPS = 60`; throttle to 30 on battery saver; pause on `visibilitychange`.
- Dispose properly: `destroy({ children: true })` when leaving screens (v8 fixed several double-destroy bugs recently **[V]**).

## 10.11 Asset pipeline
- Source art in **Aseprite** → export spritesheet JSON (Pixi `Spritesheet` format) → load with `Assets` bundles per screen (`map`, `battle`, `duel`, `ui`).
- Optional: Pixi's `AssetPack` for automated atlas/compress/hash.
- Day-1 placeholders: draw with `Graphics`, then `app.renderer.generateTexture(graphics)`: no external art needed to prototype.
- Compress: PNG → `webp` (or KTX2 if you adopt GPU textures later); audio → `ogg` + `m4a` fallback.

---

# 11. UI layer

## 11.1 Approach
DOM overlay (Preact) above the canvas; Pixi canvas gets pointer events only where UI doesn't cover it (`pointer-events: none` on overlay root, `auto` on panels).

## 11.2 State bridge
```ts
// client/store.ts
import { signal, computed } from '@preact/signals';
export const game = signal<GameState>(initial);
export const selectedCityId = signal<CityId | null>(null);
export const selectedCity = computed(() => selectedCityId.value == null ? null : game.value.cities[selectedCityId.value]);
export const bus = createBus<{ events: GameEvent[]; select: { cityId: CityId } }>();

export function issue(cmd: Command) {
  const snap = structuredClone(game.value);          // undo snapshot (turn-scoped stack)
  const next = structuredClone(game.value);
  const { events, result } = dispatch(next, cmd);
  if (!result.ok) return toast(result.reason);
  undoStack.push(snap); game.value = next; bus.emit('events', events);
}
```
(For ~300 KB state, `structuredClone` is a ~1–3 ms operation; fine for turn-based. Optimize later with patches if needed.)

## 11.3 Screens & key components
Title → Scenario select → Ruler select (+ "Fate questionnaire") → **Map screen** → City panel / Officer list / Orders planner / Diplomacy / Report → **Battle screen** → **Duel overlay** → Settings → Save/Load.
- **Orders planner:** drag officers onto task chips; shows forecast chips (e.g. `Gold −40 · Agri +3 (±2) · 78% success`). Batch "apply governor policy" button.
- **Turn report:** after End Turn, summary grouped (income, events, battles, defections) with expandable "why".
- **Tooltips everywhere**, `aria-label`s, focus rings, keyboard map (`Tab` cycle cities, `Enter` open, `1–5` task categories, `E` end turn, `Z` undo).
- **Touch:** big hit targets (≥ 44 px), long-press for details, bottom sheet for city panel on portrait.

## 11.4 i18n
```ts
// content/i18n.ts
export const t = (key: string, params?: Record<string, string | number>) =>
  format(dict[locale][key] ?? dict['en'][key] ?? key, params);
```
Names in data are `{zh, ja, en}`; zh-Hant produced by build-time OpenCC conversion + manual overrides. Fonts switch per locale.

## 11.5 Accessibility & settings
UI scale (80–150%), colorblind-safe faction palettes (+ pattern fills on territories), reduce-motion, battle speed, auto-skip animations, one-hand layout toggle, text-size.

---

# 12. Testing, balancing & simulation

## 12.1 Test pyramid
| Layer | Tooling | What |
|---|---|---|
| Unit | Vitest | formulas, each command's `validate/forecast/execute`, graph, hex |
| Property | fast-check | invariants: troops/gold/food never negative; officer in exactly one city; ≥1 officer per owned city; save→load round-trip equality |
| Golden | Vitest snapshots | fixed seed + fixed command list ⇒ identical end state hash (guards against accidental nondeterminism) |
| Simulation | `tools/sim.ts` (Node) | headless AI-vs-AI × N games; collect win rates, game length, snowball rate |
| E2E | Playwright | boot, new game, select city, issue order, end turn, save/load; screenshot compare of map |
| Perf | Playwright + trace | frame time during pan/zoom and battle on throttled CPU |

```ts
// tests/unit/rng.test.ts
it('is deterministic', () => {
  const a = { rngState: 123 }, b = { rngState: 123 };
  expect(Array.from({ length: 5 }, () => nextRandom(a))).toEqual(Array.from({ length: 5 }, () => nextRandom(b)));
});
// property: no negative resources after any command sequence
fc.assert(fc.property(fc.array(arbitraryCommand(state0), { maxLength: 50 }), cmds => {
  const s = structuredClone(state0); for (const c of cmds) dispatch(s, c);
  return s.cities.every(c => c.gold >= 0 && c.food >= 0 && Object.values(c.troops).every(n => (n ?? 0) >= 0));
}));
```

## 12.2 Balance harness outputs
- Distribution of "year of unification"; per-faction win % across scenarios; % of games where one faction snowballs > 50% territory by year 5; average cities lost per attack; starvation incidents/game.
- **Targets [D]:** no start faction > 25% win rate (AI vs AI), median game length 25–40 years (190 scenario), starvation < 2 incidents/game.
- Quick-resolve fitting: run N tactical sims (AI-controlled both sides) over a grid of power ratios; fit quick-resolve's loss ratios so its mean and variance match within 5%.

## 12.3 Determinism checklist
No `Date.now()/Math.random()` in core; iteration order over arrays only (never `Object.keys` on dynamic maps without sorting); floats rounded at boundaries; worker AI receives the RNG state and returns commands + new state.

---

# 13. Persistence, PWA, performance budgets

## 13.1 Saving
```ts
import { get, set, del, keys } from 'idb-keyval';
export async function saveSlot(slot: string, s: GameState) {
  const json = JSON.stringify(s);
  const blob = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  await set(`save:${slot}`, { schema: s.schema, savedAt: Date.now(), summary: summarize(s), data: blob });
}
```
- 3 manual slots + rolling autosave (last 3 turn-starts). Export/import `.sgsave` file. Request `navigator.storage.persist()`.
- Store small **summary** (faction, date, #cities) separately so the load screen is instant.

## 13.2 PWA
`vite-plugin-pwa` precaches shell + assets; add "Install" prompt; offline play works because everything is static and local. Version the content pack; if a save's `contentVersion` mismatches, run migration or warn.

## 13.3 Budgets [D]
| Metric | Budget |
|---|---|
| Initial JS (gz) | ≤ 350 KB (Pixi ≈ the bulk; code-split battle/duel/editor) |
| First interactive (4G mid phone) | ≤ 3 s |
| Total install size | ≤ 8 MB (art + audio + fonts) |
| Map pan/zoom | 60 fps on mid phone; ≥ 30 fps low-end |
| End-turn compute (40 cities, 8 AIs) | ≤ 400 ms in Worker |
| Save size | ≤ 600 KB gz |

---

# 14. Roadmap with milestones & acceptance criteria
(Estimates = focused solo-dev weeks; with an AI coding assistant, divide wall-clock but keep the review time.)

| M | Deliverable | Acceptance criteria | Est. |
|---|---|---|---|
| **M0** | Repo, Vite, TS configs, lint, CI, core-purity check, PWA shell | `pnpm build` passes; DOM use in `core` fails CI | 0.5 |
| **M1** | Content schemas + loaders; 20-city map data; map renders (baked placeholder), pan/zoom, city select | Select any city → panel shows stats; content-lint passes; 60 fps | 1.5 |
| **M2** | Core state, RNG, turn pipeline, economy, date/season, End Turn, undo | Golden-seed test passes; resources evolve per formulas; undo within turn works | 1.5 |
| **M3** | Generals, tasks, develop/conscript/reward, forecast tooltips | Every command has validate/forecast/execute + tests; planner UI drag-assign | 2 |
| **M4** | 人事: search, recruit, captives, loyalty, betrayal | Property tests green; recruit odds match forecast ±1% over 10k trials | 1.5 |
| **M5** | Armies, march on graph, quick-resolve battle, siege, conquest | Conquer a city end-to-end; no negative troops; sim harness runs | 2 |
| **M6** | Utility AI + worker + advisor | 8 AI factions play 50 years headless without crashes; advisor shows top-3 with reasons | 2 |
| **M7** | Events engine (DSL) + 20 historical/random events | Events fire in correct year/conditions; schema-validated | 1.5 |
| **M8** | Save/load, scenarios (2), win/lose, title flow, i18n (zh-Hans + en) | Save→load round trip equality; full 1-hour playthrough | 1.5 |
| **M9** | **Tactical hex battle** (terrain, morale, tactics, stratagems, fog) | Player can win/lose; AI-vs-AI sims calibrate quick-resolve | 4 |
| **M10** | **Duel** mini-game + items/skills | Deterministic replay of duel log identical to display | 1.5 |
| **M11** | Weather, supply, multi-turn marches, ambush | Seasonal movement changes visible; supply starvation works | 2 |
| **M12** | Aging, heirs, marriage, relations graph UI | 100-year sim stable; succession edge cases tested | 2 |
| **M13** | Polish: audio, VFX, accessibility, perf pass, art pass | Lighthouse PWA pass; budgets met; colorblind check | 3 |
| **M14** | Mod loader + scenario editor (stretch) | Load external JSON pack; validation errors readable | 3 |

**Vertical-slice rule:** after M5, you should already have a *playable but ugly* complete game. Everything later is depth.

---

# 15. Working with an AI coding assistant
Put this in `CLAUDE.md` (or `AGENTS.md`) at the repo root so every session starts with the same rules:

```md
# Project rules
- TypeScript strict. PixiJS v8 API only (async app.init, app.canvas, Graphics chain API: .rect().fill()).
- `src/core` is PURE: no DOM, no Pixi, no Math.random, no Date.now. Use rng.ts.
- State is plain JSON. No classes/Map/Set in GameState.
- All mutations go through Commands (src/core/commands). Each command = validate + forecast + execute + unit tests.
- Every number shown in the UI must come from a `forecast()` or selector with a `why[]` breakdown.
- Add/modify tests with every logic change. Run `pnpm test` and `pnpm build` before declaring done.
- Content lives in /content JSON validated by zod; never hardcode names/stats in code.
- One milestone at a time. Stop and summarize what's runnable after each.
- Prefer small, reviewed diffs; no new dependencies without asking; keep initial JS ≤ 350 KB gz.
```
**Prompting tips:** give the assistant *one milestone + its acceptance criteria* from §14, link the relevant sections of this file, and ask for tests first on formulas.

---

# 16. IP / legal notes (not legal advice)
- Don't reuse **sprites, music, UI art, ROM data, text, or exact stat tables** from Namco/TOSE or Koei games. Historical people, places and the novel's public-domain story are free to use; **author your own stats, art, names for systems, and title**.
- Avoid using Koei's "三國志"/"Romance of the Three Kingdoms" as your product *title* (trademark risk); choose an original title.
- Fonts: confirm each font's license (OFL etc.) before bundling.
- If you add the "fate questionnaire", write original questions/archetypes.

---

# 17. Risks & mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Scope explosion (tactical + duel + courts) | Never ships | Vertical slice at M5; tactical is a *plug-in* over quick-resolve |
| AI feels dumb or cheaty | Retention | Utility AI + personality + memory; sims; no hidden income cheats by default |
| Balance snowball | Dull late game | Sim harness, rubber-banding via diplomacy (coalitions), governor automation |
| CJK text rendering/perf in canvas | Visual bugs | DOM for text; subset fonts; few in-canvas labels |
| Mobile perf/memory | Crashes | Texture ≤ 2048², atlas, pooling, budgets, device tests early |
| Pixi upgrades break shaders | Rework | Pin version; avoid custom shaders in MVP; read release notes |
| Save compatibility | Player loss | Schema versions + migrations + export |
| Nondeterminism bugs | Replays/test flakiness | Banned APIs, golden tests, iteration-order discipline |
| Content authoring burden (120+ officers) | Time sink | Spreadsheet → JSON tool; stat generation helpers; community pack format |

---

# Appendix A — Glossary (中英对照)
| 中文 | English | | 中文 | English |
|---|---|---|---|---|
| 君主 | Ruler/Lord | | 武将 | General/Officer |
| 统率 | Leadership (LEA) | | 武力 | War/Martial (WAR) |
| 智力 | Intelligence (INT) | | 政治 | Politics (POL) |
| 魅力 | Charisma (CHA) | | 忠诚 | Loyalty |
| 民忠 | Popular loyalty | | 治安 | Public order |
| 开垦 | Cultivate | | 商业 | Commerce |
| 筑城 | Fortify | | 治水 | Flood control |
| 征兵 | Conscript | | 出征 | March/Attack |
| 探索/搜索 | Search | | 登用 | Recruit officer |
| 赏赐 | Reward | | 俘虏 | Captive |
| 单挑 | Duel | | 野战 | Field battle |
| 攻城 | Siege | | 计略 | Stratagem |
| 战法 | Battle tactic | | 阵形 | Formation |
| 军师 | Strategist/Advisor | | 离间 | Sow discord |
| 劝降 | Demand surrender | | 结盟 | Alliance |

# Appendix B — Command catalog (MVP → v1)
| Command | Preconditions | Cost | Duration | Success driver | Forecast shows |
|---|---|---|---|---|---|
| develop(agri) | idle officer, gold ≥ X | `10 + agri*0.5` gold | 1 mo | POL, current value (diminishing) | Δagri range, cost |
| develop(commerce) | same | same | 1 mo | POL | Δcommerce |
| fortify | same | `15 + def*0.6` | 1–2 mo | POL/LEA | Δdefense |
| pacify | idle officer | gold + food | 1 mo | CHA | Δloyalty/order |
| conscript | pop ≥ 1000, gold ≥ 0.2×n | `0.2 gold/soldier` [V ratio in FC] | 1 mo | LEA | +troops, −loyalty, −pop |
| train | troops > 0 | small food | 1 mo | LEA | Δtraining |
| search | idle officer (not ruler) | small gold | 1–2 mo | INT/CHA + traits | chance table: officer / treasure / gold / nothing |
| recruit | target known & reachable | gift optional | 1 mo | formula §5.5 | probability |
| reward | gold | gold | instant | — | Δloyalty |
| captive.execute/release/recruit | captive in city | — | instant | — | side effects (rapport, loyalty of friends) |
| transfer | road-linked cities | supplies | by distance | — | ETA, risk |
| march | army draft valid | supplies | by path | — | ETA, supply days, odds |
| diplomacy.* | court action available | gifts/hostages | instant/ongoing | CHA/INT, rapport | success/odds, relation deltas |

# Appendix C — Event DSL example (三顾茅庐)
```jsonc
{
  "id": "three_visits",
  "once": true,
  "trigger": { "all": [
    { "dateAfter": [207, 1] },
    { "generalInFaction": ["liubei", "liubei"] },
    { "generalInCity": ["zhugeliang", "longzhong"] },
    { "relation": ["liubei", "guanyu", "sworn"] }
  ]},
  "choices": [
    { "label": "event.three_visits.visit",
      "effects": [ { "setFlag": ["visited_zhuge", 1] }, { "message": "event.three_visits.visit.msg" } ],
      "followUp": { "afterMonths": 2, "id": "three_visits_2" } },
    { "label": "event.three_visits.send_envoy",
      "effects": [ { "message": "event.three_visits.envoy.msg" } ] }
  ],
  "finalEvent": { "id": "three_visits_3",
    "conditions": { "flag": ["visited_zhuge", 3] },
    "effects": [ { "joinFaction": ["zhugeliang", "liubei"] }, { "addLoyalty": ["zhugeliang", 80] } ] }
}
```

# Appendix D — UI wireframes
**Desktop map screen**
```
┌────────────────────────────────────────────────────────────────────────────┐
│ 190年 3月 春 │ 金 12,400 │ 粮 38,000 │ 兵 26,000 │ [军师 ?]  [报告] [结束回合 E] │
├──────────────────────────────────────────────────────────┬─────────────────┤
│                                                          │ 洛阳  (曹操)      │
│                  (PixiJS world map)                      │ 人口 68,000      │
│       ○ 邺      ● 洛阳 ─── ○ 许昌                          │ 农业 ▓▓▓▓▓▓▓░░ 70 │
│        \         |                                       │ 商业 ▓▓▓▓▓▓▓▓░ 75 │
│         ○ 长安 ── ○ 宛                                    │ 城防 ▓▓▓▓▓▓▓▓░ 80 │
│                                                          │ 民忠 ▓▓▓▓▓▓░░░ 62 │
│                                                          │ 武将: 夏侯惇 荀彧… │
│                                                          │ [内政][军事][人事] │
│                                                          │ [外交][建议]      │
├──────────────────────────────────────────────────────────┴─────────────────┤
│ 日志: 荀彧开垦完成，农业 +3 (预测 +2~4)                                       │
└────────────────────────────────────────────────────────────────────────────┘
```
**Mobile portrait:** map fills screen; city panel is a draggable bottom sheet; top bar collapses to date + End Turn.

**Tactical battle HUD:** left = turn order strip (portraits), center = hex grid, right = selected unit + action buttons (Attack / Tactic / Stratagem / Wait), bottom = weather/wind/day counter + speed/skip.

# Appendix E — Sources consulted
Verified items **[V]** came from:
- StrategyWiki — *Sangokushi: Chuugen no Hasha* (mechanics, 1992 sequel, 2006 PSP remake): https://strategywiki.org/wiki/Sangokushi_-_Chuugen_no_Hasha
- Namco Wiki — *Sangokushi: Chūgen no Hasha*: https://namco.fandom.com/wiki/Sangokushi:_Ch%C5%ABgen_no_Hasha
- Giant Bomb — release data (TOSE developer, Namco publisher, 29 Jun 1988): https://www.giantbomb.com/sangokushi-chuugen-no-hasha/3030-40134/releases/
- NESdev — iNES Mapper 252 (Waixing Chinese localization of 中原の覇者): https://nesdev.org/wiki/INES_Mapper_252
- NESdev — mapper 019 list (Chuugen no Hasha and Haou no Tairiku both Namco): https://www.nesdev.org/wiki/N106
- Koei Tecmo official — 三国志 14 system pages (domestic/field): https://www.gamecity.ne.jp/sangokushi14/system-domestic.html , https://www.gamecity.ne.jp/sangokushi14/system-field.html
- Koei Tecmo official — 三国志 8 Remake manual (battle flow, weather, tactics, reinforcements): https://www.gamecity.ne.jp/manual/sangokushi8-re/jp/4300.html , https://www.gamecity.ne.jp/manual/sangokushi8-re/jp/5300.html
- Wikipedia — *Bandit Kings of Ancient China* (to disambiguate; it is Koei's Water Margin game): https://en.wikipedia.org/wiki/Bandit_Kings_of_Ancient_China
- PixiJS v8 launch post: https://pixijs.com/blog/pixi-v8-launches ; v8 beta notes: https://github.com/pixijs/pixijs/releases/tag/v8.0.0-beta.0
- PixiJS v8.20.0 release summary: https://gamedev.net/news/5221-pixijs-v8200-released/
- Mobile remake listing (feature blurb incl. 野战博弈 / 武将单挑): https://game.xiaomi.com/game/62446681

**Not verified (marked [R]):** detailed 霸王的大陆 field-battle and duel rules. Before finalizing your design, play a Chinese FC version or read a Chinese walkthrough and adjust §5.7–5.8 to taste. Tooling versions (Vite, Vitest, Preact, zod, etc.) were not looked up: pin the latest stable at project start and re-read their migration notes.
