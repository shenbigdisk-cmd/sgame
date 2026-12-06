# Project Rules & Decisions

- TypeScript strict. PixiJS v8 API only (`await app.init()`, `app.canvas`, `Graphics` chain API `.rect().fill()`).
- `src/core` is PURE: no DOM, no Pixi, no `Math.random`, no `Date.now`. Use `src/core/rng.ts`. Enforced by `tsconfig.core.json` and ESLint.
- State is plain JSON. No classes, `Map`, or `Set` in `GameState`.
- Dense 0-based numeric IDs (`id === arrayIndex`), validated by `tools/content-lint.ts`.
- `General.location` is the single source of truth for officer placement (cities derive rosters via selectors).
- `GameState.turnPhase` + `pendingBattles` supports pausing mid-turn for tactical battles/duels.
- Per-city order cap (`1 + Math.floor(defense / 50)`) preserves scarcity (P1).
- All mutations go through Commands (`src/core/commands`). Each command = `validate` + `forecast` + `execute` + unit tests.
- Every number shown in the UI must come from a `forecast()` or selector with a `why[]` breakdown.
- Content lives in `/content` JSON validated by `zod`; never hardcode names/stats in code.
- Run `pnpm test`, `pnpm lint`, and `pnpm build` before declaring any milestone done.
