# JumpGooberJumpWeb — Remaster Architecture, Implementation & Parity Plan

- **Branch**: `remaster-exploration`
- **Base Commit**: `a61b1de72b216ba8a23e3fbbd75b5996aaff900d` (`origin/main`)
- **Leading Art Direction (User-Selected)**: **Direction B — 3D Paper Pop-Up Book & Handmade Miniature Diorama** (Visual North Star: [dirB_env_worlds.png](directions/dirB_cutpaper_diorama/dirB_env_worlds.png) — layered cut-paper and felt, tactile surfaces, soft physical lighting, tiny faithful simple green Goober, distinct Forest / Mountain / Clockwork-Factory worlds)
- **Companion Docs**: [BASELINE.md](BASELINE.md) | [Art-Direction Gallery](gallery/index.html) | [Prompt Manifest](prompts/checkpoint1_prompts.json)

---

## 1. Core Architectural Principle: Strict Simulation ↔ Presentation Separation

The #1 invariant of this remaster is **identical gameplay underneath**: same 30 Hz physics tick, same input stack, same collision rects, same camera scroll math, same RNG sequences, and same XML level format.

Today, simulation and Phaser rendering are fused inside every class (`Guy`, `GameEngine`, `blocks/*`). The remaster introduces a clean **two-layer runtime** with a one-way data flow (`Simulation → View` only; views never mutate simulation state):

```mermaid
flowchart LR
    XML["Canonical XML Levels\n(data/world_1..3/*.xml)"] --> Sim["Simulation Core (30 Hz)\nGameEngine + GuySim + BlockSims\nPure numeric bounds & events"]
    Input["Key Stack / Replay Script"] --> Sim
    Sim -->|"Read-only state snapshots\n+ transient SimEvents"| Pres["Presentation Layer (60+ Hz)\nThemeRegistry: Classic | Remastered"]
    Pres --> Classic["ClassicView\n(Original Flash textures)"]
    Pres --> Remaster["RemasterView\n(Multi-plane parallax, 9-slice art,\nsquash/stretch rig, ambient VFX)"]
    Sim -->|"Optional F8 overlay"| Debug["Collision Wireframe\n& Hitbox Overlay"]
```

### Concrete 11-Point Decoupling Migration Plan (from `BASELINE.md` Audit)

Every coupling point discovered in the baseline audit has a specific, reversible decoupling refactor (Phase 0 — *before* any new artwork lands):

| Coupling Point | Current Code | Target Decoupled State |
|---|---|---|
| 1. `Guy.hitTestObject(obj)` | Calls `obj.container.getBounds()` | Add explicit `getCollisionRect()` on `Goal` (`x-16, y-16, w+33, h+30` when `!noEdge`) and `Boost` (`x, y, w, h`). Zero `getBounds()` calls in physics. |
| 2. `BoostFruit.hitboxHitsGuy` | Calls `this.fruitimg.getBounds()` | Compute collision rect from numeric `(x, y, w, h, swayAngle, scale)` on the simulation object (`simScale = trailAlpha === 1 ? 1 : 1 - trailAlpha`). |
| 3. `Rocket` flight angle | Reads/writes `rocketBody.angle` | Store authoritative numeric `this.angle` on `Rocket`; view mirrors `rocketBody.setAngle(this.angle)`. |
| 4. `RocketLauncher` aim & cooldown | Reads `launcherContainer.angle` and `chargeDot.alpha` | Store authoritative numeric `this.aimAngle` and `this.chargeProgress` (`0..1`); view drives barrel rotation & charge glow/particles from those numbers. |
| 5. `LaserLauncher` raycast angle | Reads `launcherContainer.angle` | Store numeric `this.aimAngle`; raycast uses `this.aimAngle`, view copies it to barrel + laser beam renderer. |
| 6. `FlowerBoss` aim angle | Reads `headwrapper.angle` | Store numeric `this.headAngle`; bullets launch from `this.headAngle`, view may add cosmetic recoil/bob offset that never feeds back. |
| 7. `RocketBoss` flight angle | Reads `bossbody.angle` | Store numeric `this.bodyAngle`; flight & `hitboxX/Y` use `this.bodyAngle`. |
| 8. `CloudBoss` position & lightning lethality | Reads `cloudcontainer.x` and `thunderbody.alpha > 0.3` | Store numeric `this.cloudX`, `this.thunderAlpha`, `this.stormDarkness`; lightning hit check reads `this.thunderAlpha > 0.3`. |
| 9. `BossActivate` HP bar drain | Reads/writes `hpinnerbar.scaleX` | Store numeric `this.hpDisplayRatio` (`0..1`); view draws whatever boss bar style the active theme wants. |
| 10. `FalldownBlock` edge padding | Hardcodes `(-11, -9, +19, +19)` inside `overlapsInnerHitbox` | Promote to explicit `static EDGE_HITBOX_PAD = { left: 11, top: 9, right: 8, bottom: 10 }` constant shared by sim and debug wireframe. |
| 11. `GameEngine` culling & `LevelEditor` | `clearAbove/clearBelow` directly destroy/hide `block.container` | Route lifecycle hooks through `view.setCulled(bool)` / `view.destroy()`. Editor instantiates blocks with a lightweight logical-bounds query `block.getEditorRect()`. |

