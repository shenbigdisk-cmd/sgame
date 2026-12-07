# Developer tools

All of these run in Node (no browser needed) thanks to `tools/domsim.ts`, a tiny
canvas/document shim.

| command | what it does |
| --- | --- |
| `npx tsx tools/headless.ts` | dumps every character sheet to `tools/out/*.png` |
| `npx tsx tools/render.ts <stage> <hero> [frames] [--boss]` | composes one real gameplay frame to `/tmp/frame-<stage>.png` (add `--boss` to fast-forward to the boss fight) |
| `npx tsx tools/sim.ts <stage> <hero> [maxSeconds] [--verbose]` | a simple bot plays the round; prints boss timings, score and clear status (`--verbose` keeps the hero alive) |

`tools/render.ts` re-uses the live painters and the live HUD painter, so the PNGs
are a faithful preview of the game without a display.
