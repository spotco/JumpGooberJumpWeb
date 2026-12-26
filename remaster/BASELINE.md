# JumpGooberJumpWeb — Baseline & Technical Findings

- **Repository**: `https://github.com/spotco/JumpGooberJumpWeb`
- **Branch**: `remaster-exploration`
- **Exact Base Commit (`origin/main`)**: `a61b1de72b216ba8a23e3fbbd75b5996aaff900d`
- **Date**: 2026-12-25
- **Stack**: Vanilla ES Modules + Phaser 3 (`lib/phaser.min.js`), no build step, served statically.

---

## 1. Observed Gameplay & Visual Baseline

Fourteen clean 500×520 screenshots were captured directly from the live browser build via [remaster/tools/capture_baseline.py](tools/capture_baseline.py) into `remaster/baseline/screenshots/`:

| Capture | World / Screen | Key Visual Elements Observed |
|---|---|---|
| `00_menu_main.png` | Main Menu | Dark-indigo redesigned menu rows over `menubg0.png`, stationary cream description bubble, Goober cursor |
| `01_w1_l1_intro.png` | World 1-1 | Lavender/periwinkle curling-branch forest (`bg1.png`), tiled blue-slate walls with 32px cyan grass top, hovering flower-orb `Textdisplay` + pixel speech bubble, Goober at bottom, compact Flash HUD at `y=503` |
| `01b_w1_l1_goal.png` | World 1-1 Goal | Animated wriggling cluster of fellow Goobers (`goal_green_1`/`2` + 4 outer edge strips) |
| `02_w1_l3_boost.png` | World 1-3 | Semi-transparent (`0.8`) animated orange/yellow chevron `Boost` updraft pads behind walls |
| `03_w1_l6_boostfruit.png` | World 1-6 | Swaying 24×28 glowing yellow `BoostFruit` pickups (grant 3 air jumps + yellow circle trail) |
| `04_w1_l11_flowerboss.png` | World 1-11 Boss | Rising 500×300 red coral-goo body (`FalldownBlock` fill + edges), orbital crimson spores, rotating flower head firing `flowershot` bullets |
| `05_w2_l1_trackwall.png` | World 2-1 | Misty lavender mountain backdrop (`bg2.png`), dashed blue `Track` with 11×11 `trackball` endpoints, solid `#57769c` `TrackWall` with 4 corner bolts and `#7788BB` outline |
| `06_w2_l4_trackblade.png` | World 2-4 | Spinning 50×55 `TrackBlade` sawblades riding horizontal/vertical tracks |
| `07_w2_l11_cloudboss.png` | World 2-11 Boss | Storm darkening overlay + diagonal snow behind 3-frame flashing `CloudBoss` and vertical lightning strike |
| `08_w3_l1_rocketlauncher.png` | World 3-1 | Snowy violet industrial tower backdrop (`bg3.png`), rotating `RocketLauncher` with charge dot and homing `Rocket` projectiles |
| `09_w3_l2_laserlauncher.png` | World 3-2 | Rotating `LaserLauncher` casting 4px red beam + fading red particle trail occluded by walls |
| `10_w3_l3_activatetrackwall.png` | World 3-3 | Player-pushed mechanical `ActivateTrackWall` cycling `mech1.png`/`mech2.png` when touched |
| `11_w3_l11_rocketboss.png` | World 3-11 Boss | `BossActivate` trigger zone, top red HP bar, scaling `0.75` crimson `RocketBoss` with 3-frame propeller and smoke trail, corner `RocketLauncher` |
| `12_level_editor.png` | Level Editor | Black 500×520 grid canvas (50px spacing + height labels), spawn Goober marker at `(250, 250)`, bottom toolbar (`MENU`, `PLAY`, `UNDO`, block selector, `INFO`, `HELP`, `BG`) |

