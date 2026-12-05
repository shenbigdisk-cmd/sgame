import { useMemo, useState } from "react";
import type { GameSession, SessionSnapshot } from "../game/session";
import type { Creature, ItemDef, ItemSlot } from "../game/types";
import { CLASSES } from "../game/data/classes";
import { RACES } from "../game/data/races";
import { ITEMS, SHOP_STOCK, itemDef } from "../game/data/items";
import { SPELLS_BY_ID, spellGlyphColor } from "../game/data/spells";
import { activeQuests } from "../game/data/journal";
import { ABILITY_KEYS, ABILITY_LABEL, carryWeight, computeAc, effectiveAbilities, savingThrow, weaponItem, xpToNext } from "../game/character";
import { SAVE_ABBREV, SAVE_ORDER, abilityMods, type SaveKind } from "../game/rules";
import { effectGlyph } from "./Hud";
import { audio } from "../engine/audio";

const SLOT_LABEL: Record<ItemSlot, string> = {
  weapon: "Weapon",
  shield: "Shield",
  armor: "Armour",
  helmet: "Helmet",
  gauntlets: "Gauntlets",
  boots: "Boots",
  cloak: "Cloak",
  ring: "Ring",
  amulet: "Amulet",
  belt: "Belt",
  quick: "Pack",
};

const SLOT_ORDER: ItemSlot[] = ["weapon", "shield", "armor", "helmet", "gauntlets", "boots", "cloak", "ring", "amulet", "belt"];

function itemGlyph(def: ItemDef | undefined): string {
  if (!def) return "·";
  const icons: Record<string, string> = {
    dagger: "†", short_sword: "†", long_sword: "†", bastard_sword: "⚔", great_sword: "⚔", katana: "†",
    battle_axe: "⚒", great_axe: "⚒", mace: "⚒", warhammer: "⚒", morningstar: "✸", quarterstaff: "|", club: "|",
    spear: "↑", halberd: "⚔", short_bow: "⌒", long_bow: "⌒", crossbow: "⌐", sling: "◡", darts: "→",
    leather_armor: "▤", studded_leather: "▤", hide_armor: "▤", chain_mail: "▩", splint_mail: "▩", banded_mail: "▩",
    plate_mail: "▦", robe: "▯", buckler: "◔", small_shield: "◔", medium_shield: "◕", large_shield: "⬤",
    helm_iron: "⌂", helm_leather: "⌂", helm_full: "⌂", gauntlets: "✋", boots: "👣", cloak: "◣",
    ring_prot: "○", amulet_health: "◈", belt_strength: "▬", potion_heal: "◍", potion_heal_major: "◍",
    potion_strength: "◍", potion_haste: "◍", potion_fire_resist: "◍", antidote: "◍", scroll_identify: "▭",
    scroll_magic_missile: "▭", wand_fire: "✧", torch: "✧", rope: "◠", holy_symbol: "✚", thieves_tools: "⚿",
    spellbook: "▭", lute: "♪",
  };
  return icons[def.icon] ?? "•";
}

/* ---------------------------------------------------------------- inventory */

