import { useEffect, useMemo, useState } from "react";
import { GameSession } from "./game/session";
import { audio } from "./engine/audio";
import { Viewport } from "./ui/Viewport";
import { Hud, HoverTooltip, WorldMap } from "./ui/Hud";
import { useSessionSnapshot } from "./ui/useSession";
import { DialoguePanel } from "./ui/Dialogue";
import { MainMenu } from "./ui/Menu";
import { CharacterCreation } from "./ui/Creation";
import {
  CharacterSheet,
  GameOverPanel,
  InventoryPanel,
  JournalPanel,
  LevelUpPanel,
  OptionsPanel,
  ShopPanel,
  SpellbookPanel,
} from "./ui/Panels";

const MUSIC_BY_MAP: Record<string, Parameters<typeof audio.playMusic>[0]> = {
  inn: "tavern",
  inn_upstairs: "tavern",
  saltgate_square: "town",
  temple: "temple",
  harbor: "harbor",
  marsh_road: "marsh",
  gate_approach: "gate",
  hollow_approach: "hollow",
};

export default function App() {
  const session = useMemo(() => new GameSession(), []);
  const snap = useSessionSnapshot(session);
  const [hover, setHover] = useState<null | { title: string; lines: string[]; x: number; y: number }>(null);
  const [started, setStarted] = useState(false);

  // wire sound effects from the session
  useEffect(() => {
    session.onSfx = (id) => audio.play(id);
    audio.init();
    audio.playMusic("menu");
    const unlock = () => {
      audio.resume();
      audio.playMusic("menu");
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [session]);

  // music follows the area; battle music takes over while enemies are live
  useEffect(() => {
    if (session.screen === "menu") {
      audio.playMusic("menu");
      return;
    }
    if (session.screen === "game") {
      const track = snap.combatActive ? "battle" : MUSIC_BY_MAP[snap.mapId] ?? "town";
      audio.playMusic(track);
    }
  }, [snap.mapId, snap.combatActive, session.screen]);

  // global shortcuts that work on the menu screens too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (session.screen !== "game" && session.screen !== "menu" && session.screen !== "creation") {
          session.closeScreen();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  const showGame = session.screen !== "menu" && session.screen !== "creation";

  return (
    <div className="game-root">
      {showGame && (
        <>
          <Viewport session={session} targeting={session.targeting} onHover={setHover} />
          <Hud session={session} snap={snap} />
          <DialoguePanel session={session} snap={snap} />
          {snap.screen === "inventory" && <InventoryPanel session={session} snap={snap} onClose={() => session.closeScreen()} />}
          {snap.screen === "sheet" && <CharacterSheet snap={snap} onClose={() => session.closeScreen()} />}
          {snap.screen === "spellbook" && <SpellbookPanel session={session} snap={snap} onClose={() => session.closeScreen()} />}
          {snap.screen === "journal" && <JournalPanel snap={snap} onClose={() => session.closeScreen()} />}
          {snap.screen === "map" && <WorldMap session={session} onClose={() => session.closeScreen()} />}
          {snap.screen === "shop" && <ShopPanel session={session} snap={snap} onClose={() => session.closeScreen()} />}
          {snap.screen === "options" && (
            <OptionsPanel
              session={session}
              snap={snap}
              onClose={() => session.closeScreen()}
              onQuit={() => {
                session.screen = "menu";
                session.detachRenderer();
                session.invalidate();
                setStarted(false);
              }}
            />
          )}
          {snap.screen === "levelup" && <LevelUpPanel session={session} snap={snap} />}
          <GameOverPanel session={session} snap={snap} />
          <HoverTooltip tip={hover} />
          {snap.chapter && (
            <div className="chapter-card">
              <h1>{snap.chapter.title}</h1>
              <div className="chapter-rule" />
              <p>{snap.chapter.subtitle}</p>
            </div>
          )}
        </>
      )}

      {session.screen === "menu" && (
        <MainMenu
          session={session}
          hasSave={session.hasSave()}
          onNew={() => {
            audio.resume();
            session.openScreen("creation");
            session.invalidate();
          }}
          onLoad={() => {
            audio.resume();
            if (session.loadLatest()) setStarted(true);
          }}
        />
      )}

      {session.screen === "creation" && (
        <CharacterCreation
          session={session}
          onCancel={() => {
            session.screen = "menu";
            session.invalidate();
          }}
          onStart={(draft) => {
            session.startNewGame(draft);
            setStarted(true);
            audio.resume();
          }}
        />
      )}
      {!started && session.screen === "menu" && null}
    </div>
  );
}
