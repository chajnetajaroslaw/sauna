# Sauna: ideas and design specs

The controls and status below describe the playable build. The later design sections preserve the original proposals and historical line references.

## Current controls and graphics

- Aim at the bucket with an empty hand. Scroll to select **100, 200 or 350 ml**. The prompt shows the available amount and the choice persists. Press **E** to scoop.
- Aim at the stones. **Click, E or Space** pours the remaining water automatically. Within 1.55 m, **hold left mouse for 180 ms** to steer. Release to stop, then resume or click to finish. Scroll during the hold to change height. A standard 200 ml scoop lasts about 3.4 seconds at full tilt. Settings → Löyly turns steering off or adjusts sensitivity.
- At the cabin door, **E** passes through and **Q** opens or closes it. A closed door shuts behind you. An open door stays open. Away from the door Q keeps its item action. Touch players can still hold the interaction button to prop the door open.
- **Tap G** to set down a beer. **Hold G** and aim to see a translucent bottle. Release on a clear spot to place it. Red indicates a blocked location. Escape cancels the preview.
- Hold **LMB, E or Space** to wind up a chop and release to strike. Hold E for 0.4 seconds when setting a round to steady it. With the axe held, take a half back to the block for kindling. Hold RMB while wiggling a stuck axe.
- **Auto quality** starts enabled on new profiles. It adjusts resolution, outdoor detail and steam from sustained frame times. Existing graphics choices stay manual. Enable Auto under Settings → Performance presets or select Eco, Balanced or High to lock a preset.

How this file is organised:

- **Wishlist**: the raw ideas as written.
- **Section 0**: rules that apply to every feature (visual quality, toggles, body UI).
- **Part A**: body heat, cooling and afterdrop, adaptation, drunkenness, difficulty, extensibility (levels, environments, saunas, editor, custom assets), ladle steering with water physics, toggles and HUD. Cross-refs such as "section A5" stay inside Part A.
- **Part B**: RMB window wipe, aromas and particles, sickness (cough and vomit), the log-chopping minigame. Cross-refs such as "section B2" stay inside Part B.
- **Reconciliation**: where Part A and Part B overlap, and which one owns what.
- **Combined roadmap**.

The prototype scripts behind the heat and cooling tables in Part A are in `docs/ideas-prototypes/`: `body2.mjs` is the proposed two-node body model, and `probe.mjs` probes the current room model. Run them with `node <file>`.

## Implementation status (branch `feature/sauna-ideas`)

| Section | Status | Notes |
|---|---|---|
| 0 Visual guardrails | Followed | Original mist sampling loop preserved. Local steam and lamp scatter run after it. Camera effects wait for shader readiness with CSS during warmup |
| 0b Toggles + body UI | Done | Every feature has Config keys; presets write keys; comfort sliders `fx*`; HUD rows with trend arrows, chips, toasts, `hudBody` levels |
| A1 Heat accumulation | Done | `src/body.ts` two-node model; legacy behind `bodyModel:false` |
| A2 Cooling, afterdrop, glow | Done | Cold shock, afterdrop and rebound; dive block and slips not browser-verified |
| A3 Adaptation + progression | Done | localStorage `sauna-progress-v1`, milestone toasts, progress card with Reset |
| A4 Drunkenness | Done | High uses previous-frame ghosting, Balanced uses directional blur and Eco uses CSS |
| A5 Difficulty | Done | Relaxed/Normal/Realistic/Hardcore/Custom, consumable wood with restock, save migration |
| A6 Extensibility | Partial | Shared room volume, stove coordinates and resource rules. New environments, cabin types, registry and custom assets remain future work |
| A6d Sauna editor | Deferred | No editor changes in this pass |
| A7 Ladle steering | Done | Click or hold, pooled stream, 7×5 heat grid shared by both modes, local hiss and plume, wet-stone texture and aim ring |
| A8 Keys + HUD | Done | |
| B0 Shared plumbing | Done | `surfaces.ts`, `stains.ts`/`stainfield.ts` |
| B1 RMB window wipe | Done | Input arbitration; wipe screenshot not reviewed |
| B2 Aromas | Done | Menthol and juniper bottles, lamp-lit steam, Full-detail glass drips, optional oil retention in timber within the session |
| B3 Cough / vomit | Done | `sicknessMode` (default cough only), cleanup with ladle or towel |
| B4 Chopping | Done | Two-handed carry, steady placement, ragged follow-up on Skilled/Master, kindling, RMB leverage, blood stains, green-wood smoke and fuel tracking. Round supply follows wood settings |

The details, follow-ups and architecture notes are in `HANDOFF.md`. The sections below are the original design, kept as the reference for the remaining work.

## Wishlist (raw)

- Smarter heat accumulation: the player has to cool off after a while even in a cooler sauna; it just takes longer. Come up with a smart algorithm.
- Cooling after leaving the sauna: warmth drops at first but not too far, or rises again after getting out of cold water. Make it smart; jumping in the water shouldn't just make you cold and that's all.
- The character slowly builds heat and cold resistance with each sauna session (slow but satisfying), saved in localStorage with a reset option.
- Drunkenness affects vision and control, and also warm-up speed etc.
- RMB on the window wipes it like LMB but with a bigger brush.
- Refine the aroma system and effects: better fog colour, cool particle effects from the stove and the air depending on the mix. A detailed system.
- Configurable difficulty (e.g. still easy but with consumable logs).
- Unpleasant smells cause bad effects: coughing, vomiting with fun physics and particles like pee (toggleable).
- Better log cutting with a satisfying minigame: take a log from the rack, place it on the chopping block (pieniek), then hit. Optional self-injury (difficulty parameter) and bleeding on a very bad cut.
- Ready for more options, new levels and saunas (barrel saunas), more fun mechanics, a fun sauna editor, optional custom assets such as picture frames.
- New levels also means **new environments based on real places**, added later.
- Ladle microinteraction: near the stove, moving the mouse steers the ladle smoothly over the stones while pouring, so it feels steerable. It must be nice **and** performant (water physics).
- Visual effects must be top notch and only ever improve: keep the volumetric, reactive fog, which can only look and behave better.
- Every simulation effect is toggleable and configurable, fun and clear. The player sees their statuses and what's happening to their body in a nice, non-invasive, top-notch UI.

## 0. Visual quality guardrails (applies to every visual change below)

> "when implementing visual effects make sure they will be top notch and will improve not decrease our visual quality, like when refining fog effects system, make sure we still have top notch volumetric simulation of reactive fog like before, it can only look and behave better"

**Rule: visual work is additive. Any change may only keep or improve how the game looks and reacts. Nothing that works today gets downgraded to a cheaper or flatter version.**

### What must survive untouched
- **Volumetric fog raymarch** `saunaAir()` (`src/surface.frag:27-64`): wall-clipped ray segment, 2/4/6 quality-dependent steps, room-space noise that stays put when you turn, ceiling stratification (`steamLayers.x` upper layer vs `steamLayers.y` mixed layer), drift and `wind`, **reactive gusts from `airflow`** (the fog swirls around the player and the vent), the `experience` site carve-out, and the flame/lamp `warmth` in-scattering. The aroma refinement (section B2.4) may change **only the colour terms after the loop** (`haze`/albedo/absorption). The density, noise, drift, gust and step logic stays as it is, unless a change provably adds detail (for example more noise octaves at high quality).
- **Billboard steam** in `Effects` (`src/effects.ts`): the 2600-quad pool, all existing sprite types (`>=0` cloud … `-11` pee fog), breath fog, löyly bursts. New particle types extend the free codes (`-12` and below). Existing ones get no "simplification".
- **Window glass** `glassView()` (`surface.frag:138-157`): beads, breath fog and the wiped mask. RMB wipe and patchy regrowth add to these and keep them.
- **Pee stream, yellow snow, steamed pee fog** (`src/pee.ts`): stay as they are. Vomit and blood build on the shared surface-hit code that `pee.ts` uses, and `tests/pee.test.mjs` must stay green.