### Observed Runtime Behavior
- **Simulation tick**: Fixed `33.33ms` (`1000 / 30` Hz) logic step in `GameEngine.tick()`, driven by an accumulator in Phaser's `update(_time, delta)` (capped at 5 steps/frame). `Guy.USE_TUNED_JUMP` is `false` (faithful AS3 physics active).
- **Input model**: Most-recent-wins key stack (`storekey`) with `jumpUnpressed` latch, 10-tick jump cooldown (`JUMPCDTIMER`), 5-tick coyote grace (`justtouched`), instant `ArrowDown` air-brake (`vx /= 1.3`), and emergent wall-slide super-jump (`isslide` → `vx = 10` shove).
- **Camera & scrolling**: Logical viewport is `500 × 520`. Whenever `testguy.y < 250`, `scrollSpd = roundDec((250 - testguy.y) / 9, 1)` is added to `testguy.y`, every block's `y`, and `currenty`. The single 500×1467 background image scrolls at `scrollSpd / 3` from `bg_y = -940` clamped at `0` (one layer only — no multi-plane parallax yet).
- **Culling**: `clearAbove()` hides blocks at `y <= -500` (`memRemoved = true`, re-shown when scrolling back into `[-500, 1000]`). `clearBelow()` permanently destroys and splices blocks at `y >= 1000`.
- **Canonical Level Data**: 33 campaign XML files (`data/world_{1,2,3}/level{1..11}.xml`), 3 challenge XMLs (`data/challenge/Challenge{1..3}.xml`), and `data/blank.xml`. Parsed by `src/LevelXmlParser.js` into 16 supported tag types, normalizing negative `width`/`height` (used frequently across Worlds 2–3, including both `bossactivate` zones in W3-11).

---

## 2. Rendering ↔ Simulation Coupling Audit (CRITICAL)

A remaster **cannot** assume visuals are already decoupled from gameplay. Direct code inspection found **11 concrete coupling points** where Phaser display objects currently own or alter simulation/collision state:

| # | File | Coupling Mechanism | Impact on Remaster |
|---|---|---|---|
| 1 | `src/core/Guy.js` (`hitTestObject`) | Calls `obj.container.getBounds()` to compute collision rects for `Goal` and `Boost`. | Changing `Goal` or `Boost` artwork size, edge overhangs, glow halos, or visual padding **directly changes collision bounds**! (Note: W1-1's top goal relies on the 16/14/17px outer edge strips extending `Goal`'s bounds.) |
| 2 | `src/blocks/BoostFruit.js` (`hitboxHitsGuy`) | Calls `this.fruitimg.getBounds()` (which depends on sprite size, sway angle, and respawn scale). | Replacing `boostfruit` with a larger/glowing sprite or changing sway angle alters pickup collision! |
| 3 | `src/blocks/Rocket.js` | Flight velocity `(dx, dy)` and homing turn logic read/write `this.rocketBody.angle` directly. | Rotating or wobbling the visual rocket container alters missile trajectory! |
| 4 | `src/blocks/RocketLauncher.js` | Aiming reads/writes `this.launcherContainer.angle`; **fire cooldown timer IS `this.chargeDot.alpha`** (`+= 1 / 125`, fires at `>= 1`). | Changing charge indicator visuals, easing, or hiding `chargeDot` breaks turret firing cadence! |
| 5 | `src/blocks/LaserLauncher.js` | Raycast direction reads `this.launcherContainer.angle` (`+= rotspd`). | Any visual anticipation/recoil rotation on `launcherContainer` shifts lethal beam angle! |
| 6 | `src/blocks/FlowerBoss.js` | Bullet launch angle reads `this.headwrapper.angle`. | Adding idle head bob/recoil rotation to `headwrapper` changes bullet trajectories! |
| 7 | `src/blocks/RocketBoss.js` | Flight vector `(dx, dy)` and `hitboxX/Y` read `this.bossbody.angle`. | Adding banking/tilt animation to `bossbody` alters boss path and hitbox! |
| 8 | `src/blocks/CloudBoss.js` | Horizontal tracking position IS `this.cloudcontainer.x`; lightning lethal check IS `this.thunderbody.alpha > 0.3`; storm darkness ramps `backgroundfill.alpha`. | Moving/bobbing `cloudcontainer` or altering lightning fade curve changes lightning hitbox and active kill frames! |
| 9 | `src/blocks/BossActivate.js` | Health bar drain animation reads/writes `this.hpinnerbar.scaleX` directly inside `update()`. | Replacing HP bar UI breaks state tracking unless decoupled to a numeric `hpDisplayRatio`. |
| 10 | `src/blocks/FalldownBlock.js` | `overlapsInnerHitbox` hardcodes `(-11, -9, +19, +19)` edge padding tied to the Flash red-edge PNG sizes (`red_top/left/bottom/right`). | Must become an explicit simulation constant (`EDGE_PAD = { l: 11, t: 9, r: 8, b: 10 }`) independent of art overhang. |
| 11 | `src/currentfunction/LevelEditor.js` | Instantiates live gameplay block classes directly in `blocklayer`, uses `b.x/y/w/h` for delete/move, and queries `child.getBounds()` for toolbar popups. | Editor must keep exact logical rect previews/hitboxes even when remastered visuals add decorative overhangs. |