export function InventoryPanel({
  session,
  snap,
  onClose,
}: {
  session: GameSession;
  snap: SessionSnapshot;
  onClose: () => void;
}) {
  const [who, setWho] = useState<Creature>(snap.selectedCreature ?? snap.party[0]);
  const [sel, setSel] = useState<string | null>(null);
  const c = who;
  const selDef = sel ? itemDef(c.inventory.find((i) => i.uid === sel)?.defId ?? "") : undefined;
  const equippedUids = new Set(Object.values(c.equipment).filter(Boolean) as string[]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span>Inventory — {c.name}</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="gold-pill">◎ {c.gold}</span>
            <button className="btn small" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="inv-layout">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", gap: 6 }}>
              {snap.party.map((p) => (
                <button
                  key={p.id}
                  className={`btn small${p.id === c.id ? " primary" : ""}`}
                  onClick={() => {
                    setWho(p);
                    setSel(null);
                  }}
                >
                  {p.name.split(" ")[0]}
                </button>
              ))}
            </div>
            <div className="equip-grid">
              {SLOT_ORDER.map((slot) => {
                const uid = c.equipment[slot];
                const inv = uid ? c.inventory.find((i) => i.uid === uid) : undefined;
                const def = inv ? itemDef(inv.defId) : undefined;
                return (
                  <div
                    key={slot}
                    className={`equip-slot${def ? " filled" : ""}`}
                    onClick={() => inv && setSel(inv.uid)}
                    title={def ? `${def.name}\n${def.desc}` : SLOT_LABEL[slot]}
                  >
                    <span className="item-glyph" style={{ opacity: def ? 1 : 0.25 }}>
                      {itemGlyph(def)}
                    </span>
                    <span>{def ? def.name.replace(/\s\+\d$/, "").slice(0, 12) : SLOT_LABEL[slot]}</span>
                  </div>
                );
              })}
            </div>
            <div className="divider" />
            <div className="stat-line">
              <span>Armour Class</span>
              <span>{computeAc(c).total}</span>
            </div>
            <div className="stat-line">
              <span>Weight carried</span>
              <span>{carryWeight(c).toFixed(0)} lb</span>
            </div>
            <div className="stat-line">
              <span>Hit points</span>
              <span>
                {c.hp}/{c.hpMax}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70", padding: "0 0 6px" }}>
              CARRIED ({c.inventory.length} items)
            </div>
            <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
              <div className="item-list">
                {c.inventory.map((inv) => {
                  const def = itemDef(inv.defId);
                  if (!def) return null;
                  const equipped = equippedUids.has(inv.uid);
                  return (
                    <div
                      key={inv.uid}
                      className={`item-row${equipped ? " equipped" : ""}`}
                      onClick={() => setSel(inv.uid)}
                      style={{ background: sel === inv.uid ? "rgba(201,162,39,0.12)" : undefined }}
                    >
                      <span className="item-glyph" style={{ fontSize: 14, width: 20 }}>
                        {itemGlyph(def)}
                      </span>
                      <span>
                        {inv.identified ? def.name : mysteryName(def)}
                        {def.magic ? <span style={{ color: "#8f86ff" }}> {def.magic > 0 ? `+${def.magic}` : ""}</span> : null}
                      </span>
                      {equipped && <span style={{ fontSize: 10, color: "#8fbf5a" }}>equipped</span>}
                      {inv.qty > 1 && <span className="qty">×{inv.qty}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="detail-panel">
            {selDef ? (
              <>
                <div style={{ fontFamily: "var(--display)", fontSize: 17, color: "var(--gold-bright)" }}>{selDef.name}</div>
                <div style={{ fontSize: 11, color: "#9a8a70", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                  {selDef.kind}
                  {selDef.magic ? ` · +${selDef.magic}` : ""}
                </div>
                <div style={{ fontStyle: "italic", fontSize: 13, color: "#c8b89a", lineHeight: 1.5 }}>{selDef.desc}</div>
                <div className="divider" />
                {selDef.weapon && (
                  <>
                    <div className="stat-line">
                      <span>Damage (S-M)</span>
                      <span>{selDef.weapon.dmgSM}</span>
                    </div>
                    <div className="stat-line">
                      <span>Damage (L)</span>
                      <span>{selDef.weapon.dmgL}</span>
                    </div>
                    <div className="stat-line">
                      <span>Speed factor</span>
                      <span>{selDef.weapon.speed}</span>
                    </div>
                    <div className="stat-line">
                      <span>Type</span>
                      <span>{selDef.weapon.dmgType}</span>
                    </div>
                    {selDef.weapon.range && (
                      <div className="stat-line">
                        <span>Range</span>
                        <span>{selDef.weapon.range} tiles</span>
                      </div>
                    )}
                    <div className="stat-line">
                      <span>Proficiency</span>
                      <span>{c.proficiencies[selDef.weapon.cls] === 2 ? "Specialised" : c.proficiencies[selDef.weapon.cls] ? "Proficient" : "Non-proficient"}</span>
                    </div>
                  </>
                )}
                {selDef.armor && selDef.kind !== "shield" && (
                  <div className="stat-line">
                    <span>Base AC</span>
                    <span>{selDef.armor.base}</span>
                  </div>
                )}
                {selDef.kind === "shield" && (
                  <div className="stat-line">
                    <span>AC bonus</span>
                    <span>+{selDef.armor?.base ?? 1}</span>
                  </div>
                )}
                <div className="stat-line">
                  <span>Weight</span>
                  <span>{selDef.weight} lb</span>
                </div>
                <div className="stat-line">
                  <span>Value</span>
                  <span>{selDef.value} gp</span>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: "auto" }}>
                  {(selDef.kind === "weapon" || ["armor", "shield", "helmet", "gauntlets", "boots", "cloak", "ring", "amulet", "belt"].includes(selDef.kind)) && (
                    <button
                      className="btn small primary"
                      onClick={() => {
                        session.equipItem(c.id, sel!);
                      }}
                    >
                      Equip
                    </button>
                  )}
                  {selDef.useSpell && (
                    <button
                      className="btn small primary"
                      onClick={() => {
                        const needsTarget = selDef.useSpell === "cureLightWounds" || selDef.useSpell === "cureSeriousWounds";
                        if (needsTarget) session.beginTargetedItem(c.id, sel!);
                        else session.useItem(c.id, sel!, c.id);
                        audio.play("potion");
                        onClose();
                      }}
                    >
                      Use
                    </button>
                  )}
                  <button
                    className="btn small"
                    onClick={() => {
                      session.dropItem(c.id, sel!);
                      setSel(null);
                    }}
                  >
                    Drop
                  </button>
                </div>
              </>
            ) : (
              <div style={{ color: "#8a7a60", fontStyle: "italic", fontSize: 13, lineHeight: 1.6 }}>
                Select an item to inspect it. Equipment slots are on the left; right-click a portrait in the field to open this
                pack.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function mysteryName(def: ItemDef): string {
  return `Unidentified ${def.kind === "weapon" ? "weapon" : def.kind === "armor" ? "armour" : def.kind}`;
}

/* ------------------------------------------------------------- character sheet */

export function CharacterSheet({ snap, onClose }: { snap: SessionSnapshot; onClose: () => void }) {
  const [who, setWho] = useState<Creature>(snap.selectedCreature ?? snap.party[0]);
  const c = who;
  const cls = CLASSES[c.cls];
  const race = RACES[c.race];
  const ac = computeAc(c);
  const abilities = effectiveAbilities(c);
  const mods = abilityMods(abilities);
  const xp = xpToNext(c);
  const weapon = weaponItem(c);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span>Character Record</span>
          <div style={{ display: "flex", gap: 8 }}>
            {snap.party.map((p) => (
              <button key={p.id} className={`btn small${p.id === c.id ? " primary" : ""}`} onClick={() => setWho(p)}>
                {p.name.split(" ")[0]}
              </button>
            ))}
            <button className="btn small" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <div className="scroll" style={{ padding: 16, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
          <div>
            <h3 style={{ fontFamily: "var(--display)", color: "var(--gold-bright)", margin: "0 0 6px", letterSpacing: "0.06em" }}>{c.name}</h3>
            <div style={{ fontSize: 13, color: "#b9a985", marginBottom: 10 }}>
              Level {c.level} {race.name} {cls.name}
              <br />
              {c.alignment} · {cls.group}
            </div>
            <div className="ability-grid">
              {ABILITY_KEYS.map((k) => {
                const mod = Math.floor((abilities[k] - 10) / 2);
                return (
                  <div className="ability-cell" key={k}>
                    <div className="ability-label">{ABILITY_LABEL[k].slice(0, 3)}</div>
                    <div className="ability-value">{abilities[k]}</div>
                    <div className="ability-mod">{mod >= 0 ? `+${mod}` : mod}</div>
                  </div>
                );
              })}
            </div>
            <div className="divider" />
            <div className="stat-line">
              <span>Hit points</span>
              <span>
                {c.hp} / {c.hpMax}
              </span>
            </div>
            <div className="stat-line">
              <span>Armour class</span>
              <span className="ac-value">{ac.total}</span>
            </div>
            <div className="stat-line">
              <span>THAC0</span>
              <span>{c.thac0}</span>
            </div>
            <div className="stat-line">
              <span>Attacks / round</span>
              <span>{weapon ? `${Math.round((6 / Math.max(0.6, 6)) * 10) / 10}` : "1"}</span>
            </div>
            <div className="stat-line">
              <span>Experience</span>
              <span>
                {c.xp} ({xp.current}/{xp.next})
              </span>
            </div>
            <div className="stat-line">
              <span>Gold</span>
              <span>{c.gold}</span>
            </div>
            <div className="stat-line">
              <span>Encumbrance</span>
              <span>{carryWeight(c).toFixed(0)} lb</span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70", marginBottom: 6 }}>SAVING THROWS</div>
            <div style={{ fontSize: 11, color: "#8a7a60", marginBottom: 6 }}>Roll d20, need this or higher (lower is better)</div>
            {SAVE_ORDER.map((k) => {
              const s = savingThrow(c, k as SaveKind);
              return (
                <div className="stat-line" key={k}>
                  <span>{SAVE_ABBREV[k]}</span>
                  <span>
                    {s.need}
                    {s.bonus ? <span style={{ color: "#8fbf5a" }}> ({s.bonus > 0 ? "-" : "+"}{Math.abs(s.bonus)})</span> : null}
                  </span>
                </div>
              );
            })}
            <div className="divider" />
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70", marginBottom: 6 }}>COMBAT NOTES</div>
            <div className="stat-line">
              <span>Strength bonus</span>
              <span>
                {mods.toHit >= 0 ? `+${mods.toHit}` : mods.toHit} / {mods.dmg >= 0 ? `+${mods.dmg}` : mods.dmg}
              </span>
            </div>
            <div className="stat-line">
              <span>Dexterity AC adj.</span>
              <span>{mods.dodge === 0 ? "0" : mods.dodge > 0 ? `-${mods.dodge}` : `+${-mods.dodge}`}</span>
            </div>
            <div className="stat-line">
              <span>Armour ({ac.fromArmor})</span>
              <span>shield {ac.fromShield}</span>
            </div>
            <div className="stat-line">
              <span>Open doors</span>
              <span>{mods.openDoors}%</span>
            </div>
            <div className="stat-line">
              <span>Bend bars</span>
              <span>{mods.bendBars}%</span>
            </div>
            <div className="stat-line">
              <span>Resurrection</span>
              <span>{mods.resSurvive}%</span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70", marginBottom: 6 }}>PROFICIENCIES</div>
            {Object.keys(c.proficiencies).length ? (
              Object.entries(c.proficiencies).map(([k, v]) => (
                <div className="stat-line" key={k}>
                  <span>{k}</span>
                  <span>{v >= 2 ? "Specialised" : "Proficient"}</span>
                </div>
              ))
            ) : (
              <div style={{ fontSize: 12, color: "#8a7a60" }}>No weapon proficiencies.</div>
            )}
            {c.skills && (
              <>
                <div className="divider" />
                <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70", marginBottom: 6 }}>THIEF SKILLS</div>
                {Object.entries(c.skills).map(([k, v]) => (
                  <div className="stat-line" key={k}>
                    <span>{k}</span>
                    <span>{v}%</span>
                  </div>
                ))}
              </>
            )}
            <div className="divider" />
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70", marginBottom: 6 }}>ACTIVE EFFECTS</div>
            {c.effects.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {c.effects.map((e, i) => {
                  const g = effectGlyph(e.id);
                  return (
                    <span
                      key={i}
                      style={{
                        fontSize: 11,
                        padding: "2px 7px",
                        borderRadius: 10,
                        border: `1px solid ${g.color}66`,
                        color: g.color,
                      }}
                      title={`${g.name} — ${Number.isFinite(e.remaining) ? `${e.remaining.toFixed(0)}s` : "permanent"}`}
                    >
                      {g.glyph} {g.name}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "#8a7a60" }}>None.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- spellbook */

export function SpellbookPanel({
  session,
  snap,
  onClose,
}: {
  session: GameSession;
  snap: SessionSnapshot;
  onClose: () => void;
}) {
  const casters = snap.party.filter((p) => !!CLASSES[p.cls].caster);
  const [who, setWho] = useState<Creature>(casters[0] ?? snap.party[0]);
  const [level, setLevel] = useState(1);
  const c = who;
  const isCaster = !!CLASSES[c.cls].caster;
  const known = c.known.map((id) => SPELLS_BY_ID[id]).filter(Boolean);
  const slots = c.slots.max[level - 1] ?? 0;
  const mem = c.memorised[level - 1] ?? [];
  const spellsAtLevel = known.filter((s) => s.level === level);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span>Spellbook</span>
          <div style={{ display: "flex", gap: 8 }}>
            {casters.map((p) => (
              <button key={p.id} className={`btn small${p.id === c.id ? " primary" : ""}`} onClick={() => setWho(p)}>
                {p.name.split(" ")[0]}
              </button>
            ))}
            <button className="btn small" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        {!isCaster ? (
          <div style={{ padding: 24, color: "#a89878" }}>
            {c.name} is a {CLASSES[c.cls].name} and casts no spells. Paladins and rangers only gain spells at higher levels.
          </div>
        ) : (
          <>
            <div className="spell-levels">
              {c.slots.max.map((n, i) => (
                <button
                  key={i}
                  className={`spell-level-chip${level === i + 1 ? " active" : ""}`}
                  onClick={() => setLevel(i + 1)}
                  disabled={n === 0 && !known.some((s) => s.level === i + 1)}
                  style={{ opacity: n === 0 && !known.some((s) => s.level === i + 1) ? 0.35 : 1 }}
                >
                  Level {i + 1} · {(c.memorised[i] ?? []).length}/{n}
                </button>
              ))}
              <div style={{ marginLeft: "auto", fontSize: 11, color: "#9a8a70", alignSelf: "center" }}>
                {slots} slot{slots === 1 ? "" : "s"} at this level · click to memorise, right-click to forget
              </div>
            </div>
            <div className="divider" style={{ margin: "0 14px" }} />
            <div className="scroll" style={{ padding: 14, flex: 1 }}>
              {spellsAtLevel.length === 0 && (
                <div style={{ color: "#8a7a60", fontStyle: "italic" }}>
                  No level {level} spells known. Higher-level slots open up as you gain experience.
                </div>
              )}
              <div className="spell-grid">
                {spellsAtLevel.map((s) => {
                  const memorised = mem.filter((m) => m === s.id).length;
                  return (
                    <div
                      key={s.id}
                      className={`spell-card${memorised ? " memorised" : ""}`}
                      onClick={() => session.memorise(c.id, s.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        session.unmemorise(c.id, s.id);
                      }}
                    >
                      <div className="spell-name" style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>
                          <span style={{ color: spellGlyphColor(s), marginRight: 6 }}>✦</span>
                          {s.name}
                        </span>
                        {memorised > 0 && <span style={{ color: "#b49bff" }}>×{memorised}</span>}
                      </div>
                      <div className="spell-desc">{s.description}</div>
                      <div style={{ fontSize: 10, color: "#8a7a60", marginTop: 4 }}>
                        {s.school} · range {s.range} · {s.duration ? `${s.duration}s` : "instant"}
                        {s.damage ? ` · ${s.damage}` : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: 16, fontSize: 12, color: "#8a7a60", fontStyle: "italic" }}>
                Casting consumes a memorised copy. Camp (or ask a priest to bless you) to restore spent slots.
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ journal */

export function JournalPanel({ snap, onClose }: { snap: SessionSnapshot; onClose: () => void }) {
  const journal = snap.flagsVersion; // re-render when journal changes
  const state = useJournal(snap);
  const [questId, setQuestId] = useState<string | null>(state[0]?.quest.id ?? null);
  const selected = state.find((q) => q.quest.id === questId) ?? state[0];
  void journal;
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span>Journal — {state.length ? `${state.filter((q) => !q.done).length} active` : "no entries"}</span>
          <button className="btn small" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="journal-layout">
          <div className="scroll">
            {state.length === 0 && <div style={{ color: "#8a7a60", fontStyle: "italic" }}>Your journal is empty. Talk to the townsfolk.</div>}
            {state.map(({ quest, done }) => (
              <div
                key={quest.id}
                className={`quest-card${quest.id === selected?.quest.id ? " selected" : ""}${done ? " done" : ""}`}
                onClick={() => setQuestId(quest.id)}
              >
                <div className="qtitle">{quest.title}</div>
                <div className="qgiver">
                  {quest.giver} · {done ? "completed" : `stage ${snap.journal.stages[quest.id] ?? 1} of ${quest.stages.length}`}
                </div>
              </div>
            ))}
          </div>
          <div className="scroll" style={{ paddingLeft: 16 }}>
            {selected ? (
              <>
                <h2 style={{ fontFamily: "var(--display)", color: "var(--gold-bright)", letterSpacing: "0.06em", marginTop: 0 }}>{selected.quest.title}</h2>
                <div style={{ fontSize: 12, color: "#9a8a70", marginBottom: 12 }}>
                  Given by {selected.quest.giver} · {selected.quest.kind === "main" ? "Main quest" : "Side quest"}
                  {selected.done ? " · COMPLETE" : ""}
                </div>
                <div className="quest-text">
                  {selected.quest.stages.map((stage) => {
                    const cur = snap.journal.stages[selected.quest.id] ?? 0;
                    const reached = stage.stage <= cur;
                    return (
                      <div key={stage.stage} className="stage" style={{ opacity: reached ? 1 : 0.4 }}>
                        <span style={{ color: reached ? "#8fbf5a" : "#6a5a40", marginRight: 6 }}>{reached ? "✓" : "·"}</span>
                        {stage.text}
                      </div>
                    );
                  })}
                </div>
                <div style={{ marginTop: 16, fontSize: 12, color: "#8a7a60" }}>
                  Reward: {selected.quest.reward} experience
                </div>
              </>
            ) : (
              <div style={{ color: "#8a7a60", fontStyle: "italic" }}>Nothing selected.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function useJournal(snap: SessionSnapshot) {
  return activeQuests(snap.journal);
}

/* --------------------------------------------------------------------- shop */

export function ShopPanel({
  session,
  snap,
  onClose,
}: {
  session: GameSession;
  snap: SessionSnapshot;
  onClose: () => void;
}) {
  const shop = snap.shop;
  const [tab, setTab] = useState<"buy" | "sell">("buy");
  const who = snap.selectedCreature ?? snap.party[0];
  if (!shop) return null;
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span>Old Cass's Provisions</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="gold-pill">◎ {snap.gold}</span>
            <button className={`btn small${tab === "buy" ? " primary" : ""}`} onClick={() => setTab("buy")}>
              Buy
            </button>
            <button className={`btn small${tab === "sell" ? " primary" : ""}`} onClick={() => setTab("sell")}>
              Sell
            </button>
            <button className="btn small" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <div className="shop-layout">
          <div className="scroll">
            {tab === "buy" ? (
              shop.stock.map((entry) => {
                const def = itemDef(entry.defId);
                if (!def) return null;
                return (
                  <div key={entry.defId} className="item-row" onClick={() => session.buyItem(entry.defId)}>
                    <span className="item-glyph" style={{ fontSize: 14, width: 20 }}>
                      {itemGlyph(def)}
                    </span>
                    <span>{def.name}</span>
                    <span style={{ fontSize: 11, color: "#8a7a60", marginLeft: 8 }}>
                      {def.weapon ? `${def.weapon.dmgSM} dmg` : def.armor ? `AC ${def.armor.base}` : def.kind}
                    </span>
                    <span className="qty" style={{ color: snap.gold >= entry.price ? "var(--gold-bright)" : "#b05050" }}>{entry.price} gp</span>
                  </div>
                );
              })
            ) : (
              who.inventory
                .filter((i) => itemDef(i.defId)?.kind !== "misc")
                .map((inv) => {
                  const def = itemDef(inv.defId);
                  if (!def) return null;
                  return (
                    <div key={inv.uid} className="item-row" onClick={() => session.sellItem(inv.uid)}>
                      <span className="item-glyph" style={{ fontSize: 14, width: 20 }}>
                        {itemGlyph(def)}
                      </span>
                      <span>{def.name}</span>
                      {inv.qty > 1 && <span className="qty">×{inv.qty}</span>}
                      <span style={{ marginLeft: "auto", color: "var(--gold-bright)" }}>{Math.max(1, Math.round(def.value * 0.5))} gp</span>
                    </div>
                  );
                })
            )}
          </div>
          <div className="detail-panel" style={{ borderLeft: "1px solid var(--border-soft)" }}>
            <div style={{ fontStyle: "italic", color: "#c8b89a", lineHeight: 1.6 }}>
              "Provisions! Rope, torches, good steel, bad advice — all at honest prices. Well. Prices, anyway."
            </div>
            <div className="divider" />
            <div style={{ fontSize: 12, color: "#9a8a70", lineHeight: 1.7 }}>
              Click an item to buy or sell. Hover for details. Old Cass pays half of what an item is worth, and no, he will not
              haggle.
            </div>
            <div className="divider" />
            <div style={{ fontSize: 11, color: "#8a7a60" }}>STOCK UPDATED AT DAWN</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>
              {SHOP_STOCK.slice(0, 18).map((id) => (
                <span key={id} style={{ fontSize: 10, color: "#6a5a40", border: "1px solid rgba(230,215,182,0.1)", borderRadius: 3, padding: "1px 4px" }}>
                  {ITEMS[id]?.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ options */

export function OptionsPanel({
  session,
  snap,
  onClose,
  onQuit,
}: {
  session: GameSession;
  snap: SessionSnapshot;
  onClose: () => void;
  onQuit: () => void;
}) {
  const [music, setMusic] = useState(audio.musicVolume);
  const [sfx, setSfx] = useState(audio.sfxVolume);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()} style={{ height: "auto", maxHeight: "88vh" }}>
        <div className="panel-header">
          <span>Options</span>
          <button className="btn small" onClick={onClose}>
            Close
          </button>
        </div>
        <div style={{ padding: 18 }}>
          <div className="options-row">
            <span>Music volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={music}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMusic(v);
                audio.setMusicVolume(v);
              }}
            />
          </div>
          <div className="options-row">
            <span>Sound effects</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfx}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSfx(v);
                audio.setSfxVolume(v);
                audio.play("select");
              }}
            />
          </div>
          <div className="options-row">
            <span>Time speed</span>
            <div style={{ display: "flex", gap: 6 }}>
              {[1, 1.5, 2].map((s) => (
                <button key={s} className={`btn small${snap.timeScale === s ? " primary" : ""}`} onClick={() => session.setTimeScale(s)}>
                  {s}×
                </button>
              ))}
            </div>
          </div>
          <div className="options-row">
            <span>Zoom</span>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn small" onClick={() => session.renderer?.setZoom(0.75)}>
                Far
              </button>
              <button className="btn small" onClick={() => session.renderer?.setZoom(1)}>
                Normal
              </button>
              <button className="btn small" onClick={() => session.renderer?.setZoom(1.45)}>
                Close
              </button>
            </div>
          </div>
          <div className="divider" />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn primary"
              onClick={() => {
                session.save(false);
                onClose();
              }}
            >
              Save game
            </button>
            <button
              className="btn"
              onClick={() => {
                if (session.loadLatest()) onClose();
              }}
            >
              Load last save
            </button>
            <button className="btn danger" onClick={() => session.deleteSaves()}>
              Delete saves
            </button>
            <button className="btn" onClick={onQuit} style={{ marginLeft: "auto" }}>
              Quit to menu
            </button>
          </div>
          <div className="divider" />
          <div style={{ fontSize: 12, color: "#8a7a60", lineHeight: 1.8 }}>
            <b style={{ color: "#b9a985" }}>Controls</b>
            <br />
            Left-click: move / attack / talk · Right-click portrait: inventory · Drag: select party
            <br />
            Wheel: zoom · Space: pause · Tab: fast-forward · R: rest · I/C/B/J/M: panels
            <br />
            Campaign time: {Math.floor(session.world.campaignTime / 60)}m {(Math.floor(session.world.campaignTime) % 60).toString().padStart(2, "0")}s
            {" · "}Rendered at {Math.round(snap.fps)} fps
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ level up */

export function LevelUpPanel({ session, snap }: { session: GameSession; snap: SessionSnapshot }) {
  const c = snap.levelUpFor;
  if (!c) return null;
  const cls = CLASSES[c.cls];
  return (
    <div className="overlay" style={{ background: "rgba(6,6,8,0.6)" }}>
      <div className="levelup-modal panel">
        <div className="levelup-title">Level {c.level} {cls.name}</div>
        <div style={{ textAlign: "center", color: "#b9a985", fontStyle: "italic", marginTop: -6 }}>{c.name} has grown stronger.</div>
        <div className="gain-list">
          <div className="gain-item">Hit points → {c.hpMax}</div>
          <div className="gain-item">THAC0 → {c.thac0}</div>
          {cls.caster && <div className="gain-item">Spell slots: {c.slots.max.join(" / ")}</div>}
          {cls.group === "warrior" && c.level % 3 === 0 && <div className="gain-item">Weapon proficiency slot</div>}
          {[1, 3, 5, 7, 9].includes(c.level) && <div className="gain-item">Saving throws improved</div>}
          {cls.group === "rogue" && <div className="gain-item">Thief skills improved</div>}
        </div>
        <div style={{ fontSize: 12, color: "#8a7a60", textAlign: "center" }}>
          New spells can be memorised in the Spellbook. Rest to recover.
        </div>
        <button
          className="btn primary"
          onClick={() => {
            session.levelUpFor = null;
            session.openScreen("game");
            session.paused = true;
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- game over */

export function GameOverPanel({ session, snap }: { session: GameSession; snap: SessionSnapshot }) {
  const allDead = snap.party.every((p) => p.dead);
  if (!allDead) return null;
  return (
    <div className="gameover">
      <h1>THE PARTY HAS FALLEN</h1>
      <p style={{ color: "#c8a08a", fontStyle: "italic", fontSize: 16, marginBottom: 26 }}>
        The salt keeps what it takes.
      </p>
      <div style={{ display: "flex", gap: 10 }}>
        <button
          className="btn primary"
          onClick={() => {
            if (session.loadLatest()) session.paused = true;
          }}
        >
          Load last save
        </button>
        <button
          className="btn"
          onClick={() => {
            session.screen = "menu";
            session.detachRenderer();
            session.invalidate();
          }}
        >
          Return to menu
        </button>
      </div>
    </div>
  );
}

export function useItemName(defId: string): string {
  return useMemo(() => itemDef(defId)?.name ?? defId, [defId]);
}