### Event Bus for Expressive Presentation Without Coupling
Simulation emits lightweight transient events each tick (cleared after the presentation step consumes them):
- `player:jump`, `player:wall_jump`, `player:wall_super_jump_start`, `player:wall_super_jump_end`, `player:land` (with impact `vy`), `player:wall_slide_start/end`, `player:boost_enter`, `player:fruit_eat`, `player:explode`, `player:fall_offscreen`
- `boss:flower_shoot`, `boss:cloud_flash`, `boss:cloud_strike`, `boss:rocket_swoop`, `boss:rocket_hit`, `boss:rocket_defeat`
- `rocket:launch`, `rocket:explode`, `level:complete`

Views subscribe to these events for **purely cosmetic** squash/stretch impulses, dust puffs, screen-shake (micro, optional, toggleable), petal bursts, and hit-flash shaders without touching simulation coordinates.

---

## 2. Preserving Physics & Behavior Across Both Modes

- **Logic clock**: `GameEngine.tick()` stays locked to `1000 / 30` ms (`33.333ms`).
- **Render smoothing (optional, view-only)**: Phaser renders at native display refresh (60–144 Hz). The presentation layer can smoothly interpolate sprite display position between `(prevX, prevY)` and `(x, y)` using `alpha = tickAccumulator / LOGIC_TICK_MS` (or disable interpolation if players prefer crisp 30 Hz stepping). Simulation always reads un-interpolated `(x, y)`.
- **Coordinate space**: Simulation stays in exact `500 × 520` logical coordinates. To render crisp high-res hand-painted artwork without blurriness, the Phaser game canvas can upgrade to **2× internal resolution (`1000 × 1040`, camera zoom `2`)** — or `1500 × 1560` (3×) — while every simulation coordinate, hitbox, and XML value remains untouched in `500 × 520` space. (Proven Phaser 3 pattern; zero impact on physics.)

---

## 3. Complete Asset Inventory & Production Pipeline

### Asset Groups Required for Full Remaster