### Non-Coupled / Safe Simulation Constants Observed
- `Guy` wall collision (`hitWall`, `checkCollision`) already uses explicit numeric `Phaser.Geom.Rectangle` hitboxes (`hitbox`: `(0, 2, 26, 22)`, `innerhitbox`: `(1, 4, 24, 20)`) against numeric `(wall.x, wall.y, wall.w, wall.h)` — **already decoupled** from `guydisplay`!
- `TrackWall` / `ActivateTrackWall` physics and `Track` endpoint math (`start`, `end`, `direction`) use numeric `x, y, w, h` — **already decoupled**.
- `TrackBlade` collision uses a 22px radius circle around numeric `(x, y)` — **already decoupled**.
- `Bullet` collision uses a centered 14×14 rect around numeric `(x, y)` — **already decoupled**.

---

## 3. Complete Asset & Visual-State Inventory

Audited from `img/` (171 PNGs), `snd/` (89 MP3s), `fonts/` (2 TTFs), and `BootScene.js`:

### A. Player (`Guy`) — 17 sprites + procedural burst
- **Locomotion/Air**: `guystand`, `guyleft`, `guyleft2`, `guyright`, `guyright2`, `guyup`, `guyupleft`, `guyupright`, `guydown`, `guydownleft`, `guydownright` (11 states)
- **Wall-Slide**: `guyslideleft` (offset `x=-1`), `guyslideright` (offset `x=+1`) (2 states)
- **Death**: `guyexplode/0..3` (4 frames at `(-8, -8)`) + 24 radial green circle particles (`0x76C346`)
- **Victory (`WinAnimation`)**: `guywin/1..9` + `blink1`, `blink2` (11 frames) + `Fireworks` confetti

### B. Arbitrary-Size Tileable Level Blocks (6 types)
- **Wall** (`wall`): `blueblock.png` (174×58), `blueblocktall.png` (75×202, used when `h > 58`), `blue/top.png` (176×32 overhang at `y=-32`). Dimensions in Worlds 1–3 span `w: 16..505`, `h: 16..493`.
- **Deathwall** (`FalldownBlock`): `redblock.png` (84×130) + 4 edge strips (`red/top` 93×11, `left` 13×142, `bottom` 93×11, `right` 9×143). Dimensions span `w: 20..500`, `h: 20..458`.
- **Goal** (`Goal`): 2-frame alternating fill (`greenblock.png`, `greenblock2.png`) + 4 outer edge strips (`green/top`, `left`, `bottom`, `right`).
- **Boost** (`Boost`): 5-frame animated fill (`yellowblock0..4.png`) + 2px `0xFFAA33` border, `alpha = 0.8`.
- **TrackWall** (`TrackWall`): solid `0x57769c` fill + 1px `0x7788BB` outline + 4 corner `trackbolt.png` (7×7).
- **ActivateTrackWall**: inherits `TrackWall` + 2-frame tiled `mech1.png` / `mech2.png` (150×150) cycling when pushed.

### C. Point / Fixed-Size Gameplay Objects (7 types)
- **Track**: procedural `0x5f95b1` dashes (`6×2` or `2×6`) + 2× `trackball.png` (11×11).
- **BoostFruit**: `fruit.png` (24×28, sways `±30°`, scales `0→1` on respawn/reveal) + yellow circle player trail (`0xFFFF00`).
- **Textdisplay**: 2-frame `textbug1/2.png` (36×49, flips horizontally when `x > 250`) + `speechbubble.png` (156×70) + `Bienvenu` 10px text, distance-faded within 110px.
- **TrackBlade**: spinning `trackblade.png` (50×55, `+8°/tick`).
- **RocketLauncher / LaserLauncher**: `launcherbase.png` (75×68), rotating `launcher1.png` (39×88), red charge dot / 4px red laser beam + fading red particle trail.
- **Rocket**: `rocket.png` (25×28) + `RocketParticle` smoke trail & 24-particle explosion burst.
- **BossActivate**: editor preview zone + gameplay red HP bar (`25,15` to `475,50`).

