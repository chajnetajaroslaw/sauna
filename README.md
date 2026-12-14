# Löyly

A single-player, first-person wood-fired sauna in Babylon.js. Run **Start Sauna.cmd** on Windows or use **npm ci** followed by **npm run dev** on Node 24. Use a WebGL 2 browser with hardware acceleration. Keep the local server running while you play.

## Play modes

Choose an experience in **Settings** and a challenge with the **session timer**. Switching modes starts a fresh session. The room, controls, graphics preferences and hazard switches persist locally.

- **Fun** is the default for new players. It includes endless supplies, beer and nonfatal mishaps. Opening the stove hatch increases draft. A very hot stove with an open hatch can start a fire.
- **Peaceful** gives you endless fuel and water with disasters and bodily mishaps switched off. Choose **Mad Sandbox** for the full range of hazards.
- **Realistic** starts with no prepared wood or water. Gather snow at the metal pail on the porch. It goes to the stove pot and melts as the stones heat. In snow-free weather the pail collects liquid water. The tap transfers the available reserve into the bucket. Quick wood actions draw on logs you have stacked indoors.
- Realistic enables cold exposure, open-firebox hazards, stale air, blackouts and fatal outcomes. In **Settings** you can disable fire, stale air, blackouts and fatalities individually. Exposure accelerates in the creek and when wet. A heated room or tub restores warmth. Open the cabin door or vent to clear stale air, and close the stove hatch to contain sparks. The simulation uses fictional game values and accelerated time.
- Click the **timer** to choose Free play, Fire & ice or Aufguss. Objectives appear on the left. Choose Lake Inari or Pine Lodge under **Customize**.

## Things to try in Explore

- Leave the basket beside the chopping block while loading it. Hold a split log, aim at the basket and press **E** to put it in, or toss it with **Q**. The basket catches logs until it holds ten. Press **R** to take one out. With empty hands, press **E** to lift the basket and **E** at the indoor rack to unload it. **Q** returns the basket with any leftovers.
- Take the snow bucket on the right of the porch. Look down at snow beyond the porch and sweep with **left mouse** held or tap **E**. **Q** sets it beside the water bucket indoors or returns it to the porch outdoors.
- For a snow ritual, aim an oil bottle at the snow on the sauna floor and press **E**. Return the bottle with **Q**. Press **E** at the bucket to pack a snowball by hand, then **E** at the stones to place it. Above 100°C the balls release dense, scented fog without making tar. A full bucket makes four balls. **Q** returns an unused ball to the bucket.
- For gentle steam, lift the floor bucket with **R** while it holds snow, or **E** otherwise. Press **E** at the stove to simmer the whole bucket. Add oil or opened beer. Once melted, press **R** at the pot for a ladleful.
- For a big burst of steam, throw a full beer at the hot stove. A bottle with less beer makes less steam. Indoor spills on walkable floor can be scrubbed or rinsed.
- Save YouTube songs and playlists in the jukebox. Clear the last three plays without losing favourites. Optional distance fading keeps your volume setting as the maximum.

## Launch URL parameters

The default URL launches in the regular mode using saved local settings. Add query parameters to share a specific starting setup without overwriting the recipient's saved defaults:

- `?explore=1&wood=split` (shorthand: `?explore&split`) — launch straight into **Explore** mode (`E`) with an empty indoor rack so you must cut logs outside first.
- `?explore=1&wood=split&yt=<VIDEO_ID>` or `&list=<PLAYLIST_ID>` — also queue custom YouTube background music (accepts bare video IDs, playlist IDs, full YouTube links, or both `yt` + `list`). Opens in compact audio-only mode and starts automatically on the first click or keypress to satisfy browser autoplay rules. Add `t=90` / `start=1m30s` to seek, `loop=0` to disable looping, or `video=1` to show the expanded video player.
- `explore=1` / `mode=explore` (`0` or omitted for default mode) — start in Explore mode on foot.
- `wood=split` | `stocked` | `endless` (aliases `logs`, or shorthand flags `split=1` / `cut=1` / `chop=1`) — set the firewood supply rule.
- `yt` / `v` / `music` / `bgm` / `list` / `playlist` — custom YouTube video or playlist background music.
- Optional overrides: `difficulty=relaxed|normal|realistic|hardcore`, `water=tap|gather`, `matches=0|1`, `hunger=0|1`, `chopDifficulty=casual|skilled|master`, `chopInjury=off|cuts|hazardous`, `scenario=free|fire|aufguss`, `level=inari|lodge`, `season=winter|spring|summer|autumn`, `compact=0|1`, `video=0|1`.

## Explore on foot

Press **E** to explore. At the cabin door, **E** passes through and **Q** opens or closes the door. An open door cools and ventilates the room.

