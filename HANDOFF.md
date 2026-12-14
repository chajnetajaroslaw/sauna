# Handoff: implementing IDEAS.md

Branch: `feature/sauna-ideas` (based on `feature/sauna-outdoors`, which holds the design spec commit `5bbc2f9`).
Spec: `IDEAS.md`. Its top section "Implementation status" says what shipped; the rest is the full design, kept as the reference for the remaining work.

## What is on the branch

| Commit | Feature | IDEAS section |
|---|---|---|
| `c1b49f6` | Steerable ladle: pour mode, pooled water stream, per-stone heat grid, hiss audio | A7 |
| `375b978` | Two-node body heat model, afterdrop/glow, adaptation and progression (localStorage `sauna-progress-v1`, reset), drunk impairment pipeline, difficulty presets plus Custom, body HUD | A1-A5, A8 |
| `f02d20d` | RMB window wipe, aroma data model and realistic fog colour, aroma particles, cough/gag/vomit, shared `surfaces.ts` and stain maps | B0-B3 |
| `7e1c21e` | Chopping minigame: carry, place, wind-up, outcomes, stuck axe, stamina and combo, injury and bleeding, first aid, wood grade | B4 |

## Run and verify
- `npm test`: unit tests (pure modules: ladle, body, progress, drunk, difficulty, aroma, sickness, surfaces, glass, chop, …).
- `npx tsc --noEmit`: typecheck.
- Browser checks need a dev server (`npx vite`). `node tests/ladle.mjs <shotDir>` and `node tests/chop.mjs` honour `PORT` (default 5173). A "504 Outdated Optimize Dep" error means the server's dependency cache is stale: restart vite with `--force`.
- `tests/smoking.mjs` failing at L109 predates this work.

## Architecture notes (read before changing things)
- **Pure modules first.** Logic lives in Babylon-free modules tested under node: `ladle.ts`, `body.ts`, `progress.ts`, `difficulty.ts`, `impairment.ts`, `sickness.ts`, `vomit.ts`, `surfaces.ts`, `chopping.ts`, `glassField.ts`, `intent.ts`. Thin adapters (`pourmode.ts`, `chopgame.ts`, `aromafx.ts`, `postfx.ts`, `bodyhud.ts`, `stains.ts`) wire them to Babylon and the DOM.
- **One impairment value.** `Sauna.impair` and `Sauna.impairControl` (0 when drunk features are off) are the only inputs other features should read for drunkenness (ladle wobble, chopping, look lag).
- **Config.** Every feature is toggleable: keys live in `defaults` plus the `readConfig` clamp and enum tables in `model.ts`. Difficulty presets (`difficulty.ts`) only *write* keys; any manual edit turns the difficulty to Custom (4). Old saves migrate: stored keys are kept and `realistic` is derived.
- **Billboards.** All particles go through one mesh in `Effects`. Extra writers register on `effects.hooks`. Type codes in use: `>=0` cloud, -1…-11 legacy, -12…-25 aromas and sickness, -30 chip, -31 blood. The fragment shader is an if/else chain, so new types must be placed before any branch that catches their range.
- **Stone heat.** `Sauna.grid` (a 7×5 `StoneGrid`) is the source of stone temperature when `ladleSteer` is on. The quick pour spreads onto the hottest cells, and `steamX/steamZ` move the steam plume. `stoneTempAt()` from the aroma work should read `grid.cellTemp` (verify).
- **Visual guardrail (IDEAS §0).** The `saunaAir()` raymarch in `surface.frag` is untouched apart from colour terms after the loop. Keep it that way.

## Known gaps and follow-ups (by priority)
1. **Playtest and tune.** None of the new systems has had a human feel pass (springs, flow rates, body time scale K=5, chop bands, nausea thresholds).
2. **Unverified in a browser:** cold-shock dive block, drunk slips, the Tab detail HUD view, RMB wipe screenshot, floor vomit stain visibility, blood vignette, chip particles, the two-handed round-carry pose (only the right hand moves), the raised carry pose after the last fix.
3. **Body/drunk:** the true frame-history double-vision ghost is approximated by a smear; the drunk look lag has its own spring (could reuse `critStep` from `ladle.ts`).
4. **Aromas:** menthol and juniper oils (need shelf props), lamp forward-scatter glow, lamp-colour billboard factor, towel dirty tint, glass drips, wood memory. After-shots were taken at oil chroma 0.30, the code uses 0.36; re-shoot, and compare `aromaRealism=false` against the old look.
5. **Chopping:** the woodpile round supply still keys off the derived `c.realistic` and isn't tied to the A5 `woodSupply` rules; re-splitting halves into kindling, the hinged half on Ragged, blood stains on the ground, green-wood smoke, RMB leverage when stuck, hold-E steady when placing. Stamina lives in `chopgame.ts`, not on `Sauna`.
6. **Ladle:** the `plume` uniform (localised density bump in `saunaAir`, A7.3) and the wet/hot stone texture (A7.5) were not done; the aim glow is a billboard.
7. **Extensibility (A6), not started:** layered `EnvironmentDefinition` / `LevelDefinition` / `SaunaDefinition`, real-place environments, barrel and smoke saunas, the systems registry, custom picture frames. Do the A6 refactors R1-R13 in the listed order; R1-R3 (room volume, `rules(c)`, config schema) are partly covered (`rules(c)` exists in `difficulty.ts`).
8. **Sauna editor (A6d), not started:** see IDEAS.md "Next session: sauna editor". Agreed as the last feature, in a separate commit. Ask the owner before starting.

## Housekeeping
- Agent worktrees in `.claude/worktrees/` and patches in `.claude/patches/` were removed after merging.
- Commit per feature; keep the branch linear (cherry-pick or rebase).