### D. Bosses (3 unique bosses)
- **FlowerBoss** (W1-11, W2-7, W3-5): 500×300 `FalldownBlock` body + `flowerstem.png` (39×45) + 3-frame `flowerhead/2/3.png` (86×68) + 20 orbital rose-curve particles + `flowershot.png` (14×14) bullets.
- **CloudBoss** (W2-11, W3-9): 3-frame `cloud1/2/3.png` (322×178) + `cloudthunder.png` (81×491) + storm darkening overlay (`alpha 0.1→0.6`) + diagonal snow particles.
- **RocketBoss** (W3-11, 2 encounters): `rocketboss.png` / `rocketboss2.png` flash frame (105×108, scaled `0.75`) + 3-frame `rocketpropeller1/2/3.png` (62×40) + trail & death explosion particles.

### E. Environments, UI, Menus & Editor
- **World Backgrounds**: `bg1.png`, `bg2.png`, `bg3.png` (each `500×1467`).
- **In-Game HUD**: `leveldisplay.png`, `menu.png`, `skip.png`, `back.png`, `soundon.png`, `soundoff.png`, `pause.png`, `unpause.png`.
- **Menus & End Screens**: `menubg0.png`, `titlelogo.png`, `menububble.png`, `transparentmenu.png`, 12 menu label PNGs, `complete1/2/3.png`, `creditslist.png`, `sitelogo.png`, `soundon/off.png`.
- **Level Editor**: 25 editor icon PNGs (`img/editoricon/*`), `play.png`, `undo.png`, `blank.png`, `info.png`, `help.png`, `bg.png`, `TextWindow` / `ConfirmationWindow` / `SubmitMenu` dialogs.
- **Audio & Fonts**: 89 MP3s (12 music tracks + 18 SFX + legacy/unused sounds), `Bienvenu.ttf` (`Game`), `acknowtt.ttf` (`Menu`).

---

## 4. Existing Tests, Recording/Replay & Debug Tools

| Tool / File | Purpose | Observed Status |
|---|---|---|
| `test/e2e/harness.html` + `harness.js` + `tests.js` | Deterministic manual-tick (`engine.tick()`) runner with 28 physics, collision, block, and visual-parity tests | **Verified 28/28 passing** in headless Chrome |
| `test/e2e/fidelity.html` | Live-record vs. deterministic-replay divergence test on W1-L1 (`maxDivergence < 0.01`) | Present; uses `engine.startRecording()` / `stopRecording()` |
| `test/e2e/editor.html` | LevelEditor smoke test (constants, placement, scroll, move, undo, XML export) | Present |
| `tests/e2e/game-boot.spec.js`, `game-fixes.spec.js` | Playwright wrappers around boot + harness (`playwright.config.js`) | Present (`@playwright/test` not yet installed in local `node_modules`) |
| Built-in Input Recorder (`F9` / REC button in `index.html`) | Records tick-stamped gameplay key events (`startTick`, `events[]`), auto-downloads JSON on goal touch, replayable via `?replay=<file>&level=<xml>` | Working; 2 sample recordings checked into `test/e2e/recordings/` |
| Debug Controls | `PageUp`/`PageDown` vertical scroll in `GameEngine`; DevTools `window.jumpDieCreateMain` & `window.jumpGooberJumpGame` globals | Working |

---

## 5. Observed vs. Remaining to Investigate

### Directly Observed & Proven
- Exact physics tick rate, input stack, camera scroll equation, culling thresholds, and all 11 visual-simulation coupling points verified directly in source and live Chromium execution.
- All 33 World 1–3 XML levels parsed and verified for spawn safety, block types, and negative-dimension normalization.
- All 28 deterministic harness tests pass on base commit `a61b1de`.
- Authenticated Google Flow workflow (`Nano Banana 3` + `Veo 3.1` / `Gemini Omni`) confirmed working via Brave DevTools MCP.

### Remaining to Investigate (In Later Phases)
- **Challenge levels (`data/challenge/Challenge{1..3}.xml`)**: Not yet individually playtested for visual edge cases or extreme negative/thin block dimensions.
- **Randomness seeding (`Math.random()`)**: `RocketBoss` vertical entry (`Math.random()*400 - 100`), `CloudBoss` snow spawns, and `Guy`/`Rocket` explosion particles use unseeded `Math.random()`. Exact tick-for-tick replay parity for W3-11 (`RocketBoss`) will require an injectable PRNG during parity tests.
- **Mobile / high-DPI scaling**: Current canvas is fixed `500×520` logical pixels (`Phaser.Scale.FIT`, `pixelArt: false`). Remastered 2×/3× artwork will need a verified HiDPI/internal-resolution decision (e.g., `1000×1040` or `1500×1560` render resolution mapped to the same `500×520` simulation space).
- **Audio remaster scope**: Untouched for now; current 89 MP3s stay canonical unless the user requests audio updates later.