1. At the chopping block, hold **LMB**, **E** or **Space** with the axe to wind up. Aim near the centre and release in the marked band. With the axe held you can take a split half back to the block for kindling. Hold **E** while placing to steady it. Set a new round or half on the block to automatically take up the axe again. Walking away returns the axe.
2. **Q** returns the axe. Aim at loose wood and press **E** per piece. Carry up to four logs. At the indoor rack **R** stores the armful and **E** takes one piece.
3. At either stove, **E** opens the firebox. Click once per log in quick succession to queue loading. With empty hands, use **E** inside the loaded firebox to strike a match. **R** closes the hatch. The sauna holds five pieces and the outdoor tub holds three.
4. Wade into the creek to swim. **E** dives and resurfaces. Back on land, take a clean towel left of the sauna door with **E**, hold **H** to dry off and head inside to warm up. Set **Procedure guide** to Off, Subtle or Full in Settings. Aim at the wooden tub to enter and use **E** to step out. The nearby table holds a drink and cigarettes. Use **E** to take one, aim away and interact again to use it.
5. The long bench has rolled towels, a hand fan, a whisk and a hat. With a towel or fan in open air, hold **left mouse** to wave or **R** to spin. Tap **E** for a single wave. Aim at a bench and press **E** to lay out a towel. Sit with **E**, or use **R** to lift the towel. Blue seats on the floor plan are the lower tier.
6. Build steam with successive hot pours. Fans and towels mix the ceiling layer down. Get near the misted window, hold the mouse button and move to draw, or drag on touch. A towel makes a wider stroke. **E** wipes an arc. Cleared patches slowly mist over again.

## Cook on either stove

- Aim at the board on the outdoor table. **E** starts three timed cuts. Press **E** as the marker crosses gold. A miss bounces the meat and breaks your streak. Each cut adds 9% cooking speed. **R** takes the meat immediately, even mid-challenge.
- Heat the sauna or tub stove with wood. Aim at the small grate on top and press **E** to toss the meat on. Wait for **seared**, flip with **E**, then take with **R** once **Ready**. Both sides brown independently. The indoor stove adds roast or burnt aromas to the air until ventilation clears them.
- Aim away and press **E** per bite. **Q** throws food. Recover misses or try landing a shot on a grate. In Realistic, hunger slows movement and starvation can end a session with fatalities enabled. Raw, undercooked and burnt bites cause temporary food poisoning. These are fictional game rules.
- With beer, **E** pops the cap, then takes a sip. **Q** throws the bottle. With a cigarette, **E** puffs and **R** blows a ring. You can sit or enter the tub with food or beer. Use **E** to eat or sip and **R** to get up. **R** also spins a held fan.

## Quick controls and aromas

1. Start with **Add wood**, then choose **Light stove** once the log is inside. Hover over the stove or aim at it in Explore for live status.
2. Watch the room and stone temperatures under **Stove**. Higher draft burns fuel faster. Ventilation clears steam and releases heat.
3. Scroll over the bucket for 100, 200 or 350 ml and press **E** to scoop. Aim at the stones and click for an automatic pour. Hold left mouse nearby to steer manually, scroll to adjust height and pour speed (higher pours faster, lower is gentler), and release to stop. Tune manual pour speed or disable manual steering under **Settings → Löyly**.
4. For the session challenge, land three pours while the simulated air is 65–95 °C and the stones are at least 130 °C. These are game scoring values.
5. The wood rack is on the wall beside the entrance. Carry a log to the firebox or try tossing it into the open hatch. A missed throw can be recovered from the floor.
6. Essential oils stand on a tray on top of the wood rack. In Explore, take a bottle, aim at the bucket and interact: your hand reaches over the water and drips three drops that fall, land and swirl their colour in. Put it back with Q, take another and mix. Every ladle carries its share of the blend, the steam takes the blended tint and the room scent follows the mix. Refilling dilutes the blend. The Aroma panel offers quick bucket blends and a standard splash for every ladle.
7. The louvred vent above the bucket and the hinged air intake under the firebox door show the ventilation and draft settings. In Explore, aim at either and interact to step through 25 % positions, or use the mouse wheel for 5 % steps. An open vent draws steam towards it.

