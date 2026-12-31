const { test, expect } = require("@playwright/test");

// End-to-end tests for Online Mode, OnlineBackend contract, Browse screens,
// RandomOnlineGame, ReviewSubmitMenu, SubmitMenu, and TypeNameGame.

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
      { timeout: 120000, message: "MenuScene booted and ready" }
    )
    .toBe(true);
}

async function clickCanvasAt(page, gameX, gameY) {
  const box = await page.locator("#game-container canvas").boundingBox();
  expect(box).not.toBeNull();
  const x = box.x + (gameX / 500) * box.width;
  const y = box.y + (gameY / 520) * box.height;
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}

async function hoverCanvasAt(page, gameX, gameY) {
  const box = await page.locator("#game-container canvas").boundingBox();
  expect(box).not.toBeNull();
  const x = box.x + (gameX / 500) * box.width;
  const y = box.y + (gameY / 520) * box.height;
  await page.mouse.move(x, y);
}

async function installMockBackend(page) {
  await page.evaluate(() => {
    const makeXml = (name, bg = 1) =>
      `<level name="${name}" bg="${bg}">` +
      `<wall x="180" y="310" width="140" height="30"></wall>` +
      `<wall x="100" y="200" width="30" height="140"></wall>` +
      `<goal x="220" y="140" width="60" height="40"></goal>` +
      `</level>`;

    const levels = [
      { id: 101, level_name: "AlphaTower", creator_name: "Alice", date_created: "2026-01-07", playcount: 70, ratingavg: 4.6, ratingcount: 10, level_data: makeXml("AlphaTower", 1) },
      { id: 102, level_name: "BetaClimb", creator_name: "Bob", date_created: "2026-01-06", playcount: 60, ratingavg: 4.0, ratingcount: 8, level_data: makeXml("BetaClimb", 2) },
      { id: 103, level_name: "GammaJump", creator_name: "Cara", date_created: "2026-01-05", playcount: 50, ratingavg: 3.5, ratingcount: 6, level_data: makeXml("GammaJump", 3) },
      { id: 104, level_name: "DeltaWall", creator_name: "Dan", date_created: "2026-01-04", playcount: 40, ratingavg: 5.0, ratingcount: 4, level_data: makeXml("DeltaWall", 1) },
      { id: 105, level_name: "EpsilonPeak", creator_name: "Eve", date_created: "2026-01-03", playcount: 30, ratingavg: 2.5, ratingcount: 2, level_data: makeXml("EpsilonPeak", 2) },
      { id: 106, level_name: "AlphaSky", creator_name: "Frank", date_created: "2026-01-02", playcount: 20, ratingavg: 4.2, ratingcount: 5, level_data: makeXml("AlphaSky", 3) },
      { id: 107, level_name: "ZetaFinal", creator_name: "Grace", date_created: "2026-01-01", playcount: 10, ratingavg: 3.0, ratingcount: 1, level_data: makeXml("ZetaFinal", 1) },
    ];

    const calls = {
      getRecent: [],
      getMostPlayed: [],
      getByName: [],
      getById: [],
      getRandomId: 0,
      submitLevel: [],
      submitReview: [],
      updatePlayCount: [],
    };
    let randomIdx = 0;

    const toMeta = (l) => ({
      id: l.id,
      level_name: l.level_name,
      creator_name: l.creator_name,
      date_created: l.date_created,
      playcount: l.playcount,
      ratingavg: l.ratingavg,
      ratingcount: l.ratingcount,
    });

    window.__mockOnlineCalls = calls;
    window.__mockOnlineLevels = levels;

    window.OnlineBackend.setImplementation({
      async getRecent(offset = 0) {
        calls.getRecent.push(offset);
        return [...levels]
          .sort((a, b) => b.date_created.localeCompare(a.date_created))
          .slice(offset, offset + 5)
          .map(toMeta);
      },
      async getMostPlayed(offset = 0) {
        calls.getMostPlayed.push(offset);
        return [...levels]
          .sort((a, b) => b.playcount - a.playcount)
          .slice(offset, offset + 5)
          .map(toMeta);
      },
      async getByName(name, offset = 0) {
        calls.getByName.push({ name, offset });
        const q = String(name || "").toLowerCase();
        return levels
          .filter((l) => l.level_name.toLowerCase().includes(q))
          .slice(offset, offset + 5)
          .map(toMeta);
      },
      async getById(id) {
        calls.getById.push(id);
        const found = levels.find((l) => Number(l.id) === Number(id));
        return found ? { ...found } : null;
      },
      async getRandomId() {
        calls.getRandomId += 1;
        const picked = levels[randomIdx % levels.length];
        randomIdx += 1;
        return toMeta(picked);
      },
      async getNumLevels() {
        return levels.length;
      },
      async submitLevel(payload) {
        calls.submitLevel.push(payload);
        if (payload.level_name === "DuplicateName") {
          return { success: false, status: 406, error: "Duplicate" };
        }
        const newId = 200 + levels.length;
        levels.push({
          id: newId,
          level_name: payload.level_name,
          creator_name: payload.creator_name,
          date_created: "2026-01-08",
          playcount: 0,
          ratingavg: 0,
          ratingcount: 0,
          level_data: payload.level_data,
        });
        return {
          success: true,
          id: newId,
          message: `Your level, ${payload.level_name}, was successfully uploaded! Now go play some levels!`,
        };
      },
      async submitReview(levelId, rating) {
        calls.submitReview.push({ levelId, rating });
        const found = levels.find((l) => Number(l.id) === Number(levelId));
        if (found) {
          const total = found.ratingavg * found.ratingcount + rating;
          found.ratingcount += 1;
          found.ratingavg = Number((total / found.ratingcount).toFixed(2));
          return {
            success: true,
            playcount: found.playcount,
            ratingavg: found.ratingavg,
            ratingcount: found.ratingcount,
          };
        }
        return { success: true };
      },
      async updatePlayCount(levelId) {
        calls.updatePlayCount.push(levelId);
        const found = levels.find((l) => Number(l.id) === Number(levelId));
        if (found) {
          found.playcount += 1;
        }
        return { success: true };
      },
    });
  });
}

