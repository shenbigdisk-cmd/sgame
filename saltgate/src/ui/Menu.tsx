import { useEffect, useState } from "react";
import type { GameSession } from "../game/session";
import { MenuCamera } from "./MenuCamera";

const TIPS = [
  "Space pauses the world. It is the most important key on the keyboard.",
  "A thief's backstab multiplies damage when striking from hiding.",
  "Magic Missile never misses — but creatures with Shield are immune.",
  "Hold Person only works on humanoids. The dead do not care.",
  "Rest restores spell slots. It will not restore your nerve.",
  "Lower AC is better. So is running away.",
  "The Hollow Gate was built to keep something out. Not in.",
  "Two-handed weapons cannot be used with a shield.",
];

export function MainMenu({
  session,
  onNew,
  onLoad,
  hasSave,
}: {
  session: GameSession;
  onNew: () => void;
  onLoad: () => void;
  hasSave: boolean;
}) {
  const [tip, setTip] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 7000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="menu">
      <MenuCamera />
      <div
        className="menu-scrim"
        style={{
          background: `radial-gradient(ellipse at 48% 34%, rgba(28,34,44,0.25), rgba(4,4,6,0.94) 72%),
            linear-gradient(120deg, rgba(8,12,18,0.9) 0%, rgba(20,16,14,0.45) 40%, rgba(4,4,6,0.9) 100%)`,
        }}
      />
      <div className="menu-content">
        <div className="logo">SALTGATE</div>
        <div className="logo-sub">Chapter I · The Drowned Town</div>
        <div className="menu-buttons">
          <button className="btn primary" onClick={onNew}>
            Begin a New Journey
          </button>
          <button className="btn" onClick={onLoad} disabled={!hasSave}>
            Continue
          </button>
          <button className="btn" onClick={() => session.openScreen("options")} disabled>
            Options
          </button>
        </div>
        <div style={{ marginTop: 34, maxWidth: 460, textAlign: "center", fontStyle: "italic", fontSize: 13.5, color: "#a99a7c", lineHeight: 1.6, minHeight: 44 }}>
          {TIPS[tip]}
        </div>
        {hasSave && (
          <button
            className="btn small"
            style={{ marginTop: 12, opacity: 0.6 }}
            onClick={() => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                return;
              }
              session.deleteSaves();
              setConfirmDelete(false);
            }}
          >
            {confirmDelete ? "Click again to erase your saves" : "Erase saved journeys"}
          </button>
        )}
      </div>
      <div className="menu-footer">Real-time with pause · AD&amp;D 2nd Edition rules · an original story of salt and old gods</div>
    </div>
  );
}