### How each visual change proves it is better
1. **Before and after screenshots.** Extend the Playwright harnesses (`tests/aroma.mjs`, `tests/smoke.mjs`, `tests/walking.mjs`, which write to `checks/`) with a fixed camera set: bench view toward the stove, view toward the lamp, view toward the window, outdoor breath at night, and thick löyly versus light haze. Capture the set on `main` before the change and again after it, and compare side by side. Merge only if every shot is equal or better.
2. **Reactivity check.** Record a short sequence: throw water (fog builds at the ceiling and settles), walk through the fog (gust swirl), open the door or vent (fog drains and drifts). The new version must react at least as visibly.
3. **Quality tiers keep their meaning.** High quality never loses detail. New effects are gated on the existing `quality` setting, and only the Light tier may drop extras.
4. **Perf without cheapening.** Hold the frame-time budget through pooling, LOD when the effect is out of focus, and early-outs. Never get there by cutting raymarch steps or noise detail at the current tiers.
5. **Colour sanity.** Oils tint thin haze subtly, thick fog whitens, lamps warm the haze, smoke and tar grey-brown it. Pee fog stays obviously yellow (it's a feature). No neon soup, but also no washing out of the moody amber look the sauna has now.
6. **Feature flags.** Each big visual change ships behind a toggle (e.g. `aromaRealism`) so the old look can be compared live in-game and kept if the new one loses.

## 0b. Every simulation is toggleable, configurable, fun and readable

> "if you are adding into simulation effects make sure we can toggle and configure them and they are fun and clear for player, so he should see statuses and what happens to his body clearly in nice non invasive top notch UI"

### Toggle and configure everything
- **Each new system gets its own Config entry**: an on/off switch plus, where it makes sense, an intensity setting (Off / Light / Full, or a 0..1 slider). Examples: heat accumulation and afterdrop, adaptation/progression, drunk vision, drunk controls, drunk physiology, aroma realism, aroma particles, cough, vomit, chopping self-injury, bleeding, consumable firewood, ladle pour mode. Each one is listed in its section's *Config toggles*.
- **Difficulty presets (section A5) only set these values.** Picking Relaxed/Normal/Realistic/Hardcore fills the toggles in, and changing any one of them switches the label to *Custom*. No mechanic is hard-wired to a preset.
- **Settings UI groups by body/world**: *Body* (heat, cold, adaptation, drunk), *Air* (aromas, smoke, sickness), *Work* (firewood, chopping, injury), *Comedy* (pee, vomit), *Visual* (particles, fog quality, screen effects). Each toggle gets a one-line plain-language hint ("Cold water rewarms you slowly afterwards instead of instantly").
- **Screen effects have their own comfort sliders**, separate from the mechanics: camera shake, blur/double vision, red vignette, sway. Someone can keep drunk *mechanics* on and still turn drunk *wobble* down for motion sickness.
- `readConfig()` (`src/model.ts:80`) migrates old saves by defaulting every new key, so existing players get no surprise behaviour.

### Clear, non-invasive body status UI
The current vitals HUD (`src/main.ts:847-935`: `vital()` rows for Warmth, Bladder, Drunk, Fresh air, Fullness, Cold, Danger, plus badges) is the base. Grow it with care, not more bars:
- **Show only what matters right now.** Rows appear when a value becomes relevant and fade out when it settles (Bladder already works this way). In a calm moment the HUD is 1-2 rows, and the full panel opens on a key or hover.
- **One body widget instead of a pile of bars.** Combine core heat, skin heat and the cumulative heat dose into a single "Body" row: a split thermometer (skin outer ring, core inner fill) with a marker for *time to cool down*, so the player reads "how hot am I, and how long can I stay". Cold works the same way on the other side of the scale, so afterdrop shows as the core still falling while the skin rewarms.
- **Trend arrows and rates, not just levels.** ▲▲ heating fast, ▼ cooling, ◆ steady. This makes the new smart heat model understandable ("I'm in a cooler sauna, but it's still rising, just slowly").
- **Plain-language state chips**, a few at a time, priority-sorted: *Glowing*, *Overheating, cool off soon*, *Afterdrop*, *Tipsy, warms faster*, *Coughing (tar smoke)*, *Nauseous*, *Bleeding, bandage*. Each chip says the cause and what to do in under 5 words, and hovering or pausing shows the detail.
- **Diegetic cues first, HUD second.** Breath fog, sweat sheen, skin flush, shivering hands, heartbeat audio, slight vignette. The HUD confirms what the body already shows on screen. Strong full-screen effects only appear at real danger levels.
- **Events get a short, fun toast**: "Round 4 complete · Heat tolerance +1%", "Clean split! ×3 combo", "Afterdrop: stay warm 2 min". It sits in a corner, shows for 2-3 s, never stacks more than 2, and never covers the crosshair.
- **A progress card in the pause menu**: rounds, total sauna minutes, heat and cold adaptation levels with a small history sparkline, the next milestone, and a *Reset progress* button (confirm dialog).
- **Visual style** matches the existing HUD (Manrope/Newsreader, lucide icons, the `vRow`/`vBar` look in `src/style.css`): thin, translucent and warm-toned. It never steals focus from the scene, gets an optional *Minimal HUD* mode (chips only) and a *Hide HUD* key, and colour-blind-safe danger cues use an icon and shape as well as colour.

---

# Part A: body, difficulty, extensibility, ladle

Conventions used below:

- "game s" means simulated seconds as `Sauna.step` sees them. The loop sub-steps at 1/60 s (`src/view.ts:682-684`).
- "real" means physiological seconds. The body runs on its own clock, `K = bodyTimeScale` (default 5), so 1 game s = 5 physiological s.
- Temperatures are in °C. Heat fluxes are in W/m² of body surface. Reference body: 75 kg, 1.9 m².
- Every new effect is individually toggleable, with an intensity where it makes sense. The exact Config keys (name, type, default) and the HUD contract (rows, trend arrows, cause→action chips, toasts) for all sections are collected in section A8. Presets only write those keys; comfort sliders are separate.
- Visuals only ever improve. The volumetric `saunaAir()` raymarch (`surface.frag:27-64`) and the `Effects` mist stay exactly as they are; new steam feeds them. Performance comes from pooling, LOD and early-outs, never from lowering existing quality.

---

## A0. How it works today (shared ground truth)

| Concern | Where | What it does now |
|---|---|---|
| Body warmth | `src/model.ts:706-718` | One scalar, `bodyHeat`, from 0 to 1. It relaxes exponentially toward `target = clamp((source+5)/96)`, where `source` is air, outdoor, tub water ×1.85, or 0 when swimming. Rates: 0.028/s in air, 0.085/s in the tub, 0.24/s swimming. Hat: `target × 0.82` (`:714`). Low seat −12 °C, kneeling −18 °C (`:712`). |
| Wet skin | `src/model.ts:720-731` | 1 while bathing, swimming or out in rain. Otherwise it decays: 0.004/s outdoors, 0.053/s in a hot room. |
| Cold / exposure | `src/model.ts:732-739` | Only when `c.realistic`. `cold` is a 0-1 accumulator driven by linear chill constants. Swimming is a flat 0.049/s, so you die after about 20 s of swimming (`tests/world.test.mjs:195-233` relies on this). |
| Death | `src/model.ts:810-838` | Danger chain: Exposure, Cabin fire, Suffocation, Starvation. Injury accumulates only with `realistic && fatalRisk`. |
| Blackout | `src/model.ts:839-848` | Only with `airRisk && blackoutRisk`. Triggers when distress > 0.97. |
| Alcohol | `src/model.ts:401-445, 554-561, 771-809` | `alcohol` from 0 to 1 is added instantly per sip (`drinkBeer`, `:426-436`): 0.26 per 500 ml at 5.5 %. It is eliminated at a constant rate (indoors 0.0018/s, outdoors 0.0028/s, swimming 0.055/s, diving 0.095/s). `coldPlunge` removes 0.22-0.38 instantly (`:438-445`, called from `view.ts:757`). Hiccups at > 0.38. Pace penalty up to −16 %. A cold beer subtracts `0.14 × frac` from `bodyHeat`. Beer steam in the air raises alcohol (`:786-790`). |
| Drunk visuals | `src/main.ts:1886-1940`, `src/view.ts:730-736, 794-821`, `src/hands.ts:3589, 3697` | CSS `filter` (blur, saturate, brightness) on the canvas, a `#veil` vignette colour, a sinusoidal walk drift, camera pitch and roll sway, and hand sway. There is no Babylon post-processing anywhere. |
| Body HUD | `src/main.ts:859-937` | Warmth bar (`bodyHeat×100`), bladder, alcohol stage, plus air, food, cold and danger in Realistic. |
| Config | `src/model.ts:33-129` | A flat `defaults` object, `type Config = typeof defaults`. `readConfig` accepts only booleans and finite numbers (strings are rejected at `:84-88`), clamps ranges (`:90-103`), whitelists enums (`:104-123`), and migrates quality settings (`:124-127`). |
| Persistence | `src/main.ts:98-111` | `localStorage['loyly-design-v1'] = JSON(c)` holds config only. Session state is never saved. YouTube history has its own key (`:113-124`). |
| Modes | `src/main.ts:365-378, 1262-1274` | Fun or Realistic. Realistic sets `realistic = fireRisk = airRisk = blackoutRisk = fatalRisk` all at once and resets the session. Hazard switches are at `:498-504`. `c.realistic` is read at 25 sites (model, main, view, hands). |
| Levels | `src/levels.ts:3-20` | Two entries (Lake Inari, Pine Lodge). Each has a room preset, stump, tub, a creek z value and a seed. `yard()` derives stove, table and stack by fixed offsets (`:22-31`). `ground()` is one hard-coded creek-valley formula (`:36-48`). `yardClear()` uses hard-coded bounds (`:49-65`). |
| Outdoor world | `src/outside.ts:6-47, 418-492` | A procedural terrain grid (`grid(-24,-24,160,96,0.3)`), a flat creek plane at `waterline`, rocks, and pines. `view.ts:104` loads 4 seasonal panoramas shared by every level. |
| Climate | `src/model.ts:260-273` | `sky(c)`. Outdoor temperature = `[-13,5,17,3][season] + 7·day − 3`. The sun is a cosine fit, with no latitude. There is no water temperature at all. |
| Room geometry | `src/model.ts:143-199, 203-258`; `src/room.ts:131+`; `src/surface.frag:16-17, 407-424` | Rectangular only. The front wall is fixed at z = 2, `rear = 2 − depth`, and the ceiling is 2.65 m. Seven copies of `c.width*c.depth*2.65` (`model.ts:197,457,496,507,545,669,1079`). The walkable area is hand-coded rectangles. The shader hard-codes bench ambient occlusion from `room.x/y/z`. |
| Stove stones | `src/room.ts:511-530` | A 7×5 pile of ovals at a pitch of 0.118 m (x) by 0.142 m (z), two layers, with the flue gap at `j>0 && |i|<=1`. Top surfaces are at about y 1.04-1.15. Thermally it is one scalar, `s.stones`. |
| Pour | `src/model.ts:934-1008, 1109-1163`; `src/effects.ts:328-345, 699-735`; `src/hands.ts:1717-1727` | Fully scripted. `act('pour')` sets `pourAge = 0`. The film is fed by a fixed `flow(pourAge)` window from 0.86 s to 1.59 s. Boil rate is `max(0, stones−98)·2.65` ml/s. Effects animate the prop ladle and draw a canned parabola of 220 billboards. |

---

## A1. Smart heat accumulation

### Goal
The sauna fills the player with heat over time. Hot or steamy rooms do it fast. A cooler room still does it, just more slowly. The pressure to go and cool down comes from the heat the body has stored, not from the room temperature directly. Löyly is felt as a heat wave a moment after the pour, not as an instant number change.

### Current state
`bodyHeat` (`model.ts:706-718`) is a first-order lag toward a value that depends only on air temperature. At 60 °C the target is about 0.68 and it simply stays there, so the player never needs to cool. Humidity, löyly, sweating, radiation from the stones and accumulated heat play no part. Tub water is mapped with `×1.85`, a game hack.

### Design: two-node thermoregulation (simplified Gagge model)
Create a new pure module, `src/body.ts`, with no Babylon imports so it can be tested under Node.

```ts
export type BodyState = {
  core: number      // °C, starts 37.0
  skin: number      // °C, starts 33.5
  prevSkin: number  // for dTs/dt
  sweatL: number    // litres sweated this session (dehydration)
  wet: number       // 0..1 external water film (replaces Sauna.wetSkin)
  heatDose: number  // K·min(real) above 37.2 °C, per round
  coldDose: number  // decaying recent-cold integral (glow + XP)
  glow: number      // 0..1 post-cold rebound
  strain: number    // 0..1 cold strain (hypothermia / cold incapacitation) → s.cold
  shock: number     // 0..1 cold-shock response, decays fast
  burst: number     // g/m³ extra vapour at the head from recent löyly (felt wave)
}
export type Exposure = {
  kind: 'air' | 'water'
  temp: number        // °C air (head level) or water
  radiant: number     // °C mean radiant temperature (air only)
  vapour: number      // g/m³ absolute humidity at head (room vapour + burst)
  hc: number          // W/m²K convective coefficient (air) or water h
  insulation: number  // m²K/W clothing (towel 0.08, robe 0.15)
  metabolic: number   // W/m² (seated 60, walk 110, chop 220, swim 220)
}
export type Traits = {
  heatA: number; coldA: number   // adaptation 0..1 (section A3)
  alcohol: number                // physiological impairment 0..1 (section A4)
  timeScale: number              // K, default 5
  heatSens: number; coldSens: number // difficulty multipliers (section A5)
}
export function stepBody(b: BodyState, e: Exposure, t: Traits, dtGame: number): void
export function warmth(b: BodyState, t: Traits): number          // 0..1 HUD "Warmth"
export function heatLimit(t: Traits): number                    // °C "ready to cool" core
```

Equations, with `dt = dtGame × K` in physiological seconds:

```
Capacities  Cc = 124 000 J/m²K (0.9 of mass)     Cs = 13 800 J/m²K (0.1 of mass)
Signals     coldS = max(0, 33.7 − Ts)  warmC = max(0, Tc − 36.8)  coldC = max(0, 36.8 − Tc)
Skin blood  SkBF = clamp((6.3 + 15·alc + 75·warmC) / (1 + 0.5·coldS·(1 − 0.6·alc)), 0.5, 90)   L/m²h
Core↔skin   Kcs  = 5.28 + 1.163·SkBF                                                 W/m²K
Shivering   Shiv = min(250, (19.4·coldS·coldC + 6·coldS)·(1 + 0.4·coldA)·(1 − 0.5·alc))
Metabolism  M = e.metabolic + Shiv

AIR:
  h      = hc + 4.7                         (linear radiative 4.7 W/m²K)
  Top    = (hc·T + 4.7·Tr) / h               operative temperature
  qEnv   = (Top − Ts) / (Rcl + 1/h)
  he     = 16.5·hc / (1 + 16.5·hc·Rcl·0.9)   Lewis relation, W/m²kPa
  Pa     = vapour·0.4615·(T+273.15)/1000     kPa (from g/m³, same units as Sauna.vapour)
  Psk    = 0.6112·exp(17.62·Ts/(243.12+Ts))  kPa (Magnus, like Sauna.humidity at model.ts:922-933)
  Emax   = he·(Psk − Pa)
  Cond   = Emax < 0 ? min(450, −Emax) : 0    ← LÖYLY BITE: vapour condenses on skin and adds heat
  onset  = 36.85 − 0.25·heatA
  SWmax  = 380·(1 + 0.3·heatA)·(1 − 0.55·clamp(sweatL/2.0))     dehydration fatigue
  Esw    = clamp(170·(Tc − onset) + 22·(Ts − 34), 0, SWmax)
  eff    = 1 − 0.45·(Esw/380)²               dripping sweat does not evaporate
  E      = max(0, min(Emax, Esw·eff + wet·max(0,Emax)))   ← existing water film also evaporates
  sweatL += Esw·1.9·dt / 2.43e6
  wet    −= dt·(max(0,Emax)/25000 + 0.002)
WATER:
  qEnv = h_w·(Tw − Ts),  E = 0,  wet = 1     (h_w: still 300, swimming 450, diving 500, tub 250)

Integrate (explicit Euler, stable at dt ≤ 1/60·K because Cs/h_w ≈ 46 s ≫ 0.083 s):
  Ts += dt·(qEnv − E + Cond + Kcs·(Tc − Ts)) / Cs
  Tc += dt·(0.92·M − Kcs·(Tc − Ts)) / Cc        (8 % respiratory loss)
  heatDose += dt·max(0, Tc − 37.2)/60
```

`Exposure` is built from the existing room state in `Sauna.exposure(c)`:

| Situation | temp | radiant | vapour | hc |
|---|---|---|---|---|
| Upper bench, seated | `air` | `0.6·wall + 0.4·air + clamp((stones−air)·0.025, 0, 10)` | `vapour + burst` | `4 + 7·breeze + 2.5·clamp(steam)` |
| Low bench | `air − 12` (same offsets as `model.ts:712`) | ×0.6 stone term | `vapour·0.8 + burst·0.5` | same |
| Kneeling | `air − 18` | ×0.4 stone term | `vapour·0.7 + burst·0.3` | same |
| Hat on | unchanged | `−4` | unchanged | `×0.92` (replaces `target×0.82`) |
| Outdoors | `sky(c).outdoor` | `outdoor − 4` if clear, otherwise `outdoor` | about 4 | `3 + 6·√wind` (wind from environment climate, section A6b) |
| Tub | `tubWater` | | | water `h = 250` |
| Creek / lake | `env.water.temperature[season]` (new; Inari default `[1, 4, 16, 7]`) | | | 300 / 450 / 500 |

Löyly as a felt wave. The pour code (`model.ts:1114-1126`) adds `boiled·3.4/vol` to room vapour instantly. In addition, push the burst into a 6-slot delay ring:

```
arrival = time + 0.8 + 0.6·dist(steamSource, head)
amount  = boiled·3.4/vol × 6 × seatFactor
```

`seatFactor` is 1 for the upper bench, 0.5 low, 0.3 kneeling. As each slot arrives, `burst += amount`, and `burst` decays with τ = 3 game s. This is why 80 °C with löyly beats 90 °C dry (table below), and it gives the satisfying "wait for it... there it is".

Why a cooler sauna still forces a cool-down, with no hacks:

1. Above about 52 °C dry, `qEnv` exceeds what sweat can evaporate once `eff` drops.
2. `SWmax` falls with `sweatL` (dehydration), so a long session at 60 °C ends in overheating anyway.
3. Humidity cuts `Emax`, and at high vapour it flips to condensation.

Below about 50 °C dry the player can sit indefinitely. That is realistic, and the HUD says "Comfortable".

### Thresholds (core temperature)
`limit = 38.2 + 0.35·heatA − 0.3·alcImpair`

| Core | Chip / state | Effect |
|---|---|---|
| ≥ limit − 0.4 | "Warm through" | Round counts as a full heat phase |
| ≥ limit | "Ready to cool" (gentle pulse on the Warmth bar) | Starts the ideal cooling window |
| ≥ limit + 0.5 | "Overheating" | Red-edge vision, `pace × 0.85`, heartbeat audio, dizziness sway |
| ≥ 39.6 | "Heat exhaustion" | Blur and stumbling; blackout if `heatRisk` (reuses `s.blackout`) |
| ≥ 40.6 | "Heat stroke" | Danger accumulates like Exposure, but only with `heatRisk && fatalRisk` |

### Tuning table (prototype, K = 5, game minutes from a 37.0 °C core)

| Room | to 37.8 "Warm through" | to 38.2 "Ready to cool" | to 38.7 "Overheating" | ready, fully heat-adapted | ready, drunk (alc 0.6) |
|---|---|---|---|---|---|
| 100 °C dry | 1.5 | 1.8 | 2.3 | 2.2 | 1.8 (limit lower → earlier risk) |
| 90 °C dry | 1.7 | 2.1 | 2.8 | 2.6 | 2.1 |
| 80 °C dry | 2.0 | 2.6 | 3.5 | 3.3 | 2.6 |
| 80 °C + löyly (40 g/m³) | 1.6 | 2.1 | 2.7 | 2.5 | 2.0 |
| 80 °C + heavy löyly (70 g/m³) | 1.1 | 1.4 | 1.7 | 1.6 | 1.3 |
| 70 °C dry | 2.5 | 3.5 | 4.9 | 4.7 | 3.5 |
| 60 °C dry | 3.6 | 5.7 | 8.8 | 8.4 | 5.7 |
| 60 °C humid (40 g/m³) | 2.5 | 3.3 | 4.4 | 4.0 | 3.2 |
| 50 °C dry | 8.9 | > 20 | > 20 | > 20 | > 20 |

The current room reaches 80-92 °C about 40-100 s after lighting 4 logs (probe output). Pours raise room vapour to 20-40 g/m³. A normal round is therefore 2-3 game minutes, which is 10-15 real minutes. That matches a real Finnish round.

The knobs, in order of impact: `K` (timeScale), the 4.7 radiant coefficient, the `stones−air` radiant term, `SWmax`, and the burst multiplier of 6.

### UX and feedback
- The Warmth bar keeps its place (`main.ts:860-868`) but shows perceived warmth (section A2 formula). A thin core tick mark sits on the bar at the "Ready to cool" threshold.
- Chips go next to the vitals: "Löyly bite" (Cond > 80 W/m², shown for 2 s), "Ready to cool", "Overheating". Realistic and Hardcore also show the core temperature (e.g. `38.2°`) in `meta`.
- Sweat feedback: when `Esw > 150`, drive a subtle droplet or sheen overlay (`#veil` already exists) and an occasional drip sound.
- The felt wave: when `burst` arrives, apply a 0.4 s warm colour push (`#veil --rim #6b2a0a`, opacity 0.12), a short `sound.burst` "whoosh", and a breathing-motion dip (`view.ts:804-811`).

### Implementation steps
1. Create `src/body.ts` with the types, `stepBody`, `warmth`, `heatLimit`, `psat`, `pvFromRho`. Pure.
2. In `src/model.ts`: add `body: BodyState` to `Sauna`; `start()` resets it. Add `exposure(c)` (table above). Add `waterTemp(c)` (temporary: `[1,4,16,7][c.season]`; moves to the environment in section A6b).
3. In `Sauna.surroundings` (`model.ts:706-739`), replace the `bodyHeat` and `chill` blocks with `stepBody(this.body, this.exposure(c), this.traits(c), dt)`. Keep `bodyHeat` as a getter returning `warmth(...)` so `main.ts:860` and the hands code still work. Remove the `bodyHeat` writes (`drinkBeer :429`; replaced in section A4).
4. Map `this.cold = c.realistic ? body.strain : 0` (section A2). Add a "Heat stroke" branch to the danger chain at `model.ts:810-819`.
5. In the pour step (`model.ts:1114-1126`), push the delay-ring burst. `steamSource` defaults to `(sx, sz)` until section A7 provides real hit points.
6. Track metabolism: `view.ts` already knows walking (`hands.walking`), sprint (`ShiftLeft`), `s.swimming` and the axe swing. Expose `s.activity: 'seated'|'stand'|'walk'|'sprint'|'chop'|'swim'` and set it each frame in `view.ts:744-763`.
7. HUD in `main.ts:859-891`: chips, core tick, core temperature in `meta`.

### Tests (`tests/body.test.mjs`)
- At 90 °C dry, seated, the core reaches 38.2 between 1.8 and 2.5 game min. At 60 °C dry it takes between 4.5 and 7.
- Löyly beats dry: with vapour 40 vs 7 at 80 °C, the time to the limit is shorter by at least 15 %.
- At 45 °C dry the core stays below 37.6 for 20 game min (no forced exit).
- Dehydration: after `sweatL = 2`, the time to the limit at 60 °C is at least 20 % shorter than when fresh.
- Condensation: with `vapour` such that `Pa > Psk`, the first second gives `Ts` a positive rate even with `T = Ts`.
- Determinism and stability: 60 steps of 1/60 match 1 step of 1.0 split as 6×1/6 within 0.02 °C. Never NaN for water at 0-40 °C.
- Compatibility: `bodyHeat` is still in [0, 1], and `tests/world.test.mjs:61-82` (tub warm, then swim colder) still holds, adjusted to "warmth after 10 s swim < warmth in tub − 0.2".

---

## A2. Cooling after exit: skin first, core lags, afterdrop and glow

### Goal
Leaving the sauna or plunging should play out like the real thing:

- The skin cools instantly, so perceived warmth dips but not to zero, because the core is still hot.
- The core keeps sliding after leaving the cold water (afterdrop).
- A short plunge followed by a towel gives a satisfying warm rebound (glow).
- A long plunge, wind, a wet body and no towel in −16 °C is genuinely dangerous in Realistic.

### Current state
- Swimming drives `bodyHeat` toward 0 at 0.24/s (`model.ts:718`), so 10 s of swimming collapses it (the test at `world.test.mjs:79` asserts `< warm/3`).
- `cold` accumulates a flat 0.049/s while swimming (`:732-733`), so death comes after about 20 s in any season.
- `coldPlunge` is only about alcohol (`:438-445`).
- Shivering is a camera jitter (`view.ts:784-785`); frost is a CSS overlay (`main.ts:1920`); cold breath is drawn in `effects.ts:667-681`.

### Design
The same `stepBody` handles all of it. Water `h` (300-500) is about 30 times air, so the skin node crashes in seconds while the core node (9 times the capacity, coupled through `Kcs`, which collapses as `coldS` rises) lags. Afterdrop emerges naturally: after leaving the water, `Kcs·(Tc − Ts)` keeps draining the core into a cold skin, while the skin is slowly rewarmed by the core and by air or towel.

Perceived warmth, which drives the HUD and the gameplay cues:
```
dTs   = (Ts − prevTs)/dt·60                           K per real minute
coldDose = coldDose·exp(−dt/300) + dt·max(0, 22 − Ts)/900
glowT = (dTs > 0.05 && Tc > 36.8) ? clamp(coldDose)·clamp(dTs/0.8) : 0
glow += (glowT − glow)·(1 − exp(−dt/(glowT > glow ? 15 : 90)))       fast rise, slow fade
warmth = clamp(0.5 + 0.36·(Tc − 37)/1.2 + 0.16·tanh((Ts − 34)/7) + 0.12·glow + 0.08·alc)
```
The core dominates warmth (weight 0.36), and the skin is bounded by `tanh` (±0.16). So a plunge can only take about 0.3 off: "drops initially but not that low". When the skin starts rewarming after cold, `glow` adds up to +0.12: "goes up after getting out of cold water".

Cold shock on entering water:
```
shock = max(shock, clamp((Ts − Tw − 10)/25)·(1 − 0.6·coldA)·(1 + 0.3·alc))
```
It decays with τ = 8 game s. While `shock > 0.3`:

- Gasp sound and hyperventilation breathing (`sound.tone` low), a 2 s tunnel vignette.
- Diving is blocked (`hands.ts:1041` offer becomes "Catch your breath…").
- If `drownRisk` and alcohol impairment > 0.6 and diving anyway, "Drowning" danger.

Cold strain (Realistic `cold` meter; replaces the flat chill):
```
strain += dt·( max(0, 14 − Ts)/14 · 0.0016 · (1 − 0.35·coldA) · coldSens − (Ts > 24 ? 0.004 : 0) )
```
This represents cold incapacitation and hypothermia risk. Death stays at `cold > 0.96` (`model.ts:811`).

Outdoor modifiers:

- Wind: `hc = 3 + 6·√wind`. Wind comes from the environment climate per season, with gusts from `weatherFX.y`.
- Wet skin evaporation: `wet·Emax`. Rain sets `wet = 1`, as today at `model.ts:723`.
- Towel draped: when holding `'towel'` outdoors, `insulation = 0.08` (0.5 clo). Optional robe prop: 0.15.
- Night and clear sky: radiant −4.
- Standing in snow barefoot: extra `qEnv −= 25` when `outdoors && snowCover > 0.5 && !porch`.

Sauna-exit-only cooling (no plunge): the core keeps rising for 15-20 s (after-sweat, "jälkilöyly"), then falls.

### Curves (prototype: heat to core 38.2 at 85 °C with löyly, then the action; K = 5)

Winter ice hole, 15 s at 2 °C, then −16 °C with 3 m/s wind:

| t after exit | no towel: core / skin / warmth | towel: core / skin / warmth / glow |
|---|---|---|
| hot (before plunge) | 38.20 / 40.3 / 97 % | same |
| exit | 38.07 / 10.5 / 66 % | 38.07 / 10.5 / 66 % / 0 |
| +15 s | 37.95 / 9.5 / 62 % | 37.95 / 11.5 / **72 %** / 0.83 |
| +60 s | 37.67 / 7.9 / 54 % | 37.66 / 13.4 / 61 % / 0.60 |
| +120 s | 37.42 / 5.8 / 47 %, strain 0.42 | 37.41 / 14.6 / 49 %, strain 0.07 |
| +240 s | 37.18 / 2.3 / 39 %, **strain 1.0 (Exposure)** | 37.16 / 14.4 / 39 %, strain 0.07 |

Plunge duration, then 120 s outside with a towel (summer 21 °C calm, no towel):

| Water | Plunge | Warmth at exit | Rebound peak (when) | Warmth +120 s | Core minimum (afterdrop) | Strain +120 s |
|---|---|---|---|---|---|---|
| 2 °C | 5 s | 71 % | none | 47 % | 37.39 | 0.00 |
| 2 °C | 15 s | 66 % | **72 % (+15 s)** | 49 % | 37.41 | 0.07 |
| 2 °C | 30 s | 63 % | **72 % (+9 s)** | 51 % | 37.38 | 0.44 |
| 2 °C | 60 s | 58 % | 67 % (+10 s) | 49 % | 37.31 | 0.73 |
| 2 °C | 90 s | 53 % | 63 % (+10 s) | 47 % | 37.26 | **0.94** |
| 7 °C | 15 s | 66 % | 70 % (+26 s) | 52 % | 37.39 | 0.00 |
| 7 °C | 60 s | 57 % | 67 % (+10 s) | 51 % | 37.30 | 0.22 |
| 18 °C | 30 s | 63 % | none | 49 % | 37.31 | 0.00 |
| 18 °C | 90 s | 53 % | 58 % (+15 s) | 45 % | 37.20 | 0.00 |
| no plunge, 21 °C | — | 97 % | — | 65 % | core +0.08 for 15 s first | 0.00 |

Gameplay reading: 15-30 s in ice water plus a towel is the sweet spot (biggest glow, no strain). Lingering for 90 s in winter nearly kills you in Realistic. Summer lakes are refreshing but give little glow. Drunk (alcohol 0.6) on the same 60 s plunge: the core falls to 36.71 instead of 37.13. Afterdrop is roughly doubled while warmth reads about 5 % higher: the classic drunk trap.

### UX and feedback
- Status chips:
  - "Cold shock!" (entry): gasp, 2 s tunnel.
  - "Afterdrop": core falling while skin rising after cold; blue bar edge.
  - "Glow" when `glow > 0.4`: warm amber shimmer on the Warmth bar, plus a soft "ahh" breath sound once per round.
  - "Shivering" when `Shiv > 60`: existing jitter at `view.ts:784-785`, now driven by `Shiv/250` instead of `cold`.
- Frost overlay (`main.ts:1920`) is driven by `clamp((20 − Ts)/18)` instead of `cold`. Cold breath (`effects.ts:667`) uses `outdoor < 8`, which is physically right: you see breath because the air is cold, not because you are.
- An exposure warning toast fires once at strain 0.5: "Get dry and warm. Towel or sauna".

### Implementation steps
1. Add strain, shock, glow and coldDose to `body.ts` (same module as section A1).
2. Add `waterTemp(c)` and per-kind water `h` to `Sauna.exposure`. Remove the `chill` block (`model.ts:732-739`) and fold `wetSkin` into `body.wet` (keep a `wetSkin` getter for `effects`/`view` readers).
3. `view.ts:754-762`: on a swimming transition, call `s.enterWater(Tw)`, which sets `shock`. Keep `coldPlunge` sobering behind `c.plungeSobers` (section A4).
4. `hands.ts`: an outdoor towel hold sets `s.insulation = 0.08`. The "Wear towel" action label when outdoors.
5. HUD chips and the overlay re-mapping in `main.ts:914-924, 1920`.

### Tests
- Afterdrop: after a 30 s 2 °C plunge, the minimum core over the next 120 s is at least 0.15 °C below the exit core.
- Rebound: with a towel, `max(warmth[exit..exit+30 s]) > warmth[exit] + 0.04` for 15-30 s plunges at ≤ 7 °C.
- No collapse: warmth after a 15 s plunge stays ≥ 0.55 when starting at core 38.2.
- Exposure is reachable but slow: Realistic and fatal, swimming in 2 °C water ends in Exposure between 120 and 220 game s. Update `world.test.mjs:195-233`, whose `advance(55)` becomes `advance(240)` for Exposure only.
- Summer lake 18 °C never produces strain > 0.1 in 120 s.
- A towel improves the skin at +60 s by at least 4 °C versus naked at −16 °C.

---

## A3. Adaptation and progression

### Goal
Slow, satisfying long-term growth: each real hot-to-cold round makes the character a bit more heat- and cold-hardy. It is saved per device, can be reset, and its feedback is visible.

### Current state
There is none. `s.start()` (`model.ts:305-309`) wipes everything. Only config is saved (`main.ts:98-111`). Scenarios (`scenarios.ts`) are one-shot goal lists with `Activity` events that could be reused.

### Design

What counts as a round (a state machine in `src/progress.ts`, pure, fed every step by `Sauna`):
```
Idle ──(indoors, core ≥ base+0.3)──▶ Heating
Heating ──(core ≥ limit−0.4  i.e. "Warm through")──▶ HeatDone
HeatDone ──(outdoors, and [immersed ≥ 5 game s in water ≤ 15 °C] or [Ts ≤ 25 for ≥ 20 s])──▶ Cooling
Cooling ──(Ts ≥ 30 and warmth ≥ 0.45 and |dTs| < 0.3, held 10 s)  or re-enter sauna──▶ RoundComplete → Idle
Abort: HeatDone/Cooling with no progress for 5 game min → Idle (no XP)
```
A session is everything between `s.start()` calls. The best rounds per session are what count.

Round quality:
```
qHeat = smooth((heatDose − 1.5)/2.5) · (core_peak > limit + 0.8 ? 0.5 : 1)   // overcooking is penalised
qCold = smooth((coldDoseRound − 0.1)/0.5) · (strain_peak > 0.6 ? 0.5 : 1)
qRest = glow_peak > 0.3 ? 1.15 : 1                                           // bonus for doing it right
```

XP and levels (asymptotic, so returns diminish smoothly):
```
roundMult[k] = [1, 1, 0.8, 0.6, 0.4, 0.25, 0.25…][k]    k = round index within session
dayBonus     = first session of a calendar day ? 1.25 : 1
heatXP += qHeat·qRest·roundMult·dayBonus·progressRate
coldXP += qCold·qRest·roundMult·dayBonus·progressRate
heatA   = 1 − exp(−heatXP / 20)       coldA = 1 − exp(−coldXP / 16)
```
Approximate heatA by rounds: 5 → 22 %, 10 → 39 %, 20 → 63 %, 40 → 86 %. About 4 rounds per evening gives 3-4 weeks of play to reach the top. That is slow but always moving.

Optional detraining (`detraining` toggle, default on only in Hardcore): after 10 days without play, XP × 0.985 per day, with a floor of 50 % of peak.

What changes at full adaptation (all linear in A):

| Stat | heatA = 0 | heatA = 1 | Felt result |
|---|---|---|---|
| Sweat onset core | 36.85 | 36.60 | Starts sweating sooner |
| `SWmax` | 380 | 494 W/m² | Tolerates dry heat |
| Ready-to-cool limit | 38.2 | 38.55 | +20-25 % time per round (table in section A1) |
| Löyly bite (Cond) felt | ×1 | ×0.85 | Big pours feel less punishing |

| Stat | coldA = 0 | coldA = 1 | Felt result |
|---|---|---|---|
| Cold shock | ×1 | ×0.4 | Can dive sooner, less tunnel vision |
| Shivering and thermogenesis | ×1 | ×1.4 | Warms back up faster |
| Strain rate | ×1 | ×0.65 | 2 °C swim limit 170 s → 256 s |
| Vasoconstriction (`0.5·coldS` divisor) | 0.5 | 0.8 | Smaller afterdrop |

Persistence (separate from config, so resetting one never touches the other):
```ts
// localStorage key: 'sauna-progress-v1'
type ProgressSave = {
  v: 1
  heatXP: number; coldXP: number
  rounds: number; sessions: number; bestSessionRounds: number
  iceDips: number; totalSweatL: number; longestPlungeS: number
  lastPlayedDay: string            // 'YYYY-MM-DD' local
  peakHeatXP: number; peakColdXP: number
  milestones: string[]             // ids already celebrated
}
export function readProgress(raw: string | null): ProgressSave   // tolerant, like readHistory in ythistory.ts
export function migrateProgress(x: any): ProgressSave            // v0 → v1 …
```
Save on `RoundComplete`, on `visibilitychange` (hidden) and on `beforeunload`. Writes are throttled to at most one every 5 s. Use the same try/catch pattern as `main.ts:107-111`.

### UX and feedback
- Round counter in the vitals meta: `Round 2 · Heat 34% · Cold 21%`.
- On `RoundComplete`, a toast: "Round 3 complete · +0.9 heat · +1.1 cold". The two small adaptation rings in the Session panel (`main.ts:526+`) animate.
- Milestones, once each, as gold toasts with a chime (`sound.tone` arpeggio as in `main.ts:1256`):
  - "First löyly round"
  - "5 rounds · Bench regular"
  - "First ice-hole dip"
  - "25 rounds · Löyly-hardened"
  - "Heat 50 %"
  - "Cold 50 %"
  - "100 rounds · Sisu"
- Optional cosmetic unlock: hat felt colour.
- In the Settings panel, a new "Body & progress" block:
  - Read-only stats.
  - A `progression` switch and a `progressRate` choice: Slow / Normal / Fast.
  - `detraining` switch.
  - "Reset adaptation" button with an inline second-tap confirm ("Tap again within 3 s to erase 37 rounds").
- The Warmth bar tooltip shows the effective limit: "Ready to cool at 38.4°".

### Implementation steps
1. `src/progress.ts`: `RoundTracker` state machine, `applyRound`, `levels(xp)`, `readProgress`/`migrateProgress`, `PROGRESS_STORE`.
2. `src/model.ts`: `Sauna.traits(c)` reads `heatA`/`coldA` from a `progress` object injected at construction (`new Sauna(progress?)`, defaults to zeros so tests stay pure). `step` feeds `tracker.update(...)`. Emit an event (`record('round')`; add `'round'` to `activities` in `scenarios.ts:3-12`) so scenarios can use it ("Complete 2 rounds").
3. `src/main.ts`: load and save next to `ytHistory` (`:113-124`); milestone toasts in `refresh()`; Settings block in `contents('settings')`; a `handle('progress-reset')` op.
4. Wire `visibilitychange`/`beforeunload` saving.

### Tests (`tests/progress.test.mjs`)
- The state machine detects a full round from a scripted trace, and does not count heat-only or cold-only sequences.
- `roundMult` diminishing: the 6th round in a session adds less than 30 % of the 1st.
- `heatA` is monotonic, below 1, and about 0.39 after 10 perfect rounds.
- `readProgress` handles null, garbage, v0 and future fields; reset returns zeros without touching `loyly-design-v1`.
- Detraining never goes below 50 % of peak.

---

## A4. Drunkenness: one impairment pipeline

### Goal
Alcohol should touch everything a little: vision, control, warm-up and cool-down physiology, hydration, and the bladder. It should feel funny at a buzz, sloppy when drunk, and only dangerous when the hazards are enabled.

### Current state
See section A0. Absorption is instant, and impairment is several unrelated `smooth((alcohol − x)/y)` curves spread over `main.ts:1896-1940`, `view.ts:731-735, 794-821`, `hands.ts:3589, 3697`, `pee.ts:287` and `model.ts:555`. Cold plunge removes alcohol (`model.ts:438-445`). That is fun, but not physical.

### Design

State:
```ts
// model.ts (Sauna)
stomach = 0      // unabsorbed alcohol, same units as `alcohol`
alcohol = 0      // "BAC" 0..1 (display: ‰ ≈ alcohol·2.2)
clarity = 0      // 0..1 temporary alertness from cold shock (masks impairment)
```

Absorption: `drinkBeer` adds `gain` to `stomach`, not `alcohol`. Each step: `x = stomach·(1 − exp(−dt/40))`, `stomach −= x`, `alcohol += x`. Elimination keeps the existing zero-order rates (`model.ts:771-780`). With `plungeSobers = false` (Realistic and Hardcore), the swim and dive rates go back to 0.0028. The delayed hit makes chugging a trap.

Single impairment value, consumed by every system:
```
impair = smooth((alcohol − 0.1)/0.8) · drunkSeverity · (1 − 0.6·clarity)
clarity: on cold shock → max(clarity, shock); decays τ = 30 game s
coldPlunge(): if c.plungeSobers keep the current BAC drop (Relaxed/Normal); else only clarity.
```
Add `get impairment()` to `Sauna`, plus `src/impairment.ts` exporting a pure `impairmentChannels(s, body)`:
```ts
export type ScreenChannels = {
  blur: number        // px-equivalent 0..2.5
  doubleVision: number// uv offset 0..0.006
  ghost: number       // previous-frame blend 0..0.35
  chroma: number      // 0..0.003
  vignette: number    // 0..0.6
  tint: [number, number, number, number] // rgb + amount (heat red, cold blue, drunk amber, distress dark)
  saturation: number; brightness: number
}
```

| Channel | Formula | Source |
|---|---|---|
| blur | `max(stress·3, 0.6·impair² ·(1+0.3 sin 1.35t), heatOver·1.2)` | replaces `main.ts:1897-1919` |
| doubleVision | `0.006·smooth((impair−0.45)/0.4)·(0.6+0.4 sin 0.7t)` | new |
| ghost | `0.35·impair²` | new (trails when turning) |
| chroma | `0.003·impair` | new |
| vignette | `max(stress, 0.26·impair, shock·0.5, heatOver·0.4)` | `#veil` today |
| tint | heat `#a8300a` by `heatOver`; cold `#3a6ea8` by `clamp((20−Ts)/18)`; drunk `#6b3a12` | `main.ts:1929-1940` |

Rendering:
- One Babylon `PostProcess('impairment', fragment, [...uniforms], ['prev'], ...)` on `cam`, created lazily in `view.ts`.
- It is enabled only while any channel exceeds 0.01, so sober play costs nothing.
- Ghosting uses a ping-pong `RenderTargetTexture` copy at half resolution.
- At `quality === 0`, skip the post process and fall back to the existing CSS filter path (move that code into `applyCssScreen(channels)`).
- `#frost` and `#result` stay as DOM.
- Visuals only improve. The post-process is additive on top of the existing frame. The `saunaAir()` raymarch (`surface.frag:27-64`) and the `Effects` mist are untouched. The q0 fallback is today's CSS path, so no tier loses anything it has now. Every channel is scaled by the comfort sliders (section A8).

Control:
- Look lag: when `impair > 0.15`, mouse deltas (`view.ts:390-392, 525-527`) accumulate into a target yaw and pitch. The camera follows with the critically damped spring from section A7 (`ω = 30 − 22·impair` rad/s). Slight overshoot comes from `ζ = 1 − 0.35·impair`, which needs an underdamped variant.
- Drift: replace the single sine at `view.ts:731-734` with a 2-octave sum-of-sines noise, `n(t) = 0.6 sin(1.45t+φ1) + 0.4 sin(3.1t+φ2)`, times `0.25·impair`, applied to strafe.
- Stumble: Poisson events at rate `λ = 0.08·impair²·(sprint ? 2.2 : 1)` per second of movement:
  - 0.35 m lateral shove over 0.25 s (still validated by `floor.allowed`);
  - roll kick 0.06 rad;
  - footstep scuff;
  - near the stove (`dist < 1`) the shove is biased away from it.
  - At `impair > 0.85` with wet floor indoors (`s.wet > 0.4`), 20 % of stumbles become a slip: forced kneel for 1.5 s plus a toast.
- Aim jitter: the interaction ray in `hands.target()` gets `0.02·impair` rad of slow noise. The axe strike offset (`hands.ts:806-808`) gains `±0.06·impair`, so a drunk swing hits the gold zone less often and, with `chopInjury`, can hurt (section A5). The ladle target (section A7) gets the same noise as a spring disturbance, which makes drunk spills funny.
- `pace` (`model.ts:554-561`) becomes `1 − 0.16·smooth((impair−0.35)/0.65)`. Same curve, new input.

Physiology, all inside `stepBody` via `Traits.alcohol = impair`:
- Vasodilation: `SkBF + 15·alc`, and a weaker cold vasoconstriction (`×(1 − 0.6·alc)`). Perceived warmth is `+0.08·alc` (warmer feel, about 5 % higher at 60 s in a 90 °C room). Afterdrop is about 2× (section A2 table).
- Shivering `×(1 − 0.5·alc)`, so rewarming is slower.
- Heat limit `−0.3·alc`, and the "Ready to cool" chip shows +0.2 °C late when `impair > 0.5`: impaired self-assessment, the real danger.
- Cold beer heat sink (replaces `bodyHeat −= frac·0.14` at `model.ts:429`): `core −= frac·0.27` °C (0.5 L at 6 °C equals 65 kJ, ÷1.9 m², ÷ Cc).
- Hydration: `hydration = clamp(1 − sweatL/2.5 + 0.4·drinks − 0.25·alcoholDiuresis)`. Alcohol diuresis is already the bladder top-up at `model.ts:782-784`; count the same volume as fluid lost. Low hydration reduces `SWmax` (already through `sweatL`) and adds a "Thirsty" chip. That is a hook for a future water-jug prop.

Safety (only when the toggles allow):

| Hazard | Needs | Trigger |
|---|---|---|
| Sauna blackout | `heatRisk` | `impair > 0.7 && core > 39.3` → `s.blackout = 4` (reuses `model.ts:839-848` handling) |
| Drowning | `drownRisk && fatalRisk` | Diving while `shock > 0.3 && impair > 0.6`, more than 4 s under → danger "Drowning" |
| Vomit | `vomitEnabled` | `alcohol > 0.9` or `(impair > 0.6 && smell(pee/char) > 0.8)` → particle event reusing the `PeeSystem` ballistic pattern (IDEAS.md) and alcohol −0.15 |

### UX
- The alcohol stage row stays (`main.ts:881-890`) and gains a tiny "absorbing ↑" arrow while `stomach > 0.02`.
- Stage toasts already exist (`hands.ts:3101-3110`). Add "Careful: drunk + hot" once when `impair > 0.5 && core > limit`.

### Implementation steps
1. In `model.ts`: add `stomach`, `clarity`, `impairment`; change `drinkBeer`; split `coldPlunge` behind `c.plungeSobers`.
2. Create `src/impairment.ts` (pure channels) and `src/postfx.ts` (Babylon PostProcess plus the CSS fallback). In `main.ts:1886-1940`, replace the inline logic with `postfx.apply(impairmentChannels(s, s.body))`.
3. In `view.ts`: add the look spring, noise drift, stumble, and the slip in the movement block (`:690-736`).
4. In `hands.ts`: add aim jitter in `target()` and the axe offset.
5. In `body.ts`: alcohol coupling (already in the section A1 equations).

### Tests
- Absorption: after drinking 1 bottle, `alcohol < 0.1` at +2 s and `> 0.2` at +90 s.
- `impairment` is 0 when sober, monotonic in alcohol, and reduced by clarity.
- `plungeSobers = false`: `coldPlunge` leaves `alcohol` unchanged and sets `clarity > 0`. The existing `tests/pee.test.mjs:153-170` and `world.test.mjs:257+` run with the default (Relaxed: `plungeSobers = true`) and stay green.
- Body: drunk afterdrop is larger than sober for the same plunge, by at least 0.2 °C.
- Channels: every value is finite and inside its range for alcohol in [0, 1] and core in [35, 41].

---

## A5. Configurable difficulty

### Goal
Difficulty should be a bundle of granular modifiers, not the single Fun/Realistic switch. That way "easy, but logs are consumable" is a first-class choice, and every hazard can be toggled.

### Current state
- `modes()` (`main.ts:365-378`) offers Fun or Realistic.
- Switching sets five booleans at once (`main.ts:1265`) and resets the session.
- `c.realistic` silently controls finite wood (`model.ts:320, 959-961`), snow-melt water (`:308, 311, 972-980`), hunger (`:565, 766-770`), exposure (`:739`), HUD (`main.ts:903`) and props (`view.ts:936, 964-966`).
- Hazards (`fireRisk`, `airRisk`, `blackoutRisk`, `fatalRisk`) are separate switches at `main.ts:498-504`.
- `requireMatches` is a fitting (`main.ts:584`).

### Design
Keep `Config` flat, because `readConfig`, `sw()`, `choose()` and `change()` all assume flat primitive keys. Add keys and a preset table. All game code asks `rules(c)`, never `c.realistic`.

```ts
// src/difficulty.ts (pure)
export const difficultyNames = ['Relaxed', 'Normal', 'Realistic', 'Hardcore', 'Custom'] as const
export type DifficultyKeys = Pick<Config,
  | 'woodSupply' | 'waterSupply' | 'hunger' | 'requireMatches'
  | 'exposureRisk' | 'heatRisk' | 'fireRisk' | 'airRisk' | 'blackoutRisk' | 'fatalRisk'
  | 'drownRisk' | 'chopInjury' | 'coughEnabled' | 'vomitEnabled'
  | 'drunkSeverity' | 'plungeSobers' | 'bodyRate' | 'progressRate' | 'detraining' | 'hints'
  /* plus every per-feature key from section A8.1 except comfort sliders and hudBody */>

const relaxed: DifficultyKeys = {
  woodSupply: 0, waterSupply: 0, hunger: false, requireMatches: false, exposureRisk: false,
  heatRisk: false, fireRisk: false, airRisk: false, blackoutRisk: false, fatalRisk: false,
  drownRisk: false, chopInjury: 0, coughEnabled: true, vomitEnabled: false,
  drunkSeverity: 0.7, plungeSobers: true, bodyRate: 0.8, progressRate: 1, detraining: false, hints: true,
  /* section A8 keys, e.g. afterdrop: 0.6, coldShock: 0.5, loylyBite: 0.8, coldRate: 0.7, … */
}
const normal: DifficultyKeys = { ...relaxed, woodSupply: 1, exposureRisk: true, fireRisk: true,
  airRisk: true, chopInjury: 1, drunkSeverity: 1, bodyRate: 1 }
const realistic: DifficultyKeys = { ...normal, woodSupply: 2, waterSupply: 1, hunger: true,
  requireMatches: true, heatRisk: true, blackoutRisk: true, fatalRisk: true, vomitEnabled: true,
  plungeSobers: false }
const hardcore: DifficultyKeys = { ...realistic, drownRisk: true, chopInjury: 2, drunkSeverity: 1.4,
  bodyRate: 1.25, progressRate: 0.5, detraining: true, hints: false }
export const presets = [relaxed, normal, realistic, hardcore] as const

export function matchPreset(c: Config): 0 | 1 | 2 | 3 | 4   // 4 = Custom when nothing matches exactly
export function applyPreset(c: Config, p: 0 | 1 | 2 | 3): { needsNewSession: boolean }
export function rules(c: Config) {
  return {
    finiteWood: c.woodSupply > 0,      // rack depletes
    mustSplit: c.woodSupply === 2,     // rack starts empty, only splitting refills
    gatherWater: c.waterSupply === 1,
    hunger: c.hunger,
    exposure: c.exposureRisk,
    timeScale: 5 * c.bodyRate,
    heatSens: c.bodyRate, coldSens: c.bodyRate,
  }
}
```

New `defaults` entries in `model.ts:33-78`, each with its validation in `readConfig`:

| Key | Values | Meaning |
|---|---|---|
| `difficulty` | `0..4` | Last chosen preset; 4 = Custom (informational, recomputed with `matchPreset`) |
| `woodSupply` | `0` Endless, `1` Stocked rack, `2` Split your own | 1 = the rack starts at 23 and every log burns away. Refill by carrying ready logs from the outdoor stack (`yard().stack`); no axe needed. This is the user's "easy but consumable logs". |
| `waterSupply` | `0` Tap, `1` Gather/melt | Today's realistic water |
| `hunger` | bool | `appetite` system |
| `exposureRisk` / `heatRisk` / `drownRisk` | bool | Sections A2 and 4 |
| `chopInjury` | `0` off, `1` bruise, `2` bleeding | Glancing axe strike, see below |
| `coughEnabled` / `vomitEnabled` | bool | Stale air and bad smells feed cough; vomit as in section A4 |
| `drunkSeverity` | range 0..1.5 (presets 0.7 / 1 / 1.4) | Multiplies `impair` |
| `plungeSobers` | bool | Section A4 |
| `bodyRate` | `[0.8, 1, 1.25]` | Scales K and strain |
| `progression` + `progressRate` | bool + `[0.5, 1, 2]` | Section A3 |
| `detraining` | bool | Section A3 |
| `hints` | bool | "Ready to cool" chips, core tick, ladle aim glow |

Chop self-injury: in `hands.ts:806-830`, after `splitImpact`, compute a glancing blow:
```
glance = smooth((offset − 0.12)/0.1) · clamp(hit/25) · (1 + impair)
```
- If `chopInjury > 0` and `rand < 0.35·glance`, that is an injury.
- Level 1 (bruise): "Ouch! Glancing blow", a 0.3 s red flash, `pace × 0.8` for 10 s.
- Level 2 (bleeding): `bleed = max(bleed, 0.6·glance)`. Bleed decays at 0.01/s. Blood drops are painted through a new `trails.paintBlood`, a red sibling of `paintPee` (`view.ts:138-141`). Bleeding reduces `pace`.
- With `fatalRisk`, `bleed > 0.5` held for 30 s gives danger "Blood loss".
- A first-aid box prop (6d) stops bleeding.

`readConfig` migration (`model.ts:80-129`): add this after the existing generic pass.
```ts
if (data?.difficulty === undefined) {
  const legacyReal = data?.realistic === true
  Object.assign(c, presets[legacyReal ? 2 : 0])
  // Preserve every hazard switch the player had explicitly stored.
  for (const k of ['fireRisk', 'airRisk', 'blackoutRisk', 'fatalRisk', 'requireMatches'] as const)
    if (typeof data?.[k] === 'boolean') c[k] = data[k]
  if (!legacyReal) c.fatalRisk = false            // fatal was only reachable in realistic
  c.difficulty = matchPreset(c)
}
c.realistic = c.woodSupply === 2 && c.waterSupply === 1   // derived, kept only for old readers
```
Old Fun saves become Relaxed, with hazard switches kept. They become Custom if any hazard was on, and behaviour is unchanged. Old Realistic saves become Realistic, or Custom if hazards had been switched off.

UI:
- Replace `modes()` with four preset cards (`choices --cols:4`, an icon and a one-line blurb each) plus a "Customize" disclosure.
- The disclosure groups switches into Resources / Body / Hazards / Bodily / Progression, reusing `sw()` and `choose()`. Editing any switch flips the header to "Custom".
- Changes to `woodSupply`, `waterSupply` or `hunger` show "Applies to the next session" with a "Restart now" button (the current behaviour at `main.ts:1262-1274`). Body and hazard switches apply live.
- The design-panel Matches fitting (`main.ts:584`) stays as a shortcut to the same key.

### Tuning table

| | Relaxed | Normal | Realistic | Hardcore |
|---|---|---|---|---|
| Wood | Endless | Stocked rack, consumable | Split your own | Split your own |
| Water | Tap | Tap | Gather/melt | Gather/melt |
| "Ready to cool" at 90 °C dry | about 2.6 min | 2.1 | 2.1 | about 1.7 |
| 2 °C swim | strain hidden, no damage | strain shown, no death | Exposure at about 170 s | about 135 s |
| Heat stroke / drowning | off / off | off / off | on / off | on / on |
| Drunk effects | ×0.7 | ×1 | ×1 | ×1.4 |
| Cold plunge sobers | yes | yes | no (clarity only) | no |
| Axe | safe | bruises | bruises | bleeding |
| Progression | ×1 | ×1 | ×1 | ×0.5 + detraining |

### Implementation steps
1. Create `src/difficulty.ts` with `presets`, `matchPreset`, `applyPreset` and `rules`.
2. In `model.ts`: add the new defaults, validation lists and migration. Replace each `c.realistic` read with `rules(c).*`; there are 25 sites from `grep -n "c.realistic" src/*.ts`. Presets 0 and 2 must behave exactly as before.
3. `woodSupply === 1`: `start()` sets `rack = 23`, and `takeWood`/`act('wood')` decrement as in realistic. Add an outdoor "Carry logs from the woodpile" interaction at `yard().stack` that adds up to 4 carried (in `hands.ts`, next to the existing yard interactions).
4. In `main.ts`: the preset UI, the Customize block and `handle('preset-N')`.
5. Chop injury in `hands.ts` and `trails.paintBlood` in `trails.ts`.

### Tests (`tests/difficulty.test.mjs`)
- Migration: `{realistic:true, fatalRisk:false}` gives realistic resources, `fatalRisk === false`, `difficulty === 4`. `{}` gives `difficulty === 0` with the rack endless (`takeWood` succeeds with `rack = 0`).
- `matchPreset` after `applyPreset(p)` returns `p` for p = 0..3.
- `woodSupply = 1`: the rack starts at 23; after 4 `takeWood` calls it is 19; it fails at 0.
- Every existing test passes unchanged with `defaults` (Relaxed equals the old Fun).

---

## A6. Extensibility: definitions, environments, systems, editor, custom assets

### Goal
New saunas (barrel, tent, smoke sauna), new environments based on real places, new mechanics, an in-game editor and user pictures should all be data or modules, without editing the 2 000-3 800-line `main.ts`/`hands.ts` for each.

### Current state (hard-coding inventory)

| Hard-coded thing | Where |
|---|---|
| Rectangular room: front wall at `z = 2`, `rear = 2 − depth`, 2.65 m ceiling | `model.ts:143-199`, `room.ts:153-190`, `room.ts:170` |
| Room volume, duplicated 7× | `model.ts:197, 457, 496, 507, 545, 669, 1079` |
| Walkable area as rectangle exclusions per layout | `model.ts:203-258` |
| Stove, bucket and vent positions derived from width | `model.ts:146-149`, `room.ts:13-21` |
| Bench layouts `0/1/2` | `model.ts:172-186`, `room.ts:288-307` |
| Shader assumes the box room (`#define W room.x`, `R room.y`) and hand-placed bench AO | `surface.frag:16-17, 407-424` |
| Indoor/outdoor test | `view.ts:748` |
| Level = room preset + 4 yard points + creek z + seed | `levels.ts:3-20` |
| Yard offsets (stove = tub + 1.38, table = stump + (1.92, 0.42), stack = stump − 1.6 z) | `levels.ts:22-31` |
| Terrain formula and fixed walk bounds | `levels.ts:36-65` |
| Terrain and creek meshes at fixed extents | `outside.ts:46-47` |
| Trees around a fixed creek | `outside.ts:418-492` |
| Panoramas shared by all levels | `view.ts:104` |
| Season climate constants; sun without latitude | `model.ts:260-273` |
| One global water level; swimming = terrain below `waterline − 1.09` | `levels.ts:35`, `view.ts:750-752` |
| `yard(c.level)` called directly | 16× `hands.ts`, 4× `pee.ts`, 2× `effects.ts`, `barbecue.ts:11`, `outside.ts`, `room.ts:786`, `view.ts:116, 202` |
| Level props in shader uniforms | `site` = tub, `weatherFX.zw` = table (`view.ts:938-945`) |
| Fittings as Config booleans | `speaker`, `saunaGrate`, `saunaCigarettes`, `saunaBeer`, `towels`, `greenery`, `window` (`model.ts:47-56`, `main.ts:578-585`) |

### A6a. Layered definitions

The layers are: EnvironmentDefinition (the site or real place), LevelDefinition (an environment plus a sauna in a slot plus yard props plus scenario defaults) and SaunaDefinition (the building). All are JSON-serialisable and validated by pure `validate*()` functions that return error lists. Tests, the editor and import share those validators.

```ts
// src/defs/sauna.ts
export type Wall = 'front' | 'back' | 'left' | 'right'      // front = window side (+Z), as levels.ts:1 says
export type Shape =
  | { kind: 'cabin'; width: number; depth: number; height: number }        // today
  | { kind: 'barrel'; length: number; radius: number; endGlass: boolean }  // cylinder along X
  | { kind: 'tent'; width: number; depth: number; height: number }         // A-frame / pyramid
  | { kind: 'smoke'; width: number; depth: number; height: number; smokeHole: { x: number; z: number } }
export type StoveDef = {
  type: 'woodKiuas' | 'smokeKiuas' | 'electric' | 'tower'
  x: number; z: number; yaw: number
  stoneGrid: { nx: number; nz: number; pitchX: number; pitchZ: number; skip?: [number, number][] } // section A7
  power: number       // scales burn → air heating (model.ts:1105)
  stoneMass: number   // scales stone heat capacity (model.ts:1094-1096)
}
export type BenchDef = { tier: 'upper' | 'lower' | 'foot'; ax: number; az: number; bx: number; bz: number;
                         height: number; depth: number; curved?: boolean }
export type Opening = { wall: Wall; offset: number; width: number; height: number; sill: number }
export type PropPlacement = {
  id: string; kind: string                                    // catalog id
  mount: 'floor' | 'wall' | 'bench' | 'ceiling' | 'stove'
  x: number; y: number; z: number; yaw: number; wall?: Wall
  params?: Record<string, number | string | boolean>           // e.g. { image: 'asset:<sha256>', frame: 'birch' }
}
export type SaunaDefinition = {
  v: 1; id: string; name: string; author?: string
  shape: Shape; wood: 0 | 1 | 2; lampColor: number; lamps: number
  door: Opening; windows: Opening[]
  stove: StoveDef; bucket: { x: number; z: number }; vent: { wall: Wall; offset: number; y: number }
  benches: BenchDef[]; props: PropPlacement[]
}
```

Derived geometry, which replaces `dimensions()` and `walkArea()`:
```ts
// src/defs/layout.ts (pure)
export type Layout = {
  seats: Seat[]                                  // from benches, same 0.62 m spacing as model.ts:162
  interior(x: number, z: number): boolean        // replaces view.ts:748
  ceiling(x: number, z: number): number          // cabin: h; barrel: yc + sqrt(r² − (z − zc)²); tent: linear
  colliders: ({ kind: 'rect'; x: number; z: number; hx: number; hz: number } | { kind: 'circle'; x: number; z: number; r: number })[]
  volume: number; wallArea: number               // thermal model (replaces the 7 copies)
  door: { x: number; z: number; nx: number; nz: number }
  stove: StoveDef; bucket: { x: number; z: number }
  shaderParams: [number, number, number, number] // shape id + extents for surface.frag `room`
}
export function layoutOf(def: SaunaDefinition): Layout
export function walkArea(l: Layout, world: World): { allowed; spawn; landing }   // generic model.ts:203
```
Barrel specifics:
- Head clearance comes from `ceiling(x, z) − 1.75`. The player auto-crouches near the curved walls, reusing `knee` (`view.ts:767`).
- Volume is πr²L: a 2.4 m × 1.0 m barrel is about 7.5 m³, against 46 m³ for Inari. It heats much faster through the existing `Math.pow(46/vol, 0.52)` (`model.ts:1106`), which is an emergent barrel personality.
- Steam layering in the shader uses `y / ceiling(x, z)` instead of absolute y.
- Fog: `saunaAir()` (`surface.frag:27-64`) clips rays against the box `(−W, 0, R)…(W, 2.65, 2)`. Generalise only the clip: the box from `Layout` extents, with the height from `shaderParams`. Multiply sample density by a cheap inside-shape mask (cylinder test for the barrel). Steps, noise, drift, gusts and ceiling stratification stay exactly as they are, so a barrel's fog looks as good as the cabin's.

The smoke sauna is a mechanic module (6c), not just a shape:
- A long pre-heat with the smoke hole open.
- High `aromas.smoke` and low `oxygen` until it is aired (the "häkä" phase, honouring `airRisk`).
- Then a soft, long heat from a huge `stoneMass`.

### A6b. EnvironmentDefinition (real places)

```ts
// src/defs/environment.ts
export type Season = 0 | 1 | 2 | 3
export type SeasonClimate = {
  airMin: number; airMax: number   // °C night/day; outdoor = lerp(airMin, airMax, day)
  wind: number; gust: number       // m/s → body hc (section A2), weatherFX gusts
  snowCover: number                // 0..1 → snow props, barefoot penalty, collect() snow vs melt (model.ts:314)
  humidity: number                 // outdoor g/m³
  weather: { clear: number; snow: number; rain: number }   // weights used by 'Seasonal'
}
export type WaterBody = {
  id: string; kind: 'lake' | 'sea' | 'river' | 'creek' | 'pond'
  shape: { polygon: [number, number][] } | { polyline: [number, number][]; width: number }
  level: number                                   // surface y (today: waterline −0.42 everywhere)
  temperature: [number, number, number, number]   // °C per season → body Exposure
  ice: [number, number, number, number]           // 0..1; > 0.5 → only ice holes enterable
  current?: { dir: number; speed: number }        // swim drift
}
export type ColdSpot = {
  id: string; kind: 'iceHole' | 'jetty' | 'ladder' | 'shower' | 'snowbank' | 'bucketDump'
  x: number; z: number; yaw?: number; water?: string   // WaterBody id
}
export type Terrain =
  | { kind: 'procedural'; generator: 'creekValley'; params: { creek: number; seed: number } } // today's ground()
  | { kind: 'heightmap'; src: string; size: [number, number]; origin: [number, number]; range: [number, number] }
  | { kind: 'glb'; src: string; collision: { heightmap: string } | 'mesh'; surfaceMap?: Record<string, string> }
export type EnvironmentDefinition = {
  v: 1; id: string; name: string
  reference?: {                                    // optional real-world grounding
    place: string; region?: string; country?: string
    lat: number; lon: number; elevation?: number
    photos?: { file: string; author: string; license: string; url?: string }[]
    notes?: string
  }
  geo: { lat: number; lon: number; utcOffset: number }
  bounds: [number, number][]                       // walk polygon (replaces the yardClear box)
  terrain: Terrain
  water: WaterBody[]
  climate: [SeasonClimate, SeasonClimate, SeasonClimate, SeasonClimate]
  sky: { panoramas: [string, string, string, string]; fogColor?: number; sunTint?: number }
  vegetation?: { generator: 'boreal' | 'alpine' | 'urban' | 'none'; density: number; seed: number;
                 keepClear?: [number, number, number][] }
  audio?: { layers: { src: string; gain: number; seasons?: Season[]; hours?: [number, number];
                      weather?: ('clear' | 'snow' | 'rain')[] }[] }
  spawn: { x: number; z: number; yaw: number }
  saunaSlots: { id: string; x: number; z: number; yaw: number; ground?: number;
                maxFootprint: { w: number; d: number } }[]
  yardSlots?: { id: string; kind: 'stump' | 'tub' | 'stack' | 'table' | 'grill'; x: number; z: number; yaw: number }[]
  coldSpots: ColdSpot[]
  budgetMB?: number
}
```
Examples:
- A city rooftop: `terrain: heightmap` (flat), `water: []`, `coldSpots: [{kind:'shower'}, {kind:'bucketDump'}]`, `vegetation: 'urban'`, and a rooftop GLB.
- A mountain cabin: an alpine heightmap, `coldSpots: [{kind:'snowbank'}]` (rolling in snow is a cold `Exposure` with `h = 120` and `temp = air`), and a creek with `current`.

Sun from latitude replaces the cosine fit in `sky()` (`model.ts:260-273`):
```
dayOfYear = [15, 105, 196, 288][season]             // mid Jan / Apr / Jul / Oct
δ    = 23.44° · sin(2π(284 + dayOfYear)/365)
H    = 15° · (hour − 12)                            // solar hour; optional lon/utcOffset correction
elev = asin(sin φ · sin δ + cos φ · cos δ · cos H)
day  = smooth((elev + 6°)/12°)    gold = 1 − smooth(|elev|/8°)
```
At Inari (about 69° N) this gives a real polar night in winter (`day` stays near 0, with only a noon twilight) and the midnight sun in summer. It is free atmosphere. It sits behind a `realSun` flag until the panoramas and lighting are checked.

Migrating the current code, with identical output as the acceptance test:
1. `levels[0]` becomes `src/environments/lake-inari.ts`:
   - `terrain: {kind:'procedural', generator:'creekValley', params:{creek:-6.8, seed:351}}`. The `ground()`/`channel()` code moves verbatim into `src/terrain/creekValley.ts`.
   - `water: [{id:'creek', kind:'creek', shape:{polyline: channel() sampled every 0.5 m}, width: 1.66, level: -0.42, temperature: [1, 4, 16, 7], ice: [0.9, 0.3, 0, 0.1]}]`.
   - `climate[s].airMin = [-13,5,17,3][s] − 3` and `airMax = airMin + 7`, which exactly reproduces `outdoor` (`model.ts:271`).
   - `yardSlots` take today's `yard()` output: stump `(2.45, −6.8)`, tub `(−2.35, −7.3)`, stove `(−0.97, −7.3)`, table `(4.37, −6.38)`, stack `(2.45, −8.4)`.
   - `bounds` = the `yardClear` box (`|x| < 10.3`, `−12.5 < z < 3.12`).
   - `reference: { place: 'Lake Inari', country: 'FI', lat: 68.97, lon: 27.6 }` (approximate; verify before shipping).
2. `levels[1]` becomes `pine-lodge.ts` (fictional, no `reference`).
3. `levels.ts` becomes the level registry `{ id, name, environment, sauna, slot: 'main' }`. Room presets become built-in `SaunaDefinition`s produced by `cabinFromLegacy(width, depth, layout, wood, fittings)` from today's `dimensions()`/`furnish()` constants.
4. Add a `World` runtime object built in `view.rebuild()` (`view.ts:198-222`):
   ```ts
   type World = {
     env: EnvironmentDefinition; level: LevelDefinition; layout: Layout
     ground(x: number, z: number): number
     waterAt(x: number, z: number): { body: WaterBody; depth: number; temp: number } | null
     yard: Record<'stump' | 'tub' | 'stack' | 'table' | 'stove', { x: number; z: number }>
     climate(c: Config): SeasonClimate & { outdoor: number; wind: number }
   }
   ```
   It replaces `yard(c.level)` and `dimensions(c)` at the ~30 call sites. `Sauna.step(dt, c, world)`; tests use `legacyWorld(c)`.
5. Swimming at `view.ts:750-752` becomes `world.waterAt(p.x, p.z)?.depth > 1.09`. With ice above 0.5, only cold spots of kind `iceHole` within 0.8 m are enterable. The tub `site` and table `weatherFX` uniforms read from `world.yard`.
6. Config `level` stays numeric (built-ins first, then installed environments) because `readConfig` rejects strings (`model.ts:84-88`). Add string-enum support to `readConfig` (`typeof v === 'string' && allowed.includes(value)`) and move to `levelId` in the same change.

Authoring workflow (folder per environment):
```
public/environments/<id>/
  manifest.json          EnvironmentDefinition, paths relative         ≤ 50 KB
  heightmap.png          16-bit grayscale 513² or 1025²                 ≤ 1.5 MB
  surface.png            optional 8-bit splat (rock/grass/sand/snow)    ≤ 0.5 MB
  panorama-{0..3}.webp   2:1 equirect 4096×2048 q80                     ≤ 0.7 MB each
  scene.glb              optional props/buildings (meshopt/draco)       ≤ 8 MB
  audio/*.ogg            ≤ 60 s mono loops, 96 kbps                     ≤ 2 MB total
  CREDITS.md             photo / elevation / climate sources and licences
public/environments/index.json   [{ id, name, thumb, sizeMB }]
```
- Budget: 15 MB per environment (`budgetMB`). It is enforced by `tests/environments.test.mjs`, which stats the folder and validates the manifest.
- Lazy loading:
  - Built-ins are bundled TS modules, so they are testable offline.
  - Installed environments are fetched only when selected. `fetch(manifest)` comes first, then heightmap decoding (`createImageBitmap`, then `OffscreenCanvas`, then a `Float32Array` of heights).
  - The GLB loader is a dynamic `import('@babylonjs/loaders/glTF')`. That is a new dependency, kept out of the main chunk.
  - Panoramas load with progress. The level picker shows "Downloading 6.2 MB…".
- GLB materials: everything renders with the single `thermal light` ShaderMaterial (`view.ts:50-87`) for coherent fog, steam light and lamps. Imported meshes are re-materialed by naming convention: a material named `S_Rock`, `S_Pine`, `S_Wood` and so on maps to `Surface.Rock`/`Pine`/`Wood` through `surfaceMap`. Vertex colours are kept, and unknown materials fall back to `Surface.Rock`.
- Real-data recipe (a section in `ASSETS.md`):
  1. Pick a 120 × 120 m area.
  2. Export open DEM tiles (for example the National Land Survey of Finland open elevation data) and normalise them with `tools/heightmap.mjs`.
  3. Take climate normals (monthly min, max, wind and surface water temperature) from the national met service.
  4. Shoot or licence the panoramas.
  5. Credit everything in `CREDITS.md` and `reference.photos`.

### A6c. Mechanics as systems

Mechanics now live inside `Sauna.surroundings` (`model.ts:678-849`) and `hands.ts` (3 851 lines). New ones should plug in:
```ts
// src/systems/system.ts
export type SimContext = { s: Sauna; c: Config; world: World; rules: ReturnType<typeof rules>; emit(e: GameEvent): void }
export type GameEvent = { type: Activity | 'round' | 'plunge' | 'injury' | 'milestone' | (string & {}); data?: unknown }
export interface GameSystem<State = unknown> {
  id: string
  fields?: ConfigField[]                                    // contributes config keys + UI
  init(ctx: SimContext): State
  step?(state: State, dt: number, ctx: SimContext): void    // pure sim (Node-testable)
  frame?(state: State, dt: number, view: ViewContext): void  // Babylon visuals
  hud?(state: State, ctx: SimContext): HudRow[]
  persist?: { key: string; version: number; save(state: State): unknown; load(raw: unknown): State }
  onEvent?(state: State, e: GameEvent, ctx: SimContext): void
}
export const systems: GameSystem[] = [bodySystem, progressSystem, ladleSystem /*, smokeSauna, bleeding, vomit */]
```
`Sauna.step` keeps the core room thermal model, then runs `systems.forEach(sys => sys.step?.(...))`. `record()` (`model.ts:374-378`) becomes `emit()`, so scenarios, progress, audio and milestones all listen to one event bus.

Config schema, so a new option needs only one edit:
```ts
export type ConfigField =
  | { key: string; kind: 'bool'; default: boolean; label: string; group: string; rebuild?: boolean; newSession?: boolean }
  | { key: string; kind: 'range'; default: number; min: number; max: number; step: number; label: string; group: string }
  | { key: string; kind: 'enum'; default: number | string; values: readonly (number | string)[]; labels: string[]; label: string; group: string }
```
One `fields` array generates:

- `defaults` (`model.ts:33-78`);
- the clamp and enum lists (`:90-123`);
- `buildKeys` (`main.ts:1090-1103`);
- the Settings and Design rows (`main.ts:479-525, 552+`).

`Config` remains a flat typed object.

### A6d. In-game sauna editor

The entry point is the Design panel ("Sauna configurator", `main.ts:552+`). An "Edit layout" button pauses the sim (`s.paused`) and switches to an orbit or top-down editor camera.

- Tools:
  - Shape: kind and dimension sliders, live rebuild.
  - Benches: drag a segment on the floor grid; set tier and height (presets 0.4 / 0.8 / 1.1 m).
  - Stove: move, rotate, type.
  - Openings: door and windows on walls.
  - Props: place from the catalog.
  - Paint: wood tone and lamp colour (existing presets at `main.ts:566-571`).
- Snapping: 0.05 m floor grid and 15° rotation. Wall props snap to the wall plane (barrel: the surface normal). Bench props snap to the bench top on a 0.62 m seat lattice. Hold Alt to disable snapping.
- Live validation (red outline plus a reason), through `validateSauna(def)`:
  - Stove clearance ≥ 0.45 m from benches and walls.
  - A door-to-seat path exists (flood fill over `walkArea` on a 0.1 m grid).
  - Upper-bench head clearance ≥ 1.0 m (barrel: warning only).
  - Volume between 5 and 60 m³.
  - At most 40 props and 12 pictures.
- Undo and redo: each edit is an immutable command `{ label, apply(def): def }`. The stack holds 100 steps, on Ctrl+Z and Ctrl+Shift+Z. The rebuild is debounced to 120 ms while dragging, with a wireframe proxy shown during the drag.
- Prop catalog (`src/props/catalog.ts`):
  ```ts
  export type PropKind = {
    id: string; name: string; category: 'comfort' | 'light' | 'decor' | 'gear' | 'audio'
    mount: PropPlacement['mount']; footprint: [number, number]; fields?: ConfigField[]
    build(g: Batch, p: PropPlacement, def: SaunaDefinition): void          // merged static geometry
    dynamic?(scene: Scene, p: PropPlacement, m: Material): { dispose(): void; update?(dt: number): void }
    interactions?(p: PropPlacement): Interaction[]
  }
  ```
  The first entries migrate today's fittings: speaker (`speaker.ts`), grate (`barbecue.ts:9`), cigarette pack, beer shelf, towels, birch greenery, window, and oil shelf (`room.ts:18-60`). New entries: a thermometer/hygrometer readout prop (shows `s.air`, `s.humidity`), a sauna clock, a picture frame and a first-aid box. The legacy Config booleans become inputs to `cabinFromLegacy`.
- Storage:
  - `localStorage['sauna-designs-v1'] = { v: 1, active: id, designs: SaunaDefinition[] }`, under 200 KB, holds definitions only.
  - Images go to IndexedDB (6e).
  - Export: a `.sauna.json` download (`Blob` + `a[download]`), with an "Include pictures" option that inlines images as data URLs.
  - Import: a file input, then `validateSauna`, and a new id on conflict.

### A6e. Custom assets: picture frames

- Import flow: frame prop → "Choose picture…" → `<input type=file accept="image/*">`.
  - Reject files over 15 MB.
  - `createImageBitmap`, then downscale to a 1024 px long side in an `OffscreenCanvas`.
  - Encode `image/webp` q 0.85 (falling back to JPEG). If the result is over 400 KB, retry at q 0.7, then at 768 px.
  - SHA-256 the result for deduplication.
  - Store as a Blob in IndexedDB `sauna-assets/images`, keyed by hash.
  - The total quota is 25 MB, with a usage meter and "Remove unused pictures".
- Rendering: do not add one material per picture.
  - Add a `pictures` 2048² `DynamicTexture` atlas with 16 slots of 512² each.
  - Add a `pictures` sampler to the `thermal light` material (`view.ts:77-85`) and a `Surface.Picture` that samples the atlas with a per-vertex uv rect, following the `Surface.Tint` per-vertex precedent (`geometry.ts:7-47`).
  - Pictures then get the same lamp light, steam haze and condensation as the wood.
  - A subtle humidity sheen can come from `s.condensation`.
- Privacy: images never leave the device unless the user exports with pictures included.

### Refactor order (prerequisites first; each step mergeable and green)

| # | Refactor | Files | Size |
|---|---|---|---|
| R1 | `roomVolume()` used at the 7 duplicate sites | `model.ts` | S |
| R2 | `rules(c)` replacing the `c.realistic` reads | model, main, view, hands | S |
| R3 | Config field schema generating defaults, validation, buildKeys and rows | new `config.ts`, `model.ts`, `main.ts` | M |
| R4 | `body.ts` extraction (section A1) | `model.ts` | M |
| R5 | `World` object replacing `yard()`/`ground()`/`waterline` call sites; climate into `sky()` | levels, outside, view, hands, pee, effects, barbecue, room | L |
| R6 | `EnvironmentDefinition` for the two built-ins, plus a legacy-equivalence test | new `defs/`, `environments/`, `levels.ts` | M |
| R7 | `SaunaDefinition` + `layoutOf` (cabin only); generic `walkArea`; `furnish(def)` | model, room, view, frag uniforms | L |
| R8 | Systems registry and event bus (`record` → `emit`) | model, scenarios, main | M |
| R9 | Prop catalog; migrate fittings | room, speaker, barbecue, main | M |
| R10 | Barrel shape (layout, furnish, shader `ceiling()`, auto-crouch) | defs, room, frag, view | L |
| R11 | Editor UI, undo, storage, import/export | new `editor/`, main | L |
| R12 | Asset store and picture atlas | new `assets.ts`, view, geometry, frag | M |
| R13 | Heightmap and GLB environment loaders, plus a manifest validator | new `defs/load.ts`, outside | L |

### Tests
- `tests/layout.test.mjs`:
  - For widths {3.4, 4.4, 6.4} × depths {3.6, 4, 6} × layouts {0, 1, 2}, `layoutOf(cabinFromLegacy(...)).seats` deep-equals `dimensions(c).seats`.
  - `walkArea.allowed` agrees with the legacy function on a 5 cm grid.
- `tests/environment.test.mjs`:
  - The Lake Inari env reproduces the old `sky().outdoor` for 4 seasons × 24 hours with `realSun` off.
  - `ground` is identical on a 1 m grid.
  - `waterAt(x, z) != null` matches `ground < waterline − 1.09`.
- Barrel: volume = πr²L ± 1 %; `ceiling` at the axis = 2r; head clearance on a seat ≥ 0.9 m.
- `validateSauna`: a stove touching a bench gives an error; a seat walled off gives an error.
- Editor reducer: apply then undo is deep-equal; the 101st command evicts the oldest.
- Assets (pure helpers): `fitWithin(4000, 3000, 1024)` gives `[1024, 768]`; the quota rejects at 25 MB.
- Manifest validator: a fake 20 MB file list fails the budget; a missing panorama is an error.

---

## A7. Ladle steering and water physics over the stove

### Goal
Near the stove, the player steers the ladle (kauha) smoothly over the stones with the mouse and controls the pour by holding LMB. Water falls as a believable stream, hits individual stones, and boils off in proportion to how hot that spot is. Steam rises from where it actually landed. It must feel tactile and cost less than 0.3 ms per frame.

### Current state
- **Held ladle:** a mesh built in `hands.ts:120-147` (bowl, brass cup `head` pivoted with `rotation.x = −0.34`, and a `surface` water disc). While holding `'water'`, the only targets are "Pour N ml" at the stove (`hands.ts:1717-1727`, sphere at `(sx, 1.09, sz)`, r 0.59, reach 2.1) and "Return water".
- **Pour:**
  - `command('pour')` calls `s.act('pour')` (`model.ts:984-1008`), which sets `amount` and `pourAge = 0` and clears `holding` (`hands.ts:576`).
  - From then on everything is scripted. `effects.ts:328-345` flies the prop ladle from bucket to stove. `effects.ts:699-735` draws a canned parabola (220 billboard samples from a fixed `x = sx + 0.13`) and 98 splash beads.
  - `model.ts:1109-1126` feeds the film through `flow(pourAge)` over 0.86-1.59 s. Boil rate is `min(film, max(0, stones−98)·2.65·dt)` for the whole pile.
  - Audio is a pre-scheduled `cue('pour')` (`audio.ts:166-172`).
- **Stones:** a 7×5 two-layer pile at a pitch of 0.118 × 0.142 m with the flue gap (`room.ts:511-530`). Thermally it is one scalar, `s.stones`.
- **Input:**
  - Pointer-locked `mousemove` rotates the camera directly (`view.ts:372-393`).
  - LMB starts `pen()`/drag (`view.ts:480-497`).
  - RMB zooms when no offhand item is held (`view.ts:437-461`).
  - The wheel calls `hands.adjust()` (`view.ts:631-637`).
- **Reference for a stream with hits:** `pee.ts` (ballistic parcels, stone hit test `pee.ts:365-375`, continuous sizzle voice `audio.ts:301-307`). It allocates objects and uses `splice` (`pee.ts:315-330`). The ladle must not copy that.
- **Fog:** the volumetric `saunaAir()` raymarch (`surface.frag:27-64`) reads `steamLayers` (ceiling, mist, vent, quality) and `sim.z` (`s.steam`).

### Design

#### A7.1 Pour mode (enter, exit, input split)
- **Enter** when all of these hold: `hands.active && holding === 'water' && s.loaded > 0`, horizontal eye-to-stove distance < 1.55 m, and the look ray passes within the pile AABB expanded by 0.25 m (half-extents 0.46 × 0.38 around `(sx, sz)`). `pm` (mode blend) eases 0→1 with `1 − exp(−10·dt)`, so the ladle glides from the hand pose to hover in about 0.3 s.
- **Exit** (hysteresis):
  - distance > 1.8 m;
  - the look direction is more than 35° from the pile centre for 0.4 s;
  - Q (return water);
  - ladle empty plus 0.6 s drip tail.
  On exit, `pm` eases back to the hand pose.
- **E** stays "Quick pour". It runs the same physics with an auto-steered S-path across the hottest cells. That keeps accessibility, touch and panel-button pours working through one code path.
- **Mouse split** (pointer-locked, `view.ts:372-393` calls `ladle.input(mx, my)` first and applies only the returned remainder to the camera):
  ```
  du = mx·0.0011·sens·lookScale ,  dv = −my·0.0011·sens·lookScale     (metres in stove plane; u = cam right, v = cam forward projected on XZ)
  r  = max(|tu|/0.46, |tv|/0.38)                                       normalised target radius
  outward = sign(du)==sign(tu) (per axis)
  f  = outward ? smoothstep(0.7, 1.0, r) : 0
  ladle target += (1 − f)·d ;  camera gets f·d/0.0011 px back (normal look)
  target clamped to r ≤ 1.15 with a rubber-band pull back to 1.0 (ω 8)
  camera assist: if tip screen offset > 22 % of half-viewport, yaw/pitch ease toward it at 2.5/s (ladleAssist)
  ```
  Moving inward always moves the ladle, and pushing past the edge turns the head. There is no mode key and no fight with the camera.
- **Buttons:**
  - LMB in pour mode means "tilt / pour". It is checked in `canvas.onpointerdown` before `pen()`, and does not trigger window drawing.
  - RMB stays zoom. It is useful for aiming, and `lookScale()` already scales the mouse sensitivity.
  - Wheel adjusts the hover height from 0.15 to 0.45 m inside `hands.adjust`. Higher means a longer fall, more breakup and wider splash.

#### A7.2 Ladle motion
A frame-rate-independent, critically damped spring with exact integration:
```ts
export type Spring = { x: number; v: number }
export function critStep(s: Spring, target: number, w: number, dt: number) {
  const d = s.x - target, e = Math.exp(-w * dt), k = (s.v + w * d) * dt
  s.x = target + (d + k) * e
  s.v = (s.v - w * k) * e
}
// Underdamped (slosh/wobble), sub-stepped semi-implicit at ≤ 1/240 s:
export function dampedStep(s: Spring, target: number, w: number, zeta: number, dt: number)
```

| Channel | Spring | ω (rad/s) | ζ | Notes |
|---|---|---|---|---|
| Tip position u, v | crit | 16 | 1 | settles in about 0.3 s; feels weighty, not laggy |
| Hover height | crit | 10 | 1 | wheel steps of 0.03 m |
| Roll (tilt toward motion) | crit | 12 | 1 | target `clamp(−0.55·u̇, ±0.30)` rad |
| Pitch lean | crit | 12 | 1 | target `clamp(0.40·v̇, ±0.22)` rad |
| Pour tilt (cup) | damped | 10 | 0.7 | LMB → target 1; release → 0; small overshoot reads as slosh |
| Water disc slosh | damped | 14 | 0.35 | driven by tip acceleration, purely visual |

Flow from tilt and fill:
```
fill      = loaded / capacity                     (capacity = c.dose)
lip       = 0.18 + 0.40·(1 − fill)                (fuller ladle spills sooner)
Q (ml/s)  = 320 · smoothstep(lip, 1.0, tilt) · (0.35 + 0.65·sqrt(fill))
```
Drunk impairment adds slow noise to the target: `±0.03·impair` m at 0.7 Hz (section A4). At high BAC, spills off the pile onto the floor are fun, and `s.wet` rises.

#### A7.3 Water stream (pooled, zero allocation)
```ts
export class StreamPool {            // all arrays allocated once in the constructor
  readonly n: number                 // 128 / 96 / 48 by steamQuality 2/1/0
  x; y; z; vx; vy; vz; age; ml: Float32Array
  flags: Uint8Array                  // 1 alive, 2 broken-into-drop
  head = 0                           // ring index; overwrite oldest
  emit(px, py, pz, vx, vy, vz, ml, drop: boolean): void
  step(dt: number, grid: StoneGrid, onHit: (cell: number, ml: number, speed: number, x: number, z: number) => void): void
}
```
- **Emission:** a fixed 90 Hz accumulator while Q > 0. The spawn position is interpolated between the previous and current lip position by sub-step fraction, so there are no gaps during fast swipes. Velocity = `0.85·lipVelocity + lipDir·(0.25 + 0.55·tilt) + jitter(0.03)`. `ml = Q/90`.
- **Integration:** semi-implicit Euler with `v.y −= 9.81·dt`, `v *= 1 − 0.35·dt`, `p += v·dt`. One sub-step when dt ≤ 1/50, otherwise two.
- **Breakup:** below 70 ml/s, emission becomes "glug" (30 Hz with random gaps) and parcels are drops. At higher flow, a parcel flags as a drop once it has fallen more than `0.35·(Q/320 + 0.3)` m.
- **Hit test, analytic** (no physics engine, no raycast):
  - Map `(x, z)` to the cell `i = round((x − sx)/0.118) + 3`, `j = round((z − sz)/0.142) + 2`.
  - If the cell exists and is unmasked and `y ≤ top[cell]`, it is a stone hit. Interpolate the crossing on the segment for the splash point.
  - Otherwise test the stove-body AABB (steel, temperature `0.6·stones`); otherwise the floor `y ≤ 0.02` (floor puddle → `s.wet`, `trails`); otherwise the bucket circle (reuse `pee.ts:376-379` geometry; splashes back into the bucket and `unscoop`s the volume).
- `top[]` is captured at build time: `furnish()` already places each rock with the seeded `rand` (`room.ts:511-530`). Record `max(y + ry)` per `(i, j)` there and return it in `props.stoneTops`.
- **Splash pool:** a ring of 48 (16 at low quality). Each hit spawns 2-4 beads, speed `0.6-1.2·√(impact/3)` m/s, in a hemisphere. On hot cells the beads die quickly as micro-puffs.
- **End drip:** when `loaded` reaches 0, 4 drops at +0.18, +0.4, +0.75 and +1.2 s (5 ml total from the retained film), and the water disc shrinks to nothing.
- **Rendering:** reuse the existing `Effects` billboard batch (`effects.ts:248-326`, one mesh, `updateVerticesData` already runs every frame at `:893-894`), with water type −1 as today (`:706-716`).
  - Each live parcel draws one billboard, plus a midpoint between consecutive parcels when their emit gap is < 1.5/90 s (quality ≥ 1), which reads as a continuous ribbon.
  - Radius `r = (0.0035 + 0.0095·√(Q/320))·√(v0/|v|)`, so the stream thins as it accelerates (continuity).
  - This adds 0 draw calls and 0 materials. The canned stream at `effects.ts:699-735` stays only as the fallback when `ladleSteer` is off.

#### A7.4 Stones as a heat grid
```ts
export class StoneGrid {             // pure, src/ladle.ts
  readonly nx = 7; readonly nz = 5; readonly pitchX = 0.118; readonly pitchZ = 0.142
  cx = 0; cz = 0                     // stove centre (sx, sz)
  top = new Float32Array(35)         // stone top y per cell (from furnish)
  mask = new Uint8Array(35)          // 0 where room.ts skips (j>0 && |i|<=1 → flue)
  profile = new Float32Array(35)     // static: +25 °C centre ring … −30 °C corners (fire below)
  deficit = new Float32Array(35)     // °C surface cooling below bulk (≥ 0)
  film = new Float32Array(35)        // ml standing on the cell
  boil = new Float32Array(35)        // ml/s last step (fx/audio)
  cellTemp(i: number, bulk: number) { return bulk + this.profile[i] - this.deficit[i] }
  addWater(i: number, ml: number) { this.film[i] += ml }
  step(dt: number, bulk: number, lit: boolean): number   // returns ml boiled this step
}
```
Per step (35 cells, branch-light):
```
for i with mask:
  T     = bulk + profile[i] − deficit[i]
  b     = min(film[i], max(0, T − 98)·K_CELL·dt)        K_CELL = 0.33 ml/(°C·s)
  film[i]    = (film[i] − b)·exp(−0.44·dt)               same drain as model.ts:1118
  deficit[i] += b·COOL_PER_ML                            COOL_PER_ML = 2.2 °C/ml
  boil[i] = b/dt ; total += b
diffuse:  deficit[i] += 0.6·dt·(mean(neighbour deficits) − deficit[i])
recover:  deficit[i] *= exp(−dt / (lit ? 4 : 9))         heat flows back from the masonry core
bulk drain: model subtracts total·0.147 °C (unchanged, model.ts:1119) + recovered·0.02
```
What the numbers mean:

- One cell at 350 °C boils up to about 83 ml/s.
- Dumping 300 ml/s on one spot drives that cell to about 150 °C within about 0.5 s. Most of the water then drains away: little steam, plus a "dead stone" hiss.
- Sweeping over 8 cells gives about 660 ml/s of capacity, so almost everything flashes to steam. That matches the old whole-pile rate (`max(0, 350−98)·2.65 ≈ 668 ml/s`). Skilled pouring equals the legacy result, and sloppy pouring is worse.
- The centre ring is hotter, which rewards aiming.

Integration with the existing systems. `Sauna.step` (`model.ts:1109-1126`) changes like this:
- `add` (ml arriving this step) comes from stream hits instead of `flow(pourAge)`. `boiled = grid.step(...)`. `film` becomes the sum of cell films (kept as a getter for any readers).
- Everything downstream is unchanged:
  - `vapour += boiled·3.4/vol`, `steam`, `ceilingSteam`, `mist`, `condensation`, `wet`;
  - `aromas` through `pourMix`. Partial pours take `take(loadedMix, ml/loaded)` per emitted parcel, so oils still perfume.
  - `record('steam')`.
  - `streak` counts a ladle as "perfect" when at least 70 % of it boiled and the stones and air are in range, as `model.ts:1000` does now. A bonus toast "Artful löyly" fires when 6 or more cells were used.
- `steamSource` is the boil-weighted centroid of the cells. It feeds:
  1. the section A1 delay ring, so the felt löyly wave comes from where you poured, with travel delay to your head;
  2. the `Effects` plume origin (`effects.ts:800-813` currently fixed at the stove);
  3. a new `plume` vec4 uniform `(x, z, strength, age)` that adds a localised density bump inside the existing `saunaAir()` loop:
     ```
     local += plume.z·exp(−3·length(q.xz − plume.xy))·smoothstep(0.9, 1.6, q.y)
     ```
     This adds one term and does not change the steps, noise, drift or stratification.

#### A7.5 Feedback
- **Hiss audio:** a continuous `pourSizzle` voice modelled on `peeSizzle` (`audio.ts:301-307`): noise into a band-pass, driven only with `setTargetAtTime`.
  - `gain = min(0.75, 0.1 + boilRate/140)`.
  - Band centre `1400 + 9·(T_hit − 100)` Hz, clamped to 1400..4800, so hotter stones give a brighter hiss.
  - Crackle ticks at Poisson rate `0.02·boilRate` when `T_hit > 220`.
  - Cold or dead cells switch to a low "trickle" splash.
  - A wood creak on tilt onset.
  - The pre-scheduled `cue('pour')` is used only by the legacy path.
- **Steam puffs:** `Effects.cloud` puffs (`effects.ts:800-813`) spawn at boiling cells, picked from the cumulative `boil[]` distribution with a preallocated scratch array. Size scales with `√boilRate`. They rise into `ceilingSteam`/`mist`, which the `saunaAir()` raymarch already renders. Nothing is replaced.
- **Aim glow:** a uniform `ladleAim = (x, z, radius 0.07, intensity pm·hints)` drives a soft ring in the rock shading of `surface.frag`: warm orange over hot cells, dull blue-grey over cells below 120 °C (from the grid).
- **Wet and hot stones:** an 8×8 `RawTexture` (R = deficit/200, G = film/20) is uploaded at most at 15 Hz, only while the grid is dirty. Wet stones darken, and dry hot stones keep their glow.
- **Micro-shake:** on a boil burst, `0.0025·clamp(boilRate/150)` rad of 18 Hz filtered noise, decaying over 0.25 s. Scaled by the comfort slider `fxShake` and by `c.motion`. The ladle handle buzzes 2 mm.
- **Water disc:** the `surface` mesh scales with fill and tilts with the slosh spring.
- **Refill:** when empty, keep `holding = 'ladle'` (a new item state) instead of clearing it at `hands.ts:576`. Looking at the bucket exits pour mode and the existing scoop interaction (`hands.ts:1745-1768`) fills it again. That is a tight loop with no walking.
- **Hint line** (`hints`): "Hold LMB pour · Move steer · Wheel height · E quick pour · Q return".

#### A7.6 Update loop (per frame, inside `hands` update)
```ts
function updateLadle(dt: number) {
  const want = canEnterPourMode()                     // proximity + look + loaded
  pm += ((want ? 1 : 0) - pm) * (1 - Math.exp(-10 * dt))
  if (pm < 0.001 && !pool.anyAlive && grid.sleeping) return          // LOD early-out
  // 1. springs (exact, dt-independent)
  critStep(su, tu + noiseU(impair), 16, dt); critStep(sv, tv + noiseV(impair), 16, dt)
  critStep(sh, hoverH, 10, dt)
  critStep(roll, clamp(-0.55 * su.v, -0.3, 0.3), 12, dt)
  dampedStep(tilt, pourHeld ? 1 : 0, 10, 0.7, dt)
  // 2. pose the existing bowl/head meshes (blend hand pose ↔ hover pose by pm)
  lipWorld(scratchLip); lipVel.set((scratchLip − prevLip)/dt)
  // 3. flow + emission
  const Q = flowRate(tilt.x, s.loaded, c.dose)
  emitAcc += dt * 90
  while (emitAcc >= 1 && Q > 0 && s.loaded > 0) { emitAcc--; emitParcel(Q / 90) ; s.pourFrom(Q / 90) }
  // 4. stream → hits → grid
  pool.step(dt, grid, onHit)      // onHit: grid.addWater; splash.emit; s.pourHit(ml, cell)
  splash.step(dt)
  // 5. fx/audio params (no allocations)
  sound.pour(Q, hitTemp, boilRate); shake.kick(boilRate)
  // 6. drip tail / exit
}
// Sauna.step(dt): boiled = grid.step(dt, stones, lit) → existing vapour/aroma/steam code
```

#### A7.7 Performance budget

| Item | Cap (q2 / q1 / q0) | Cost target |
|---|---|---|
| Stream parcels | 128 / 96 / 48 | < 0.03 ms |
| Splash beads | 48 / 32 / 16 | < 0.01 ms |
| Grid | 35 cells; sleeps when every film < 0.05 and deficit < 0.5 | < 0.005 ms |
| Billboards written | ≤ 300 of the existing 2 600 | < 0.05 ms (shared upload) |
| Wet texture | 8×8, ≤ 15 Hz, only when dirty; off at q0 (uniform glow only) | ≈ 0 |
| Draw calls / materials added | 0 / 0 | — |
| Total | | **< 0.15 ms typical, < 0.3 ms worst** |

- Allocations: none per frame. Typed arrays, preallocated `V` scratch objects, no closures in loops.
- LOD: outside pour mode with no live parcels, the system returns at the top. While the scripted quick pour runs, it uses the same pool.
- Mobile and touch: the "Pour" hold button replaces LMB, a thumb-drag on the right half steers (same split), and the q0 caps apply.
- Visuals only improve. No quality is taken from `saunaAir()` (steps, noise, gusts, stratification stay as in `surface.frag:27-64`) or from the `Effects` mist. Savings come only from pooling, early-outs and sleeping.

### Implementation steps
1. Create `src/ladle.ts` (pure): `critStep`, `dampedStep`, `flowRate`, `splitLook`, `StreamPool`, `SplashPool`, `StoneGrid`, `cellAt`, `intersectSegment`.
2. In `room.ts:511-530`: record `stoneTops` and the mask while building the pile, and return them in `props`.
3. In `model.ts`:
   - `grid: StoneGrid`;
   - `pourFrom(ml)` (decrements `loaded`, takes the mix share);
   - `pourHit(ml, cell)`;
   - `boiled` from the grid;
   - `steamSource`.
   Keep `act('pour')` as quick pour, which pushes an auto-path into the same pool.
4. In `hands.ts`:
   - pour-mode state and the ladle springs;
   - the bowl/head pose blend (`hands.ts:120-147` meshes);
   - the `'ladle'` empty-holding state;
   - hint text;
   - `adjust()` handles height.
5. In `view.ts`:
   - the mouse split (`:372-393` and `:500-528`);
   - LMB routing before `pen()` (`:480`);
   - micro-shake added to `smokeCamPitch`/`Roll` (`:804-829`).
6. In `effects.ts`: draw the pool parcels and splash beads, move the plume origin, push the `plume` uniform. Gate the canned stream behind `!c.ladleSteer`.
7. In `audio.ts`: the `pourSizzle` voice and `pour(Q, T, boil)`.
8. In `surface.frag`/`view.ts`: the `ladleAim`, `plume` and `stoneHeat` sampler, plus the one-term `saunaAir` addition.

### Tests (`tests/ladle.test.mjs`)
- `critStep`: one step of 0.1 equals ten steps of 0.01 within 1e-9. No overshoot from rest toward a step target. Converges within 1 % in 0.3 s at ω 16.
- `dampedStep` with ζ 0.7 overshoots by 2-10 %.
- `flowRate`: 0 below the lip threshold; monotonic in tilt; a full ladle starts pouring at a lower tilt than a half-empty one.
- Grid:
  - 200 ml on one cell at 350 °C boils less within 2 s than 200 ml spread over 8 cells (by at least 30 %).
  - Stones at 90 °C give zero boil.
  - The deficit recovers to below 10 % in 12 s when lit.
  - Masked flue cells never receive water.
- Stream: a parcel dropped from 0.3 m above a cell hits at `t ≈ √(2·0.3/9.81)` within 5 % on that cell. A parcel off the pile is reported as floor or steel, not stones. The pool never grows: after 10 000 emits it is still `n` long.
- `splitLook`: inward deltas give the ladle 100 %; at r = 1 outward deltas give the camera 100 %.
- Integration: steering a full 200 ml ladle across the pile in `Sauna` produces vapour within ±15 % of the legacy `act('pour')` result at equal stones. Keep the old `tests/sauna.test.mjs` pour tests on the legacy path (`ladleSteer: false`).

---

## A8. Per-feature toggles, intensities and the body HUD

These rules apply to every section.

- Every new simulation effect has its own Config key: on/off, plus an intensity where that makes sense.
- Difficulty presets (section A5) only write these keys. Any manual edit turns the header to "Custom".
- Comfort sliders are never touched by presets.
- All keys live in the section A6c field schema, so `defaults`, `readConfig` validation and the UI rows are generated from one place.

### A8.1 Config keys

| Section | Key | Type | Default | Notes |
|---|---|---|---|---|
| 1 Heat | `bodyModel` | bool | `true` | false = legacy `bodyHeat` lag (`model.ts:706-718`) |
| 1 | `bodyRate` | enum 0.8 / 1 / 1.25 | `1` | K = 5·bodyRate |
| 1 | `loylyBite` | range 0..1.5 | `1` | Scales condensation heat and the burst; 0 = off |
| 1 | `sweatFatigue` | bool | `true` | `SWmax` drop with `sweatL` |
| 1 | `overheatFx` | bool | `true` | Pace, red edge and heartbeat when over the limit |
| 1 | `heatRisk` | bool | `false` | Heat exhaustion blackout and heat stroke |
| 2 Cooling | `afterdrop` | range 0..1.5 | `1` | Scales the post-exit core drain (Kcs after cold) |
| 2 | `glow` | range 0..1.5 | `1` | Warm rebound weight |
| 2 | `coldShock` | range 0..1.5 | `1` | Shock magnitude; 0 = off |
| 2 | `windChill` / `wetChill` | bool | `true` / `true` | Wind hc term / wet-skin evaporation |
| 2 | `exposureRisk` | bool | `false` | Strain shown as a danger, Exposure death needs `fatalRisk` |
| 2 | `coldRate` | range 0.5..1.5 | `1` | Strain multiplier |
| 3 Progress | `progression` | bool | `true` | Track rounds and XP |
| 3 | `progressRate` | enum 0.5 / 1 / 2 | `1` | XP multiplier |
| 3 | `adaptationFx` | bool | `true` | Apply heatA/coldA to physiology (off = stats only) |
| 3 | `detraining` | bool | `false` | |
| 4 Drunk | `drunkSeverity` | range 0..1.5 | `1` | Master multiplier on `impair` |
| 4 | `drunkVision` / `drunkControl` / `drunkBody` | range 0..1.5 | `1` / `1` / `1` | Channel intensities |
| 4 | `drunkStumble` | bool | `true` | Stumble and slip events |
| 4 | `absorptionDelay` | bool | `true` | Stomach buffer; off = instant, as today |
| 4 | `plungeSobers` | bool | `true` | Legacy BAC drop on plunge |
| 4 | `drownRisk` / `vomitEnabled` | bool | `false` / `false` | |
| 5 Difficulty | `difficulty`, `woodSupply`, `waterSupply`, `hunger`, `chopInjury`, `coughEnabled` | see section A5 | | |
| 7 Ladle | `ladleSteer` | bool | `true` | false = legacy scripted pour |
| 7 | `ladleSens` | range 0.5..2 | `1` | Steering sensitivity |
| 7 | `ladleAssist` | enum 0 / 1 / 2 | `1` | Camera follow off / soft / strong |
| 7 | `stoneGrid` | bool | `true` | false = uniform pile (whole-pile boil) |
| Comfort (not in presets) | `fxShake`, `fxBlur`, `fxSway`, `fxDoubleVision`, `fxTint` | range 0..1 | `1` | Multiplies the screen channels (section A4) and the ladle shake; `motion = false` still forces sway and shake to 0 |
| HUD | `hudBody` | enum 0 / 1 / 2 | `1` | Minimal / Standard / Detailed (numbers) |
| HUD | `hints` | bool | `true` | Chips with actions, aim glow, threshold tick |

### A8.2 HUD representation
Everything extends `vital()` and `badges` in `main.ts:847-935`. Add an optional trend argument (`↑`, `↑↑`, `↓`, `↓↓`) from a 2 s EMA of the derivative: thresholds ±0.4 %/s and ±1.5 %/s. Rows fade in over 300 ms and fade out 3 s after their condition clears (CSS opacity transition on `.vRow`), so nothing pops.

| Row / element | Shows | Appears | Detail level |
|---|---|---|---|
| Warmth (existing) | Perceived warmth %, trend arrow, tick at "Ready to cool". Label morphs: Warmth → Warm through → Ready to cool → Overheating | always in Explore | Detailed adds `core 38.2° · skin 40°` |
| Cold (replaces `main.ts:914-924`) | Strain %, arrow. Label Chilled / Cold / Freezing | strain > 0.1 or skin < 20 °C | |
| Hydration | `1 − sweatL/2.5` adjusted | below 70 % | Detailed: litres sweated |
| Alcohol (existing) | Stage, %, "absorbing ↑" while `stomach > 0.02` | alcohol ≥ 0.05 | Detailed: ‰ estimate |
| Round meta line | `Round 2 · Heat 34% · Cold 21%` | after the first heat phase of a session | |
| Body detail popover (hold Tab or tap the Warmth row) | Core, skin, sweat rate, heat dose, adaptation, what is driving each (for example "Löyly: +210 W") | on demand | |

Chips (`badges`): plain language, giving the cause and then the action. At most 2 are visible, ordered by priority. Each shows for at least 2 s.

| Chip | Cause, then action | When |
|---|---|---|
| Overheating | "Body over limit, leave the sauna now" | core ≥ limit + 0.5 |
| Ready to cool | "Warm through, step out or take a dip" | core ≥ limit |
| Löyly hit | "Steam condensing on skin" | Cond > 80 W/m², 2 s |
| Cold shock | "Breathe, don't dive yet" | shock > 0.3 |
| Afterdrop | "Core still cooling, towel up or warm up" | core falling and skin rising after cold |
| Glow | "Nice round, enjoy it" | glow > 0.4 |
| Shivering | "Get dry and warm" | Shiv > 60 |
| Drunk + hot | "You'll feel the heat late" | impair > 0.5 and core > limit − 0.3 |
| Thirsty | "Lost 1.2 L sweat" | hydration < 0.6 |
| Dead stones | "Water pooling here, aim at hotter stones" | ladle hits a cell < 120 °C with film > 10 ml |
| Bleeding | "Glancing axe blow, use the first-aid box" | bleed > 0 |

Toasts are events only, through the existing `toast()` (`main.ts:140-146`):

- "Round 3 complete · +0.9 heat · +1.1 cold".
- An adaptation level-up every 10 %.
- Milestones.
- A first-time explainer for afterdrop and glow, shown once ever and stored in progress `milestones` as `tip-*`.
- An exposure warning at strain 0.5, and a heat warning at limit + 0.5 (once per round each).
- "Artful löyly" for a well-spread pour.

With `hudBody = 0`, only the Warmth row and top-priority chips show. Danger chips always show, whatever `hints` is set to.

---

## A roadmap (Part A only)

| Phase | Scope | Sections | Effort | Depends on |
|---|---|---|---|---|
| P0 Groundwork | R1 `roomVolume`; R2 `rules(c)`; R3 config field schema (needed for all the toggles in section A8) | 5, 6, 8 | M | — |
| P1 Body core | `body.ts` two-node model, Warmth getter, exposure builder, water temperature, felt löyly burst; HUD rows, trend arrows, chips | 1, 2, 8 | M | P0 (R3 for keys) |
| P2 Difficulty presets | Presets, migration, Customize UI, `woodSupply = 1` stocked-rack loop | 5 | M | P0 |
| P3 Ladle steering | `ladle.ts` springs, pool, stone grid; pour mode; audio; plume uniform | 7 | M-L | P1 (burst ring) for felt waves, otherwise independent |
| P4 Progression | Round tracker, XP, persistence, milestones, reset UI | 3 | M | P1 |
| P5 Drunk pipeline | Absorption, impairment channels, post-process with CSS fallback, control spring/stumble, physiology coupling | 4 | M | P1; the ladle spring from P3 is reused for look lag |
| P6 Hazards | Heat stroke, drowning, chop injury and bleeding, vomit | 1, 2, 4, 5 | M | P1, P2 |
| P7 World and definitions | R5 `World`, R6 environment definitions for the built-ins plus equivalence tests, latitude sun (flagged) | 6b | L | P0 |
| P8 Sauna definitions | R7 `SaunaDefinition`/`layoutOf` (cabin), R8 systems registry, R9 prop catalog | 6a, 6c, 6d | L | P7 |
| P9 Barrel and smoke saunas | R10 barrel shape (`saunaAir` clip generalised, quality unchanged), smoke-sauna module | 6a | L | P8 |
| P10 Editor and pictures | R11 editor with undo and import/export; R12 IndexedDB assets and picture atlas | 6d, 6e | L | P8 |
| P11 Real places | R13 heightmap and GLB loaders, manifest validator, first real environment (for example a lakeshore heightmap), authoring docs | 6b | L | P7 |

Suggested order: P0, then P1 and P2 in parallel, then P3. P3 is the big feel win and quick to show. Then P4 and P5, then P6. P7 onward is the extensibility track and can run alongside P4-P6, since the only shared files are `model.ts` and `view.ts`.

---

# Part B: window, aromas, sickness, chopping

## B0. Rendering facts and shared plumbing

Repo: `D:/TWORZENIE/DRAFTS 2027/sauna` (Babylon.js, TypeScript). Line refs are against the working tree as read (it has uncommitted edits, so re-grep anchors before editing). Tests run with `npm test` = `node --experimental-strip-types --test tests/*.test.mjs`, so every new pure module must be importable by Node with explicit `.ts` extensions, like `src/model.ts` and `src/pee.ts`.

Rendering facts that constrain all four sections:

- All particles go through ONE dynamic billboard mesh in `Effects` (`src/effects.ts:140`). `count = 2600` quads, `add(x,y,z,r,h,type,opacity)` at `effects.ts:303-327` silently drops anything past the cap. The sprite style is chosen by the float `type` (vertex colour `.z`, shader `effects.ts:43-102`). Codes in use: `>=0` steam cloud (value is the noise seed), `-1` water drop, `-2` flame spark, `-3` glow, `-4` oil drop, `-5` lamp glow, `-6` vapour, `-7` flame wisp, `-8` tobacco smoke, `-9` ember, `-10` pee stream, `-11` pee fog. `-12` and below are free.
- Tint is a single global uniform `tint` (`Effects.tint`, `effects.ts:247`, eased at `883-891`). There is no per-particle colour yet.
- Fog in the room is raymarched in `saunaAir()` (`surface.frag:27-64`) from uniforms `steamLayers`, `sim`, `perfume` (`view.ts:933`). The window is `glassView()` (`surface.frag:138-157`).
- Existing particle caps: `cloud` 245, `smokePuffs` 260, `sparks` 160, `rings` 10 (x42 quads each), pee `parcels` 260, `splashes` 210, `wisps` 130. The fixed fully-used scene already pushes well over 1000 quads in a busy session, so every new emitter needs its own cap and a quality gate.

Shared infrastructure proposed once, used by sections B2, 3 and 4:

1. `src/surfaces.ts`: extract the surface classification out of `PeeSystem.step` (`pee.ts:280-366`: stones, bucket, wood, tubStove, water, snow, ground, cabin walls) into `classifySurface(c, s, x, y, z, prevY, snowCover)`. Pee, vomit and chopping debris all reuse it. `tests/pee.test.mjs` is the safety net for the refactor.
2. `src/stains.ts`: a small CPU RGBA stain map (R = blood, G = vomit, B = age/wetness) for the yard (same mapping as `trails.ts`: 24 x 24 m window, 384 px) plus a 128 px indoor map for the cabin floor and benches. It follows the `glass.ts` pattern: `RawTexture`, dirty flag, `texture.update`. It is sampled in `surface.frag` through a new `stains` sampler. Needed because `trails.ts` already uses all four channels (R compression, G yellow, B melt, A wetness).
3. Typed event structs returned from `step()` (the `SmokeEvents` / `PeeStepResult` pattern at `smoking.ts:8-40`, `pee.ts:61-75`), so `view.ts` and `main.ts` stay thin and the logic can be unit-tested.

---

## B1. Window wipe with RMB (bigger brush)

> "Maybe RMB on window should wipe it, like LMB but bigger brush."

### Goal
Holding RMB while the crosshair is on a foggy window pane within arm's reach wipes a wide, soft swath, leaving a wet streak that slowly re-fogs. RMB keeps its other meanings everywhere else.

### Current state
- `glass.ts:8-146` `windowGlass(scene, c)`: a 512x256 RGBA `RawTexture` in pane coordinates. R = wiped-clear, G = breath fog, B and A unused.
  - `aim(eye, dir, maxDist = 2.42)` (`glass.ts:27-39`): intersects the plane z = 1.97 and checks the pane rect `x in (-w/2+0.19, w/2-1.6)`, `y in (0.928, 2.385)`.
  - `stroke(p, radius)` (`glass.ts:40-73`): elliptical stamps spaced `radius*0.38` along the segment from `previous`. Falloff is `v = min(255,(1-d)*1010)`, so effectively a hard disc (full clear for d < 0.75). It also subtracts `v*1.1` from G.
  - `fog(p, radius, strength)` (`75-101`) is the reverse brush for exhaled breath. `update(dt, condensation)` (`102-126`) fades R by `1+round(cond*2)` and G by 1 or 2 per 0.3 s tick. A full clear therefore lasts 25 to 76 s.
  - `end()` (`127`) resets `previous`.
- `hands.ts`:
  - `pane(dir)` (`:851-864`) gates on `active`, not paused, not outdoors, `condensation >= 0.025 || glass.hasFog()`, not mid-transfer, no match, and `holding` empty or `towel`.
  - `draw(dir)` (`:866-877`) plays the squeak (`sound.burst(1380,0.22,0.11)` if more than 0.18 s since the last stroke) and calls `glass.stroke(p, holding==='towel' ? 0.166 : 0.032)`.
  - The E-key "wipe gesture" (`:935-945`, animated at `:3403-3414`) strokes with radius 0.139 (bare) or 0.231 (towel).
  - `fogWindow` (`:3241-3248`) calls `glass.fog` when the player exhales smoke.
- `view.ts` input:
  - `canvas.onpointerdown` (`:405-497`) handles the pee branch first (RMB = boost, `:406-413`), then RMB offhand beer or `useOffhand` (`:437-448`), then smoke exhale (`:449-456`), then `zoomRmb = true` (`:461`).
  - LMB wiping is `drawing = pen(x, y)` (`:473-497`). With pointer lock held, `view.ts:903` re-samples every frame via `pen(0, 0)`.
  - `pen()` (`:394`) calls `hands.draw(dir)`. `finishDrawing()` (`:401`) calls `glass.end()`.
  - RMB release paths: `window pointerup` (`:340-364`), `canvas.onpointerup` (`:529-577`), `pointercancel` (`:600+`), blur (`:641-648`). `mousemove` clears `zoomRmb` when `buttons&2` is 0 (`:371`).
  - Zoom easing is at `:849-852`.
- Shader: `glassView()` reads `texture2D(clearGlass, uv).rg` and uses `moisture*(1.-clear)`, so clear fades back uniformly rather than as droplets re-forming.

### Design

**Input arbitration (RMB priority, evaluated once at pointerdown and locked for the press):**
1. Pee unzipped: boost (unchanged, `view.ts:406`).
2. Offhand item (beer, meal, matches): offhand use (unchanged, `:437`).
3. Cigarette with lung > 0: exhale (unchanged, `:449`).
4. NEW: glass wipe, only if `hands.canWipeAt(lookDir)` is true. That means `pane(dir)` returns a point AND the eye-to-pane distance is `<= RMB_REACH = 1.35 m` AND the right hand is empty or holds a towel.
5. Else zoom (unchanged).

Because `pane()` already requires condensation or fog, RMB zooms normally when the window is clear. That is exactly what you want when looking out of a clean window. Do not switch mode mid-press: if you started zooming and drift onto glass, keep zooming. If you started wiping and look away, keep the wipe mode and just stop stamping (`glass.end()` when `pane()` is undefined, same as `draw()` at `hands.ts:868`).

**Brush table (metres in pane space, fixes the current ad-hoc numbers):**

| Source | Radius | Feather (fraction of radius that is soft) | Residual wet |
|---|---|---|---|
| LMB finger (today) | 0.032 | 0.5 | low |
| E gesture bare / towel (today) | 0.139 / 0.231 | 0.35 | med |
| NEW RMB palm | 0.085 | 0.35 | med |
| NEW RMB with towel | 0.19 | 0.25 | high (towel is damp) |

"Bigger brush" is 2.7x the finger and about 0.5x the existing E-gesture, so RMB feels like dragging a hand, not a squeegee.

**API change in `glass.ts`:**
```ts
type Brush = { radius: number; feather: number; wet: number; speedFade: number }
export const BRUSH = {
  finger: { radius: 0.032, feather: 0.5,  wet: 0.2, speedFade: 0.15 },
  palm:   { radius: 0.085, feather: 0.35, wet: 0.5, speedFade: 0.35 },
  towel:  { radius: 0.190, feather: 0.25, wet: 0.8, speedFade: 0.2  },
} as const
stroke(p: V, brush: Brush, dt?: number)
```
- **Falloff:** replace `(1-d)*1010` with `profile = smoothstep(1, 1 - feather, sqrt(d))`, then `v = 255*profile`.
- **Stroke interpolation:** keep a 2-point history (`prev`, `prev2`). Stamp along a quadratic Bezier from `mid(prev2,prev)` through `prev` to `mid(prev,p)`. This kills the polyline kinks that big brushes show under 60 Hz pointer-lock deltas. Spacing is `radius*0.3`, capped at `MAX_STAMPS_PER_CALL = 24`. If the cap is hit, widen the spacing instead of dropping the tail.
- **Speed streaks:** `speed = dist/dt` (m/s, `dt` supplied by `hands.draw`). Fast swipes clear less: `k = clamp(1 - brush.speedFade*speed/1.5, 0.45, 1)`, applied to the R write only, so quick swipes leave a semi-clear smear.
- **Wet rim (new B channel):** add `wet*profileRing` in B where `sqrt(d) in [0.85,1.1]`, and a lower `wet*0.4` inside. Shader (below) turns B into droplet beads and glints along stroke edges, which is what makes a wipe look wet. B decays at about 40 percent of R's rate.
- **`texture.update` cost:** every dirty frame uploads 512 KB. Fine at 60 fps, but add a dirty rect (`minX..maxX`) and update only on frames with a stroke or fade tick, mirroring `trails.ts` `flushDirty` (`trails.ts:60-110`).

**Regrowth of fog:**
- Replace per-tick integer decrements with a time-based half-life: `clearHalfLife = lerp(140, 16, condensation) s` (dry-ish room 140 s, thick steam 16 s).
- Implement with stochastic rounding. Run the fade tick every 0.15 s and use `Math.floor(rate*0.15 + hash(i, tick))`, so sub-1 decrements work on `Uint8Array`.
- Edge-first regrowth: scale the fade by `1 + 1.4*edgeDist`, where `edgeDist` is distance from the pane border (the shader already has `edge` at `surface.frag:~144`), so beads return along the frame first, as they do on real glass.
- Shader `glassView`: sample `.rgb`. Replace `moisture*(1.-clear)` with `moisture*(1.-smoothstep(beads-.18, beads+.18, clear))`, so regrowth appears as patchy coalescing droplets instead of a uniform fade. Add `wetSheen = tex.b*(0.3+0.7*beads)` into `shine`, multiplied by `lampRGB*LAMP`.

### UX and feel
- Hand: when RMB-wiping and dist <= 1.1 m, bring the right grip forward using the existing `reach` vector (the pattern used for dosing at `hands.ts:~3446-3453`, `reach.addInPlace(local.scale(...))`) with a flat-palm pose. Beyond 1.1 m (and up to 1.35 m) just stroke without the arm animation.
- Audio: one squeak per stroke today. Add `Sound.wipe(speed, wet)`, a continuous rubbing noise (bandpass 1.2 to 2.4 kHz, gain follows speed, pitch rises slightly with dryness). Rate-limit like `hands.ts:870`.
- Prompt hint when the glass is foggy and you look at it: "LMB finger · RMB wide wipe".
- Drips (optional, polish): wiping at condensation > 0.6 spawns 1 to 3 slow runnels along the rim from the B channel, drawn as the R channel eroding downward at 0.02 m/s.

### Perf notes
- Stamp cost: radius 0.085 m is about 17 x 15 px per stamp, about 800 px. At 24 stamps max that is about 20k pixel writes per call, trivial.
- Texture upload only on dirty frames with a dirty rect: usually under 100 KB.
- No per-frame allocations: reuse the two history `V` objects.

### Implementation steps
1. `glass.ts`: add `BRUSH`, new `stroke(p, brush, dt)` with Bezier history, feather profile, speed fade, B-channel wet rim. Keep a thin overload so the E-gesture path (`hands.ts:3408`) compiles.
2. `glass.ts update()`: half-life regrowth with stochastic rounding, edge-first scaling, B decay, dirty rect.
3. `surface.frag glassView`: `.rgb` sample, patchy regrowth threshold, wet sheen.
4. `hands.ts`: add `canWipeAt(dir)` (wraps `pane()` plus reach check). Change `draw(dir, mode: 'finger'|'palm')` to pick the brush (`towel` when `holding==='towel'`). Pass `dt` via `strokeAt`. Export both.
5. `view.ts`: add `rmbWipe` flag and `penMode`. In `onpointerdown` insert the new branch between the cigarette branch (`:449-456`) and `zoomRmb = true` (`:461`). Reuse `drawing`, `drag`, `px/py`, pointer capture exactly as the LMB branch does. Add release handling to the window `pointerup` (`:340`), `onpointerup` (`:541`), `pointercancel` (`:604`), the blur/visibility reset (`:641-648`), and `mousemove` (`:371`). Make `pen()` take the mode. `view.ts:903` keeps working.
6. `audio.ts`: `wipe()` cue.
7. `main.ts`: hint text in the prompt/controls card (search `'Toggle lighting'` area in hands `target()`/`controls()` and the key legend near `main.ts:725`).

### Config toggles
- `rmbWipe: boolean` (default `true`) under Settings > Controls. Add to `defaults` (`model.ts:33`), settings UI (`main.ts` near `sw('motion', ...)` at `:486`).
- `fogRegrowth: 0|1|2` (Slow/Normal/Fast, scales half-life 1.6/1/0.5). Optional.

### Tests to add
- `tests/glass.test.mjs` (needs `windowGlass` to accept a fake scene or a `RawTexture` shim; alternatively extract the raster logic into `glassField.ts` with a plain `Uint8Array`, which is the cleaner route):
  - A palm stroke clears more area than a finger stroke over the same path (count R>128).
  - Feather profile is monotonic and 0 at the rim.
  - Bezier smoothing: a stroke with jittered input has bounded max curvature.
  - Half-life: at condensation 1.0, R drops under 50 percent within about 16 s of simulated ticks; at 0.0, takes about 140 s (+/-20 percent).
  - Fast strokes leave `R < 255` (speed fade).
  - `MAX_STAMPS_PER_CALL` is respected for a huge jump.
- RMB arbitration as a pure function `rmbIntent({peeUnzipped, offhand, smokeLung, paneHit, paneDist, holding})` returning `'boost'|'offhand'|'exhale'|'wipe'|'zoom'` with a table test, including "glass clear gives zoom" and "holding beer gives zoom".

---

## B2. Aromas system: ingredients, mixes, fog colour, particles

> "refine aromas system and effects, better fog color, maybe some cool particle effects from oven and air depending on mix, make it cool detailed system."

### Goal
Turn aromas from "a colour and a potency" into a small simulation with per-ingredient behaviour (volatility, valence, heat response), mix interactions, physically believable fog colour, and a pooled set of quality-gated particle effects (stove hiss burst, tinted vapour plumes, motes, tar wisps, ceiling layering).

### Current state
- `infusions.ts`:
  - `Ingredient = {id, name, kind:'oil'|'roast', color, steam, potency}` (`:10-20`).
  - 5 oils (`:23-29`: eucalyptus, birch, citrus, lavender, pine). Air-only `roast` list (`:32-39`: steak, sausage, char, smoke, pee, beer). `scentIndex` is 1-based over `ingredients` only.
  - `Mix = Record<string, number>`, helpers `add/take/decay/blend/shares/describe/dominant` (`:44-107`).
- `model.ts`:
  - `aromas: Mix` (`:877`), `bucketMix`, `loadedMix`, `pourMix`.
  - Boiled pour perfumes the air: `gain = (boiled/170)*strength(pourMix)`, `addMix(aromas, pourMix, gain/carried)` (`:1152-1157`). Decay is one global rate for all ingredients: `exp(-dt*(0.03 + vent*0.07 + (door?0.24:0)))` (`:1158-1160`).
  - `strength()` (`:1016`) = `clamp(potency/1.5, 0, 2.2)`.
  - `scent = clamp(total(aromas))`. Other sources inject directly: `peeOnStones` (`:454`), `spillBeerOnStones` (`:~509`), `addSmoke` (`:~628`, caps aromas.smoke at 1.4), grill `aromas[id]` (`:~708`).
  - `readConfig` restricts `aroma` to the literal `[0..5]` (`:114`).
- Fog colour:
  - `view.ts:900` and `:933` pass `perfume = vec4(blend(aromas, i=>i.color, [1,1,1]), sqrt(scent)*0.83)`. Note it uses the saturated LIQUID `color`, not `steam`.
  - `surface.frag:62`: `haze = mix(haze, haze*(.52+.76*perfume.rgb), perfume.a)`. This is a strong multiplicative tint. Eucalyptus teal, lavender violet, etc. make the whole room fog neon, which is not how aerosol water droplets look.
  - `effects.ts:58`: `c = mix(vec3(.84,.875,.91), tint, .29+fog*.4)` uses up to 69 percent tint on the billboards, and `Effects.tint` eases to `blend(pourMix, i=>i.steam, pureSteam)` (`:884-890`), overridden by aromas when pee > 0.05.
- Particles that exist: steam `cloud` plume from the stones (`effects.ts:800-882`), door puff, grill vapour, tub/chimney vapour (`:596-663`), pee stream/splash/wisps (`:750-798`), tobacco smoke and sparks.
- Scripted pour stream lands at `y = 1.103` near `(sx, sz - 0.153)` (`effects.ts:699-735`). Stove stones top is about 1.09 to 1.13 (`pee.ts` collision uses `ny <= 1.13`).

### Design

#### B2.1 Ingredient data model (extend `infusions.ts:10-20`)
```ts
export type Valence = number            // -1 vile .. 0 neutral .. +1 lovely
export type Family = 'herbal' | 'floral' | 'fruity' | 'resinous' | 'smoky' | 'foul' | 'malty' | 'savoury'
export type FxStyle = 'mote' | 'sparkle' | 'wisp' | 'plume' | 'ember' | 'none'
export type Ingredient = {
  id: string; name: string; kind: 'oil' | 'roast' | 'ambient'
  color: RGB            // bucket liquid / UI swatch (unchanged)
  steam: RGB            // keep field; interpret as "scatter tint", see 2.3
  potency: number       // per drop strength (unchanged)
  // NEW
  chroma: number        // 0..1 how much it colours fog at all (oils ~0.12, smoke 0.4, pee 0.5)
  aerosol: boolean      // true = particles (smoke, tar, char): absorbs light, browns fog
  family: Family
  valence: Valence
  irritant: number      // 0..1 throat/eye irritation per unit concentration (section B3)
  nauseant: number      // 0..1 nausea per unit concentration of its unpleasant part (section B3)
  pungency: number      // concentration at which it becomes overpowering (valence swings negative)
  decay: number         // multiplier on the air decay rate; 1 = today's rate
  lift: number          // 0..1 how much stratifies to the ceiling (hot air) vs lingers low
  heat: { bloom: number; scorch: number } // yield boost on hot stones / fraction pyrolysed to tar >170 C
  fx: FxStyle; fxRate: number             // particle style and relative emit rate
}
```
Values (opinionated; `decay` multiplies the existing `0.03 + vent*0.07 + door*0.24` rate):

| id | family | valence | irritant | pungency | decay | lift | bloom | scorch | fx |
|---|---|---|---|---|---|---|---|---|---|
| eucalyptus | herbal | +0.7 | 0.35 | 1.1 | 0.8 | 0.7 | 0.3 | 0.5 | sparkle |
| birch | herbal | +0.6 | 0.05 | 2.0 | 1.0 | 0.5 | 0.2 | 0.2 | mote |
| citrus | fruity | +0.8 | 0.05 | 1.8 | 1.5 | 0.8 | 0.5 | 0.6 | sparkle |
| lavender | floral | +0.7 | 0.0 | 1.7 | 0.7 | 0.4 | 0.2 | 0.3 | wisp |
| pine | resinous | +0.6 | 0.1 | 1.6 | 0.9 | 0.3 | 0.3 | 0.7 | mote |
| smoke (tobacco) | smoky | -0.5 | 0.8 | 0.9 | 0.8 | 0.6 | 0 | 0 | plume |
| char (burnt meat) | smoky | -0.7 | 0.9 | 0.8 | 0.7 | 0.5 | 0 | 0 | wisp |
| pee | foul | -0.9 | 0.5 | 0.6 | 0.6 | 0.4 | 0 | 0 | plume |
| beer (steamed) | malty | -0.1 | 0.0 | 1.0 | 0.9 | 0.4 | 0 | 0 | plume |
| steak / sausage | savoury | +0.4 | 0.0 | 1.5 | 1.2 | 0.5 | 0 | 0 | wisp |
| NEW `menthol` oil | herbal | +0.5 | 0.4 | 0.9 | 0.8 | 0.9 | 0.2 | 0.8 | sparkle |
| NEW `juniper` oil | resinous | +0.5 | 0.1 | 1.8 | 0.9 | 0.5 | 0.3 | 0.5 | mote |
| NEW `tar` (kind `ambient`, from scorch only) | smoky | -0.1 | 0.6 | 1.0 | 0.6 | 0.3 | 0 | 0 | wisp |
| NEW `vomit` (kind `ambient`, section B3) | foul | -1.0 | 0.4 | 0.4 | 0.45 | 0.2 | 0 | 0 | none |

Adding oils means a shelf prop per ingredient (`room.ts` `shelf` per the header comment at `infusions.ts:6-8`), and `readConfig`'s `aroma: [0..5]` literal (`model.ts:114`) must become `[0, ...ingredients.map((_, i) => i + 1)]`.

#### B2.2 Mix interactions (pure, in `infusions.ts`)
Compute from the air `Mix` (or the pour `Mix`):
```ts
export function profile(m: Mix) {
  // returns { valence, irritation, nausea, chroma, aerosol, dominantFamily, recipe?: string }
}
```
- Base valence = sum over ingredients of `c_i * valence_i`, normalised by total. Negative terms are weighted 1.6x (a bad smell dominates a good one).
- Overdose: if `c_i > pungency_i`, `valence_i -= 0.8*(c_i/pungency_i - 1)` (even lovely oils turn headachy when overdone, and strong eucalyptus legitimately becomes irritant).
- Synergy/clash matrix on families (symmetric, -1..+1), applied per pair as `compat_ij * sqrt(c_i*c_j)`:
  - herbal-resinous +0.5, herbal-fruity +0.2, floral-fruity +0.4, floral-herbal +0.1, resinous-smoky +0.2 (pine tar is classic).
  - fruity-smoky -0.5, floral-smoky -0.6, floral-foul -0.8, anything-foul -0.8, herbal-malty -0.2.
- Named recipes (cosmetic plus small buff, shown as a toast when first achieved and stored in the future profile save): "Taiga" = pine+birch+eucalyptus, +10 percent potency; "Orchard Dusk" = citrus+lavender, brighter motes; "Menthol Storm" = eucalyptus+menthol, strong sparkle; "Burnt Orange" = citrus+smoke = clash flag. Recipes are data: `{id, needs: {id: minShare}, buff}`.
- `describe()` (`infusions.ts:95`) appends the recipe name when one fires.

#### B2.3 Heat response and per-ingredient decay (`model.ts` step)
- In the perfume block (`model.ts:1152-1157`) replace the uniform `gain/carried` with per-ingredient gain:
  `g_i = gain * share_i * (1 + bloom_i * clamp((stones-110)/60))`.
  If `stones > 170`: `pyro = scorch_i * clamp((stones-170)/60)`, then `g_i *= (1 - pyro)` and `aromas.tar += g_i * pyro * 0.6`. Overheated stones turn nice oil into harsh tar, so the player learns to pour on 110 to 160 degree stones for the best aroma.
- Decay (`:1158`) becomes `decayMix(aromas, dt, {vent, door})`: each id uses `exp(-dt * base * ing.decay)`. Pure function in `infusions.ts`, replacing the local `decay()` usage.
- Stratification (cheap, no second mix): `exposure(headY) = sum aromas[id] * mix(1.35 - 0.7*lift, 0.65 + 0.7*lift, smooth((headY-0.9)/1.2))`. Standing or on the upper bench smells ceiling-lift ingredients more. Kneeling (`s.kneeling`) smells heavy ones more. Used by section B3 nausea (the player's `headY` is `p.y` at `view.ts:~778`) and by particle layering.
- Optional "wood memory": a slow reservoir `woodScent: Mix` that absorbs 3 percent of the air per second and re-emits at 0.2 percent/s, so the cabin smells faintly of the last session. Skip in v1.

#### B2.4 Physically plausible fog colour
Reality check: water droplets of a few microns scatter near-neutral (Mie), and oils are colourless vapour. Fog colour comes from the light (warm lamp, flame, cool daylight through the window) and from absorbing aerosols (smoke, tar, char make it grey-brown). Chroma peaks in light haze and desaturates in thick fog because multiple scattering whitens it.

Replace `perfume` and `tint` with a two-part model:
```ts
// infusions.ts
export function fogParams(aromas: Mix, scent: number) {
  // albedo tint: nearly white, chroma limited to <= 0.22 for oils
  // absorb: warm-brown multiplicative for aerosols only
  return { tint: RGB, tintAmt: number, absorb: RGB, absorbAmt: number }
}
```
- `tint = blend(aromas, i => lerp(white, i.steam, i.chroma))`; `tintAmt = 1 - exp(-k * sum(c_i*chroma_i))` with `k = 1.4`. Maximum useful tint is about 0.25 for oils and up to 0.6 for pee/smoke (so "steamed pee fog" is still obviously yellow, as `pee.ts` wisps are).
- `absorb = blend(aerosols only, i => i.steam)`, `absorbAmt = 1 - exp(-sum(c_i*aerosol_i)*1.1)`.
- Shader `saunaAir` (`surface.frag:27-64`), replace line 62 and the return:
```glsl
 float opt=dist*depth/float(steps);              // optical depth
 vec3 albedo=mix(vec3(1.),perfume.rgb,perfume.a); // perfume.a = tintAmt
 albedo=mix(albedo,vec3(1.),smoothstep(.15,1.4,opt)); // thick fog whitens (multiple scattering)
 vec3 haze=(vec3(.44,.425,.413)+DAY*vec3(.14,.17,.22)+LAMP*(.068+lampRGB*.11))*albedo;
 haze+=vec3(.254,.108,.023)*min(1.4,warmth/max(.001,depth)); // existing flame/lamp warmth, unchanged
 surface*=mix(vec3(1.),aeroAbsorb.rgb,aeroAbsorb.a*(1.-exp(-opt*1.3))); // smoke dims and browns what is behind it
 return mix(surface,haze,1.-exp(-opt));
```
- New uniform `aeroAbsorb` (vec4) alongside `perfume`; set at `view.ts:933`. Use `fogParams()` instead of `blend(i=>i.color)`.
- Forward-scatter glow around lamps (light haze looks brighter looking toward a lamp): add `+ lampRGB*LAMP*.12*pow(max(dot(rayDir, lampDir),0.),6.)*opt`. Optional, cheap.
- `effects.ts`: change the cloud shader line 58 to `c = mix(vec3(.84,.875,.91), tint, .12 + fog*.18)` (tint already chroma-limited on CPU) and multiply by `(.6+.4*lampColor)` (uniform `lampColor` already declared at `:40`). Update `Effects.update` (`:883-891`) to ease toward `fogParams(...)` output instead of `blend(i.steam)`.
- Night: the existing `DAY` term already dims the cool daylight; lamp colour tints the haze, so a 2200K lamp (default `lampColor` 0xff943e, `model.ts:41`) will make fog glow amber with near-white oils, which is the believable result.

#### B2.5 Particle systems (new `src/aromafx.ts`, drives `Effects.add`)
Per-particle colour: add a palette uniform `aromaPalette[6]` (vec3) and type codes `-20 - slot` for a tinted vapour sprite. Fragment shader selects the colour with a constant-bound loop over 6 (GLSL ES 1.0 safe). It reuses the `-6` vapour look but takes its colour from the palette. Slots are assigned each frame from the top 6 ingredients by share (`shares(aromas)`); the dominant one gets slot 0 (also feeds `tint`).

New type codes: `-12` mote/sparkle (twinkle), `-13` tar wisp (brown-grey smoke, based on `-8`), `-14` blood drop (section B4), `-15` wood chip (section B4), `-16` vomit (section B3), `-20..-25` palette vapour.

Emitters, all gated by `aromaFx` quality and driven by `aromas` shares and `s.stones`:

1. **Stove hiss burst** (event, when water hits hot stones). Add `s.hiss: {power, at}` set in `Sauna.step` when the scripted flow first crosses `pourAge >= 0.92` and `stones > 100` (`power = clamp((stones-98)/90) * sqrt(amount/200)`). `Effects` consumes and clears it, like `pendingHiccup` (`view.ts:~782`).
   - 14 to 26 fast particles (`-6` or palette): radial velocity 0.8 to 2.2 m/s on the stone surface, upward 0.6 to 1.8, drag `exp(-dt*2.6)`, life 0.35 to 0.9 s, size 0.05 growing to 0.25.
   - One shock-ring disc: a single large billboard (size 0.35 to 0.85 over 0.35 s, opacity 0.5 to 0).
   - 6 to 10 ballistic hot droplets (`-1`) that sizzle back onto the stones.
   - Pine/juniper add 2 to 4 ember pops via the existing `emitSparks(pos, n, speed)` (`effects.ts:192`).
   - Pair with an audio hiss crack tuned to temperature (`Sound.cue('pour')`, `audio.ts:168-183`, already has the long noise tail starting at 0.91 s).
2. **Rising tinted vapour plume.** Extend `Puff` (`effects.ts:103-110`) with `slot: number`; set it at spawn (`:807-815`) by weighted sampling of `shares(aromas)`. Add a gentle helical swirl `q.x += 0.05*sin(t*3+seed)`, `q.z += 0.05*cos(t*3+seed)`. Existing 245 cap and `plume` scale (`:800`) stay. Different aromas get visibly different bands in the column.
3. **Shimmering vapour.** Twinkle on the palette vapour: `a *= 0.9 + 0.2*sin(time*5 + k*7)`. Real heat-haze refraction is not feasible because the scene is one full-screen raymarch; do not promise it.
4. **Motes and sparkles** (eucalyptus, menthol, citrus, birch, pine). Stateless closed-form particles, like the loops at `effects.ts:596-663` (`u = (i/N + t*rate) % 1`): position = `hash(i, floor(t/life))` inside the cabin volume plus slow Brownian drift plus convective rise. `N_i = floor(MAX * smooth(conc_i/0.8) * fxRate_i)`. Size 0.004 to 0.009, twinkle `0.5+0.5*sin(time*(3+seed)+seed*9)`, lit by `lampColor`. Sparkle style is brighter and crisper; mote is softer and bigger. No pooling needed (zero state, zero allocations).
5. **Smoky tar wisps** (smoke, char, tar, pine tar). Reuse `emitSmokePuff` (`effects.ts:170`, cap 260) with a new tint code `-13`. Spawn 4 to 9 per second at the stones or bucket; long thin curls via `q.x += 0.11*sin(t*2.2 + q.y*3.1 + seed)` (already in the smokePuff integrator `:486-492`), low density 0.18.
6. **Ceiling layering (hot-air stratification).** Up to 24 large slow billboards at `y = 2.15 to 2.5` tinted by the highest-`lift` ingredient, drifting toward the vent (`ventSpot`, `effects.ts:329`) at 0.05 to 0.15 m/s. Number scales with `s.ceilingSteam`. This complements the raymarched `ceiling` term in `saunaAir` (`surface.frag:~51`) rather than replacing it.
7. **Door/vent exits:** tinted puff reuses the door puff loop (`effects.ts:651-662`), one slot colour.

#### B2.6 Perf budget (per frame, aroma-specific, on top of what exists)
| Quality (`aromaFx`) | Off 0 | Light 1 | Full 2 |
|---|---|---|---|
| Motes (stateless) | 0 | 40 | 120 |
| Hiss burst peak | 0 | 10 | 26 |
| Palette vapour (shares `cloud`) | uses old tint | +0 | +0 |
| Tar wisps (shares `smokePuffs`) | 0 | 20 | 60 |
| Ceiling billboards | 0 | 8 | 24 |
| **Total new quads (steady)** | 0 | about 70 | about 200 |

Rules:
- Compute a `budget = this.count - count - 250` reserve inside `Effects.update` before adding aroma particles, so cabin-critical sprites (flames, ember, pee) are never starved by the hard cap at `effects.ts:312`.
- No `new V()` per particle per frame in the stateless emitters; hoist temporaries.
- The palette loop is 6 iterations: cost is negligible.
- `saunaAir` stays at 2, 4, 6 steps (`steamQuality`); the new maths adds only a few ALU ops.

### UX and feel
- Pours feel different by oil: citrus is bright and quick (`decay 1.5`); lavender lingers (`0.7`). Sparkles during eucalyptus and menthol pours; a brown wisp and a "harsh" toast if you pour oily water on overheated stones ("Scorched oils").
- HUD tag (`main.ts:948-956` `vTag`): add valence icon and recipe name. Scent index for `Aroma` panel unchanged.
- Fog stays believable: lavender is a hint of cool lilac in thin haze, not purple soup.

### Implementation steps
1. `infusions.ts`: extend `Ingredient`, fill values, add `profile()`, `fogParams()`, `decayMix()`, recipes. Export `ambient` ingredients (`tar`, later `vomit`) via `ingredient()`.
2. `model.ts`: per-ingredient gain and heat response (`:1152-1160`), `decayMix`, `exposure(headY)`, `hiss` event, fix `readConfig` aroma list (`:114`), add `aromaFx` config.
3. `surface.frag`: `saunaAir` colour-term change (above; raymarch loop untouched), `aeroAbsorb` uniform. `view.ts:900,933`: use `fogParams`.
4. `effects.ts`: `slot` on `Puff`, palette uniform, new type branches in the fragment shader, tint easing from `fogParams`, calls into `aromafx`.
5. `src/aromafx.ts`: stateless motes, hiss burst, ceiling layer, tar wisp driver. Export `update(effectsAdd, s, c, t, budget)`.
6. `audio.ts`: tune hiss by `s.stones`; optional `Sound.sparkle()` chime on menthol pours.
7. New oils: shelf props in `room.ts`, scent list, tests updated.
8. Settings UI: `choose('aromaFx', ['Off','Light','Full'])` next to `steamQuality` (`main.ts:516`).

### Config toggles
- `aromaFx: 0|1|2` (default = `steamQuality` via the migration pattern at `model.ts:124-127`).
- `aromaRealism: boolean` (default true): off keeps the old saturated tint for players who liked it.
- `aromaHeatResponse: boolean` (default true): off disables scorch-to-tar.

### Tests to add (`tests/aroma.test.mjs`, pure Node)
- `fogParams`: for every oil at concentration 1.0, `tintAmt*chroma <= 0.3`, and the resulting tint's saturation (max-min of RGB) stays under 0.25. `smoke` raises `absorbAmt`.
- `profile`: citrus+smoke has lower valence than citrus alone; pine+eucalyptus has a synergy bonus; any `foul` component makes the mix's valence negative; overdose above `pungency` flips sign.
- `decayMix`: citrus halves faster than lavender over 30 s; empty ids are pruned (`< 1e-4`).
- Heat response: scorch above 170 C transfers mass to `tar`; below 110 C nothing converts; total mass never increases beyond `gain*(1+bloom)`.
- `exposure(headY)`: high `lift` ingredient is smelled more at 1.7 m than at 0.9 m.
- `hiss` event: set only when stones are hot, cleared when consumed.
- `readConfig({aromaFx: 9})` falls back to default; `aroma` accepts the new oil indices.
- Deterministic `moteField(i, t)` returns identical output for identical inputs and stays inside the cabin bounds.

---

## B3. Unpleasant smells cause bad effects: coughing, gagging, vomiting

> "unpleasant smells should cause bad effects like coughing, vomit with fun physics and particles like pee (toggleable)."

### Goal
A nausea/irritation model fed by unpleasant aroma concentration, smoke, drunkenness, bad food and heat. It produces escalating comic feedback: queasy sway, coughing fits with steam puffs, a gag warning, then an optional vomit event with chunky ballistic particles and persistent stains that need cleaning. Always toggleable, cooldown-limited, and comedic rather than gross.

### Current state
- Smoking cough exists and is self-contained: `Smoking.coughing/coughPulse/coughNext` (`smoking.ts:57-59`), `startCough` (`:196+`), events `coughStarted/coughBurst` (`smoking.ts:14-16`), consumed at `hands.ts:3301-3311` (`sound.cigCough(heavy)`), camera pitch/roll shake at `view.ts:806-823` (`st.coughPulse*0.055` pitch, roll `*0.024*sin(time*29)`), vision stress at `main.ts:1887-1895` and rim colour `#4c160b` (`:1931-1934`).
- A lone pee-aroma cough hack: `main.ts:1655, 1827, 1838-1845` (`aromas.pee > 0.58`, 9 s cooldown, `sound.cigCough(false)`).
- Air-risk coughing is inside audio: `audio.ts:378-390` (`s.distress > 0.31`, two barks 0.28 s apart).
- Drunkenness: `Sauna.alcohol`, `alcoholStage`, hiccups (`model.ts:401, 410, 1020...`, `hiccupPulse`). `view.ts:~782` consumes `pendingHiccup`. Camera sway from `drunkCurve` (`view.ts:~793-805`) and CSS blur/saturate (`main.ts:1897-1920`).
- Bad food: `appetite.poison` seconds countdown set by burnt/raw meals (`model.ts:~571-577`), slows `pace` (`:554`).
- Smoke state: `Sauna.smoke` (`model.ts:400`, decays 0.42/s at `:~840`), `aromas.smoke` from `addSmoke` (`:~628`).
- Pee fluid system (the reference): `PeeSystem` with `parcels/splashes/wisps`, ballistic integration with drag and wind, surface classification, `spawnImpact` (`pee.ts:77-628`); rendered at `effects.ts:750-798`; stains via `trails.paintPee` (`trails.ts:146+`); aroma/steam consequences via `Sauna.peeOnStones/peeInBucket/peeIndoors` (`model.ts:454-498`).
- Danger ladder for `fatalRisk` deaths: `model.ts:~1176-1195` (`danger` string: Exposure, Cabin fire, Suffocation, Starvation).
- Config precedent: `peeEnabled: true` (`model.ts:53`), UI `sw('peeEnabled','Bladder & peeing')` (`main.ts:490`).

### Design

#### B3.1 State and the `SickSystem` (new `src/sickness.ts`, pure, no Babylon)
Follows the `Smoking` and `PeeSystem` pattern (`const smoking = new Smoking()` at `hands.ts:235`, `pee = new PeeSystem()` at `view.ts:142`). Instantiate beside `pee` in `view.ts`.

```ts
export type SickEvents = {
  cough: null | { heavy: boolean; barks: number }   // start of a fit
  coughBark: boolean                                  // each bark inside a fit
  gagStarted: boolean                                 // warning phase begins
  gagCancelled: boolean
  vomit: null | { power: number }                     // fire the fluid system
  queasyChanged: boolean
}
export class SickSystem {
  nausea = 0            // 0..1
  irritation = 0        // 0..1 throat/eyes
  coughPulse = 0        // 0..1 decaying, feeds camera jolt like Smoking.coughPulse
  gag = 0               // seconds remaining in warning phase, 0 = none
  vomitCooldown = 0
  immunity = 0          // after vomiting: nausea builds at 30% for 25 s
  step(dt: number, c: Config, s: Sauna, p: { headY: number; outdoors: boolean; suppress: boolean }): SickEvents
}
```
Inputs per second, with `sens = [0, 0.7, 1, 1.5][c.sicknessSens]`:
- `U` (unpleasant aroma) = `sum_i exposure_i * max(0, -valence_i) * nauseant_i`, where exposure uses `Sauna.exposure(headY)` from section B2.3. Add `0.6 * overdose` for any oil above its `pungency`.
- `I` (irritant) = `sum_i exposure_i * irritant_i + 0.9*min(1, s.smoke) + 0.4*smoking.holdDanger`.
- `A` (alcohol) = `smooth((s.alcohol - 0.6)/0.4) * 0.5`. `H` (heat stress) = `clamp((s.air - 68)/25) * clamp(s.bodyHeat - 0.7, 0, 1)`.
- `F` (food) = `s.appetite.poison ? 1 : 0`.

```
dNausea/dt = sens*( 0.20*U^1.15 + 0.10*min(1,s.smoke) + 0.07*F + 0.05*A*(1+H) + 0.02*H )
             - recover
recover    = 0.030 + 0.050*(outdoors) + 0.060*(doorOpen||vent>0.7) + 0.05*(kneeling/lowSeat)
dIrritation/dt = sens*0.35*I - (0.12 + 0.10*(outdoors) + 0.10*freshAir)
```
Nausea is multiplied by 0.3 while `immunity > 0`.

#### B3.2 Thresholds and events
| Level | Condition | Effect |
|---|---|---|
| Queasy | nausea >= 0.30 | HUD tag "Queasy", slow green-ish rim, sway (reuse the drunk sway channel with amplitude +0.6x), occasional gulp sound |
| Heaving | nausea >= 0.60 | gag warnings every 6 to 10 s (see below), vision wobble |
| Vomit | nausea >= 0.85 and `vomitCooldown <= 0`: hazard `0.25 /s`; 1.0 forces it | gag warning (1.6 s) then vomit |
| Aftermath | on vomit | nausea -> 0.25, `alcohol -= 0.12`, `appetite.fullness -= 0.25`, `vomitCooldown = 45 s`, `immunity = 25 s` |

**Cough fits** (irritation-driven): when `irritation > 0.25`, next fit in `lerp(9, 1.8, irritation^0.8)` s with +/-30 percent jitter. A fit is 1 to 3 barks 0.28 s apart (matches `audio.ts:381-386`). Heavy when `irritation > 0.65`. Move the `audio.ts:378-390` distress cough and the `main.ts:1838-1845` pee cough into this system as sources so every cough has the same jolt, puff and sound in sync. Remove those two special cases once routed.

**Gag warning** (pre-vomit, 1.6 s): `sound.retch()` (new: low saw 110 to 70 Hz plus a short noise rasp), toast "Gulp...", camera dips (pitch +0.18 rad eased, looks toward the floor, which also aims the spray), rim colour goes green (`--rim: #1f3d12`). Player can avoid it: opening the door/going outdoors during the warning gives `-0.15` nausea and cancels (`gagCancelled`); or hold `KeyB` (free key, verify against `main.ts:1487-1650`; currently used: M, E, Space, C, R, O, G, F, Q, Z, P, V, X, U, H) to "fight it down" with 55 percent success, costing 0.12 nausea relief only on success and a failed attempt doubles the force. Keep this optional behind `sicknessMode >= 2`.

**Cough effects** (all through one `applyCough(ev)` in `hands.ts`):
- Camera: `coughPulse = 1`, decays `exp(-dt*6)`. In `view.ts` take `max(st.coughPulse, sick.coughPulse)` at `view.ts:~800-815` so the existing pitch and roll jolt applies unchanged.
- Audio: `sound.cigCough(heavy)` (`audio.ts:225`).
- Visual: indoors, a puff of the current fog tint via `effects.emitSmokePuff(mouth, forward*1.2, 0.04, 0.3, 1.4, 0.18)` x 6, plus 4 to 6 tiny spray droplets (`-1`). Outdoors in cold (`s.cold > 0.2`) the existing breath fog (`effects.ts:667-682`) is enough; just spike it for 0.4 s.
- Interrupts: cancels an in-progress axe wind-up (section B4), tilts the held beer (`beerSpill`), jolts `grip` using the existing `tiltSpeed += 0.6` impulse pattern (`hands.ts:~3472`).

#### B3.3 Vomit fluid system (new `src/vomit.ts`, mirrors `PeeSystem`)
```ts
export type VomitParcel = {
  x,y,z, vx,vy,vz: number
  age, life, radius, seed: number
  chunk: boolean       // big slow bits vs thin spray
  hue: number          // 0..1 -> beige / ale-yellow / pale green; beer drinker leans yellow
  id: number
}
export class VomitSystem { parcels; splashes; wisps; step(dt, c, s, eye, forward, playerVel, snowCover): VomitStepResult; reset(); start(power: number) }
```
- **Emission:** 3 heaves at t = 0, 0.42, 0.85 s. Envelope `pulse(t) = max(0, sin(pi * (t - t_k)/0.28))`. Emission rate `~90 + 140*power` parcels/s inside a pulse (so about 60 to 120 parcels total, 70 percent thin spray, 30 percent chunks). Cone half-angle 0.32 rad around the look direction pitched down 0.5 rad (the gag camera dip aims it at the floor in front of you). Speed 1.2 to 3.2 m/s (pee is `1.85 + 3.75*pressure`, `pee.ts:~253`), chunk radius 0.020 to 0.040, spray radius 0.007 to 0.014. Mouth origin: `eye + (0, -0.06, 0) + forward*0.14`. Seated (`s.seat`) the origin is bench head height; the stream falls to the floor (`dropY` pattern at `pee.ts:~258`).
- **Integration:** same as `pee.ts:296-380`: gravity 9.81, drag `exp(-dt*0.55)` for chunks, `0.32` for spray, outdoor wind. Chunks bounce once on hard surfaces (`vy *= -0.18`) and spawn 3 to 6 splash droplets, then become a stain mark and die. Reuse `classifySurface()` (shared infra step 1) so stones, bucket, tub stove, water, snow, ground, wood behave identically to pee.
- **Rendering:** reuse the pee billboard path with type `-16` (thicker, opaque-ish, speckled dark bits via `step(.72, nz)`, desaturated cartoon palette, same glossy highlight idea as `effects.ts:66-71`). Stretch along velocity like pee (`effects.ts:764-773`). Caps: parcels 140, splashes 90, wisps 60.
- **Surface consequences** (this is where the fun is; copy the pee pattern):
  - **Hot stones** (`stones > 82`): `Sauna.vomitOnStones(amount, c)` like `peeOnStones` (`model.ts:454-492`): boiled steam, yellow-green wisps, `aromas.vomit += ...` up to 1.6, a loud sizzle. Also a comedic toast "Sssizzle... that was a mistake."
  - **Bucket:** `Sauna.vomitInBucket()` like `peeInBucket` (`:498`): `bucketMix.vomit += 2.2`, so the next ladle stinks. Players will remember this.
  - **Indoor floor/bench:** `StainMap` (shared infra step 2) gets a vomit blob; `Sauna.vomitIndoors()` adds `aromas.vomit` up to 0.85 and **a persistent odor source** `stainEmission = sum(stain)*k` into `aromas` until cleaned. The smell decays slowly (`decay 0.45`) so it can trigger a second round of nausea in the same cabin: a comic feedback loop that the player breaks by cleaning or airing out.
  - **Snow:** a greenish-yellow stain through `StainMap` (yard), sinks and melts using the same radial profile idea as `trails.paintPee` (`trails.ts:146+`); steam wisp like `pee.ts:~520-540` when cold.
  - **Water/tub:** ripple and 4 floating chunks that fade; tub water gets a "dirty" timer 90 s (tint lerp toward murky), no further sim.
- **Cleanup:**
  - Water: hold a filled ladle (`holding === 'water'`, `s.loaded`) and hold LMB on a stain: "Rinse (hold LMB)", consumes `loaded` ml at 80 ml/s, erases the stain in a 0.18 m brush, emits floor splashes. Suited to the water-bucket flow already at `hands.ts:~1740-1762`.
  - Towel: with `holding === 'towel'`, hold LMB on a stain to scrub (same stroke mechanic as window wipe, section B1). Marks the towel dirty (a tint on the cloth material; towel meshes at `towel.ts`), so you want to rinse it.
  - Stains also dry/fade slowly by 1 percent per 10 s outdoors, never indoors.

#### B3.4 Comic tone controls
- `sicknessMode`: 0 Off (nothing from this section), 1 Cough and dizziness (no vomit), 2 Full (cartoon vomit). Gross-out level is capped by the shader palette: pastel beige/yellow chunks with cartoon speckles, no realism textures.
- `sicknessSens`: Tough / Normal / Delicate (multiplies `sens`).
- Vomit event: 25 percent chance of a funny one-liner toast (a small `const quips: string[]`).
- Never fires during `s.paused`, `s.incapacitated` (`model.ts:~326`), diving or underwater, or within the first 20 s of a session.

### UX and feel
- A readable ramp: tag "Queasy" -> sway -> cough fits -> gag warning -> release. Each step is avoidable by a player who reacts (open door, step outside, stop pouring pee onto stones).
- Cough puff colour matches the cabin mix (smoke is greyish, pee is yellowish, per section B2 palette).
- Vomit lands in front of you; on the stones it is chaos; the stain is a lasting joke.
- HUD vitals: add a "Nausea" bar next to the existing alcohol/bladder indicators (`main.ts:~1805-1830` for bladder UI; `alcoholStage` tag area).

### Perf notes
- `VomitSystem` is idle (empty arrays, early return) except during a roughly 2.5 s event. Peak about 250 quads, within the cap alongside pee.
- `SickSystem.step` is O(#aromas), runs at the existing 60 Hz sub-step or at the render rate; both are fine.
- Stain map writes touch a 20 x 20 px region once per chunk landing; dirty-rect upload like `trails.flushDirty`.

### Implementation steps
1. Refactor `classifySurface` out of `pee.ts` into `surfaces.ts`; run `tests/pee.test.mjs`.
2. Section B2 prerequisites: `valence/irritant/nauseant` data, `profile()`, `exposure()`.
3. `sickness.ts` with `SickSystem` and events; unit-tested first.
4. `model.ts`: `vomitOnStones/InBucket/Indoors`, `aromas.vomit`, stain emission hook, `sickness` config keys, `appetite.fullness` drop. Add the vomit ingredient.
5. `vomit.ts` `VomitSystem` (copy `PeeSystem` structure).
6. `effects.ts`: type `-16` branch, parcel/splash/wisp draw (mirror `:750-798`), cough puff helper `emitCough()`.
7. `stains.ts` + `surface.frag` stain sampling (yard ground and cabin floor).
8. `view.ts`: instantiate `sick` and `vomit`, call `sick.step`, feed events: cough (via hands `applyCough`), gag (camera dip + toast + `sound.retch`), vomit (`vomit.start(power)`). Merge `coughPulse` into the camera code at `:806-823`.
9. `hands.ts`: `applyCough` (cancel wind-up, beer tilt), rinse/scrub interactions in `target()` when aiming at a stain.
10. `audio.ts`: `retch()`, `gulp()`, `splat(surface)`; remove the duplicated cough at `:378-390` once `SickSystem` supplies distress coughs (keep behind `airRisk` source).
11. `main.ts`: delete the pee-only cough (`:1838-1845`), add nausea HUD, rim colour, settings (`choose('sicknessMode', ...)`, `choose('sicknessSens', ...)`).

### Config toggles
`sicknessMode: 0|1|2` (default 1: cough only; vomit is opt-in so no one is surprised), `sicknessSens: 0|1|2|3`, `vomitCleanup: boolean` (default true; false = stains fade on their own after 90 s for players who do not want chores). Added to `defaults` (`model.ts:33`) and the `readConfig` enum table (`:104-121`).

### Tests to add (`tests/sickness.test.mjs`)
- Nausea rises monotonically with `aromas.pee` at head height and falls outdoors or with the door open.
- Nothing fires when `sicknessMode === 0`; mode 1 never emits `vomit`.
- Cough cadence: with `irritation = 0.8`, the average interval is under 4 s; at 0.1 there are no fits.
- Vomit gating: no vomit during cooldown, `immunity` slows buildup to about 30 percent, no vomit while `paused` or `incapacitated`.
- Pre-vomit warning lasts 1.6 s; opening the door during it emits `gagCancelled`.
- `VomitSystem`: total parcels within 60 to 140; all parcels die within 3 s; stones hit increases `aromas.vomit` and `stones` temp drops; bucket hit adds `bucketMix.vomit`; floor stain amount is conserved.
- `exposure()` interplay: kneeling smells low-lift (heavy) ingredients more.
- Stain-sourced odor: indoor stain raises `aromas.vomit` until cleaned; cleaning to 0 stops it.
- Config clamps: unknown `sicknessMode` falls back to default.

---

## B4. Log cutting minigame

> "better log cutting system with satisfying minigame, current is too easy, we should get log out of rack, place on pieniek (chopping block) then hit, with option to cut ourself (toggleable as difficulty parameter) and bleed if we cut very bad."

### Goal
Replace "click, click, always splits" with a skill loop: fetch a round from the woodpile, set it on the block (it can wobble and topple), wind up with a held LMB and power band, aim on the end grain with a sway that gets worse with fatigue/drink/cold, release into a swing, and get one of several outcomes, from a clean split to a stuck axe, to (optional) a cut. Bleeding and bandaging make the risk real, and splitting quality feeds firewood burn quality. Heavy on game-feel: hit-stop, camera kick, chips, layered crack audio.

### Current state (what exists and why it is too easy)
- Input: `hands.target()` offers one action at the block (`hands.ts:1453-1469`): "Take splitting axe", then "Raise axe . aim at centre" which calls `chop()`, or "Set another round" when `!roundReady`. There is no rack/pile interaction for rounds: `roundReady` is a boolean on the block (`:364, :518, :795-796, :827`), and rounds come back for free by pressing the same button (`chop()` first branch, `:795-799`). `exterior.round.setEnabled(roundReady)` at `:3168`.
- Swing: two clicks. First click sets `swing = 0` (`:800-803`); `swing` advances to 1.65 s (`:3343-3346`) as a pendulum; the arm animation uses `lift = sin(swing*pi/1.65)` (`:3493`); second click calls `chop()` again which evaluates `splitImpact(swing, offset)`.
- Scoring: `splitImpact(seconds, offset)` (`model.ts:285-289`): `angle = pi*clamp(seconds/1.65)`; `speed = sqrt(2*9.81*0.81*(1-cos(2*angle)))`; energy `0.5*1.6*speed^2*clamp(1-(offset/0.18)^2)`, max about 25.43 at 0.825 s with `offset = 0`. Success if `hit >= 9` (`:815`), i.e. about 35 percent of max, so the usable power window is roughly 0.30 s to 1.35 s (about 1 s of 1.65 s), and the offset must be under about 0.11 m (`offset` = perpendicular distance of the view ray from `(stump.x, 1.014, stump.z)`, `:807`) on a 0.29 m wide billet. Distance gate 2.02 m (`:817`). Essentially unfailable, no fatigue, no knots, no downside. `tests/world.test.mjs:8,120-121` assert `splitImpact` values, so keep `splitImpact` exported for the Casual path.
- Strike resolution: plays two sounds (`:810-811`), then `impact` callback (`:826-840`): `roundReady = false`, `s.record('split')`, spawns two `loose()` firewood clones with `+/-lateral` velocity (`:778-792`, capped at 36 loose logs, `Dropped` physics at `:2633+`).
- The axe is just an inventory item: `names.axe = 'Splitting axe'` (`gear.ts:17`); `holding === 'axe'` pose at `:3492-3502`; `strikeAge` drives the downswing pose.
- Wood supply: indoor rack `rack` (cap 23), `carried` (cap 4), `takeWood/returnWood/queueWood` (`model.ts:318-340`); free play keeps the rack stocked (`rack` shown as 40, `view.ts:936`). In `realistic` mode the rack only fills when the player returns carried logs (`hands.ts:1888-1892`). The outdoor woodpile (`outside.ts:233-259`) is decorative; loose split logs are gathered with E ("Pick up split wood", `hands.ts:1252-1281`).
- Burn: `burnRate(fuel, draft)` (`model.ts:~889`) ignores wood properties; `fuel` is a plain count (cap 4.01, `:342`).
- There is no health, bleeding, bandage or first-aid anything (grep confirms). `fatalRisk` deaths flow through the `danger` ladder at `model.ts:~1176`. `s.injury` is the existing 0..1 accumulator for fatal hazards.
- Block geometry: stump cylinder `outside.ts:~262-264` (top at y = 0.564 to 0.57), billet mesh built at `:289-291` (r 0.146, h 0.444, top about 1.014). `walkArea` yard blocks the stump radius 0.53 (`levels.ts:59`).

### Design

#### B4.1 State machine (new `src/chopping.ts`, pure, no Babylon, injected RNG)
```ts
export type ChopPhase =
  'idle' | 'carry' | 'placing' | 'set' | 'windup' | 'swing' | 'impact' | 'stuck' | 'recover'

export type Billet = {
  radius: number      // 0.11..0.17 m
  length: number      // 0.32..0.42 m
  hard: number        // 0.7 spruce .. 1.0 birch .. 1.45 oak
  moisture: number    // 0 seasoned .. 1 green (green wood: harder to split, worse burn, smokier)
  knots: number       // 0..3
  grain: number       // 0..1 straightness (crooked grain deflects)
  crackAngle: number  // rad, visible check across the end grain: the ideal strike line
  sweet: { x: number; z: number }  // ideal strike point (offset from centre, avoids knots)
}
export type Piece = { fuel: number; grade: number }   // grade 0..1: 1 = even, dry, clean split

export class Chopper {
  phase: ChopPhase = 'idle'
  charge = 0          // 0..1+
  fatigue = 0         // 0..1
  combo = 0
  stuck: number       // wiggle progress 0..1
  billet: Billet | null = null
  topple = 0          // wobble angle
  step(dt, c, s, input, aim): ChopEvents
}
```
Pure helpers (`strikeScore`, `resolveStrike`, `aimSway`, `placeStability`, `bleedFromSeverity`, `rollInjury`) are exported separately so tests do not need to construct a `Chopper`.

#### B4.2 Flow
**1. Fetch (carry state).**
- The woodpile at `yard(level).stack` gets a pick target (`hands.target()`, near the existing yard targets at `:1453+`): "Take round . E" within 2.0 m of `stack` (`levels.ts:29`, `stack = {stump.x, stump.z - 1.6}`; the pile `outside.ts:233-259`). One round at a time; `holding = 'round'`. Add to `Item`/`names` handling, `pickup()` (`:586`), `release()` (`:485`), `hands.logs`-style stride penalty `-0.07` while carrying (`view.ts:~694`).
- Supply: `Sauna.rounds` (free play 99, effectively infinite so casual players are not blocked; `realistic` starts at 10 and the pile slowly restocks 1 per 4 in-game minutes, "a neighbour drops a few", or simply refills when the player goes inside and returns).
- Billet generation: `makeBillet(rng, c.chopDifficulty)`: difficulty 0 = clean seasoned birch, difficulty 2 adds knots (0 to 3), crooked grain, oak/green rounds. The billet's wooden look reuses `billet` mesh scaled by `radius/0.146` and `length/0.444`; knots are 1 to 3 dark decal discs on the end grain via the same `S.EndGrain` material with a tiny extra geometry batch.

**2. Place on the block (`placing`, then `set`).**
- Aim at the block (existing target point `(stump.x, 1.01, stump.z)` r 0.48, `hands.ts:1454-1469`): "Set round on block . E". The round snaps to the block top with an offset `(dx, dz)` = clamp(aim point - block centre, 0.18). If `|offset| > 0.09 + 0.05*billet.grain_defect`, the round wobbles: `stability = 1 - |offset|/0.14 - 0.25*(1-grain) - 0.0*...`. Rules:
  - `stability >= 0.25`: sits flat.
  - `0 <= stability < 0.25`: wobbles for about 1 s (visual spring `topple`, sound of a rocking tock), then settles.
  - `< 0`: topples: spawns a `loose`-style falling round with spin; fun physics; player must pick it up (E) and retry. A "Steady" tap: hold E for 0.4 s while placing stabilises (+0.2).
- Casual difficulty skips wobble and auto-centres.
- Axe: unchanged pickup from the block; axe can also stay embedded in the block when stuck (visual).

**3. Wind-up (hold LMB, or hold E/Space), `windup`.**
- `charge` rises 0 to 1 in `T_CHARGE = 0.95 s` with ease-out (`1 - (1-t)^2`). Holding past 1.0 adds `overswing` which wobbles aim and drains stamina; past 1.25 s the arm gives out and the swing releases at reduced power (fatigue penalty).
- Visual: the axe rises using the existing `lift` pose (`hands.ts:3493`) driven by `charge` instead of `swing`; the arm trembles with `fatigue`.
- HUD: a thin vertical gauge near the crosshair (DOM like the `peeBtn` HUD elements built in `main.ts`) with a sweet band `[0.70, 0.92]` (band widths: Casual 0.45 to 1.0; Skilled 0.70 to 0.92; Master 0.76 to 0.88). Release inside the band gives full power; below scales linearly; above 0.95 applies overswing penalty.
- Aim indicator: a decal ring on the end grain of the round under the crosshair ray (see 4.3), colour green near the sweet point, amber otherwise. The ideal point `sweet` is shown as a faint tick on the visible crack line.
- Aim sway while charged: Lissajous drift `amp = 0.010 + 0.040*fatigue + 0.055*alcohol + 0.020*cold - 0.012*steadyBreath` (m on the block plane), freq about 1.7 and 2.3 Hz. Camera look moves the aim, but during `swing` (the 0.16 s downstroke) mouse look scale is 0.15 so you cannot correct after releasing (commit). `alcohol` and `cold` come from `Sauna.alcohol` and `Sauna.cold`. Holding still (no mouse delta for 0.3 s) gives `steadyBreath` up to 1.

**4. Swing and impact (`swing`, `impact`).**
Release LMB: downswing 0.16 s (reuse `hit = smooth(strikeAge/0.16)...` pose at `hands.ts:3494-3501`). At the impact frame sample the aim point `A` and `charge`:

```ts
export function strikeScore(charge: number, errAlong: number, errAcross: number, b: Billet, d: Difficulty) {
  const p = powerScore(charge, d.band)                       // 0..1.2 piecewise
  const e = Math.hypot(errAlong * 0.6, errAcross * 1.0)       // grain-aware: along the crack is forgiving
  const a = 1 - smooth(e / d.errMax)                          // errMax: Casual 0.18, Skilled 0.085, Master 0.055
  return p ** 0.8 * a
}
const need = (0.30 + 0.10*b.knots*0.5) * b.hard * (1 + 0.35*b.moisture) * (1 + 0.15*(1-b.grain)) // Q_split
```

| Outcome | Condition | Result |
|---|---|---|
| **Perfect** | `q >= 1.7*need`, `e < 0.02` | clean split, 2 equal halves, extra hit-stop and a chime, +1 combo, `grade` about 0.95 |
| **Clean** | `q >= 1.25*need` | 2 halves, `grade` 0.7 to 0.9, +1 combo |
| **Ragged** | `need <= q < 1.25*need` | splits, uneven halves or one half stays hinged and needs a light follow-up tap; splinters; `grade` 0.4 to 0.6, combo breaks |
| **Bite / stuck** | `0.55*need <= q < need` | axe bites in and sticks; enter `stuck`; wiggle to free (4.5) |
| **Bounce / glance** | `q < 0.55*need` (hard wood, weak, off-line) | axe rebounds with a kick; fatigue +0.1; may become a self-injury roll |
| **Miss block** | aim outside `billet.radius + 0.03` | axe lands in block top (chips fly, `axeDull += 0.02`) or sails past into the ground; self-injury roll if you stand too close |

Self-injury roll (only when `c.chopInjury` is on and difficulty >= Skilled):
```ts
// Stance: distance from player feet to block centre (0.75-1.0 m is safe; closer is risky)
const stance = clamp((0.85 - dist) / 0.30)             // 0 safe .. 1 dangerously close
const kick = outcome === 'bounce' ? 1 : outcome === 'miss' ? 0.8 : outcome === 'stuck' ? 0.1 : 0
const p = kick * (0.15 + 0.55*stance) * (1 + 0.8*fatigue) * (1 + 0.8*alcohol) * (c.chopInjury===2 ? 1.4 : 1)
if (rng() < p) wound(severity)
severity = clamp((need - q)/need) * powerScore * (1 + 0.5*alcohol)  // graze <0.25, cut 0.25-0.6, deep >0.6
```
So the way to avoid injury is real skill: stand about an axe-length away, keep stamina up, do not chop drunk, pick easy wood. Casual and "Injury off" never roll.

**5. Stuck axe (`stuck`).** Show the axe embedded; prompt "Wiggle free . move mouse left/right". Accumulate `sum(|dx| on direction reversals)`; free at 1.0. About 2 to 3 s of effort normally, `+0.04*bite` slower in hard wood. RMB held gives leverage (x1.6). On free: shower of chips; fatigue +0.08. Failing for 8 s drops to "give up: pull" with a 20 percent injury roll off the rebound only in Hazardous mode. Never a soft-lock.

**6. After a split.** Halves use the existing `loose()` clones (`hands.ts:778-792`) with physics at `:2633+`. Improve velocities: `lateral = right*sign*(0.9 + 1.6*power)`, `up = 1.1`, `spin = sign*(5 + 8*power)`; hinged halves keep one half on the block (`roundReady` becomes `blockState`). Splitting a half again ("Set half on block") yields 2 quarter sticks of `fuel 0.55` (kindling), each re-split follows the same loop with smaller `need` (about 0.5x). Gather with E as today (`:1252-1281`), then carry to the indoor rack (`returnWood`, `model.ts:326`).

#### B4.3 Aim decal
A flat disc mesh (radius = billet.radius) just above the block top, with a small shader or a DynamicTexture: crack line at `crackAngle`, knot spots, aim ring at the (swaying) aim point, and `sweet` tick. Hidden unless `holding === 'axe'` and aimed at the block. Casual shows a big forgiving ring; Master hides the crack line unless within 0.8 m.

#### B4.4 Stamina and combo
`Sauna.stamina` 0..1: each swing costs `0.07 + 0.05*charge`; regen `0.10/s` standing, halved indoors in heat (`air > 70`), -30 percent when `cold > 0.5`. `fatigue = 1 - stamina` modulates sway and the overswing limit. Combo: a clean/perfect split within 6 s of the last keeps the streak; HUD shows "Rhythm x3"; each combo step widens the sweet band by 0.02 and adds +5 percent power forgiveness, and plays a rising pitch on the crack. Any ragged/bounce/miss resets.

#### B4.5 Bleeding and first aid
New `Sauna` fields in the section near `injury/death` (`model.ts:~321-326`): `blood = 1`, `bleed = 0` (rate per second), `bandage = 0` (integrity 0..1), `woundSite: 'shin' | 'hand' | ''`, `faint = 0`.
```ts
wound(sev: number, site) {                 // adds a bleed
  this.bleed = Math.max(this.bleed, sev < 0.25 ? 0.004 : sev < 0.6 ? 0.012 : 0.030)
  this.woundSite = site
}
// per step
const hot = 1 + 0.8 * clamp(this.bodyHeat - 0.5)          // sauna heat dilates vessels
const thin = 1 + 0.5 * this.alcohol
const cold = 1 - 0.5 * this.cold                          // cold slows it
const rate = this.bleed * hot * thin * cold * (this.bandage > 0.15 ? 0.15 : 1)
this.blood = clamp(this.blood - rate*dt) 
if (sev < 0.25) this.bleed = Math.max(0, this.bleed - dt*0.0003)   // grazes clot by themselves in ~15 s
this.blood = clamp(this.blood + (!this.bleed ? dt*0.002 : 0))       // slow recovery when not bleeding
// bandage integrity drops fast in hot, wet conditions
this.bandage = Math.max(0, this.bandage - dt*(0.004 + (this.air > 60 ? 0.012 : 0) + this.wetSkin*0.006))
```
- Effects by blood level: `< 0.7` red vignette; `< 0.5` dizzy (reuse drunk sway channel at `view.ts:~793-805` and the CSS blur/desaturate path at `main.ts:1897-1920`); `< 0.25` faint for 5 s (`faint`, uses `s.incapacitated` semantics at `model.ts:~326`, so extend `get incapacitated()` to `|| this.faint > 0`) and a neighbour "patches you up" in non-fatal mode (`blood = 0.35`, `bleed = 0`); `blood <= 0.05` with `fatalRisk` adds `'Blood loss'` to the `danger` ladder (`model.ts:~1176`), otherwise no death.
- **First-aid:** a red box with white cross on the outdoor table (`land.table`, `levels.ts:28`) built in `outside.ts` near the table block (`:292-297`), plus optionally on the indoor rack shelf. Target text when `bleed > 0`: "Bandage wound . hold E 2 s". It plays a short wrap animation (two hands, reuse gestures at `hands.ts:3510-3530`), sets `bandage = 1`, `bleed *= 0.1`. If the bandage soaks through in the sauna ("Bandage soaked through"), a deep wound resumes bleeding at 40 percent. Pressing snow on the wound (outdoors in winter, `E` at snow) is an optional half-measure: `bleed *= 0.5` for 10 s.
- **Visuals:** 
  - Screen: use `veil` (`main.ts:1921-1927`) `--rim: #7a0a0a`, pulsing with a heartbeat `1 + 0.35*sin(2*pi*hr*t)`, `hr = 1.1 + 1.2*(1 - blood)`; reduce saturation using the existing `stress` filter.
  - Drips: type `-14` blood droplets (reuse the oil-drop style `effects.ts:91-93` with a dark red `drop` colour), emitted at the wound anchor: shin = `cam.position + yaw-rotated (0.15, -1.15, 0.12)` (visible when looking down), hand = the right grip. Spawn rate `bleed*60/s` capped at 20 live, ballistic; on floor contact write to `StainMap` R. Drip sounds are quiet `sound.tone` plinks.
  - Indoors blood on wood is reddish; on snow vivid red.

#### B4.6 Firewood quality and burn
- Keep `fuel` as count; add three scalars on `Sauna`: `rackGrade`, `carriedGrade`, `fuelGrade` (weighted means), updated in `takeWood`, `returnWood`, `queueWood/nextPiece`, `act('wood')` (`model.ts:318-364, 955-970`), and picking loose logs (`hands.ts:1252-1281` carries a `grade` on the `Dropped` log). Indoor rack logs default grade 0.6.
- `burnRate` multiplier: `rate *= 0.9 + 0.25*(1 - fuelGrade)*0.5 ...`: concretely, dry even splits (grade 1) burn steadier (rate x0.95, +3 percent stone heat per unit burn); ragged/splintery (0.4) burn faster and spike (x1.12) and cut `burnSeconds` (`:~895`); green wood (moisture high) gives `x0.85` heat and `+0.25` extra `smoke` into `addSmoke` (so bad splitting of wet wood can even trigger section B3 coughing indoors). `burnSeconds()` calls `burnRate`, so the HUD stays consistent.
- Grade table: `grade = clamp(0.35 + 0.6*cleanliness - 0.4*moisture + 0.1*perfect)`.

### UX and feel (game-feel checklist)
- **Hit-stop:** at impact freeze animation time scale to 0.04 for 0.08 s (clean), 0.05 s (glancing), 0.12 s (perfect). Implement inside `hands.update`: `if (freeze > 0) { freeze -= dt; dt *= 0.04 }` for the axe pose and particles only (not `Sauna.step`). Add a 0.25 s slow-mo (0.5x) on the flying halves for perfects.
- **Camera kick:** pitch +0.035 rad, roll +/-0.012, decays `exp(-dt*12)`. Feed `hands.chopKick` into `targetPitch/targetRoll` at `view.ts:~806-823` (same channel as cough). Skip if `!c.motion`.
- **Audio layers (new `Sound.axe*` using `burst`/`tone`, `audio.ts:104-143`):** whoosh on release (noise sweep up 600 to 2400 Hz, 0.18 s, volume = charge), impact "tock" (existing tone `176 -> 63 Hz` at `hands.ts:811`) plus a crack made of 3 to 4 decaying noise bursts at 1.2 to 3.4 kHz spaced 35 ms, a low thump 90 Hz; clean split adds a short bright "ring" 1760 Hz (existing `:829`); stuck = creaky saw rasp; block hit = dull thud. Pitch rises when wood is dry; wet wood is a deadened thwack.
- **Particles:** wood chips (type `-15`): 14 to 30 per clean split, tan pale/dark bark flecks, gravity, one bounce; sawdust puff (3 to 6 soft tan `-6`-style puffs); sparks only when an axe hits the iron (never). Cold outdoors: exertion breath puffs after a streak (`effects.ts:667-682` driven by `s.cold`; extend with `+ fatigue`).
- **Feedback text:** short announce lines via `announce()`: "Perfect", "Clean split . x3", "Ragged", "Glanced off", "Stuck!", "Too close to your shin!", etc.
- **Meter polish:** gauge pulses when you hit the band; tick sound on band entry.

### Perf notes
- `Chopper.step` is trivial. The aim decal is one 64-vertex mesh and a small DynamicTexture updated only while `holding === 'axe'` and aimed at the block.
- Chips: use the existing `sparks` array (`effects.ts:147, 192-223`, cap 160) by adding `kind: 'ember'|'ash'|'chip'`. A clean split adds at most 30 entries; they live 0.6 to 1.0 s.
- Blood drips: at most 20 live, plus stain writes only on landing.
- Loose logs remain capped at 36 (`hands.ts:784-790`). Quarter splitting increases the count, so keep the cap and recycle the oldest first.

### Implementation steps
1. `chopping.ts`: types, `makeBillet`, `strikeScore`, `resolveStrike`, `aimSway`, `placeStability`, `rollInjury`, `Wiggle`, `Chopper` state machine. Keep `splitImpact` exported from `model.ts` and delegate Casual mode to it.
2. `model.ts`: config keys (`chopDifficulty`, `chopInjury`, `chopBleed`), `blood/bleed/bandage/stamina/rounds/*Grade`, `wound()`, `step` integration inside `surroundings` (`:~700-780`), `incapacitated` and `danger` additions, `burnRate` grade hook, `readConfig` entries.
3. `outside.ts`: first-aid box mesh at `land.table`, axe-leaning-on-block mesh, scaling hooks for the billet (`round`, `outside.ts:289-291`), woodpile take target helper.
4. `hands.ts`: replace `chop()`/`swing`/`roundReady` (`:364, :793-841, :3343, :3492-3502`) with the `Chopper`. New actions: "Take round", "Set round", "Hold LMB: wind up", "Wiggle free", "Bandage wound". Add `holding === 'round'` carry pose. Keep a `legacyChop` code path for `chopDifficulty === 0` with auto-aim assist only if needed. Expose `hands.chopKick`, `hands.chopGauge`, `hands.lookScale` for view.
5. `view.ts` input: add LMB hold semantics. In `onpointerdown` (`:465-497`), if `hands.holding === 'axe'` and `hands.aimingBlock()`, start `hands.chopHold(true)` (do not `use()`); on `onpointerup` (`:578-583`) release `chopHold(false)` instead of treating as a click. Scale mouse look in `mousemove` (`:371-388`) by `hands.lookScale()` during swing, and feed wiggle `dx` to `hands.chopWiggle(mx)`. Keyboard: hold E/Space with the same pattern as `doorHoldDown` (`main.ts:1627-1641`).
6. `effects.ts`: `chip`, `blood` sprite types and spark `kind`.
7. `audio.ts`: `axeWhoosh`, `axeImpact(q, dry)`, `axeStuck`, `bandage`.
8. `stains.ts` hooks for blood drips (shared infra).
9. `main.ts`: chop gauge DOM and CSS, blood vignette (`veil` rim), vitals line "Blood", settings: `choose('chopDifficulty', ['Casual','Skilled','Master'])`, `sw('chopInjury','Self-injury & bleeding')`, desc text. Result screen stats: splits, best combo, cuts.
10. Optionally record `Sauna.record('split')` only on successful splits (`model.ts:~370` goals use `'split'`): keep the call at the actual split moment, not at the swing.

### Config toggles
- `chopDifficulty: 0|1|2` (Casual = old-feeling leniency with the new carry/place flow, auto-centre, no knots, no injury; Skilled = default for new sessions; Master = knots, hard/green wood, fatigue, narrow bands).
- `chopInjury: 0|1|2` (Off / Cuts / Hazardous). Hazardous allows deep cuts; actual death requires existing `fatalRisk` (`model.ts:45`) and `realistic`, consistent with how other lethal hazards are gated (`main.ts:502-504`).
- `chopFx: boolean` hit-stop and camera kick (tied to `c.motion` too).

### Tests to add (`tests/chop.test.mjs`)
- `strikeScore`: monotonic in power inside the band, zero accuracy past `errMax`, along-grain error forgiven more than across.
- `resolveStrike` table: Casual at charge 0.8 and error 0.05 is always `clean` or better; Master at the same input on knotty oak is `bite` or worse; deterministic with a seeded RNG.
- Injury: `chopInjury = 0` never wounds across 10,000 random strikes; `1` never produces `deep`; stance 0 gives under 2 percent; stance 1 plus fatigue 1 plus drunk gives over 30 percent for bounces.
- Placement stability: offset 0 stable, offset 0.18 topples, Casual never topples.
- Stuck axe: wiggle accumulator frees only on direction reversals, not on one-way drags; releases within 8 s.
- Bleeding sim (Sauna): `wound(0.7)` reduces `blood`; hot sauna bleeds faster than outdoors cold; `bandage` drops `rate` by about 85 percent; bandage integrity decays faster at `air > 60`; no death unless `fatalRisk && realistic`; `faint` clears and sets `blood` to 0.35.
- Fuel grade: weighted mean through `takeWood -> queueWood -> nextPiece`; green wood burns at lower `burn` and adds smoke; `burnSeconds()` is consistent with `burnRate`.
- Regression: `splitImpact` values in `tests/world.test.mjs:120-121` still pass.
- `readConfig` accepts and clamps new keys.

---

## B roadmap (Part B only)

| Phase | Work | Effort |
|---|---|---|
| 0 | Shared plumbing: `surfaces.ts` refactor (pee tests as safety net), event structs, config keys and settings UI skeleton | S |
| 1 | RMB wipe (arbitration, brush table, Bezier strokes, regrowth half-life, shader patchy regrowth and wet sheen) | S to M |
| 2 | Aroma data model and fog colour (`Ingredient` extension, `profile`, `fogParams`, per-ingredient decay, `saunaAir` colour terms only, config `aromaRealism`) | M |
| 3 | Aroma particles (`aromafx.ts`: hiss burst, palette plumes, motes, tar wisps, ceiling layer, `aromaFx` quality gate) plus new oils | M to L |
| 4 | Chopping core: `chopping.ts`, carry/place/wind-up/strike, gauge, Casual/Skilled, no injury (hit-stop, kick, audio, chips) | L |
| 5 | Wounds: bleeding model, first-aid box, bandage, blood visuals, burn-grade link, `chopInjury` toggle | M |
| 6 | Sickness core: `SickSystem`, coughs unified (replaces three ad hoc coughs), nausea HUD, gag warning (no vomit yet) | M |
| 7 | Vomit fluid, stains map, surface consequences (stones, bucket, snow, floor), cleanup interactions | L |
| 8 | Polish and balance: recipes and named blends, wood memory, drips on glass, master chop difficulty, perf audit on Eco preset, tune constants with playtests | M |

Dependencies: 0 is first. 1 is standalone. 2 before 3 and before 6. 4 before 5. 6 before 7. 7 reuses the stain map built in 5 (build `stains.ts` in phase 5 or 7, whichever lands first; the module is shared). Constants in this spec are starting points, expected to be retuned in phase 8.

---

# Reconciliation: Part A vs Part B

The two parts were designed in parallel. Where they touch, these decisions apply.

| Topic | Owner | Decision |
|---|---|---|
| Chop self-injury toggle | B4 | One key, `chopInjury: 0\|1\|2` (Off / Cuts / Hazardous) from B4. Part A's difficulty presets (A5) write this key; they define no second one. Death from bleeding needs `realistic` + `fatalRisk`. |
| Chop difficulty | B4 | `chopDifficulty: 0\|1\|2` is written by the A5 presets: Relaxed = Casual, Normal = Skilled, Realistic/Hardcore = Master. |
| Cough and vomit toggles | B3 | Use B3's `sicknessMode: 0\|1\|2` (off / cough only / cough + vomit) and `sicknessSens`. Part A's `coughEnabled` / `vomitEnabled` are **not** added. The A5 presets and the A8 key table map onto `sicknessMode` instead. |
| Vomit trigger from alcohol | A4 → B3 | A4's impairment feeds B3's nausea input. B3's `SickSystem` alone decides when to gag or vomit, and B3's `VomitSystem` renders it. |
| Bleeding and wounds | B4 | B4.5 owns the wound model, bandages and blood visuals. A6 "hazards" in the roadmap means wiring B4.5 into the danger chain and the A8 HUD only. |
| Stone temperatures | A7 | A7's per-stone heat grid is the single source of stone temperature. B2.3's heat response (oils scorching to tar above 170 °C) reads the temperature of the cell that was hit instead of one global stone temperature. B3's vomit-on-stones reads it too. |
| Water-on-stone steam visuals | split | A7 emits hit events (position, evaporated mass, cell temp). B2.5 `aromafx` turns them into the tinted hiss burst and vapour plumes. Both feed the existing `steamLayers`/`sim` uniforms and `Effects` pool. Neither replaces `saunaAir()`. |
| Fog colour | B2.4 | Only the colour terms after the raymarch loop change (see section 0). The density, noise, drift, gusts and steps of `saunaAir()` stay as they are. B2's step "saunaAir rewrite" means exactly this colour-term change. |
| Surface hits (pee, vomit, blood, chips) | B (shared plumbing) | `src/surfaces.ts` extracted from `pee.ts`, and `src/stains.ts` as the stain texture. |
| Config schema | A6c / A8 | All keys from both parts go through A6c's single field schema (defaults, `readConfig` validation and settings rows generated from one place) and the settings groups in section 0b. |
| HUD | A8 + 0b | A8.2's row and chip table is extended with B's rows: nausea, bleeding, chop gauge, wipe hint. All follow section 0b rules. |
| Look lag spring | A7 | A4's drunk look lag reuses A7's critically damped spring helper. |
| Mouse buttons | A7 + B1 | RMB means *wipe* only when aiming at foggy glass in reach (B1), *exit pour mode* while pouring (A7), and otherwise zoom/pee boost as today. Whichever mode the press starts in, it stays in for the whole press. |

# Combined roadmap

Effort: S = small, M = medium, L = large. Items in the same row can run in parallel.

| Step | Work | Parts | Effort |
|---|---|---|---|
| 1 | **Groundwork**: config field schema, `rules(c)`, `roomVolume` (A P0) + `surfaces.ts` extraction and event structs (B phase 0) + screenshot baseline set for section 0 | A, B | M |
| 2 | **Body core**: two-node `body.ts`, felt löyly, cooling/afterdrop, body HUD row with trend arrows and chips (A P1) ‖ **RMB window wipe** (B1) | A, B | M ‖ S-M |
| 3 | **Difficulty presets** with consumable logs (A P2) | A | M |
| 4 | **Ladle steering + stone grid** (A P3): the big feel win | A | M-L |
| 5 | **Aroma data model + fog colour** (B2 phase 2), then **aroma particles** hooked to the ladle hit events (B2 phase 3) | B | M, M-L |
| 6 | **Progression** with save/reset (A P4) ‖ **Chopping core** (B4 phase 4) | A, B | M ‖ L |
| 7 | **Drunk pipeline** (A P5) ‖ **Wounds/bleeding** (B4 phase 5) | A, B | M ‖ M |
| 8 | **Sickness**: cough first, then vomit and stains (B3 phases 6-7) + heat/drown hazards (A P6) | A, B | M, L |
| 9 | **Extensibility track** (can start after step 1, in parallel with 4-8): World and environment definitions (A P7) → sauna definitions and systems registry (A P8) → barrel and smoke saunas (A P9) → editor and picture frames (A P10) → first real-place environment (A P11) | A | L each |
| 10 | **Polish and balance**: B phase 8, tuning constants with playtests, perf audit on the low preset, before/after screenshot review | A, B | M |

Notes:
- `tests/world.test.mjs` (the Exposure test, which assumes the current flat swim chill) needs its timing updated when the body model lands. A2 says how.
- The real-place coordinates in A6b (for example Lake Inari) are placeholders; verify them before use.


# Deferred proposal: sauna editor

Status: not started. It's the last feature and gets a separate commit; ask the owner before starting. The design is in **A6d** (placement grid, snapping, prop catalog, undo, save/export/import) and **A6e** (custom picture frames). This adds what was learned while building everything else.

## Prerequisites (do these first, in order)
1. **Room definition instead of `Config` dims.** `dimensions(c)` (`src/model.ts`) derives everything (stove `sx,sz`, bucket `bx,bz`, benches, seats, door) from `width/depth/layout`. The editor needs a `SaunaDefinition` (A6a) that `dimensions()` reads instead. Keep `dimensions(c)` as an adapter so the existing callers (hands, effects, view, pourmode, sickness, chopgame) keep working.
2. **Stove and stone pile as data.** `room.ts` `furnish()` builds the 7×5 stone pile with a seeded RNG (pitch 0.118 × 0.142, flue gap where `j>0 && |i|<=1`). `src/ladle.ts` `StoneGrid` hard-codes the same layout and an approximate top height. When stoves become catalog items, generate both from one stove definition (`stoneGrid: {nx,nz,pitchX,pitchZ,skip}` as sketched in A6), and record real stone tops in `furnish()`.
3. **Walk area and collisions.** `walkArea(c)` and `yardClear()` are hand-written polygons. The editor must regenerate them from placed props (bench footprints, stove guard, bucket stool).
4. **Surfaces.** `src/surfaces.ts` classifies hits (stones, bucket, wood, floor…) by fixed geometry. Placed props need to register their surface boxes so pee, vomit, water and chips land correctly.
5. **Fog clipping.** `saunaAir()` clips rays to an axis-aligned room box (`W`, `R`, height 2.65). Keep the raymarch quality and only generalise the clip (box or barrel) from the definition; never cut steps or noise.
6. **Config field schema (A6c).** Settings rows, `defaults` and `readConfig` are still three hand-kept lists. Generating them from one schema makes editor-exposed parameters cheap.

## Editor features (from A6d), with notes
- **Mode:** a pause-like edit mode (camera free-fly or orbit) reachable from the configurator. The simulation is paused (`Sauna.paused`), and the HUD hidden except for editor panels (same style as the existing HUD: Manrope, lucide icons, translucent warm panels).
- **Catalog:** benches (1-3 tiers), stove types (wood, electric, smoke-sauna hearth), bucket and ladle stand, lamps, vent, window, towel hooks, speaker, picture frames, plants. Each item has footprint, snap rules (wall, floor, bench), surface kind and interaction targets.
- **Placement:** 5 cm grid with wall/edge snapping, rotation in 15° steps, collision check against other footprints and the door swing, live validity tint.
- **Undo/redo:** a command stack of `{add|move|rotate|remove|setParam}` ops; serialise the definition after each op for autosave.
- **Persistence:** localStorage key `sauna-layouts-v1` (versioned like `sauna-progress-v1`), JSON export/import (file download/upload), and a "Reset to preset" option. Validate on load and keep old saves loading (migration pattern as in `readConfig`).
- **Custom assets (A6e):** picture frames take user images via `<input type=file>`, downscaled to ≤1024 px on a canvas and stored in IndexedDB (not localStorage: size). Frames reference the image by id, with a size cap and a fallback image.
- **Tests:** pure tests for definition validation, snapping, collision, undo stack and save migration; a browser harness like `tests/ladle.mjs` that places a bench and a stove, saves, reloads and checks walkability and that the ladle still pours onto the new stove.
