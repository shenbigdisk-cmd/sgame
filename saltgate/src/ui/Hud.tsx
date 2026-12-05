import { useEffect, useMemo, useRef, useState } from "react";
import type { GameSession, SessionSnapshot } from "../game/session";
import type { Creature, EffectId } from "../game/types";
import { ITEMS, itemDef } from "../game/data/items";
import { SPELLS_BY_ID } from "../game/data/spells";
import { CLASSES } from "../game/data/classes";
import { attacksPerRound, computeAc, weaponItem, xpToNext } from "../game/character";
import { canCast } from "../game/spellcasting";
import { drawPortrait } from "../engine/art/sprites";
import { browserCanvas } from "../engine/art/textures";

const portraitCache = new Map<string, string>();
function portraitUrl(model: string): string {
  const hit = portraitCache.get(model);
  if (hit) return hit;
  const canvas = browserCanvas(128, 128);
  drawPortrait(canvas.getContext("2d"), model, 128);
  const url = (canvas as unknown as HTMLCanvasElement).toDataURL("image/png");
  portraitCache.set(model, url);
  return url;
}

export function effectGlyph(id: EffectId): { glyph: string; color: string; name: string } {
  const map: Record<string, { glyph: string; color: string; name: string }> = {
    bless: { glyph: "✦", color: "#e8c85a", name: "Blessed" },
    prayer: { glyph: "✧", color: "#e8c85a", name: "Prayer" },
    haste: { glyph: "»", color: "#8fd7ff", name: "Hasted" },
    slow: { glyph: "«", color: "#a080ff", name: "Slowed" },
    sleep: { glyph: "z", color: "#8fa8ff", name: "Asleep" },
    hold: { glyph: "⛓", color: "#c8a44e", name: "Held" },
    stun: { glyph: "✸", color: "#ffd24a", name: "Stunned" },
    shield: { glyph: "◈", color: "#8fd7ff", name: "Shielded" },
    mirrorImage: { glyph: "❖", color: "#a8b8ff", name: "Mirror Image" },
    stoneskin: { glyph: "▣", color: "#b0a890", name: "Stoneskin" },
    blur: { glyph: "◌", color: "#9ab6ff", name: "Blurred" },
    poison: { glyph: "☠", color: "#8fbf5a", name: "Poisoned" },
    silence: { glyph: "✖", color: "#a0a0a8", name: "Silenced" },
    blind: { glyph: "◍", color: "#707080", name: "Blinded" },
    entangle: { glyph: "❦", color: "#7fae4a", name: "Entangled" },
    protectionFromEvil: { glyph: "✤", color: "#e8c85a", name: "Protection from Evil" },
    strength: { glyph: "▲", color: "#ff9a5a", name: "Giant Strength" },
    regeneration: { glyph: "✚", color: "#8fe3a0", name: "Regenerating" },
    fireResist: { glyph: "△", color: "#ff9a3c", name: "Fire Resistant" },
    barkskin: { glyph: "❧", color: "#a08050", name: "Barkskin" },
    armorOfFaith: { glyph: "✝", color: "#e8d7a0", name: "Armour of Faith" },
    invisibility: { glyph: "◐", color: "#a0d0ff", name: "Invisible" },
    magicResist: { glyph: "✶", color: "#b49bff", name: "Resistant" },
    fatigue: { glyph: "▼", color: "#a08060", name: "Fatigued" },
    heroism: { glyph: "★", color: "#e8c85a", name: "Heroic" },
  };
  return map[id] ?? { glyph: "•", color: "#c8b082", name: id };
}

const QUICK_ACTIONS = [
  { key: "1", id: "attack", glyph: "⚔", label: "Attack" },
  { key: "2", id: "talk", glyph: "☺", label: "Talk" },
  { key: "3", id: "cast", glyph: "✦", label: "Cast" },
  { key: "4", id: "items", glyph: "◍", label: "Items" },
  { key: "5", id: "search", glyph: "⌕", label: "Search" },
  { key: "6", id: "rest", glyph: "☾", label: "Rest" },
  { key: "7", id: "journal", glyph: "❧", label: "Journal" },
  { key: "8", id: "map", glyph: "⌖", label: "Map" },
];

