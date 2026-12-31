const { test, expect } = require("@playwright/test");

// Repro & regression suite for menus, campaign progression, SpecialGame, and SimpleGame.

async function bootToMenu(page) {
  await page.goto("/");
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const game = window.jumpGooberJumpGame;
          const menu = game && game.scene.getScene("MenuScene");
          const main = window.jumpDieCreateMain;
          return Boolean(
            game &&
              menu &&
              menu.scene.isActive() &&
              main &&
              main.curfunction &&
              main.curfunction.menubuttonwrapper
          );
        }),
      { timeout: 120000, message: "MenuScene active with JumpDieCreateMenu" }
    )
    .toBe(true);
}

async function waitForGameScene(page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const game = window.jumpGooberJumpGame;
          const gs = game && game.scene.getScene("GameScene");
          return Boolean(gs && gs.scene.isActive() && gs.gameEngine && !gs.gameEngine.cleared);
        }),
      { timeout: 30000, message: "GameScene active with GameEngine" }
    )
    .toBe(true);
}

async function waitForMenuScene(page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const game = window.jumpGooberJumpGame;
          const ms = game && game.scene.getScene("MenuScene");
          const gs = game && game.scene.getScene("GameScene");
          const main = window.jumpDieCreateMain;
          return Boolean(
            ms &&
              ms.scene.isActive() &&
              (!gs || !gs.scene.isActive()) &&
              main &&
              main.curfunction &&
              main.curfunction.constructor &&
              main.curfunction.constructor.name === "JumpDieCreateMenu"
          );
        }),
      { timeout: 30000, message: "Returned cleanly to MenuScene" }
    )
    .toBe(true);
}

