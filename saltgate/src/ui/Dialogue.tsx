import { useEffect } from "react";
import type { GameSession, SessionSnapshot } from "../game/session";
import { drawPortrait } from "../engine/art/sprites";
import { browserCanvas } from "../engine/art/textures";

const cache = new Map<string, string>();
function portraitUrl(model: string): string {
  const hit = cache.get(model);
  if (hit) return hit;
  const canvas = browserCanvas(192, 192);
  drawPortrait(canvas.getContext("2d"), model, 192);
  const url = (canvas as unknown as HTMLCanvasElement).toDataURL("image/png");
  cache.set(model, url);
  return url;
}

function speakerModel(name: string, fallback: string): string {
  const n = name.toLowerCase();
  if (n.includes("marla")) return "innkeeper";
  if (n.includes("hollen")) return "guard_captain";
  if (n.includes("oswin")) return "priest_good";
  if (n.includes("garrick")) return "ferryman";
  if (n.includes("wick")) return "rogue_gnome";
  if (n.includes("thessaly")) return "ranger_elf";
  if (n.includes("cass")) return "merchant";
  if (n.includes("stranger") || n.includes("hooded")) return "warlock_hooded";
  return fallback;
}

export function DialoguePanel({ session, snap }: { session: GameSession; snap: SessionSnapshot }) {
  const d = snap.dialogue;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!d) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9) {
        const choices = session.dialogueEnabledChoices().filter((c) => !c.locked);
        const pick = choices[n - 1];
        if (pick) session.pickDialogueChoice(pick.choice);
      }
      if (e.key === "Escape") session.endDialogue();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [d, session]);

  if (!d) return null;
  const npc = session.world.dialogueNpc ? session.world.creatureById(session.world.dialogueNpc) : undefined;
  const model = speakerModel(d.speakerName, npc?.portrait ?? "innkeeper");
  const choices = session.dialogueEnabledChoices().filter((c) => c.locked !== "hidden");

  return (
    <div className="dialogue-wrap">
      <div className="dialogue panel">
        <div>
          <div className="dialogue-portrait">
            <img src={portraitUrl(model)} alt={d.speakerName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, justifyContent: "center" }}>
            <span className="kbd">1</span>–<span className="kbd">{Math.min(9, choices.length)}</span>
            <span style={{ fontSize: 10, color: "#8a7a60", alignSelf: "center" }}>to answer</span>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="dialogue-name">{d.speakerName}</div>
          {d.node.narration && <div className="dialogue-narration">{d.node.narration}</div>}
          <div className="dialogue-text">“{d.node.text}”</div>
          <div>
            {choices.map((c, i) => (
              <button
                key={i}
                className={`dialogue-choice${c.locked ? " locked" : ""}${c.choice.hostile ? " hostile" : ""}`}
                onClick={() => session.pickDialogueChoice(c.choice)}
                disabled={!!c.locked}
              >
                <span className="num">{i + 1}.</span>
                {c.choice.text}
                {c.locked && <span className="check">({c.locked})</span>}
                {c.choice.check && !c.locked && (
                  <span className="check">
                    [{c.choice.check.ability.toUpperCase()} {c.choice.check.dc}]
                  </span>
                )}
              </button>
            ))}
            {d.node.end && (
              <button className="dialogue-choice" onClick={() => session.endDialogue()} style={{ color: "#c9a227" }}>
                <span className="num">↩</span>
                End the conversation.
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
