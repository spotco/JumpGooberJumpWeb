const { test, expect } = require("@playwright/test");

async function waitForMenu(page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const game = window.jumpGooberJumpGame;
          const menu = game && game.scene.getScene("MenuScene");
          return Boolean(
            game &&
              menu &&
              menu.scene.isActive() &&
              window.jumpDieCreateMain &&
              window.jumpDieCreateMain.curfunction
          );
        }),
      { timeout: 120000, message: "MenuScene active" }
    )
    .toBe(true);
}

async function startGameScene(page, data) {
  await page.evaluate((sceneData) => {
    const game = window.jumpGooberJumpGame;
    game.scene.start("GameScene", sceneData);
  }, data);

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const game = window.jumpGooberJumpGame;
          const scene = game && game.scene.getScene("GameScene");
          return Boolean(
            scene &&
              scene.scene.isActive() &&
              scene.gameEngine &&
              !scene.gameEngine.cleared
          );
        }),
      { timeout: 30000, message: "GameScene active with GameEngine" }
    )
    .toBe(true);
}

test.describe("core gameplay parity regressions", () => {
  test("1. 2D default mode on fresh boot (clears legacy jgj-render-mode) and Pause/Mute work in 2D and 3D without TypeError", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.addInitScript(() => {
      localStorage.setItem("jgj-render-mode", "3d");
      localStorage.removeItem("jgj-render-mode-v2");
    });

    await page.goto("/");
    await waitForMenu(page);

    const bootMode = await page.evaluate(() => ({
      pref: document.body.dataset.jgjRenderPreference,
      sceneMode: document.body.dataset.jgjRenderSceneMode,
      legacyCleared: localStorage.getItem("jgj-render-mode") === null,
    }));
    expect(bootMode).toEqual({
      pref: "2d",
      sceneMode: "2d",
      legacyCleared: true,
    });

    await startGameScene(page, {
      world: 1,
      level: 1,
      name: "world 1-1",
      hasskip: true,
    });

    const result2d = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;
      const hasGetMode =
        typeof engine.gameplayRenderer.getMode === "function";
      const mode2d = hasGetMode ? engine.gameplayRenderer.getMode() : null;

      engine.togglePause();
      const pausedAfterToggle = engine.ispaused;
      engine.togglePause();
      const unpausedAfterToggle = !engine.ispaused;

      const muteBefore = window.jumpDieCreateMain.mute;
      engine.handleMuteButton();
      const muteAfterFirst = window.jumpDieCreateMain.mute;
      engine.handleMuteButton();
      const muteAfterSecond = window.jumpDieCreateMain.mute;

      return {
        hasGetMode,
        mode2d,
        pausedAfterToggle,
        unpausedAfterToggle,
        muteToggled:
          muteAfterFirst === !muteBefore && muteAfterSecond === muteBefore,
      };
    });

    expect(result2d).toEqual({
      hasGetMode: true,
      mode2d: "2d",
      pausedAfterToggle: true,
      unpausedAfterToggle: true,
      muteToggled: true,
    });

    // Switch to 3D mode and verify Pause/Mute also work cleanly.
    await page.click("#render-mode-3d");
    const result3d = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;
      const mode3d =
        typeof engine.gameplayRenderer.getMode === "function"
          ? engine.gameplayRenderer.getMode()
          : null;
      engine.togglePause();
      const paused = engine.ispaused;
      engine.togglePause();
      engine.handleMuteButton();
      engine.handleMuteButton();
      return { mode3d, paused };
    });

    expect(result3d).toEqual({ mode3d: "3d", paused: true });
    expect(errors).toEqual([]);
  });

  test("2. game_time freezes during death explosion (this.kill === true)", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, { world: 1, level: 1, name: "world 1-1" });

    const res = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;
      engine.e2eManualStep = true;
      engine.game_time = 1234;
      engine.kill = true;
      engine.prev_time = 1000;
      engine.update(1050, 50);
      engine.update(1100, 50);
      engine.update(1150, 50);
      return { gameTime: engine.game_time };
    });

    expect(res.gameTime).toBe(1234);
  });

  test("3. playsfx() does not reset fading-in music volume to 1.0", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, { world: 1, level: 1, name: "world 1-1" });

    const res = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.setMute(false);
      main.playSpecific(main.constructor.SONG1, true);
      const music = main.soundManager.currentMusic;
      if (!music) {
        return { error: "no currentMusic" };
      }
      const getVol = (m) =>
        m.currentConfig && typeof m.currentConfig.volume === "number"
          ? m.currentConfig.volume
          : m.volume;
      music.setVolume(0.05);
      const volBefore = getVol(music);
      main.playsfx("jump1", 0.5);
      const volAfterSfx = getVol(music);

      main.setMute(true);
      const mutedPlay = main.playsfx("jump1", 0.5);
      const volWhileMuted = getVol(music);
      main.setMute(false);
      const volAfterUnmute = getVol(music);

      return {
        volBefore,
        volAfterSfx,
        mutedPlay,
        volWhileMuted,
        volAfterUnmute,
      };
    });

    expect(res.error).toBeUndefined();
    expect(res.volBefore).toBeCloseTo(0.05, 5);
    expect(res.volAfterSfx).toBeCloseTo(0.05, 5);
    expect(res.mutedPlay).toBeNull();
    expect(res.volWhileMuted).toBe(0);
    expect(res.volAfterUnmute).toBe(1);
  });

  test("4. GameScene null-data init, useBg precedence, shutdown cleanup, and 2D renderer hiding threeSurface", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/");
    await waitForMenu(page);

    // 4a. Starting GameScene with undefined data must not throw.
    await page.evaluate(() => {
      window.jumpGooberJumpGame.scene.start("GameScene");
    });
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
            return Boolean(s && s.scene.isActive() && s.gameEngine);
          }),
        { timeout: 30000 }
      )
      .toBe(true);

    // 4b. Custom/online XML with bg="2" and no world/useBg respects XML bg="2".
    const xmlBg2 =
      '<level name="Online Bg2" bg="2"><wall x="0" y="450" width="500" height="50"/></level>';
    await startGameScene(page, { clvlxml: xmlBg2 });

    const bgInfo = await page.evaluate(() => {
      const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const eng = s.gameEngine;
      return {
        useBg: eng.useBg,
        bgKey: eng.background && eng.background.texture.key,
      };
    });
    expect(bgInfo).toEqual({ useBg: -1, bgKey: "bg2" });

    // Explicit useBg overrides world (with XML having no bg attribute).
    const xmlNoBg =
      '<level name="Explicit UseBg"><wall x="0" y="450" width="500" height="50"/></level>';
    await startGameScene(page, { world: 1, useBg: 3, clvlxml: xmlNoBg });
    const explicitBgInfo = await page.evaluate(() => {
      const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const eng = s.gameEngine;
      return {
        useBg: eng.useBg,
        bgKey: eng.background && eng.background.texture.key,
      };
    });
    expect(explicitBgInfo).toEqual({ useBg: 3, bgKey: "bg3" });

    // 4d. Gameplay2DModeRenderer.activate() hides threeSurface defensively.
    const hidThreeSurface = await page.evaluate(() => {
      const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const eng = s.gameEngine;
      let calledWith = null;
      const orig = eng.gameplayRenderer.threeSurface.setVisible.bind(
        eng.gameplayRenderer.threeSurface
      );
      eng.gameplayRenderer.threeSurface.setVisible = (v) => {
        calledWith = v;
        return orig(v);
      };
      eng.gameplayRenderer.renderer2d.activate(eng);
      eng.gameplayRenderer.threeSurface.setVisible = orig;
      return calledWith;
    });
    expect(hidThreeSurface).toBe(false);

    // 4e. Repeated restarts must not leak destroy/shutdown listeners on GameScene.events.
    const beforeCounts = await page.evaluate(() => {
      const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
      return {
        destroy: s.events.listenerCount("destroy"),
        shutdown: s.events.listenerCount("shutdown"),
      };
    });
    for (let i = 0; i < 3; i += 1) {
      await page.evaluate(() => {
        const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
        s.scene.restart({ world: 1, level: 1, name: "world 1-1" });
      });
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
              return Boolean(
                s && s.scene.isActive() && s.gameEngine && !s.gameEngine.cleared
              );
            }),
          { timeout: 30000 }
        )
        .toBe(true);
    }
    const afterCounts = await page.evaluate(() => {
      const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
      return {
        destroy: s.events.listenerCount("destroy"),
        shutdown: s.events.listenerCount("shutdown"),
        cleanupDestroy: s.events
          .listeners("destroy")
          .filter((fn) => fn && fn.name === "cleanupEngine").length,
        cleanupShutdown: s.events
          .listeners("shutdown")
          .filter((fn) => fn && fn.name === "cleanupEngine").length,
      };
    });
    expect(afterCounts.destroy).toBe(beforeCounts.destroy);
    expect(afterCounts.shutdown).toBe(beforeCounts.shutdown);
    expect(afterCounts.cleanupDestroy).toBeLessThanOrEqual(1);
    expect(afterCounts.cleanupShutdown).toBeLessThanOrEqual(1);

    // 4c. Switching away from GameScene triggers shutdown cleanup of GameEngine.
    const engineClearedOnShutdown = await page.evaluate(() => {
      const game = window.jumpGooberJumpGame;
      const s = game.scene.getScene("GameScene");
      const prevEngine = s.gameEngine;
      game.scene.stop("GameScene");
      return prevEngine.cleared;
    });
    expect(engineClearedOnShutdown).toBe(true);
    expect(errors).toEqual([]);
  });

  test("5. window blur clears stuck keys, preventDefault fires on gameplay/F1 keys, and PageUp/PageDown cheat is disabled", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, { world: 1, level: 1, name: "world 1-1" });

    const res = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;

      // Press right + space, then blur window.
      engine.onKeyPress({ code: "ArrowRight", preventDefault() {} });
      engine.onKeyPress({ code: "Space", preventDefault() {} });
      const beforeBlur = {
        storeLen: engine.storekey.length,
        rightDown: engine.keyState.ArrowRight,
        jumpUnpressed: engine.jumpUnpressed,
      };
      window.dispatchEvent(new Event("blur"));
      const afterBlur = {
        storeLen: engine.storekey.length,
        rightDown: engine.keyState.ArrowRight,
        spaceDown: engine.keyState.Space,
        jumpUnpressed: engine.jumpUnpressed,
      };

      // Check preventDefault on gameplay keys & F1 when not in text input.
      const codes = [
        "F1",
        "Space",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ];
      const prevented = {};
      for (const code of codes) {
        let called = false;
        engine.onKeyPress({
          code,
          target: document.body,
          preventDefault() {
            called = true;
          },
        });
        prevented[code] = called;
        engine.onKeyUp({ code });
      }

      // Must NOT preventDefault when typing inside an <input>.
      let preventedInInput = false;
      const inputEl = document.createElement("input");
      engine.onKeyPress({
        code: "Space",
        target: inputEl,
        preventDefault() {
          preventedInInput = true;
        },
      });
      engine.onKeyUp({ code: "Space" });

      // PageUp / PageDown debug scroll cheat must be off by default.
      engine.onKeyPress({ code: "PageUp" });
      const scrollAfterPageUp = engine.debugScrollSpeed;
      engine.onKeyUp({ code: "PageUp" });
      engine.onKeyPress({ code: "PageDown" });
      const scrollAfterPageDown = engine.debugScrollSpeed;
      engine.onKeyUp({ code: "PageDown" });

      return {
        beforeBlur,
        afterBlur,
        prevented,
        preventedInInput,
        scrollAfterPageUp,
        scrollAfterPageDown,
      };
    });

    expect(res.beforeBlur.storeLen).toBeGreaterThan(0);
    expect(res.beforeBlur.rightDown).toBe(true);
    expect(res.afterBlur).toEqual({
      storeLen: 0,
      rightDown: false,
      spaceDown: false,
      jumpUnpressed: true,
    });
    expect(res.prevented).toEqual({
      F1: true,
      Space: true,
      ArrowUp: true,
      ArrowDown: true,
      ArrowLeft: true,
      ArrowRight: true,
    });
    expect(res.preventedInInput).toBe(false);
    expect(res.scrollAfterPageUp).toBe(0);
    expect(res.scrollAfterPageDown).toBe(0);
  });

  test("6. SKIP / BACK button works immediately while paused", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, {
      world: 1,
      level: 1,
      name: "world 1-1",
      hasskip: true,
    });

    const res = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;
      const calls = [];
      engine.curfunction = {
        nextLevel(hitgoal) {
          calls.push(hitgoal);
        },
      };
      engine.ispaused = true;
      engine.handleSkipButton();
      return { calls, cleared: engine.cleared };
    });

    expect(res).toEqual({ calls: [false], cleared: true });
  });

  test("7. reload() calls curfunction.startLevel() when sceneData is null, and handleMenuButton() calls curfunction.destroy() in campaign mode", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, { world: 1, level: 1, name: "world 1-1" });

    // 7a. reload() with sceneData === null
    const reloadRes = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;
      let startLevelCalls = 0;
      engine.sceneData = null;
      engine.curfunction = {
        numDeath: 0,
        startLevel() {
          startLevelCalls += 1;
        },
      };
      engine.reload();
      return {
        cleared: engine.cleared,
        startLevelCalls,
      };
    });
    expect(reloadRes).toEqual({ cleared: true, startLevelCalls: 1 });

    // 7b. Campaign mode handleMenuButton() calls curfunction.destroy() cleanly
    await page.evaluate(() => {
      const game = window.jumpGooberJumpGame;
      game.scene.start("MenuScene");
    });
    await waitForMenu(page);

    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.WORLD1);
      main.curfunction.playGame();
    });

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
            return Boolean(s && s.scene.isActive() && s.gameEngine);
          }),
        { timeout: 30000 }
      )
      .toBe(true);

    const menuClickRes = await page.evaluate(() => {
      const s = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const eng = s.gameEngine;
      const cur = eng.curfunction;
      let destroyCalls = 0;
      const origDestroy = cur.destroy.bind(cur);
      cur.destroy = () => {
        destroyCalls += 1;
        return origDestroy();
      };
      eng.handleMenuButton();
      return { destroyCalls, engineCleared: eng.cleared };
    });

    await waitForMenu(page);
    expect(menuClickRes).toEqual({ destroyCalls: 1, engineCleared: true });
    expect(errors).toEqual([]);
  });

  test("8. JumpDieCreateMain.menuStart() stops music only for LEVELEDITOR and RANDOMONLINE (matching AS3)", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);

    const stopMap = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      const M = main.constructor;
      const modes = [
        ["WORLD1", M.WORLD1],
        ["WORLD2", M.WORLD2],
        ["WORLD3", M.WORLD3],
        ["WORLD_SPECIAL", M.WORLD_SPECIAL],
        ["MOSTPLAYEDONLINE", M.MOSTPLAYEDONLINE],
        ["NEWESTONLINE", M.NEWESTONLINE],
        ["SPECIFICONLINE", M.SPECIFICONLINE],
        ["RANDOMONLINE", M.RANDOMONLINE],
        ["LEVELEDITOR", M.LEVELEDITOR],
      ];

      const origStop = main.stop.bind(main);
      const result = {};

      for (const [label, mode] of modes) {
        let stopCount = 0;
        // Replace curfunction with a harmless stub so destroy() doesn't call stop()
        main.curfunction = { destroy() {} };
        // Spy on stop() only during the menuStart check (before route constructor runs,
        // note LevelEditor constructor also calls stop(), so track whether stop was called
        // by menuStart itself by wrapping curfunction construction or counting >=1 for editor).
        // Even cleaner: count stop() calls before route runs by checking LevelEditor separately.
        main.stop = () => {
          stopCount += 1;
          return origStop();
        };
        const cf = main.menuStart(mode);
        main.stop = origStop;
        result[label] = stopCount > 0;
        if (cf && typeof cf.clearObjects === "function") {
          cf.clearObjects();
        }
        if (cf && typeof cf.clearlisteners === "function") {
          cf.clearlisteners();
        }
      }

      main.curfunction = null;
      main.showMenu();
      return result;
    });

    expect(stopMap).toEqual({
      WORLD1: false,
      WORLD2: false,
      WORLD3: false,
      WORLD_SPECIAL: false,
      MOSTPLAYEDONLINE: false,
      NEWESTONLINE: false,
      SPECIFICONLINE: false,
      RANDOMONLINE: true,
      LEVELEDITOR: true,
    });
  });

  test("9. togglePause() is ignored during kill, and plays pause/unpause SFX at volume 0.1", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, { world: 1, level: 1, name: "world 1-1" });

    const res = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;
      const main = window.jumpDieCreateMain;

      const sfxCalls = [];
      const origPlaysfx = main.playsfx.bind(main);
      main.playsfx = (s, t) => {
        sfxCalls.push({ s, t });
        return origPlaysfx(s, t);
      };

      engine.togglePause();
      engine.togglePause();

      engine.kill = true;
      engine.togglePause();
      const pausedDuringKill = engine.ispaused;

      main.playsfx = origPlaysfx;
      return { sfxCalls, pausedDuringKill };
    });

    expect(res.pausedDuringKill).toBe(false);
    expect(res.sfxCalls).toEqual([
      { s: "pause", t: 0.1 },
      { s: "unpause", t: 0.1 },
    ]);
  });

  test("10. loadfromXML() preserves caller displayname and GameEngine useBg defaults to -1", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);
    await startGameScene(page, { world: 1, level: 1, name: "world 1-1" });

    const res = await page.evaluate(async () => {
      const { default: GameEngine } = await import("/src/GameEngine.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      scene.gameEngine.clear();

      const xml =
        '<level name="XML Title" bg="2"><wall x="0" y="450" width="500" height="50"/></level>';
      const eng1 = new GameEngine(scene, {
        clvlxml: xml,
        name: "Caller Custom Title",
      });
      const r1 = {
        displayname: eng1.displayname,
        labelText: eng1.leveldisplay && eng1.leveldisplay.text,
        useBg: eng1.useBg,
        bgKey: eng1.background && eng1.background.texture.key,
      };
      eng1.clear();

      const xml3 =
        '<level name="XML Fallback" bg="3"><wall x="0" y="450" width="500" height="50"/></level>';
      const eng2 = new GameEngine(scene, {
        clvlxml: xml3,
      });
      const r2 = {
        displayname: eng2.displayname,
        labelText: eng2.leveldisplay && eng2.leveldisplay.text,
        useBg: eng2.useBg,
        bgKey: eng2.background && eng2.background.texture.key,
      };
      eng2.clear();

      return { r1, r2 };
    });

    expect(res.r1).toEqual({
      displayname: "Caller Custom Title",
      labelText: "Caller Custom Title",
      useBg: -1,
      bgKey: "bg2",
    });
    expect(res.r2).toEqual({
      displayname: "XML Fallback",
      labelText: "XML Fallback",
      useBg: -1,
      bgKey: "bg3",
    });
  });

  test("11. SaveManager.verifysave(levelsUnlocked) matches JumpDieCreateMain.as", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);

    const res = await page.evaluate(async () => {
      const { default: SaveManager } = await import("/src/SaveManager.js");
      const testKey = "JumpDieOrCreateSPOTCO_test_parity";
      localStorage.setItem(
        testKey,
        JSON.stringify({ world1: 2, world2: 3, world3: 1 })
      );
      const smUnlocked = new SaveManager(testKey);
      smUnlocked.verifysave(true);
      const unlockedData = { ...smUnlocked.data };

      localStorage.setItem(
        testKey,
        JSON.stringify({ world1: 0, world2: null, world3: 4 })
      );
      const smFalsy = new SaveManager(testKey);
      smFalsy.verifysave(false);
      const falsyData = { ...smFalsy.data };

      localStorage.removeItem(testKey);
      return { unlockedData, falsyData };
    });

    expect(res.unlockedData).toEqual({ world1: 12, world2: 12, world3: 12 });
    expect(res.falsyData).toEqual({ world1: 1, world2: 1, world3: 4 });
  });

  test("12. Jump pitch reset per engine, startRecording metadata, index.html z-index & MenuScene REC, and soundfadein while paused", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForMenu(page);

    // 12c. z-index of #rec-ui, #commit-display, and source link > canvas z-index
    const zInfo = await page.evaluate(() => {
      const canvas = document.querySelector("#game-container canvas");
      const rec = document.getElementById("rec-ui");
      const commit = document.getElementById("commit-display");
      const sourceLink = document.querySelector(
        'a[href*="Jump--goober--Jump--"]'
      );
      const sourceDiv = sourceLink && sourceLink.parentElement;
      return {
        canvas: Number(getComputedStyle(canvas).zIndex) || 0,
        rec: Number(getComputedStyle(rec).zIndex) || 0,
        commit: Number(getComputedStyle(commit).zIndex) || 0,
        source: Number(getComputedStyle(sourceDiv).zIndex) || 0,
      };
    });
    expect(zInfo.rec).toBeGreaterThan(zInfo.canvas);
    expect(zInfo.commit).toBeGreaterThan(zInfo.canvas);
    expect(zInfo.source).toBeGreaterThan(zInfo.canvas);

    // 12a, 12b, 12e on GameScene
    await startGameScene(page, {
      world: 2,
      level: 5,
      name: "world 2-5",
      cacheKey: "world2_level5",
    });

    const engineChecks = await page.evaluate(async () => {
      const { default: GameEngine } = await import("/src/GameEngine.js");
      const main = window.jumpDieCreateMain;
      const scene = window.jumpGooberJumpGame.scene.getScene("GameScene");
      const engine = scene.gameEngine;

      // 12b. startRecording() captures world & levelNum from sceneData
      engine.startRecording();
      const recMeta = {
        world: engine.inputRecording.world,
        levelNum: engine.inputRecording.levelNum,
        level: engine.inputRecording.level,
      };
      engine.stopRecording();

      // 12e. soundfadein() runs even when paused
      main.setMute(false);
      main.playSpecific(main.constructor.SONG2, true);
      const music = main.soundManager.currentMusic;
      music.setVolume(0.1);
      engine.ispaused = true;
      engine.update(2000, 33);
      const volumeAfterPausedUpdate =
        music.currentConfig && typeof music.currentConfig.volume === "number"
          ? music.currentConfig.volume
          : music.volume;
      engine.ispaused = false;

      // 12a. Jump pitch resets per GameEngine instance
      const jumpKeys = [];
      const origPlaysfx = main.soundManager.playsfx.bind(main.soundManager);
      main.soundManager.playsfx = (s, t) => {
        jumpKeys.push(s);
        return origPlaysfx(s, t);
      };
      engine.playjumpsound();
      engine.playjumpsound();
      const countAfterTwoJumps = main.soundManager.soundcount;

      const xml =
        '<level name="t"><wall x="0" y="450" width="500" height="50"/></level>';
      const engine2 = new GameEngine(scene, { clvlxml: xml, name: "t" });
      engine2.playjumpsound();
      const thirdJumpKey = jumpKeys[jumpKeys.length - 1];
      engine2.clear();

      main.soundManager.playsfx = origPlaysfx;

      return {
        recMeta,
        volumeAfterPausedUpdate,
        countAfterTwoJumps,
        thirdJumpKey,
      };
    });

    expect(engineChecks.recMeta).toEqual({
      world: 2,
      levelNum: 5,
      level: "world 2-5",
    });
    expect(engineChecks.volumeAfterPausedUpdate).toBeGreaterThan(0.1);
    expect(engineChecks.countAfterTwoJumps).toBe(2);
    expect(engineChecks.thirdJumpKey).toBe("jump1");

    // 12d. index.html REC button finds active playtest engine in MenuScene
    await page.evaluate(() => {
      const game = window.jumpGooberJumpGame;
      game.scene.stop("GameScene");
      game.scene.start("MenuScene");
    });
    await waitForMenu(page);

    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.LEVELEDITOR);
      main.curfunction.startLevel();
    });

    await page.click("#rec-button");
    const recStartedInMenuScene = await page.evaluate(() => {
      const cur = window.jumpDieCreateMain.curfunction;
      const eng = cur && cur.currentgame;
      const active = Boolean(eng && eng.inputRecording);
      if (eng && eng.inputRecording) {
        eng.stopRecording();
      }
      return active;
    });
    expect(recStartedInMenuScene).toBe(true);
  });
});