test.describe("menus and campaign repro & regression suite", () => {
  test("Bug 1a: SpecialGame level select parity, Back preserves menu music, and startLevel sets hasskip=false & useBg=-1", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    const selectCheck = await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      const menuScene = window.jumpGooberJumpGame.scene.getScene("MenuScene");

      let stopCalls = 0;
      const origStop = main.stop.bind(main);
      main.stop = () => {
        stopCalls += 1;
        return origStop();
      };

      const sg = main.menuStart(MODES.WORLD_SPECIAL);
      const tweensDuringSelect = menuScene.tweens.getTweens().length;
      const cursorScale = sg.cursor ? { x: sg.cursor.scaleX, y: sg.cursor.scaleY } : null;
      const backOpt = sg.lvl_select_options[4];
      const backTexture = backOpt && backOpt.texture ? backOpt.texture.key : null;

      // Double-click guard check: when currentgame != null, start_game must bail out.
      let startLevelCalls = 0;
      const origStartLevel = sg.startLevel.bind(sg);
      sg.startLevel = () => {
        startLevelCalls += 1;
      };
      sg.currentgame = { fake: true };
      sg.start_game(1);
      sg.currentgame = null;
      sg.startLevel = origStartLevel;

      // Back out of SpecialGame: must NOT call main.stop() and must stop scrolling tween.
      stopCalls = 0;
      sg.destroy();
      const tweensAfterBack = menuScene.tweens
        .getTweens()
        .filter((t) => t.isPlaying()).length;
      main.stop = origStop;

      return {
        tweensDuringSelect,
        tweensAfterBack,
        cursorScale,
        backTexture,
        stopCallsOnBack: stopCalls,
        startLevelCallsWhenGuarded: startLevelCalls,
      };
    });

    expect(selectCheck.tweensDuringSelect).toBeGreaterThan(0);
    expect(selectCheck.tweensAfterBack).toBe(0);
    expect(selectCheck.cursorScale).toEqual({ x: 1, y: 1 });
    expect(selectCheck.backTexture).toBe("btn_back");
    expect(selectCheck.stopCallsOnBack).toBe(0);
    expect(selectCheck.startLevelCallsWhenGuarded).toBe(0);

    // Now actually start Challenge 1 and verify GameEngine options (hasskip: false, useBg: -1).
    await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      const sg = main.menuStart(MODES.WORLD_SPECIAL);
      sg.start_game(1);
    });
    await waitForGameScene(page);

    const gameInfo = await page.evaluate(() => {
      const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const ge = gs.gameEngine;
      return {
        hasskip: ge.hasskip,
        hasSkipButton: Boolean(ge.skipbutton),
        useBg: ge.useBg,
      };
    });

    expect(gameInfo.hasskip).toBe(false);
    expect(gameInfo.hasSkipButton).toBe(false);
    expect(gameInfo.useBg).toBe(-1);
    expect(errors).toEqual([]);
  });

  test("Bug 1b: SpecialGame win_screen has 1000ms continue guard, Time+Deaths centered, WinAnimation, Fireworks, BOSSENDSONG, RenderModeManager, and cleanup", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      const sg = main.menuStart(MODES.WORLD_SPECIAL);
      sg.start_game(1);
    });
    await waitForGameScene(page);

    // Trigger goal hit with known game_time
    const initialWin = await page.evaluate(async () => {
      const { MUSIC } = await import("/src/Constants.js");
      const { default: RenderModeManager } = await import("/src/RenderModeManager.js");
      const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const ge = gs.gameEngine;
      ge.game_time = 12345;
      ge.loadnextlevel(true);

      const main = window.jumpDieCreateMain;
      const sg = main.curfunction;
      const texts = sg.objects.filter((o) => o && o.type === "Text");
      const statsText = texts.find(
        (t) => t.text && (t.text.includes("Deaths:") || t.text.includes("Time:"))
      );
      const containers = sg.objects.filter((o) => o && o.type === "Container");
      const winAnimContainer = containers.find((c) => c.x === 140 && c.y === 140);
      const fireworksContainer = containers.find((c) => c !== winAnimContainer);

      return {
        renderActiveScene: RenderModeManager.activeSceneKey,
        musicId: main.soundManager.currentMusicId,
        expectedMusicId: MUSIC.BOSSENDSONG,
        musicLoop: main.soundManager.currentMusic
          ? main.soundManager.currentMusic.loop
          : null,
        statsText: statsText ? statsText.text : "",
        statsFixedWidth: statsText && statsText.style ? statsText.style.fixedWidth : null,
        statsAlign: statsText && statsText.style ? statsText.style.align : null,
        hasWinAnim: Boolean(winAnimContainer),
        hasFireworks: Boolean(fireworksContainer),
      };
    });

    expect(initialWin.renderActiveScene).toBe("MenuScene");
    expect(initialWin.musicId).toBe(initialWin.expectedMusicId);
    expect(initialWin.musicLoop).toBe(false);
    expect(initialWin.statsText).toContain("Time: 0:12:345");
    expect(initialWin.statsText).toContain("Deaths: 0");
    expect(initialWin.statsText).not.toContain("Press Space");
    expect(initialWin.statsFixedWidth).toBe(230);
    expect(initialWin.statsAlign).toBe("center");
    expect(initialWin.hasWinAnim).toBe(true);
    expect(initialWin.hasFireworks).toBe(true);

    // Releasing a held Space (keyup only) or pressing Space before 1000ms must NOT skip win_screen!
    await page.keyboard.up("Space");
    await page.waitForTimeout(100);
    await page.keyboard.press("Space");
    await page.waitForTimeout(100);

    const stillOnWinScreen = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      return Boolean(
        main.curfunction &&
          main.curfunction.constructor &&
          main.curfunction.constructor.name === "SpecialGame"
      );
    });
    expect(stillOnWinScreen).toBe(true);

    // Wait past 1000ms so prompt blinks on and Fireworks has spawned particles.
    await page.waitForTimeout(1050);

    const afterOneSec = await page.evaluate(() => {
      const sg = window.jumpDieCreateMain.curfunction;
      const texts = sg.objects.filter((o) => o && o.type === "Text");
      const statsText = texts.find((t) => t.text && t.text.includes("Deaths:"));
      return {
        statsText: statsText ? statsText.text : "",
      };
    });
    expect(afterOneSec.statsText).toContain("Press Space");

    // Releasing a stale held Space (keyup without fresh keydown) still must NOT skip
    await page.keyboard.up("Space");
    await page.waitForTimeout(50);
    const stillOnWinAfterStaleUp = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      return main.curfunction && main.curfunction.constructor.name === "SpecialGame";
    });
    expect(stillOnWinAfterStaleUp).toBe(true);

    // Fresh Space press (keydown + keyup) now continues back to MenuScene
    await page.keyboard.press("Space");
    await waitForMenuScene(page);
    expect(errors).toEqual([]);
  });

  test("Bug 2: SimpleGame.destroy() returns cleanly from GameScene to MenuScene", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    await page.evaluate(async () => {
      const { default: SimpleGame } = await import("/src/currentfunction/SimpleGame.js");
      const main = window.jumpDieCreateMain;
      if (main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
      }
      const xml = window.jumpGooberJumpGame.scene
        .getScene("MenuScene")
        .cache.text.get("world1_level1");
      const sg = new SimpleGame(main, xml, "Simple Test");
      main.curfunction = sg;
      sg.startLevel();
    });
    await waitForGameScene(page);

    await page.evaluate(() => {
      const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
      gs.gameEngine.loadnextlevel(true);
    });

    await waitForMenuScene(page);
    expect(errors).toEqual([]);
  });

  test("Bug 3: JumpDieCreateMenu.getTextBubble(scene) uses top-left origin at (100, 118)", async ({
    page,
  }) => {
    await bootToMenu(page);

    const bubble = await page.evaluate(async () => {
      const { default: JumpDieCreateMenu } = await import(
        "/src/currentfunction/JumpDieCreateMenu.js"
      );
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const img = JumpDieCreateMenu.getTextBubble(scene);
      const info = {
        x: img.x,
        y: img.y,
        originX: img.originX,
        originY: img.originY,
        textureKey: img.texture ? img.texture.key : null,
      };
      img.destroy();
      return info;
    });

    expect(bubble).toEqual({
      x: 100,
      y: 118,
      originX: 0,
      originY: 0,
      textureKey: "menububble",
    });
  });

  test("Bug 4: World 3 credits() runs 3-phase fade-in -> scroll -> fade-out, Space jumps to fade-out, applies MenuScene render mode, and cleans up on destroy", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    // Start World 3 and enter GameScene so credits() runs from GameScene context
    await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      main.localdata.data.world3 = 12;
      const w3 = main.menuStart(MODES.WORLD3);
      w3.clvl = 11;
      w3.playGame();
    });
    await waitForGameScene(page);

    // Launch credits()
    const phase1 = await page.evaluate(async () => {
      const { default: RenderModeManager } = await import("/src/RenderModeManager.js");
      const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
      gs.gameEngine.clear();
      const w3 = window.jumpDieCreateMain.curfunction;
      w3.credits();
      return {
        renderActiveScene: RenderModeManager.activeSceneKey,
      };
    });
    expect(phase1.renderActiveScene).toBe("MenuScene");

    // During Phase 1 (~400ms in): creditslist must still be stationary at y === 0 while fading in (0 < alpha < 1)
    await page.waitForTimeout(450);
    const midPhase1 = await page.evaluate(() => {
      const w3 = window.jumpDieCreateMain.curfunction;
      const cl = w3.objects.find((o) => o && o.texture && o.texture.key === "creditslist");
      return cl ? { y: cl.y, alpha: cl.alpha } : null;
    });
    expect(midPhase1).not.toBeNull();
    expect(midPhase1.y).toBe(0);
    expect(midPhase1.alpha).toBeGreaterThan(0);
    expect(midPhase1.alpha).toBeLessThan(1);

    // After Phase 1 completes (~2300ms total): Phase 2 scrolling with alpha === 1 and y < 0
    await page.waitForTimeout(2100);
    const midPhase2 = await page.evaluate(() => {
      const w3 = window.jumpDieCreateMain.curfunction;
      const cl = w3.objects.find((o) => o && o.texture && o.texture.key === "creditslist");
      return cl ? { y: cl.y, alpha: cl.alpha } : null;
    });
    expect(midPhase2).not.toBeNull();
    expect(midPhase2.alpha).toBeCloseTo(1, 2);
    expect(midPhase2.y).toBeLessThan(-5);

    // Press Space during Phase 2 -> must jump to y === -1950 and begin Phase 3 fade-out (not instant destroy!)
    await page.keyboard.press("Space");
    await page.waitForTimeout(250);
    const midPhase3 = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      const w3 = main.curfunction;
      const isStillW3 = Boolean(w3 && w3.constructor.name === "WorldThreeGame");
      const cl =
        isStillW3 && w3.objects
          ? w3.objects.find((o) => o && o.texture && o.texture.key === "creditslist")
          : null;
      return {
        isStillW3,
        y: cl ? cl.y : null,
        alpha: cl ? cl.alpha : null,
      };
    });
    expect(midPhase3.isStillW3).toBe(true);
    expect(midPhase3.y).toBe(-1950);
    expect(midPhase3.alpha).toBeLessThan(1);
    expect(midPhase3.alpha).toBeGreaterThan(0);

    // Calling destroy() externally mid-Phase-3 cleans up cleanly and returns to MenuScene without errors
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.destroy();
    });
    await waitForMenuScene(page);
    expect(errors).toEqual([]);
  });

  test("Bug 5: TutorialGame levelSelect displays 'World Complete!' banner when maxlvl >= 12 without overlap", async ({
    page,
  }) => {
    await bootToMenu(page);

    const check = await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;

      // World 2 incomplete (maxlvl < 12): should NOT have banner
      main.localdata.data.world2 = 5;
      const w2 = main.menuStart(MODES.WORLD2);
      const w2Banner = w2.objects.find(
        (o) => o && o.type === "Text" && o.text === "World Complete!"
      );
      w2.destroy();

      // World 1 complete (maxlvl >= 12): MUST show banner with Menu font, no overlap
      main.localdata.data.world1 = 12;
      const w1 = main.menuStart(MODES.WORLD1);
      const banner = w1.objects.find(
        (o) => o && o.type === "Text" && o.text === "World Complete!"
      );
      const header = w1.objects.find(
        (o) => o && o.type === "Text" && o.text === "World 1"
      );
      const bannerBounds = banner ? banner.getBounds() : null;
      const headerBounds = header ? header.getBounds() : null;
      const overlapsHeader =
        bannerBounds && headerBounds
          ? Phaser.Geom.Intersects.RectangleToRectangle(bannerBounds, headerBounds)
          : null;
      const overlapsButton = bannerBounds
        ? w1.buttonarray.some((btn) => {
            const r = new Phaser.Geom.Rectangle(btn.x, btn.y, 172, 32);
            return Phaser.Geom.Intersects.RectangleToRectangle(bannerBounds, r);
          })
        : null;

      const res = {
        hasW2Banner: Boolean(w2Banner),
        hasW1Banner: Boolean(banner),
        fontFamily: banner && banner.style ? banner.style.fontFamily : null,
        bannerBounds: bannerBounds
          ? {
              x: bannerBounds.x,
              y: bannerBounds.y,
              right: bannerBounds.right,
              bottom: bannerBounds.bottom,
            }
          : null,
        overlapsHeader,
        overlapsButton,
      };
      w1.destroy();
      return res;
    });

    expect(check.hasW2Banner).toBe(false);
    expect(check.hasW1Banner).toBe(true);
    expect(check.fontFamily).toContain("Menu");
    expect(check.bannerBounds.x).toBeGreaterThanOrEqual(0);
    expect(check.bannerBounds.y).toBeGreaterThanOrEqual(0);
    expect(check.bannerBounds.right).toBeLessThanOrEqual(500);
    expect(check.overlapsHeader).toBe(false);
    expect(check.overlapsButton).toBe(false);
  });

  test("Bug 6: TutorialGame stops scrolling bg tweens, fixes worldcompleteart text overlap, cleans up levelcompletescreen on destroy, and clears objects in startLevel", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    // 1. Repeated World Select -> Back must leak ZERO active tweens on MenuScene
    const tweenLeakCheck = await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      const menuScene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const countsAfterBack = [];
      for (let i = 0; i < 4; i += 1) {
        const tg = main.menuStart(MODES.WORLD1);
        tg.destroy();
        countsAfterBack.push(
          menuScene.tweens.getTweens().filter((t) => t.isPlaying()).length
        );
      }
      return countsAfterBack;
    });
    expect(tweenLeakCheck).toEqual([0, 0, 0, 0]);

    // 2. worldcompleteart(): non-overlapping text + RenderModeManager('MenuScene')
    await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      const tg = main.menuStart(MODES.WORLD1);
      tg.playGame();
    });
    await waitForGameScene(page);

    const wcaCheck = await page.evaluate(async () => {
      const { default: RenderModeManager } = await import("/src/RenderModeManager.js");
      const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
      gs.gameEngine.clear();
      const tg = window.jumpDieCreateMain.curfunction;
      tg.worldcompleteart();

      const wc = tg.objects.find(
        (o) => o && o.type === "Text" && o.text === "World 1 complete!"
      );
      const wcd = tg.objects.find(
        (o) => o && o.type === "Text" && o.text === "(Press space to continue)"
      );
      const wcB = wc ? wc.getBounds() : null;
      const wcdB = wcd ? wcd.getBounds() : null;
      const res = {
        renderActiveScene: RenderModeManager.activeSceneKey,
        wc: wcB ? { x: wcB.x, y: wcB.y, right: wcB.right, bottom: wcB.bottom } : null,
        wcd: wcdB
          ? { x: wcdB.x, y: wcdB.y, right: wcdB.right, bottom: wcdB.bottom }
          : null,
        overlaps:
          wcB && wcdB
            ? Phaser.Geom.Intersects.RectangleToRectangle(wcB, wcdB)
            : null,
      };
      tg.destroy();
      return res;
    });
    expect(wcaCheck.renderActiveScene).toBe("MenuScene");
    expect(wcaCheck.wc).not.toBeNull();
    expect(wcaCheck.wcd).not.toBeNull();
    expect(wcaCheck.overlaps).toBe(false);
    expect(wcaCheck.wcd.y).toBeGreaterThanOrEqual(wcaCheck.wc.bottom);
    expect(wcaCheck.wcd.bottom).toBeLessThanOrEqual(520);
    expect(Math.abs(wcaCheck.wcd.right - wcaCheck.wc.right)).toBeLessThanOrEqual(2);

    await waitForMenuScene(page);

    // 3. levelcompletescreen(): RenderModeManager('MenuScene'), destroy() cleans up timers/listeners,
    //    and startLevel() clears objects before starting GameScene.
    await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      const tg = main.menuStart(MODES.WORLD1);
      tg.playGame();
    });
    await waitForGameScene(page);

    const lcsCheck = await page.evaluate(async () => {
      const { default: RenderModeManager } = await import("/src/RenderModeManager.js");
      const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
      gs.gameEngine.game_time = 5000;
      gs.gameEngine.loadnextlevel(true);

      const tg = window.jumpDieCreateMain.curfunction;
      const renderActiveScene = RenderModeManager.activeSceneKey;
      const hasCleanupHook = typeof tg._completeCleanup === "function";

      // Check startLevel() clears objects before calling scene.start
      const origStart = tg.scene.scene.start.bind(tg.scene.scene);
      let objectsAtSceneStart = -1;
      tg.scene.scene.start = () => {
        objectsAtSceneStart = tg.objects.length;
      };
      const savedClvl = tg.clvl;
      tg.clvl = 2;
      tg.startLevel();
      tg.clvl = savedClvl;
      tg.scene.scene.start = origStart;

      // Now call destroy() externally; timers/listeners must be cleaned up!
      const eventsBeforeDestroy = gs.time._active.length;
      tg.destroy();
      const eventsAfterDestroy = gs.time._active.filter((e) => !e.hasDispatched).length;

      return {
        renderActiveScene,
        hasCleanupHook,
        objectsAtSceneStart,
        eventsBeforeDestroy,
        eventsAfterDestroy,
      };
    });

    expect(lcsCheck.renderActiveScene).toBe("MenuScene");
    expect(lcsCheck.hasCleanupHook).toBe(true);
    expect(lcsCheck.objectsAtSceneStart).toBe(0);
    expect(lcsCheck.eventsAfterDestroy).toBe(0);

    await waitForMenuScene(page);
    await page.waitForTimeout(1150);
    expect(errors).toEqual([]);
  });

  test("Bug 7: JumpDieCreateMenu.updateCursor() never beeps on initial load, same-row re-hover, or twice on submenu click; debounces at 50ms", async ({
    page,
  }) => {
    await bootToMenu(page);

    const beepLog = await page.evaluate(async () => {
      const { default: JumpDieCreateMenu } = await import(
        "/src/currentfunction/JumpDieCreateMenu.js"
      );
      const main = window.jumpDieCreateMain;

      const beeps = [];
      const origPlaysfx = main.playsfx.bind(main);
      main.playsfx = (sfx, vol) => {
        if (sfx === "beep") {
          beeps.push(Date.now());
        }
        return origPlaysfx(sfx, vol);
      };

      // 1. Fresh menu creation -> MUST produce 0 beeps
      if (main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
      }
      const menu = new JumpDieCreateMenu(main);
      main.curfunction = menu;
      const afterInit = beeps.length;

      // 2. Re-hover same row (index 0) -> MUST produce 0 additional beeps
      menu.menupos = 0;
      menu.updateCursor();
      const afterSameHover = beeps.length;

      // 3. Move to row 1 -> MUST produce 1 beep
      menu.menupos = 1;
      menu.updateCursor();
      const afterMove1 = beeps.length;

      // 4. Immediate move to row 2 (< 50ms) -> MUST be debounced (still 1 beep)
      menu.menupos = 2;
      menu.updateCursor();
      const afterImmediateMove2 = beeps.length;

      // 5. Wait 70ms, then click row 1 (Online submenu) -> AT MOST 1 beep (never double-beep!)
      await new Promise((r) => setTimeout(r, 70));
      const beforeSubmenuClick = beeps.length;
      menu.use_menu[1]._onPointerDown();
      const afterSubmenuClick = beeps.length;

      // 6. Re-hover row 0 of submenu -> 0 additional beeps
      menu.menupos = 0;
      menu.updateCursor();
      const afterSubmenuSameHover = beeps.length;

      main.playsfx = origPlaysfx;

      return {
        afterInit,
        afterSameHover,
        afterMove1,
        afterImmediateMove2,
        beepsOnSubmenuClick: afterSubmenuClick - beforeSubmenuClick,
        afterSubmenuSameHover,
      };
    });

    expect(beepLog.afterInit).toBe(0);
    expect(beepLog.afterSameHover).toBe(0);
    expect(beepLog.afterMove1).toBe(1);
    expect(beepLog.afterImmediateMove2).toBe(1);
    expect(beepLog.beepsOnSubmenuClick).toBe(1);
    expect(beepLog.afterSubmenuSameHover).toBe(beepLog.afterImmediateMove2 + 1);
  });

  test("Bug 8: JumpDieCreateMenu.checkonline() / updateFooter() wires to OnlineBackend.getNumLevels() with exact count and destroy guard", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    const results = await page.evaluate(async () => {
      const { default: JumpDieCreateMenu } = await import(
        "/src/currentfunction/JumpDieCreateMenu.js"
      );
      const { default: OnlineBackend } = await import("/src/backend/OnlineBackend.js");
      const main = window.jumpDieCreateMain;

      const origGetNumLevels = OnlineBackend.getNumLevels;
      const origIsConfigured = OnlineBackend.isConfigured;

      // Case 0: Unconfigured default stub -> graceful offline message
      if (typeof OnlineBackend.resetImplementation === "function") {
        OnlineBackend.resetImplementation();
      }
      if (main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
      }
      let menu = new JumpDieCreateMenu(main);
      main.curfunction = menu;
      menu.swapMenu(JumpDieCreateMenu.ONLINE);
      await new Promise((r) => setTimeout(r, 30));
      const offlineText = `${menu.statusdisplay.text} | ${menu.statusdisplay2.text}`;

      // Case 1: Configured backend returning 42 levels -> exact count 42 (not 41)
      if (typeof OnlineBackend.setImplementation === "function") {
        OnlineBackend.setImplementation({
          getNumLevels: async () => 42,
        });
      } else {
        OnlineBackend.isConfigured = () => true;
        OnlineBackend.getNumLevels = async () => 42;
      }
      menu.destroy();
      menu = new JumpDieCreateMenu(main);
      main.curfunction = menu;
      menu.swapMenu(JumpDieCreateMenu.ONLINE);
      await new Promise((r) => setTimeout(r, 30));
      const onlineText = `${menu.statusdisplay.text} | ${menu.statusdisplay2.text}`;
      const onlineCount = menu.onlineLevelCount;

      // Case 2: Backend rejects -> graceful offline message, no crash
      if (typeof OnlineBackend.setImplementation === "function") {
        OnlineBackend.setImplementation({
          getNumLevels: async () => {
            throw new Error("Network down");
          },
        });
      } else {
        OnlineBackend.isConfigured = () => true;
        OnlineBackend.getNumLevels = async () => {
          throw new Error("Network down");
        };
      }
      menu.destroy();
      menu = new JumpDieCreateMenu(main);
      main.curfunction = menu;
      menu.swapMenu(JumpDieCreateMenu.ONLINE);
      await new Promise((r) => setTimeout(r, 30));
      const errorText = `${menu.statusdisplay.text} | ${menu.statusdisplay2.text}`;

      // Case 3: Destroyed before getNumLevels() resolves -> guarded, no crash
      let resolvePending;
      if (typeof OnlineBackend.setImplementation === "function") {
        OnlineBackend.setImplementation({
          getNumLevels: () =>
            new Promise((resolve) => {
              resolvePending = resolve;
            }),
        });
      } else {
        OnlineBackend.isConfigured = () => true;
        OnlineBackend.getNumLevels = () =>
          new Promise((resolve) => {
            resolvePending = resolve;
          });
      }
      menu.destroy();
      menu = new JumpDieCreateMenu(main);
      main.curfunction = menu;
      menu.destroy();
      const destroyedFlag = menu.destroyed;
      resolvePending(99);
      await new Promise((r) => setTimeout(r, 30));

      // Restore OnlineBackend and menu
      if (typeof OnlineBackend.resetImplementation === "function") {
        OnlineBackend.resetImplementation();
      }
      OnlineBackend.getNumLevels = origGetNumLevels;
      if (origIsConfigured === undefined) {
        delete OnlineBackend.isConfigured;
      } else {
        OnlineBackend.isConfigured = origIsConfigured;
      }
      main.curfunction = new JumpDieCreateMenu(main);

      return {
        offlineText,
        onlineText,
        onlineCount,
        errorText,
        destroyedFlag,
      };
    });

    expect(results.offlineText.toLowerCase()).toMatch(/unavailable|local web port/);
    expect(results.onlineCount).toBe(42);
    expect(results.onlineText).toContain("42");
    expect(results.onlineText).not.toContain("41");
    expect(results.errorText.toLowerCase()).toMatch(/unavailable|local web port/);
    expect(results.destroyedFlag).toBe(true);
    expect(errors).toEqual([]);
  });
});
