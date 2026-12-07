# Warriors of Fate — 三國吞食天地II 赤壁之戰 (web remake)

A from-scratch, code-only remake of Capcom's 1992 CPS1 arcade beat-'em-up
*Warriors of Fate* (Tenchi o Kurau II), built with Vite + TypeScript + PixiJS.
No image or audio assets are shipped: every sprite, backdrop, portrait, prop and
sound effect is generated procedurally at boot.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # production bundle in dist/
```

## Controls

| Action | Keys | Pad | Touch |
| --- | --- | --- | --- |
| Move (8-way) | WASD / Arrows | Left stick, D-pad | Virtual stick |
| Attack (combo ×4) | J or Z | A / B | ATK |
| Jump (Zhao Yun double-jumps) | K, X or Space | A | JMP |
| Musou / special | L or C | X / Y | SPC / MUS |
| Dash | double-tap a direction | double-tap | double-tap stick |
| Grab & throw | walk into a grunt, then J (×2) | | |
| Mount / dismount | walk onto a horse, press K to hop off | | |
| Pause | Esc or P | Start | |
| Mute | M | | |
| Stage select (title) | Tab or F1 | | |

## What is in the game

* **Five Shu generals** with individual frame data, reach, speed and specials —
  Guan Yu (heavy balanced), Zhang Fei (slow, devastating), Zhao Yun (fast, double
  jump), Huang Zhong (bow zoner, keeps his bow while mounted), Wei Yan (combo
  specialist).
* **Nine rounds** following the arcade campaign: Bowang (Li Dian), Bowang Blaze
  (Xiahou Dun), Xinye Castle (Xu Chu), White River (Cao Ren), Changban Slope
  (Chunyu Dao), Changban Bridge (Yan Ming), Red Cliffs I (Zhang Liao),
  Red Cliffs II (Xu Huang), Huarong Trail (Lu Bu) — and then **Cao Cao** with an
  escape timer on the final road (let him run and you get the "spared" ending).
* **2.5D belt-scroll combat**: three-axis hitboxes, hitstop on every connect,
  knockdown + bounce, launched bodies that bowl over other enemies, juggling,
  attack tokens so only a couple of grunts commit at a time, wave-lock
  arenas with the flashing "GO →" arrow.
* **Enemy archetypes**: soldier, spearman, archer (arrows), brute (hammer),
  female assassin (fast twin blades), plus boss-exclusive quirks: flying kicks,
  wheel charges, bombs, flame breath, meteor hammers, thrown knives.
* **Destructible props** (crates, barrels, tents, trees, lanterns, haystacks,
  rocks) hiding meat, roast chicken, musou jars, the **Qinggang sword** and axes.
* **Mountable horse "Dora"**: swaps the whole moveset for lance attacks and a
  charge; two knockdowns throw you off.
* **Arcade scoring**: combo counter with GOOD/GREAT/SUPERB ranks, score plates,
  lives, boss life bar with Chinese name, per-enemy point values.
* Modern extras kept: crisp integer scaling, gamepad + touch controls, zero-asset
  Web-Audio chiptune soundtrack, procedural pixel-art everything.

## Developer tooling

```
npx tsx tools/headless.ts        # dump every character sheet to tools/out/*.png
npx tsx tools/render.ts 0 guanyu # compose one real gameplay frame to /tmp/frame-0.png
npx tsx tools/sim.ts 0 guanyu    # headless bot play-through of one round
```
The renderer re-uses the same painter code and the same HUD painter as the live
game, so the offline PNGs are a faithful preview without a browser.

## Layout

```
src/art/      Painter (RGBA pixel buffer), pixel font, characters, fighter
              sheets, 9 scenery themes, portraits, stage props, atlas packing
src/core/     fixed-step game loop, input, Web-Audio synth, fighter body, types
src/entities/ player, enemy AI, per-boss scripts, movesets / frame data
src/world/    camera (arena lock + shake), stage scripts, world simulation, VFX
src/ui/       arcade HUD painter, title / select / stage card / overlays, loader
tools/        headless dump, offline frame renderer, campaign simulator
```
