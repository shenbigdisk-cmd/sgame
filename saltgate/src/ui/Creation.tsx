import { useMemo, useState } from "react";
import type { GameSession, CreationDraft } from "../game/session";
import { CLASSES, CLASS_ORDER } from "../game/data/classes";
import { RACES, RACE_ORDER, raceAllows } from "../game/data/races";
import { ABILITY_KEYS, ABILITY_LABEL } from "../game/character";
import { abilityMods } from "../game/rules";
import type { AbilityScores, Alignment, ClassId, RaceId } from "../game/types";
import { drawPortrait } from "../engine/art/sprites";
import { browserCanvas } from "../engine/art/textures";

const ALIGNMENTS: Alignment[] = [
  "lawful good",
  "neutral good",
  "chaotic good",
  "lawful neutral",
  "true neutral",
  "chaotic neutral",
  "lawful evil",
  "neutral evil",
  "chaotic evil",
];

const ROLL_4D6 = () => {
  const dice = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => b - a);
  return dice[0] + dice[1] + dice[2];
};

function portraitUrl(model: string): string {
  const canvas = browserCanvas(128, 128);
  drawPortrait(canvas.getContext("2d"), model, 128);
  return (canvas as unknown as HTMLCanvasElement).toDataURL("image/png");
}

export function CharacterCreation({
  session,
  onStart,
  onCancel,
}: {
  session: GameSession;
  onStart: (d: CreationDraft) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("Ildrin");
  const [race, setRace] = useState<RaceId>("human");
  const [cls, setCls] = useState<ClassId>("fighter");
  const [alignment, setAlignment] = useState<Alignment>("neutral good");
  const [abilities, setAbilities] = useState<AbilityScores>(() => ({
    str: ROLL_4D6(),
    dex: ROLL_4D6(),
    con: ROLL_4D6(),
    int: ROLL_4D6(),
    wis: ROLL_4D6(),
    cha: ROLL_4D6(),
  }));
  const [portrait, setPortrait] = useState<string>("human_fighter");

  const clsDef = CLASSES[cls];
  const raceDef = RACES[race];
  const finalAbilities = useMemo(() => {
    const out = { ...abilities };
    for (const k of ABILITY_KEYS) out[k] = Math.max(1, Math.min(25, out[k] + (raceDef.adjust[k] ?? 0)));
    return out;
  }, [abilities, raceDef]);
  const mods = abilityMods(finalAbilities);

  const problems: string[] = [];
  if (!raceAllows(race, cls)) problems.push(`${raceDef.name}s cannot be ${clsDef.name}s.`);
  for (const [k, min] of Object.entries(clsDef.minAbilities)) {
    if (finalAbilities[k as keyof AbilityScores] < (min ?? 0)) problems.push(`${ABILITY_LABEL[k as keyof AbilityScores]} must be at least ${min}.`);
  }
  if (clsDef.alignments && !clsDef.alignments.includes(alignment)) problems.push(`${clsDef.name}s must be ${clsDef.alignments.join(" or ")}.`);
  if (!clsDef.races || !clsDef.races.includes(race)) {
    // races list on class restricts race; ignore if absent
  }
  if (!name.trim()) problems.push("Your character needs a name.");

  const availableClasses = CLASS_ORDER.filter((c) => raceAllows(race, c));
  const portraits = useMemo(() => {
    const list: string[] = [];
    for (const r of RACE_ORDER) for (const c of CLASS_ORDER) if (raceAllows(r, c)) list.push(`${r}_${c}`);
    return list;
  }, []);

  const reroll = () => {
    const roll = () => {
      const best = [ROLL_4D6(), ROLL_4D6(), ROLL_4D6()].sort((a, b) => b - a);
      return best[0] + best[1] + (Math.random() < 0.3 ? 3 : 0);
    };
    setAbilities({ str: roll(), dex: roll(), con: roll(), int: roll(), wis: roll(), cha: roll() });
  };

  return (
    <div className="overlay" style={{ background: "rgba(4,4,6,0.94)" }}>
      <div className="creation panel">
        <div className="creation-col" style={{ borderRight: "1px solid var(--border-soft)" }}>
          <div style={{ fontFamily: "var(--display)", letterSpacing: "0.16em", color: "var(--gold-bright)", fontSize: 13 }}>YOUR NAME</div>
          <input className="name-input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
          <div className="divider" />
          <div style={{ fontFamily: "var(--display)", letterSpacing: "0.16em", color: "var(--gold-bright)", fontSize: 13 }}>RACE</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {RACE_ORDER.map((r) => (
              <button
                key={r}
                className={`btn small${race === r ? " primary" : ""}`}
                onClick={() => {
                  setRace(r);
                  if (!raceAllows(r, cls)) {
                    const next = CLASS_ORDER.find((c) => raceAllows(r, c));
                    if (next) setCls(next);
                  }
                }}
              >
                {RACES[r].name}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, color: "#a89878", lineHeight: 1.5, fontStyle: "italic" }}>{raceDef.blurb}</div>
          <div className="divider" />
          <div style={{ fontFamily: "var(--display)", letterSpacing: "0.16em", color: "var(--gold-bright)", fontSize: 13 }}>CLASS</div>
          <div className="scroll" style={{ maxHeight: 320 }}>
            {CLASS_ORDER.map((c) => (
              <div
                key={c}
                className={`class-card${cls === c ? " selected" : ""}`}
                style={{ opacity: availableClasses.includes(c) ? 1 : 0.35, marginBottom: 4 }}
                onClick={() => {
                  if (availableClasses.includes(c)) setCls(c);
                }}
              >
                <div className="name">
                  {CLASSES[c].name}
                  <span style={{ fontSize: 10, color: "#8a7a60", marginLeft: 6 }}>d{CLASSES[c].hitDie} HP</span>
                </div>
                <div className="blurb">{CLASSES[c].blurb}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="creation-col" style={{ borderRight: "1px solid var(--border-soft)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <div style={{ fontFamily: "var(--display)", letterSpacing: "0.16em", color: "var(--gold-bright)", fontSize: 13 }}>ABILITY SCORES</div>
            <button className="btn small" onClick={reroll}>
              Roll again
            </button>
          </div>
          <div style={{ fontSize: 11, color: "#8a7a60" }}>4d6 drop lowest, assigned on the spot. Racial adjustments included.</div>
          <div className="ability-grid" style={{ marginTop: 6 }}>
            {ABILITY_KEYS.map((k) => (
              <div className="ability-cell" key={k}>
                <div className="ability-label">{ABILITY_LABEL[k]}</div>
                <div className="ability-value">{finalAbilities[k]}</div>
                <div className="ability-mod">
                  {(() => {
                    const m = Math.floor((finalAbilities[k] - 10) / 2);
                    return m >= 0 ? `+${m}` : `${m}`;
                  })()}
                </div>
                <div style={{ display: "flex", gap: 3, justifyContent: "center", marginTop: 4 }}>
                  <button
                    className="btn small"
                    style={{ padding: "0 5px", fontSize: 11 }}
                    onClick={() => setAbilities((a) => ({ ...a, [k]: Math.max(3, a[k] - 1) }))}
                  >
                    −
                  </button>
                  <button
                    className="btn small"
                    style={{ padding: "0 5px", fontSize: 11 }}
                    onClick={() => setAbilities((a) => ({ ...a, [k]: Math.min(18, a[k] + 1) }))}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="divider" />
          <div style={{ fontFamily: "var(--display)", letterSpacing: "0.16em", color: "var(--gold-bright)", fontSize: 13 }}>ALIGNMENT</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {ALIGNMENTS.map((a) => (
              <button key={a} className={`btn small${alignment === a ? " primary" : ""}`} onClick={() => setAlignment(a)} style={{ fontSize: 9.5 }}>
                {a}
              </button>
            ))}
          </div>
          <div className="divider" />
          <div style={{ fontFamily: "var(--display)", letterSpacing: "0.16em", color: "var(--gold-bright)", fontSize: 13 }}>PORTRAIT</div>
          <div className="scroll" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 56px)", gap: 6, maxHeight: 180 }}>
            {portraits.slice(0, 40).map((p) => (
              <div key={p} className={`portrait-choice${portrait === p ? " selected" : ""}`} onClick={() => setPortrait(p)} title={p.replace("_", " ")}>
                <img src={portraitUrl(p)} alt={p} />
              </div>
            ))}
          </div>
        </div>

        <div className="creation-col">
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <div style={{ width: 104, height: 104, border: "1px solid var(--border)", borderRadius: 4, overflow: "hidden", flexShrink: 0 }}>
              <img src={portraitUrl(portrait)} alt="portrait" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <div>
              <div style={{ fontFamily: "var(--display)", fontSize: 16, color: "var(--parchment)" }}>{name || "Unnamed"}</div>
              <div style={{ fontSize: 12, color: "#b9a985" }}>
                Level 1 {raceDef.name} {clsDef.name}
              </div>
              <div style={{ fontSize: 11, color: "#8a7a60" }}>{alignment}</div>
              <div style={{ marginTop: 6, fontSize: 11, color: "#9a8a70" }}>
                HP {clsDef.hitDie + mods.hpPerLevel} · THAC0 20 · AC {10 - mods.dodge}
              </div>
            </div>
          </div>
          <div className="divider" />
          <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#9a8a70" }}>DERIVED</div>
          <div className="stat-line"><span>Melee to-hit</span><span>{mods.toHit >= 0 ? `+${mods.toHit}` : mods.toHit}</span></div>
          <div className="stat-line"><span>Damage bonus</span><span>{mods.dmg >= 0 ? `+${mods.dmg}` : mods.dmg}</span></div>
          <div className="stat-line"><span>AC adjustment</span><span>{mods.dodge === 0 ? "0" : mods.dodge > 0 ? `-${mods.dodge}` : `+${-mods.dodge}`}</span></div>
          <div className="stat-line"><span>Bonus HP / level</span><span>{mods.hpPerLevel >= 0 ? `+${mods.hpPerLevel}` : mods.hpPerLevel}</span></div>
          <div className="stat-line"><span>Weapon slots</span><span>{clsDef.weaponSlots}</span></div>
          <div className="stat-line"><span>Spell slots</span><span>{clsDef.slots ? clsDef.slots[0].filter((n) => n > 0).join(" / ") || "—" : "—"}</span></div>
          <div className="stat-line"><span>Starting gold</span><span>{clsDef.startingGold} gp</span></div>
          <div className="divider" />
          <div style={{ fontSize: 11.5, color: "#a89878", lineHeight: 1.6, fontStyle: "italic" }}>
            You will begin at the Drowned Lamp with two companions and the salt wind at your back.
          </div>
          {problems.length > 0 && (
            <div style={{ fontSize: 12, color: "#f09090", background: "rgba(120,20,20,0.2)", border: "1px solid rgba(184,50,50,0.4)", borderRadius: 4, padding: 8 }}>
              {problems.map((p, i) => (
                <div key={i}>• {p}</div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
            <button className="btn" onClick={onCancel}>
              Back
            </button>
            <button
              className="btn primary"
              style={{ flex: 1 }}
              disabled={problems.length > 0}
              onClick={() => {
                if (problems.length) return;
                void session;
                onStart({ name: name.trim(), race, cls, alignment, abilities: finalAbilities, portrait });
              }}
            >
              Enter the Salt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
