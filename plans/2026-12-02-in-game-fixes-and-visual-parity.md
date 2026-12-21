# In-Game Fixes and Visual Parity Plan (2026-12-02)

This plan outlines the sequential tasks required to complete in-game visual parity, asset preloading, boss battle interactions, and implementation tracking for JumpGooberJumpWeb.

---

## Task Sequence

### Phase 1: Asset Preloading (`src/scenes/BootScene.js`)
Ensure all checked-in sprite and texture assets are registered in `BootScene.js`:
- [x] Preload `mech1.png` and `mech2.png` (`img/block/blue/mech1.png`, `img/block/blue/mech2.png`) under keys `mech1_img`, `mech2_img`.
- [x] Preload `cloud1.png`, `cloud2.png`, `cloud3.png`, and `cloudthunder.png` (`img/boss/cloud1.png`, etc.) under keys `cloud1_img`, `cloud2_img`, `cloud3_img`, `cloudthunder_img`.
- [x] Preload `rocketboss.png`, `rocketboss2.png`, `rocketpropeller1.png`, `rocketpropeller2.png`, `rocketpropeller3.png` (`img/boss/rocketboss.png`, etc.) under keys `rocketboss_img`, `rocketboss2_img`, `rocketpropeller1_img`, `rocketpropeller2_img`, `rocketpropeller3_img`.
- [x] Preload red block edge strips (`img/block/red/top.png`, `left.png`, `bottom.png`, `right.png`) under keys `red_top`, `red_left`, `red_bottom`, `red_right`.
- [x] Preload track bolt image (`img/block/blue/trackbolt.png`) under key `trackbolt_img`.
- [x] Preload track ball image (`img/block/track/trackball.png`) under key `trackball_img`.

### Phase 2: In-Game Block & Boss Visual Parity
Replace primitive geometries with source-matched textures:
- [x] **`ActivateTrackWall.js`**: Replace placeholder colored rectangles with `mech1_img` and `mech2_img` tileSprites/images toggling on activation.
- [x] **`CloudBoss.js`**: Replace Phaser ellipse primitives with `cloud1_img`, `cloud2_img`, `cloud3_img`, and `cloudthunder_img` textures.
- [x] **`RocketBoss.js`**: Hook up preloaded textures for `rocketboss_img`, `rocketboss2_img`, and `rocketpropeller1_img`/`2`/`3`.
- [x] **`FalldownBlock.js`**: Enable `addEdge` edge strips with `red_top`, `red_left`, `red_bottom`, and `red_right` textures.
- [x] **`TrackWall.js`**: Replace the primitive rectangle bolt with `trackbolt_img`.
- [x] **`Track.js`**: Render rail endpoints using `trackball_img` graphics.

### Phase 3: Boss Battle Interactions & Logic Polish
Finalize inter-class mechanics for boss battles:
- [x] Verify `RocketBoss.js` <-> `BossActivate.js` hit callbacks (`BossActivate.hit()` when rocket collides).
- [x] Verify boss death flow (`BossActivate.addShowAfter(g)`), boss explosion animations, and revealing hidden `BoostFruit` objects upon boss defeat.
- [x] Verify World 3 Level 11 (Rocket Boss level) plays through without errors.

### Phase 4: Level Editor & Gameplay Verification
- [x] Perform a full sanity pass on `src/currentfunction/LevelEditor.js` features (grid, toolbar placement, block dragging, text window, playtest loop, and XML serialization).
- [x] Verify campaign level progression across World 1, World 2, World 3, and Challenge levels.

### Phase 5: Documentation & Checklist Alignment
- [x] Update `PLAN.md` checkboxes for completed blocks and level editor items.
- [x] Ensure `PLAN.md` links to this plan (`plans/2026-12-02-in-game-fixes-and-visual-parity.md`).

---

## Still Broken / Follow-Up Fixes (2026-12-10)
- [x] World 2 moving tracks (vertical): rendering of the dashed line is not aligned (and currently renders a solid line instead of a dashed line). Fixed in d673a8d (Track.js dashes/trackballs per Track.as).
- [x] Boost fruit: missing alpha. Fixed in d673a8d (real 24x28 fruit.png texture).
- [x] World 3 turret enemy (`RocketLauncher` / `Rocket`): broken; missile has no collision. Fixed in d673a8d (25px hitbox circle vs player inner hitbox).

## Follow-Up Fixes (2026-12-20)
- [x] `TrackWall` bolts: port drew one centered bolt; AS3 `makebolts()` draws four corner bolts at (1,1), (w-8,2), (1,h-8), (w-8,h-8). Fixed in `src/blocks/TrackWall.js` (`makebolts()`), e2e `trackwall-four-corner-bolts`.
- [x] Background selection: `GameEngine` hardcoded `'bg1'`, ignoring `useBg` and the level XML `bg` attribute. Fixed in `src/GameEngine.js` (`_backgroundKey()` mirroring the AS3 if/else-if chain, re-resolved in `loadfromXML()`), e2e `background-from-xml-bg-attribute`, `background-from-xml-bg-attribute-3`, `background-usebg-beats-xml-bg`, `background-defaults-to-bg1`.
