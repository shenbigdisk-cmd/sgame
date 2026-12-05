import { createCanvas } from "@napi-rs/canvas";

// minimal DOM stub so the canvas-based art helpers work under node
(globalThis as any).document = {
  createElement(tag: string) {
    if (tag === "canvas") {
      const c = createCanvas(16, 16);
      const orig = c.getContext.bind(c);
      (c as any).getContext = (t: string) => orig(t as "2d");
      (c as any).style = {};
      return c;
    }
    return { style: {}, appendChild() {} };
  },
  getElementById: () => null,
};

import React from "react";
import { renderToString } from "react-dom/server";
import App from "../src/App";
import { GameSession } from "../src/game/session";
import { MainMenu } from "../src/ui/Menu";
import { CharacterCreation } from "../src/ui/Creation";
import { Hud } from "../src/ui/Hud";
import { InventoryPanel, CharacterSheet, SpellbookPanel, JournalPanel, ShopPanel, OptionsPanel, LevelUpPanel, GameOverPanel } from "../src/ui/Panels";
import { WorldMap } from "../src/ui/Hud";
import { DialoguePanel } from "../src/ui/Dialogue";

const html = renderToString(React.createElement(App));
console.log("App ok", html.length);

const session = new GameSession(1234);
session.startNewGame({ name: "Tester", race: "human", cls: "fighter", alignment: "neutral good", abilities: { str: 17, dex: 15, con: 16, int: 11, wis: 12, cha: 10 }, portrait: "human_fighter" });
session.screen = "game";
const snap = session.snapshot();
const parts: Array<[string, () => string]> = [
  ["menu", () => renderToString(React.createElement(MainMenu, { session, hasSave: false, onNew: () => {}, onLoad: () => {} }))],
  ["creation", () => renderToString(React.createElement(CharacterCreation, { session, onStart: () => {}, onCancel: () => {} }))],
  ["hud", () => renderToString(React.createElement(Hud, { session, snap }))],
  ["inventory", () => renderToString(React.createElement(InventoryPanel, { session, snap, onClose: () => {} }))],
  ["sheet", () => renderToString(React.createElement(CharacterSheet, { snap, onClose: () => {} }))],
  ["spellbook", () => renderToString(React.createElement(SpellbookPanel, { session, snap, onClose: () => {} }))],
  ["journal", () => renderToString(React.createElement(JournalPanel, { snap, onClose: () => {} }))],
  ["map", () => renderToString(React.createElement(WorldMap, { session, onClose: () => {} }))],
  ["shop", () => renderToString(React.createElement(ShopPanel, { session, snap, onClose: () => {} }))],
  ["options", () => renderToString(React.createElement(OptionsPanel, { session, snap, onClose: () => {}, onQuit: () => {} }))],
  ["levelup", () => renderToString(React.createElement(LevelUpPanel, { session, snap }))],
  ["gameover", () => renderToString(React.createElement(GameOverPanel, { session, snap }))],
  ["dialogue", () => { session.openDialogue("marla"); return renderToString(React.createElement(DialoguePanel, { session, snap: session.snapshot() })); }],
];
for (const [name, fn] of parts) {
  try { const h = fn(); console.log(name, "ok", h.length); } catch (e) { console.log(name, "FAIL", (e as Error).message.slice(0, 300)); }
}
