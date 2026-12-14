# Handoff: implementing IDEAS.md

## 2026-12-14 · Porch, firewood and experiences

- `src/carriers.ts` pools snow and wood animations. `src/snowpot.ts` tracks the portable infusion bucket separately from the water reserve. Indoor stain channel B tracks urine on reachable floor.
- Use `?preset=fun` or `?preset=peaceful` to check the experience settings. New players start on Fun. Saved designs keep their settings.
- Run `npm test` and `npm run build`. With Vite running, use `node tests/chop.mjs` and `node tests/porch.mjs`. Set PORT for a different server port and LIVE_YT=1 to check the external YouTube player.

## 2026-12-14 · Towel, fan, breathwork and thermal effects

- In Explore, hold left mouse in open air to wave or R to spin. E still gives one wave. See `src/airStroke.ts`, `hands.ts`, `towel.ts` and `view.ts`.
- Hold left mouse over stains. Sweeping boosts cleaning and the pad folds on contact. Rinse under the bucket tap with E. Hold H with a clean towel on land for about 2.3 seconds to dry wet skin. This reduces evaporative cooling without resetting cold shock.
- B starts three rounds. Hold Space or left mouse, release on gold, tap the gold arc, optionally tap the contracting ring on mint for +75. Scoring and HUD use the same windows in `breathing.ts` and `main.ts`.
- `impairment.ts` and `postfx.ts` drive plunge refraction, water beads, frost, heat shimmer and rebound. Eco uses CSS. See `style.css`, `guide.ts` and README for UI and controls.
- Verified with 185 passing tests and a production build. Chromium smoke check covered held fan and towel, creek entry, QTE, drying and a seeded vomit stain. Local script and screenshots are in ignored `checks/`. Touch hardware was not tested.
- Future mop and dirt are pending. Reuse `ScrubStroke` with a different pad in `src/scrub.ts`. Stain maps currently store blood, vomit, wetness and one surface height per texel in `stainfield.ts` and `surface.frag`. Plan extra storage for another material.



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
- **Stone heat.** `Sauna.grid` (a 7×5 `StoneGrid`) is the source of stone temperature for both pour modes. The quick pour spreads onto the hottest cells, and `steamX/steamZ` move the steam plume. `stoneTempAt()` from the aroma work reads `grid.cellTemp`.
- **Visual guardrail (IDEAS §0).** The `saunaAir()` raymarch in `surface.frag` is unchanged inside its loop. The local plume and lamp scatter are applied after it.

## Playable build update

See the top of IDEAS.md for current controls. The original implementation table above lists the earlier commits. The gameplay refinements are in the working tree.

- The first heat wave used to bind an uncompiled camera effect. Keep the readiness gate in postfx.ts. The ladle browser test samples each frame during the first wave and checks mouse and keyboard interaction. Run with QUALITY=0 and QUALITY=2.
- Steering is an input option. Both paths use the grid. A click pours the remainder. Hold for 180 ms to steer. Wheel over the bucket changes the saved dose.
- New controls include G placement preview and E/Q door actions. Chopping now includes kindling, steady placement, leverage, stains, green fuel and split-only supply. Menthol and juniper are on the tray.
- Auto quality is on for fresh profiles. Existing manual choices are preserved. Verify subjective feel and performance on more hardware. The separate smoking browser scenario still has its older unlit-cigarette test setup.
- A6 environment and cabin expansion remains future work. The editor is deferred.