| Category | Count / Scope | Authoring Strategy |
|---|---|---|
| **Goober Player Rig / Sprites** | ~12–16 core keyframes (idle, blink, run×4, jump launch, rise, apex, fall, wall-slide L/R, land squash, boost glow, explode×4, win×11) | Concept locked in Flow (`Nano Banana 3`, true RGBA) → hand-cleaned consistent-pivot sprite sheets + procedural squash/stretch & eye-tracking in Phaser |
| **World Parallax Backdrops (×3 Worlds)** | 4–5 parallax layers per world (sky, far silhouettes, mid foliage/peaks/towers, near atmospheric mist/light shafts, foreground drifting motes) | Generated in Flow (`2K` seamless horizontal/vertical bands), separated into depth layers with alpha, scrolling at `0.1× / 0.25× / 0.45× / 0.7×` of `currenty` (instead of Flash's single `0.33×` bitmap) |
| **Tileable Architectural Blocks (×6 Types)** | `Wall` (per-world visual biome skins!), `FalldownBlock` (organic hazard fill + 4 directional edge strips + corner caps), `Goal` (lively animated Goober-crowd fill + 4 edge strips + blinking eyes), `Boost` (animated updraft stream + glowing border + rising motes), `TrackWall` (riveted steel 9-slice), `ActivateTrackWall` (2–4 frame cranking gear-plate tile) | 9-slice + seamless interior tile + edge strip kits built at 2× (`512px` base tiles scaled to logical pixels) |
| **Point Props & Hazards (×7 Types)** | `Track` (rail tile + endpoint orbs), `BoostFruit` (glowing fruit + animated aura + sparkle trail), `Textdisplay` (animated flower-fairy guide + stylized readable speech frame), `TrackBlade` (high-res sawblade + motion blur rim), `RocketLauncher`, `LaserLauncher`, `Rocket` | True-alpha Flow (`Nano Banana 3`) generation + clean pivot/origin alignment + Phaser particle emitters |
| **Bosses (×3)** | `FlowerBoss` (body + animated vines/stem + 4-frame expressive chomping head + glowing spore bullets), `CloudBoss` (layered billowing storm cloud + charge arcs + dramatic bolt + angled rain/snow), `RocketBoss` (expressive crimson warhead + animated propeller + damage-state smoke/sparks + HP bar) | Multi-part Phaser containers with independent secondary motion driven strictly by sim state |
| **UI, Menus, End Screens & Editor** | Classic compact HUD skin (upgraded crisp 2× art keeping exact bottom-edge `y=503` footprint!), Main Menu & World Select art, World 1–3 Complete illustrations, Level Editor 25 toolbar icons | Keep HUD footprint non-intrusive; remaster icons & complete art last (Phase 5) |

### Production Pipeline (Adapted from `E:\dev\roblox_ads_analysis\GoogleFlow`)
1. **Prompt Manifests (`remaster/prompts/*.json`)**: Version-controlled JSON jobs grounded on real game screenshots and locked style sheets.
2. **Google Flow (`Nano Banana 3`, `2K`, High Thinking)**: Generates candidate art and true-alpha transparent cutouts (`=s0` full-res download via Brave DevTools session).
3. **Offline Asset Prep Scripts (`remaster/tools/`, Python + Pillow)**: Auto-trim, verify alpha channels, enforce power-of-two / consistent-pivot sprite sheets, convert final runtime assets to lossless/high-quality WebP (with PNG fallback if needed), and generate texture atlases + JSON manifests so the browser still requires **zero build step**.
4. **In-Game Visual Review**: Every asset is dropped into the vertical slice and reviewed both in motion and with the `F8` hitbox wireframe enabled.

---

## 4. Drawing Arbitrary-Size Level Objects (Seams, Corners, Edges & Edge Cases)

Existing XML levels contain blocks ranging from **16×16** tiny nubs to **505×493** giant pillars, plus overlapping walls and negative-dimension XML rectangles. Naive image stretching would destroy art quality.

### Recommended Construction Pattern: **Hybrid 9-Slice + Seamless Tiled Interior + Decorative Overhangs**

1. **Solid `Wall` (and Biome Variants per World)**:
   - **Interior**: Seamless 2× tiled texture (`TileSprite`) clipped strictly to `(0, 0, w, h)` — never stretches regardless of aspect ratio.
   - **Top Edge**: Tiled organic grass/moss/snow cap (`y = -24..0` decorative overhang) with **explicit left/right end-cap sprites** so grass tapers naturally at ledge corners instead of hard-clipping mid-blade.
   - **Side & Bottom Borders**: Subtle 4–8px sculpted stone rim strips inset *inside* `(0, 0, w, h)` + 4 corner caps so the visual edge aligns **to the exact pixel** with the physical collision wall.
   - **Small-block fallback**: When `w < 32` or `h < 32`, automatically scale corner caps down cleanly (`min(capSize, w/2)`) so narrow 16px pillars never invert or overlap corners.
   - **Adjacent-wall seam blending (optional polish)**: At level load, detect exact shared edges between touching static `Wall` rectangles and suppress interior seam borders where two walls meet flush (purely cosmetic, zero effect on `g.walls`).

2. **`FalldownBlock` (Red Deathwalls)**:
   - **Core + Hazardous Perimeter**: Seamless animated/pulsing fleshy-coral fill + 4 outer edge strips matching the exact `EDGE_HITBOX_PAD` (`left 11, top 9, right 8, bottom 10`) + 4 rounded corner clusters (fixing the classic Flash 1px corner gap!).
   - **Readability guarantee**: The brightest coral-red highlight sits *along the actual lethal boundary*, while soft ambient glow stays subtle so players never misjudge lethal reach.

3. **`TrackWall` & `ActivateTrackWall`**:
   - Crisp 9-slice riveted steel frame (`TrackWall`) with corner bolts locked to `(1,1)`, `(w-8,2)`, `(1,h-8)`, `(w-8,h-8)` (scaled to 2×).
   - `ActivateTrackWall` uses a tiled mechanical gear interior clipped inside a crisp metallic frame, with animated gear rotation/glow when `isactive === true`.

4. **`Goal` & `Boost`**:
   - `Goal`: Animated tile of expressive blinking Goobers + outer edge silhouettes matching the exact `(x-16, y-16, w+33, h+30)` touch bounds.
   - `Boost`: Layered translucent golden updraft ribbon (`TileSprite` scrolling upward) + subtle rising spark motes + crisp luminous border marking the exact `(x, y, w, h)` boost volume.

---

## 5. Animation Strategy & Video-Extraction Assessment

### State & Event-Driven Character Animation
- **Consistent Pivot**: Goober's visual root anchors at **bottom-center `(x + 13, y + 24)`** (exact bottom of `hitbox`), so vertical squash on landing compresses *downward onto the floor* without floating or clipping into platforms!
- **Procedural Juice (View-Only)**:
  - Jump launch: brief stretch `(scaleX: 0.80, scaleY: 1.24)` springing back to `(1, 1)` over ~140ms.
  - Landing: proportional squash based on pre-impact `vy` (`scaleX: 1.25, scaleY: 0.78` on hard drops).
  - Wall-slide: slight lean/squish into the wall + tiny sliding dust puffs.
  - Eye/expression look-ahead: subtle pupil shift toward `(vx, vy)` velocity vector.
  - All transforms live strictly on the view sprite — `Guy.hitbox` and `Guy.innerhitbox` never change by even `0.001px`.

### Dedicated Animation Spec: Wall-Slide "Super Jump" Clarity (Zero Physics Change)
In the original Flash game (preserved verbatim in [src/GameEngine.js](../src/GameEngine.js#L1037-L1044) and [src/core/Guy.js](../src/core/Guy.js#L168-L194)), the emergent **"super jump"** happens when:
1. Goober is wall-sliding (`guy.isslide === true`), and the player jumps: `inputStackMove()` sets `guy.vy = -15` and hard-codes `guy.vx = 10` (2× normal run speed `5`). On a left wall, Goober blasts right at `+10`; on a right wall, `Guy.updateFaithful()` bounces that `+10` off the wall via `vx = -vx / 1.1` (`≈ -9.09`).
2. When the player **lets go of horizontal direction** as they jump, `storekey` is empty so nothing brakes `vx` except `0.99` air friction — letting Goober rocket horizontally across wide gaps used in actual campaign level design. (If the player keeps holding into the wall, `inputStackMove()` immediately brakes `vx` back toward `±5`.)

Because this mechanic is essential to levels yet visually invisible in the original Flash sprites, the remaster makes it unmistakable purely from read-only simulation telemetry:
- **Phase 1 — Wall-Slide Coil Telegraph (`guy.isslide === true`)**: Goober presses visibly flat against the paper-stone edge like a coiled clay bead, emitting subtle chalk/paper friction puffs and a tiny bright-lime tension rim highlight on the wall contact seam.
- **Phase 2 — Super-Jump Launch Trigger**: Detect `wallJumpTick` when `inputStackMove()` executes `if (this.testguy.isslide)` (or `applySuperJump` in tuned mode). On the very next tick, if `Math.abs(guy.vx) > 5.8` (meaning the player let go and preserved the `≈ 9–10` shove instead of braking it), emit `player:wall_super_jump_start` and latch a view-only `superJumpActive = true` flag until landing (`canJump`) or horizontal speed drops to normal (`Math.abs(guy.vx) <= 5.5`).
- **Phase 3 — Unmistakable Diorama Payoff**:
  - **Wall Push-Off Pop**: A crisp die-cut **folded-paper starburst ring** + 6–8 tiny lime/gold paper confetti flecks pop off the wall contact point at launch.
  - **In-Flight Silhouette**: Goober stretches diagonally along its velocity vector with a thrilled wide-open cyclops eye & huge open grin, trailing a luminous **scalloped paper-streamer + golden-lime spark ribbon** for the entire duration of `superJumpActive`.
  - **Immediate Feedback on Braking**: If the player brakes mid-air (`|vx| <= 5.5`), the streamer cleanly dissolves so players intuitively learn the exact "let go to soar" timing without ever touching physics!

### Honest Assessment: What Can vs. Cannot Be Extracted from Google Flow Video
- **What Flow Video (Veo 3.1 / Omni) IS great for**:
  - Rapidly validating **atmosphere, lighting, motion feel, secondary foliage sway, particle cadence, and character personality** before investing hours in sprite production.
  - Serving as **rotoscope / timing reference** for animators or keyframe breakdowns (e.g., studying how Goober squashes, blinks, or how FlowerBoss lunges).
  - Occasionally generating small isolated **looping atmospheric overlays** (drifting pollen, slow cloud wisps) if shot on clean solid backdrops.
- **What Flow Video CANNOT reliably provide for a precision 2D platformer**:
  - **Production-ready gameplay sprite sheets directly**: Video models introduce frame-to-frame scale drift, shifting baselines/pivots, temporal morphing/hallucinated limbs, inconsistent outlines, and imperfect alpha edges.
  - **Arbitrary-size level geometry**: Generated video cannot handle dynamic 9-slice blocks or user-created Level Editor shapes.
- **Recommended Production Approach**: Use **Flow Video** for art-direction & motion look-dev; use **Nano Banana 3 (true RGBA still frames)** + **Photoshop/Pillow cleanup** + **Phaser state/spring-driven 2D rigs** for actual in-game sprites and bosses.

---

## 6. Visual Readability Standard (Precision Platformer Rules)

1. **Value & Saturation Separation**:
   - **Background parallax**: Low-to-medium contrast, desaturated cool atmospheric hues (`L*` compressed, no pure blacks or pure whites).
   - **Solid platforms (`Wall`, `TrackWall`)**: Medium-high contrast cool slate/indigo with crisp top-edge rim highlights marking the exact standable pixel row.
   - **Player (`Goober`)**: Highest saturation vivid lime-green + bright sky-blue cyclops eye + crisp dark outline/warm rim light — instantly locatable in <100ms on every world backdrop.
   - **Lethal hazards (`FalldownBlock`, `TrackBlade`, `Rocket`, `Laser`, Bosses)**: High-contrast warm crimson/coral/vermilion exclusively reserved for things that kill Goober (never use red for decorative background flowers or harmless props!).
   - **Helpful mechanics (`Boost`, `BoostFruit`, `Goal`)**: Radiant amber-gold (boosts) and vibrant Goober-green (goal), visually distinct from both walls and hazards.
2. **Effect Clutter Budget**:
   - Foreground particles never cover Goober's face/hitbox (`depth < player.depth` for ambient pollen, `alpha <= 0.45` for atmospheric mist).
   - No full-screen flash or heavy camera shake on routine jumps; micro-feedback only on deaths and boss hits.
3. **Gameplay-Scale Verification**: Every asset must pass a **true `500×520` (and `100%` desktop scale) readability test** alongside the `F8` collision wireframe overlay.

---

## 7. Level Editor & Existing Levels Strategy

- **Zero XML breakage**: All 33 campaign XMLs, 3 challenge XMLs, and any custom editor XMLs continue loading identically.
- **Editor rendering**:
  - Default editor view can render in the active visual theme (Classic or Remastered) **plus** a toggleable subtle logical-rectangle boundary outline (`1px` dashed) so creators always see exact placement rectangles when using Move/Delete.
  - Decorative overhangs (e.g., lush grass on `Wall`) never inflate `LevelEditor.getTopMouseOverBlock()` hit boxes, because the editor queries `b.getEditorRect()` (logical `x, y, w, h`).
  - Unusual XML cases (16px slivers, overlapping walls, negative-dim `bossactivate`, offscreen `y = -3000` towers) are explicitly covered by our 9-slice small-block clamp and `clearAbove/clearBelow` view culling.

---

## 8. Browser Performance & Asset Budget

- **No build step preserved**: Vanilla ES modules + static assets (`img_remaster/` or `assets/remaster/`). Offline Python scripts prep atlases before commit; browser loads static files directly.
- **Texture Atlases & Format**:
  - Pack sprites, block 9-slices, and boss parts into **2–4 WebP texture atlases** (max `2048×2048` each, supported by all modern browsers and Phaser 3).
  - Target total remaster payload: **~10–20 MB total** across all 3 worlds, with **lazy per-world background loading** so initial boot stays under **~3–5 MB** (<1.5s on broadband).
- **Draw-call & fill-rate budget**:
  - Keep active ambient particle count capped (`<= 60` on-screen motes) using pooled Phaser sprites/emitters.
  - Reuse parallax `TileSprite` layers instead of giant uncompressed full-height bitmaps (`500×1467` → layered repeating/tiled depth strips).
  - Maintain locked 60 FPS rendering on integrated laptop GPUs while running 30 Hz simulation.

---

## 9. Classic Visual Mode Feasibility & Cost

- **Feasibility**: **Very high** — once Phase 0 decouples the 11 simulation↔rendering touchpoints, both `ClassicTheme` and `RemasterTheme` implement the same `ThemeRenderer` interface (`createBlockView`, `createGuyView`, `createBackground`, `createHud`, `onSimEvent`).
- **Switchability**: Toggleable via a simple setting (`localStorage` preference + optional hotkey like `F7` / menu toggle), even mid-session on level reload.
- **Maintenance Cost**: **Low** — because simulation logic is shared 100%, bug fixes or new levels automatically work in both Classic and Remastered modes. Classic mode also acts as the **live ground-truth oracle** for automated parity tests!

---

## 10. Parity Verification Plan (Task 5)

### A. Automated Dual-Mode Tick-by-Tick Replay Harness (`remaster/tools/parity_check.js` / `test/e2e/parity.html`)
1. **Seeded PRNG Hook**: Inject an optional deterministic PRNG (`engine.rng = mulberry32(seed)`) used by `RocketBoss` spawn Y, `CloudBoss` snow, and particle bursts when running parity tests (defaults to `Math.random` in normal play).
2. **Dual Run**: Load the exact same level XML + input recording (`test/e2e/recordings/*.json` + new World 1–3 recordings covering wall-slides, super-jumps, boosts, boostfruits, tracks, lasers, rockets, and all 3 bosses) in **Classic mode** and **Remastered mode** from the same initial state.
3. **Per-Tick State Comparison**: At every tick `t`, assert bit-for-bit (or `< 1e-6`) equality on:
   - Player: `x, y, vx, vy, isslide, canJump, hashitwall, justtouched, boost, jumpavailable, jumpcd, exploded`
   - World: `currenty, deathcount, kill, cleared, levelCompleted`
   - Entities: positions/angles/states of active `TrackWall`, `ActivateTrackWall`, `TrackBlade`, `RocketLauncher` (`aimAngle`, `chargeProgress`), `Rocket`, `LaserLauncher`, `FlowerBoss`, `CloudBoss` (`cloudX`, `thunderAlpha`), `RocketBoss` (`hp`, `x`, `y`, `bodyAngle`), `BoostFruit` (`ready`, `trailAlpha`).
4. **Multiple Modes Covered**: Campaign Worlds 1–3, Challenge levels, and Level Editor playtest round-trip.

### B. Human-Readable Visual & Feel Verification
Numbers alone aren't enough if lavish art feels misleading! We will also build:
1. **`F8` Collision & Hitbox Debug Overlay**: Toggleable live wireframe showing exact `Guy.hitbox` (green), `Guy.innerhitbox` (cyan), `Wall` rects (blue), `FalldownBlock` padded lethal bounds (red), `Goal` touch bounds (bright green), `Boost` bounds (yellow), `BoostFruit` pickup bounds, `TrackBlade`/`Rocket` circles, and `Laser` raycast line — drawn directly over the remastered art so any visual-to-hitbox mismatch jumps out immediately.
2. **Side-by-Side Synced Replay Capture**: Automated script that replays a recorded run in both Classic and Remastered modes and composites synchronized frames (or side-by-side MP4/WebM) for human feel and readability review.

---

## 11. Phased Rollout, Risks & Rough Effort Ranges

*(Estimates below are rough planning ranges, clearly separated from proven baseline findings above.)*

| Phase | Scope | Exit Criteria / Checkpoint | Rough Effort |
|---|---|---|---|
| **Phase 0: Decouple & Parity Harness** | Refactor the 11 Sim↔View couplings behind `ThemeRenderer` interface; keep Classic visuals 100% intact; add seeded PRNG test hook, `F8` hitbox overlay, and dual-mode parity test. | All 28+ e2e tests pass; Classic vs. Stub-Theme diff = `0.0000` across all recorded runs. | **Small–Medium** (1–2 focused sessions) |
| **Phase 1: Playable Vertical Slice (W1-1 + W1-11)** | Implement locked art direction for Goober, World 1 multi-plane parallax, `Wall`, `FalldownBlock`, `Boost`, `BoostFruit`, `Goal`, `Textdisplay`, `FlowerBoss`, ambient VFX, and crisp Classic-footprint HUD. | Playable W1-1 & W1-11 in browser; side-by-side parity & feel review with you before scaling up! | **Medium** (2–4 sessions including art iteration) |
| **Phase 2: World 1 Complete & Polish** | Verify all 11 World 1 levels, complete art, `WinAnimation`, `Fireworks`, edge-case narrow/tall blocks. | All W1 levels playtested + parity-verified. | **Small–Medium** (1–2 sessions) |
| **Phase 3: World 2 Remaster** | World 2 parallax biome, `Track`, `TrackWall`, `TrackBlade`, `CloudBoss`, storm rain/snow & lightning VFX, World 2 complete art. | All W2 levels + CloudBoss playtested & parity-verified. | **Medium** (2–3 sessions) |
| **Phase 4: World 3 Remaster** | World 3 parallax biome, `ActivateTrackWall`, `RocketLauncher`, `Rocket`, `LaserLauncher`, `RocketBoss`, `BossActivate` HP bar, World 3 complete art & credits. | All W3 levels + RocketBoss playtested & parity-verified. | **Medium–Large** (2–4 sessions) |
| **Phase 5: Menus, Level Editor & Final Polish** | Remastered menu/world-select backdrop, editor theme support + hitbox grid, mobile/HiDPI check, asset size optimization. | Full game end-to-end QA + Classic/Remaster toggle verified. | **Small–Medium** (1–2 sessions) |

### Key Risks & Open Decisions
- **Risk — Visual/Hitbox Mismatch on Organic Art**: Lush grass/coral overhangs can feel unfair if the visual edge blurs past the collision edge. *Mitigation*: Enforce rim-highlight alignment + mandatory `F8` wireframe review on every tile kit.
- **Risk — AI Sprite Consistency Across Poses**: Multi-frame character animations from image generators can drift in proportions or shading. *Mitigation*: Generate a single locked turnaround/pose sheet per character, normalize scale/pivots offline, and rely on Phaser procedural squash/stretch + eye tracking to multiply expressiveness from fewer hand-cleaned keyframes.
- **Risk — Canvas Resolution vs. Classic Pixel Font**: Upgrading render canvas to 2× (`1000×1040`) improves painted art dramatically, while requiring crisp integer scaling for Classic mode and pixel fonts. *Mitigation*: Test 2× camera zoom in Phase 0.
- **Open Decisions (For User)**:
  1. **Which Art Direction** (A, B, C, or a hybrid) to pursue?
  2. **Canvas Resolution**: Keep `500×520` or upgrade internal render resolution to `1000×1040` (2×) while keeping `500×520` sim space?
  3. **Classic Mode Toggle**: Include toggleable Classic visual mode (recommended — low cost once decoupled)?
  4. **HUD / Audio**: Keep exact Flash HUD layout in remastered textures (recommended), and keep original audio untouched for now?