export function Hud({ session, snap }: { session: GameSession; snap: SessionSnapshot }) {
  const logRef = useRef<HTMLDivElement>(null);
  const [selectedTab, setSelectedTab] = useState<"spells" | "items">("spells");
  const selected = snap.selectedCreature ?? snap.party.find((p) => snap.selection.includes(p.id)) ?? snap.party[0];

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [snap.log.length]);

  const logs = snap.log.slice(-40);

  return (
    <div className="hud">
      <div className="map-title">
        {snap.mapName}
        <div className="map-sub">{snap.combatActive ? "BATTLE" : session.world.mapDef.outdoor ? "THE SALT COAST" : "INTERIOR"}</div>
      </div>

      <div className="top-bar panel" style={{ padding: "5px 8px", gap: 6 }}>
        <button className="btn small" onClick={() => session.togglePause()} title="Pause / resume (Space)">
          {snap.paused ? "▶ Resume" : "❚❚ Pause"}
        </button>
        <button
          className="btn small"
          title="Advance time faster"
          onClick={() => session.setTimeScale(snap.timeScale === 1 ? 2 : 1)}
        >
          {snap.timeScale}×
        </button>
        <div style={{ width: 1, height: 20, background: "rgba(230,215,182,0.18)" }} />
        {(["inventory", "sheet", "spellbook", "journal", "map"] as const).map((s) => (
          <button key={s} className="btn small" onClick={() => session.openScreen(s)}>
            {s === "sheet" ? "Char" : s === "spellbook" ? "Spells" : s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
        <div style={{ width: 1, height: 20, background: "rgba(230,215,182,0.18)" }} />
        <button className="btn small" onClick={() => session.rest()} title="Rest and memorise (R)">
          Camp
        </button>
        <button className="btn small" onClick={() => session.openScreen("options")} title="Options (Esc)">
          ⚙
        </button>
      </div>

      <div className="combat-indicator" style={{ opacity: snap.combatActive ? 1 : 0 }}>
        ⚔ Battle
      </div>

      <div className="log-panel panel" ref={logRef}>
        {logs.map((l) => (
          <div key={l.id} className={`log-entry ${l.kind}`}>
            {l.text}
          </div>
        ))}
      </div>

      <div className="toasts">
        {snap.toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>

      <div className="bottom-bar">
        <div style={{ display: "flex", gap: 6, alignItems: "stretch", overflowX: "auto" }}>
          {snap.party.map((c, i) => (
            <PortraitCard
              key={c.id}
              c={c}
              index={i}
              selected={snap.selection.includes(c.id)}
              onClick={(e) => session.selectPortrait(c.id, e.shiftKey)}
              onDouble={() => {
                session.selectPortrait(c.id);
                session.openScreen("inventory");
              }}
            />
          ))}
        </div>

        <div className="action-bar">
          <div className="action-row" style={{ justifyContent: "space-between" }}>
            <div className="selected-info">
              {selected ? (
                <>
                  <strong>{selected.name}</strong>
                  <span>
                    L{selected.level} {CLASSES[selected.cls].name}
                  </span>
                  <span>HP {selected.hp}/{selected.hpMax}</span>
                  <span>AC {computeAc(selected).total}</span>
                  <span>THAC0 {selected.thac0}</span>
                  <span>{attacksPerRound(selected).toFixed(1)} apr</span>
                </>
              ) : (
                <span>No selection</span>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className="gold-pill">◎ {snap.gold}</span>
              <span className="hint-row">
                <span>
                  <span className="kbd">Space</span> pause
                </span>
                <span>
                  <span className="kbd">Q</span> zoom
                </span>
                <span>
                  <span className="kbd">Tab</span> speed
                </span>
              </span>
            </div>
          </div>

          <div className="action-row">
            {QUICK_ACTIONS.map((a) => (
              <button
                key={a.id}
                className="slot-btn"
                title={a.label}
                onClick={() => {
                  if (a.id === "rest") session.rest();
                  else if (a.id === "journal") session.openScreen("journal");
                  else if (a.id === "map") session.openScreen("map");
                  else if (a.id === "items") {
                    setSelectedTab("items");
                    session.openScreen("inventory");
                  } else if (a.id === "cast") {
                    setSelectedTab("spells");
                    session.openScreen("spellbook");
                  } else if (a.id === "search") {
                    session.toast("Searching the area…", "info");
                  } else if (a.id === "talk") {
                    const npc = session.world.creatures
                      .filter((c) => c.team === "neutral" && c.dialogue && !c.dead)
                      .map((c) => ({ c, d: Math.hypot(c.x - (selected?.x ?? 0), c.y - (selected?.y ?? 0)) }))
                      .sort((x, y) => x.d - y.d)[0];
                    if (npc) session.world.orderTalk(npc.c.id);
                    else session.toast("Nobody here wants to talk.", "info");
                  } else if (a.id === "attack") {
                    const enemy = session.world
                      .aliveEnemies()
                      .map((c) => ({ c, d: Math.hypot(c.x - (selected?.x ?? 0), c.y - (selected?.y ?? 0)) }))
                      .sort((x, y) => x.d - y.d)[0];
                    if (enemy) session.world.orderAttack(enemy.c.id);
                    else session.toast("No enemies in sight.", "info");
                  }
                  session.invalidate();
                }}
              >
                <span className="key">{a.key}</span>
                <span className="glyph">{a.glyph}</span>
                <span>{a.label}</span>
              </button>
            ))}
          </div>

          {selected && <QuickBar session={session} c={selected} snap={snap} tab={selectedTab} setTab={setSelectedTab} />}
        </div>
      </div>
    </div>
  );
}

function PortraitCard({
  c,
  index,
  selected,
  onClick,
  onDouble,
}: {
  c: Creature;
  index: number;
  selected: boolean;
  onClick: (e: React.MouseEvent) => void;
  onDouble: () => void;
}) {
  const pct = Math.max(0, Math.min(1, c.hp / c.hpMax));
  const cls = pct > 0.6 ? "healthy" : pct > 0.3 ? "wounded" : "";
  return (
    <div
      className={`portrait-card${selected ? " selected" : ""}${c.dead ? " dead" : ""}`}
      onClick={onClick}
      onDoubleClick={onDouble}
      title={`${c.name} — level ${c.level} ${CLASSES[c.cls].name}`}
    >
      <img src={portraitUrl(c.portrait)} alt={c.name} draggable={false} />
      <div className="portrait-name">{c.name}</div>
      <div className="portrait-level">{index + 1}</div>
      <div className="hp-bar">
        <div className={`hp-fill ${cls}`} style={{ width: `${pct * 100}%` }} />
      </div>
      <div className="status-dots">
        {c.effects.slice(0, 5).map((e, i) => {
          const g = effectGlyph(e.id);
          return <span key={i} className="status-dot" style={{ background: g.color, color: g.color }} title={g.name} />;
        })}
      </div>
    </div>
  );
}

function QuickBar({
  session,
  c,
  snap,
  tab,
  setTab,
}: {
  session: GameSession;
  c: Creature;
  snap: SessionSnapshot;
  tab: "spells" | "items";
  setTab: (t: "spells" | "items") => void;
}) {
  const isCaster = !!CLASSES[c.cls].caster;
  const spells = useMemo(() => {
    const out: Array<{ id: string; label: string; level: number; castable: boolean }> = [];
    c.memorised.forEach((level, i) => {
      for (const id of level) {
        const spell = SPELLS_BY_ID[id];
        if (!spell) continue;
        if (out.some((o) => o.id === id)) continue;
        out.push({ id, label: spell.name, level: i + 1, castable: canCast(c, id).ok });
      }
    });
    return out;
  }, [c, snap.paused, snap.selection, c.memorised]);

  const potions = c.inventory.filter((i) => itemDef(i.defId)?.useSpell);
  const weapon = weaponItem(c);

  return (
    <div className="action-row" style={{ gap: 6 }}>
      <div style={{ display: "flex", gap: 4 }}>
        <button className={`btn small${tab === "spells" ? " primary" : ""}`} onClick={() => setTab("spells")}>
          Spells
        </button>
        <button className={`btn small${tab === "items" ? " primary" : ""}`} onClick={() => setTab("items")}>
          Items
        </button>
      </div>
      <div style={{ display: "flex", gap: 4, overflowX: "auto", paddingBottom: 2, maxWidth: "58vw" }}>
        {tab === "spells" &&
          (isCaster ? (
            spells.length ? (
              spells.map((s) => (
                <button
                  key={s.id}
                  className={`slot-btn${s.castable ? "" : " cooling"}`}
                  style={{ width: 62, fontSize: 9 }}
                  title={`${s.label} (level ${s.level})${s.castable ? "" : " — no slot or not memorised"}`}
                  onClick={() => {
                    if (!s.castable) {
                      session.toast("No slot available.", "bad");
                      return;
                    }
                    session.beginTargetedSpell(c.id, s.id);
                  }}
                >
                  <span className="glyph">✦</span>
                  <span style={{ maxWidth: 58, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.label.split(",")[0]}
                  </span>
                </button>
              ))
            ) : (
              <span style={{ fontSize: 12, color: "#9a8a70" }}>
                No spells memorised — open <b>Spells</b> to prepare, or Camp to rest.
              </span>
            )
          ) : (
            <span style={{ fontSize: 12, color: "#9a8a70" }}>{CLASSES[c.cls].name}s have no spells.</span>
          ))}
        {tab === "items" &&
          potions.map((p) => (
            <button
              key={p.uid}
              className="slot-btn"
              style={{ width: 62, fontSize: 9 }}
              title={itemDef(p.defId)?.name}
              onClick={() => {
                const def = itemDef(p.defId);
                if (!def) return;
                const needsTarget = def.useSpell === "cureLightWounds" || def.useSpell === "cureSeriousWounds";
                if (needsTarget) {
                  session.beginTargetedItem(c.id, p.uid);
                } else {
                  session.useItem(c.id, p.uid, c.id);
                }
              }}
            >
              <span className="glyph">◍</span>
              <span>{itemDef(p.defId)?.name.replace(/^Potion of /, "")}</span>
            </button>
          ))}
        {tab === "items" && !potions.length && (
          <span style={{ fontSize: 12, color: "#9a8a70" }}>No consumables.</span>
        )}
      </div>
      {weapon && (
        <span style={{ fontSize: 11, color: "#9a8a70", whiteSpace: "nowrap", marginLeft: "auto" }}>
          ⚔ {weapon.def.name}
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- tooltip panel */

export function HoverTooltip({ tip }: { tip: SessionSnapshot["hoverTooltip"] }) {
  if (!tip) return null;
  return (
    <div className="tooltip panel" style={{ left: tip.x + 16, top: tip.y + 12 }}>
      <h4>{tip.title}</h4>
      {tip.lines.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- world map */

export function WorldMap({ session, onClose }: { session: GameSession; onClose: () => void }) {
  const nodes = [
    { id: "inn", label: "The Drowned Lamp", x: 44, y: 62, icon: "⌂" },
    { id: "inn_upstairs", label: "Upstairs Rooms", x: 30, y: 56, icon: "▭", small: true },
    { id: "saltgate_square", label: "Market Square", x: 52, y: 48, icon: "⛨" },
    { id: "temple", label: "Temple of the Salt Mother", x: 68, y: 38, icon: "✝" },
    { id: "undercroft", label: "The Undercroft", x: 74, y: 30, icon: "⌄", small: true },
    { id: "harbor", label: "The Weeping Harbour", x: 30, y: 74, icon: "⚓" },
    { id: "marsh_road", label: "The Marsh Road", x: 70, y: 58, icon: "❧" },
    { id: "gate_approach", label: "The Hollow Gate", x: 84, y: 46, icon: "◈" },
    { id: "hollow_approach", label: "Beyond the Gate", x: 92, y: 30, icon: "☠" },
  ];
  const visited = session.world.visited;
  const current = session.world.mapId;
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <span>The Salt Coast</span>
          <button className="btn small" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="worldmap">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <radialGradient id="sea" cx="30%" cy="70%" r="80%">
                <stop offset="0%" stopColor="#1c3038" />
                <stop offset="100%" stopColor="#0a1218" />
              </radialGradient>
              <filter id="glow">
                <feGaussianBlur stdDeviation="0.6" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <rect width="100" height="100" fill="url(#sea)" />
            {/* coastline */}
            <path
              d="M0 34 C12 30 20 36 28 40 C36 44 40 40 48 38 C56 36 62 40 70 44 C78 48 84 42 92 38 L100 34 L100 100 L0 100 Z"
              fill="#243024"
              stroke="#3d4a30"
              strokeWidth="0.4"
            />
            <path d="M0 34 C12 30 20 36 28 40 C36 44 40 40 48 38 C56 36 62 40 70 44 C78 48 84 42 92 38 L100 34" fill="none" stroke="#6a7a50" strokeWidth="0.6" opacity="0.7" />
            {/* marching road */}
            <path d="M52 48 C60 52 64 54 70 58 C76 54 80 50 84 46" fill="none" stroke="#8a7a50" strokeWidth="0.7" strokeDasharray="1.4 1.2" opacity="0.8" />
            <path d="M84 46 C88 40 90 36 92 30" fill="none" stroke="#6a5a80" strokeWidth="0.7" strokeDasharray="1 1" opacity="0.8" />
            {nodes.map((n) => (
              <g
                key={n.id}
                className="map-node"
                opacity={visited.has(n.id) ? 1 : 0.35}
                onClick={() => {
                  const def = session.world.mapDef;
                  void def;
                  if (n.id === current) return;
                  if (!visited.has(n.id)) {
                    session.toast("You have not been there yet.", "info");
                    return;
                  }
                  session.travel(n.id, 4, 9);
                  onClose();
                }}
              >
                <circle cx={n.x} cy={n.y} r={current === n.id ? 1.9 : 1.5} fill={current === n.id ? "#e8c85a" : "#c9a227"} stroke="#2a1e08" strokeWidth="0.3" filter={current === n.id ? "url(#glow)" : undefined} />
                <text x={n.x} y={n.y + 0.7} textAnchor="middle" fontSize={n.small ? 1.4 : 1.8} fill="#1a1208" fontFamily="Cinzel, serif" fontWeight="700">
                  {n.icon}
                </text>
                <text x={n.x} y={n.y + 4.2} textAnchor="middle" fontSize="2.1" fill="#e6d7b6" fontFamily="Alegreya, serif" style={{ filter: "drop-shadow(0 0.3px 0.6px black)" }}>
                  {n.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
        <div style={{ padding: "0 14px 14px", fontSize: 12, color: "#9a8a70" }}>
          Click a discovered location to travel there. The party cannot cross ground it has never seen.
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- experience */

export function XpBar({ c }: { c: Creature }) {
  const xp = xpToNext(c);
  return (
    <div style={{ height: 4, background: "rgba(0,0,0,0.6)", borderRadius: 2, overflow: "hidden" }}>
      <div style={{ width: `${xp.progress * 100}%`, height: "100%", background: "linear-gradient(90deg,#7a5f1e,#e8c85a)" }} />
    </div>
  );
}

export function shopItemLabel(defId: string): string {
  return ITEMS[defId]?.name ?? defId;
}