| Input | Quick controls | Explore |
| --- | --- | --- |
| WASD or arrows | Walk or look | Walk or look |
| Mouse | Drag to look, click stove or bucket | Look and click to interact. Drag if mouse capture is unavailable |
| Mouse wheel | | Fine-tune the vent, air intake or draft you aim at |
| E | Enter Explore | Use the object under the reticle |
| Space | Light, load an empty stove or pour | Interact |
| Q | | Toggle the targeted cabin door, otherwise toss or return the item |
| G | | Tap to safely set beer at your feet (or bench/rim), hold to aim a ghost preview, release to place or Escape to cancel |
| F / R | Add a log / refill | R for the contextual action |
| U | Unstuck · return to clear floor | Same |
| P / V | Pause simulation / reset view | Same |
| C / H | Next seat / hide interface | C to kneel or stand. Hold H with a clean towel to dry off after leaving the water |
| N | | Fight down a gag warning |
| B | | Start or end breathwork. Hold Space or left mouse, release on gold, tap when the spark hits gold, then optionally tap on mint for +75 |
| T | | Highlight stains. Hold left mouse over a stain with the towel and sweep side to side. Press E at the tap above the bucket to rinse the towel |
| X / Escape | Close a panel with Escape | Leave Explore |
| Shift | Walk faster | Walk faster |

On touch devices use Explore's joystick, drag to look and tap an action. Exit Explore to change settings or use quick actions. Tap a bench in Explore to sit, then interact to stand up. Music continues when the simulation is paused.

## Customize

Use **Customize** for the three room presets or set width (3.4–6.4 m), depth (3.6–6 m), bench layout, timber, lighting, window and accessories individually. Numbered seats are based on nominal bench length. Selecting a seat previews its first-person view. Edits are applied live and saved locally on closing the editor. Use **Discard edits** before closing to revert. The session itself resets on reload.

The season button opens time, weather and season controls. The default day lasts 24 real minutes. Hold the clock or change the cycle to six or two minutes. Automatic seasons advance once per simulated day when enabled. Weather is simulated locally.

**Music** includes three synthesized looping compositions. A YouTube video or playlist link opens an embedded player. YouTube requires an internet connection and permission from the video owner to embed playback. Use the player's controls to pause it or set its volume. The rest of the app uses local assets.

## Performance

Start with **Settings → Performance presets → Eco** on slower hardware. Tune resolution scale, steam detail and exterior detail separately. The presets change the number of fog samples, local plume particles, forest detail, weather particles and water reflections. The thermal model, maximum fog density, window drawing and object interactions are the same in every preset. High uses the full effects and up to 1.75× device resolution. Enable the FPS display to check your own machine.

## Simulation and extension points

- **src/levels.ts** defines room defaults, yard anchors, terrain and walking limits. Append a location to the registry and keep existing indices stable for saved designs. The two locations currently share the rectangular room generator and seasonal panoramas. A barrel-shaped cabin would also need a matching shell and walking bounds.
- **src/scenarios.ts** defines ordered goals. Use existing activity events or extend the event union and report a completed interaction with Sauna.record. Optional predicates inspect session state.
- **src/gear.ts** builds portable props, **src/glass.ts** tracks strokes in window coordinates, and **src/trails.ts** stores snow compression in world coordinates.

- **src/model.ts** holds the accelerated thermal and moisture model, wood consumption, shared stove commands, seats and season clock. The model uses separate stone, air and wall temperatures, evaporating water film, drainage, ventilation and a saturation-pressure estimate. Volume and time coefficients are tuned for play.
- **src/geometry.ts**, **src/room.ts** and **src/outside.ts** generate the room, furniture, pine branches, shore and airborne precipitation. **src/surface.frag** shades materials and calculates the distant landscape, wind ripples, moving sky, glass and fire. The distant shoreline uses seasonal panoramas. Art provenance and generation prompts are in [ASSETS.md](ASSETS.md).
- **src/infusions.ts** is the registry of bucket additives (currently essential oils) and the mixing helpers. Adding a new additive such as ice means adding an entry with a new `kind`, handling it in `Sauna.dose` and giving it a shelf prop in **src/room.ts**. Colours, steam tint and scent blending pick it up automatically.
- **src/effects.ts** simulates ballistic water parcels, splash and drifting steam. **src/hands.ts** handles proximity, carrying, slosh and approximate rigid-body impacts. The simulation uses lightweight game physics and is unsuitable for engineering calculations.
- **src/view.ts** integrates rendering and input. **src/main.ts** owns the HUD, local persistence and layout controls. **src/audio.ts** generates effects and tracks with Web Audio.
- Future multiplayer or NPC work can reuse the seat IDs and commands. Add actor-specific inventories, seat reservations, authority over dropped objects and shared simulation snapshots before supporting multiple occupants. There is currently one camera and one actor.

## Verification

Run **npm test** for deterministic simulation tests and **npm run build** for type checking and production output in **dist**. Run **npm run preview** to serve that build. For browser tests start the dev server on port 5173, install Playwright Chromium with **npx playwright install chromium** if needed, then run **node tests/smoke.mjs**, **node tests/explore.mjs** **node tests/aroma.mjs**, **node tests/walking.mjs** **node tests/activities.mjs** and **node tests/kitchen.mjs**. The browser harness accelerates warm-up and positions the camera for repeatable interaction checks. It saves frames in **checks**.