test.describe("OnlineBackend contract and offline/stubbed flows", () => {
  test("OnlineBackend exposes pluggable contract and safe unconfigured defaults", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    const unconfigured = await page.evaluate(async () => {
      const OB = window.OnlineBackend;
      if (!OB) return { missing: true };
      OB.resetImplementation();
      return {
        missing: false,
        hasMethods:
          typeof OB.setImplementation === "function" &&
          typeof OB.resetImplementation === "function" &&
          typeof OB.isConfigured === "function",
        isConfigured: OB.isConfigured(),
        recent: await OB.getRecent(0),
        mostPlayed: await OB.getMostPlayed(0),
        byName: await OB.getByName("Alpha", 0),
        byId: await OB.getById(101),
        randomId: await OB.getRandomId(),
        numLevels: await OB.getNumLevels(),
        submitRes: await OB.submitLevel({ name: "Test1", creator: "Tester", levelXml: "<level/>" }),
        reviewRes: await OB.submitReview(101, 5),
        playCountRes: await OB.updatePlayCount(101),
      };
    });

    expect(unconfigured.missing).toBe(false);
    expect(unconfigured.hasMethods).toBe(true);
    expect(unconfigured.isConfigured).toBe(false);
    expect(unconfigured.recent).toEqual([]);
    expect(unconfigured.mostPlayed).toEqual([]);
    expect(unconfigured.byName).toEqual([]);
    expect(unconfigured.byId).toBeNull();
    expect(unconfigured.randomId).toBeNull();
    expect(unconfigured.numLevels).toBeNull();
    expect(unconfigured.submitRes.success).toBe(false);
    expect(unconfigured.reviewRes.success).toBe(false);
    expect(unconfigured.playCountRes.success).toBe(false);
    expect(errors).toEqual([]);
  });

  test("offline/unconfigured Random, MostPlayed, and Specific screens handle Back cleanly with zero leaked DOM inputs", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);

    // 1. RandomOnlineGame offline -> Back button at (0, 503)
    await page.evaluate(() => {
      window.OnlineBackend.resetImplementation();
      window.jumpDieCreateMain.menuStart(window.jumpDieCreateMain.constructor.RANDOMONLINE);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.constructor.name === "RandomOnlineGame" && cur.error === true);
        })
      )
      .toBe(true);

    await clickCanvasAt(page, 20, 511);
    await expect
      .poll(() => page.evaluate(() => window.jumpDieCreateMain.curfunction.constructor.name))
      .toBe("JumpDieCreateMenu");

    // 2. BrowseMostPlayedGame offline -> extends CurrentFunction (not RandomOnlineGame), clean message, Back works
    const browseInfo = await page.evaluate(async () => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.MOSTPLAYEDONLINE);
      await new Promise((r) => setTimeout(r, 150));
      const cur = main.curfunction;
      return {
        ctor: cur.constructor.name,
        parentCtor: Object.getPrototypeOf(cur.constructor).name,
        hasEmptyText: Boolean(cur.emptyMessage && cur.emptyMessage.text.length > 0),
      };
    });
    expect(browseInfo.ctor).toBe("BrowseMostPlayedGame");
    expect(browseInfo.parentCtor).toBe("CurrentFunction");
    expect(browseInfo.hasEmptyText).toBe(true);

    await clickCanvasAt(page, 20, 511);
    await expect
      .poll(() => page.evaluate(() => window.jumpDieCreateMain.curfunction.constructor.name))
      .toBe("JumpDieCreateMenu");

    // 3. BrowseSpecificGame offline -> creates DOM <input>, Back cleans it up
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.SPECIFICONLINE);
    });
    await expect(page.locator('input[type="text"]')).toHaveCount(1);
    await clickCanvasAt(page, 20, 511);
    await expect
      .poll(() => page.evaluate(() => window.jumpDieCreateMain.curfunction.constructor.name))
      .toBe("JumpDieCreateMenu");
    await expect(page.locator('input[type="text"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("Online Mode full E2E with mock backend", () => {
  test("RandomOnlineGame loads, reloads on death without resetting song, skips, and completes with ReviewSubmitMenu + Fireworks", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);
    await installMockBackend(page);

    // Start Random Online
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.RANDOMONLINE);
    });

    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.currentgame && !cur.currentgame.cleared && cur.currentgame.testguy);
        })
      )
      .toBe(true);

    const firstState = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      const cur = main.curfunction;
      return {
        levelName: cur.currentlevelinfo.level_name,
        usebackbutton: cur.currentgame.usebackbutton,
        hasskip: cur.currentgame.hasskip,
        useBg: cur.currentgame.useBg,
        musicId: main.soundManager.currentMusicId,
        deathcount: cur.currentgame.deathcount,
        startsong: cur.startsong,
      };
    });
    expect(firstState.levelName).toBe("AlphaTower");
    expect(firstState.usebackbutton).toBe(false);
    expect(firstState.hasskip).toBe(true);
    expect(firstState.useBg).toBe(-1);
    expect(firstState.musicId).toBe(77231); // MUSIC.ONLINE
    expect(firstState.deathcount).toBe(0);
    expect(firstState.startsong).toBe(false);

    // Death/reload should increment deathcount and NOT restart ONLINE music
    const afterReload = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      const cur = main.curfunction;
      let playCalls = 0;
      const origPlay = main.playSpecific.bind(main);
      main.playSpecific = (...args) => {
        playCalls += 1;
        return origPlay(...args);
      };
      cur.currentgame.reload();
      main.playSpecific = origPlay;
      return {
        playCalls,
        deathcount: cur.currentgame.deathcount,
        hasNewEngine: Boolean(cur.currentgame && !cur.currentgame.cleared),
      };
    });
    expect(afterReload.playCalls).toBe(0);
    expect(afterReload.deathcount).toBe(1);
    expect(afterReload.hasNewEngine).toBe(true);

    // Skip fetches the next random level (BetaClimb)
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.currentgame.handleSkipButton();
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.currentgame && cur.currentlevelinfo && cur.currentlevelinfo.level_name;
        })
      )
      .toBe("BetaClimb");

    // Complete level -> ReviewSubmitMenu + Fireworks + updatePlayCount + ONLINEEND music
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.currentgame.loadnextlevel(true);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.reviewMenu && cur.reviewMenu.fireworks);
        })
      )
      .toBe(true);

    // Wait a few frames so MenuScene.update ticks Fireworks
    await expect
      .poll(() =>
        page.evaluate(() => {
          const fw = window.jumpDieCreateMain.curfunction.reviewMenu.fireworks;
          return fw && fw.firecounter < 30 && fw.particles && fw.particles.length > 0;
        })
      )
      .toBe(true);

    const reviewOpenState = await page.evaluate(() => ({
      musicId: window.jumpDieCreateMain.soundManager.currentMusicId,
      playCountCalls: window.__mockOnlineCalls.updatePlayCount,
      playedStat: window.jumpDieCreateMain.localdata.data.online_levels_played,
    }));
    expect(reviewOpenState.musicId).toBe(88123); // MUSIC.ONLINEEND
    expect(reviewOpenState.playCountCalls).toContain(102);
    expect(reviewOpenState.playedStat).toBeGreaterThanOrEqual(1);

    // Hover & click 5th ReviewStar at top-left (90 + 5*32 = 250, y = 250) -> center ~(262, 262)
    await hoverCanvasAt(page, 262, 262);
    const starsFilled = await page.evaluate(() => {
      const stars = window.jumpDieCreateMain.curfunction.reviewMenu.stararray;
      return [1, 2, 3, 4, 5].every((i) => stars[i] && stars[i].fill && stars[i].fill.visible);
    });
    expect(starsFilled).toBe(true);

    await clickCanvasAt(page, 262, 262);
    await expect
      .poll(() => page.evaluate(() => window.__mockOnlineCalls.submitReview.length))
      .toBe(1);

    const ratedState = await page.evaluate(() => ({
      reviewCall: window.__mockOnlineCalls.submitReview[0],
      fiveStarSaved: window.jumpDieCreateMain.localdata.data["5star"],
      text: window.jumpDieCreateMain.curfunction.reviewMenu.loadingmessagedisplay.text,
    }));
    expect(ratedState.reviewCall).toEqual({ levelId: 102, rating: 5 });
    expect(ratedState.fiveStarSaved).toBe(true);
    expect(ratedState.text).toContain("Rating submitted!");

    // Click post-rating OK button at (240, 330) -> center ~(260, 340) -> loads 3rd random level (GammaJump)
    await clickCanvasAt(page, 260, 340);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && !cur.reviewMenu && cur.currentgame && cur.currentlevelinfo && cur.currentlevelinfo.level_name;
        })
      )
      .toBe("GammaJump");

    expect(errors).toEqual([]);
  });

  test("BrowseMostPlayedGame paginates, plays level, Back returns to list, Review Skip returns to list, and BrowseMostRecentGame uses getRecent", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);
    await installMockBackend(page);

    // Open Most Played
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.MOSTPLAYEDONLINE);
    });

    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray ? cur.selectionarray.length : 0;
        })
      )
      .toBe(5);

    const page0 = await page.evaluate(() => {
      const cur = window.jumpDieCreateMain.curfunction;
      return {
        offset: cur.currentoffset,
        firstLevel: cur.selectionarray[0].info.level_name,
        hasPrev: Boolean(cur.prevbutton && cur.prevbutton.visible),
        hasNext: Boolean(cur.nextbutton && cur.nextbutton.visible),
        pageText: cur.pagedisp ? cur.pagedisp.text : "",
        mode: cur.getSelectionDisplayMode(),
      };
    });
    expect(page0.offset).toBe(0);
    expect(page0.firstLevel).toBe("AlphaTower");
    expect(page0.hasPrev).toBe(false);
    expect(page0.hasNext).toBe(true);
    expect(page0.pageText).toContain("0");
    expect(page0.mode).toBe(false);

    // Click Next button at (400, 356) -> center ~(420, 366)
    await clickCanvasAt(page, 420, 366);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.currentoffset === 5 && cur.selectionarray && cur.selectionarray.length;
        })
      )
      .toBe(2);

    const page1 = await page.evaluate(() => {
      const cur = window.jumpDieCreateMain.curfunction;
      return {
        firstLevel: cur.selectionarray[0].info.level_name,
        hasPrev: Boolean(cur.prevbutton && cur.prevbutton.visible),
        hasNext: Boolean(cur.nextbutton && cur.nextbutton.visible),
      };
    });
    expect(page1.firstLevel).toBe("AlphaSky");
    expect(page1.hasPrev).toBe(true);
    expect(page1.hasNext).toBe(false);

    // Click Prev button at (93, 356) -> center ~(113, 366)
    await clickCanvasAt(page, 113, 366);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.currentoffset === 0 && cur.selectionarray && cur.selectionarray.length;
        })
      )
      .toBe(5);

    // Click first row at (90, 25, 355x60) -> (180, 50)
    await clickCanvasAt(page, 180, 50);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.currentgame && !cur.currentgame.cleared);
        })
      )
      .toBe(true);

    const inGame = await page.evaluate(() => ({
      usebackbutton: window.jumpDieCreateMain.curfunction.currentgame.usebackbutton,
      musicId: window.jumpDieCreateMain.soundManager.currentMusicId,
    }));
    expect(inGame.usebackbutton).toBe(true);
    expect(inGame.musicId).toBe(77231); // MUSIC.ONLINE

    // Click Back from game (handleSkipButton -> nextLevel(false) -> remakeUI)
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.currentgame.handleSkipButton();
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && !cur.currentgame && cur.selectionarray && cur.selectionarray.length === 5);
        })
      )
      .toBe(true);
    expect(await page.evaluate(() => window.jumpDieCreateMain.soundManager.currentMusicId)).toBe(44141); // MENU_MUSIC

    // Enter level again, hit goal, click Skip on ReviewSubmitMenu at (340, 355) -> center ~(360, 365)
    await clickCanvasAt(page, 180, 50);
    await expect
      .poll(() => page.evaluate(() => Boolean(window.jumpDieCreateMain.curfunction.currentgame)))
      .toBe(true);
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.currentgame.loadnextlevel(true);
    });
    await expect
      .poll(() => page.evaluate(() => Boolean(window.jumpDieCreateMain.curfunction.reviewMenu)))
      .toBe(true);

    await clickCanvasAt(page, 360, 365);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && !cur.reviewMenu && cur.selectionarray && cur.selectionarray.length === 5);
        })
      )
      .toBe(true);

    // Switch to BrowseMostRecentGame -> uses getRecent and mode=true
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.NEWESTONLINE);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.constructor.name === "BrowseMostRecentGame" && cur.selectionarray && cur.selectionarray.length;
        })
      )
      .toBe(5);
    const recentInfo = await page.evaluate(() => ({
      recentCalls: window.__mockOnlineCalls.getRecent,
      mode: window.jumpDieCreateMain.curfunction.getSelectionDisplayMode(),
    }));
    expect(recentInfo.recentCalls).toEqual([0]);
    expect(recentInfo.mode).toBe(true);
    expect(errors).toEqual([]);
  });

  test("BrowseSpecificGame searches via DOM input + OK button and cleans up input", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);
    await installMockBackend(page);

    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.SPECIFICONLINE);
    });

    const input = page.locator('input[type="text"]');
    await expect(input).toHaveCount(1);
    await input.fill("Alpha");

    // Click OK button at (355, 230) -> center ~(375, 240)
    await clickCanvasAt(page, 375, 240);

    await expect(input).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray ? cur.selectionarray.map((s) => s.info.level_name) : [];
        })
      )
      .toEqual(["AlphaTower", "AlphaSky"]);

    expect(errors).toEqual([]);
  });

  test("SubmitMenu buttons work via real clicks, handles 406 and success, flushes save, and cleans up DOM inputs", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);
    await installMockBackend(page);

    // Open LevelEditor, add 4 blocks so validation passes, then complete playtest -> SubmitMenu
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.LEVELEDITOR);
      const ed = main.curfunction;
      ed.addBlock(ed.makeBoxBlock(0, 100, 300, 80, 20), '<wall x="100" y="300" width="80" height="20"></wall>');
      ed.addBlock(ed.makeBoxBlock(0, 200, 300, 80, 20), '<wall x="200" y="300" width="80" height="20"></wall>');
      ed.addBlock(ed.makeBoxBlock(0, 300, 300, 80, 20), '<wall x="300" y="300" width="80" height="20"></wall>');
      ed.addBlock(ed.makeBoxBlock(3, 220, 150, 50, 40), '<goal x="220" y="150" width="50" height="40"></goal>');
      ed.starttime = Date.now() - 6000;
      ed.nextLevel(true);
    });

    // Click YES button at (188, 300) -> center ~(208, 310)
    await clickCanvasAt(page, 208, 310);

    const inputs = page.locator('input[type="text"]');
    await expect(inputs).toHaveCount(2);

    // 1. Test 406 duplicate error
    await inputs.nth(0).fill("DuplicateName");
    await inputs.nth(1).fill("Tester1");
    // Click OK button at (309, 317) -> center ~(329, 327)
    await clickCanvasAt(page, 329, 327);

    await expect
      .poll(() =>
        page.evaluate(() => {
          const calls = window.__mockOnlineCalls.submitLevel;
          return calls.length;
        })
      )
      .toBe(1);

    // Verify 406 error message is displayed and inputs still present for retry
    await expect(inputs).toHaveCount(2);
    await inputs.nth(0).fill("MyCoolLevel");
    await inputs.nth(1).fill("Tester1");
    await clickCanvasAt(page, 329, 327);

    // Wait for uploadcomplete -> inputs destroyed, submitted_level saved & flushed
    await expect(inputs).toHaveCount(0);
    const savedState = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      const raw = localStorage.getItem("JumpDieOrCreateSPOTCO");
      return {
        submitted: main.localdata.data.submitted_level,
        persistedSubmitted: raw ? JSON.parse(raw).submitted_level : false,
        lastSubmit: window.__mockOnlineCalls.submitLevel[window.__mockOnlineCalls.submitLevel.length - 1],
      };
    });
    expect(savedState.submitted).toBe(true);
    expect(savedState.persistedSubmitted).toBe(true);
    expect(savedState.lastSubmit.level_name).toBe("MyCoolLevel");
    expect(savedState.lastSubmit.creator_name).toBe("Tester1");
    expect(savedState.lastSubmit.level_data).toContain("<level");

    // Click uploadcomplete OK button at (229, 300) -> center ~(249, 310) -> returns to JumpDieCreateMenu
    await clickCanvasAt(page, 249, 310);
    await expect
      .poll(() => page.evaluate(() => window.jumpDieCreateMain.curfunction.constructor.name))
      .toBe("JumpDieCreateMenu");

    // Also verify NO button at (288, 300) cleanly destroys SubmitMenu and returns to editor
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.LEVELEDITOR);
      const ed = main.curfunction;
      ed.starttime = Date.now() - 6000;
      ed.nextLevel(true);
    });
    await clickCanvasAt(page, 308, 310);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const ed = window.jumpDieCreateMain.curfunction;
          return ed.constructor.name === "LevelEditor" && ed.ingame === false;
        })
      )
      .toBe(true);

    expect(errors).toEqual([]);
  });

  test("TypeNameGame extends CurrentFunction and loads level via OnlineBackend.getByName + getById", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);
    await installMockBackend(page);

    const check = await page.evaluate(async () => {
      const mod = await import("/src/currentfunction/TypeNameGame.js");
      const TypeNameGame = mod.default;
      const parentName = Object.getPrototypeOf(TypeNameGame).name;
      const main = window.jumpDieCreateMain;
      if (main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
      }
      main.curfunction = new TypeNameGame(main);
      return { parentName, hasPrompt: Boolean(main.curfunction.menuprompt) };
    });
    expect(check.parentName).toBe("CurrentFunction");
    expect(check.hasPrompt).toBe(true);

    const input = page.locator('input[type="text"]');
    await expect(input).toHaveCount(1);
    await input.fill("AlphaTower");
    // TextWindow OK button is at (310, 276) -> center ~(330, 286)
    await clickCanvasAt(page, 330, 286);

    await expect(input).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.currentgame && !cur.currentgame.cleared);
        })
      )
      .toBe(true);

    // Cleanup back to menu
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.destroy();
    });
    expect(errors).toEqual([]);
  });

  test("RandomOnlineGame preserves getRandomId metadata when getById returns raw XML, and online menu footer shows ONLINE + count", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await bootToMenu(page);
    await installMockBackend(page);

    // 1. Check JumpDieCreateMenu online submenu footer shows ONLINE + level count
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      const menu = main.curfunction;
      menu.swapMenu(menu.constructor.ONLINE);
      menu.checkonline();
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const menu = window.jumpDieCreateMain.curfunction;
          return {
            line1: menu.statusdisplay ? menu.statusdisplay.text : "",
            line2: menu.statusdisplay2 ? menu.statusdisplay2.text : "",
          };
        })
      )
      .toEqual({
        line1: "SERVER STATUS: ONLINE",
        line2: "7 levels available!",
      });

    // 2. Override getById to return raw XML string (matching getbyid.php)
    await page.evaluate(() => {
      const rawXml =
        `<level name="RawXmlTower" bg="1">` +
        `<wall x="180" y="310" width="140" height="30"></wall>` +
        `<goal x="220" y="140" width="60" height="40"></goal>` +
        `</level>`;
      window.OnlineBackend.setImplementation({
        async getRandomId() {
          return {
            id: 999,
            level_name: "RawXmlTower",
            creator_name: "RealAuthor99",
            date_created: "2026-02-01",
            playcount: 12,
            ratingavg: 4.5,
            ratingcount: 4,
          };
        },
        async getById() {
          return rawXml;
        },
        async updatePlayCount() {
          return false;
        },
      });
    });

    // Verify updatePlayCount(false) preserves success: false
    const playRes = await page.evaluate(() => window.OnlineBackend.updatePlayCount(999));
    expect(playRes).toEqual({ success: false });

    // Start RandomOnlineGame -> complete level -> ReviewSubmitMenu must display RealAuthor99 (NOT Anonymous)
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.RANDOMONLINE);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.currentgame && !cur.currentgame.cleared);
        })
      )
      .toBe(true);

    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.currentgame.loadnextlevel(true);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.reviewMenu && cur.reviewMenu.loadingmessagedisplay);
        })
      )
      .toBe(true);

    const reviewInfo = await page.evaluate(() => {
      const cur = window.jumpDieCreateMain.curfunction;
      return {
        creator: cur.currentlevelinfo.creator_name,
        levelName: cur.currentlevelinfo.level_name,
        reviewText: cur.reviewMenu.loadingmessagedisplay.text,
      };
    });
    expect(reviewInfo.creator).toBe("RealAuthor99");
    expect(reviewInfo.levelName).toBe("RawXmlTower");
    expect(reviewInfo.reviewText).toContain("Creator Name: RealAuthor99");
    expect(reviewInfo.reviewText).not.toContain("Creator Name: Anonymous");
    expect(errors).toEqual([]);
  });
});
