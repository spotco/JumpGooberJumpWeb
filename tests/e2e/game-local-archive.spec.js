const { test, expect } = require("@playwright/test");
const fs = require("fs");
const os = require("os");
const path = require("path");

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

function attachNetworkGuard(page) {
  const externalRequests = [];
  page.on("request", (req) => {
    const url = req.url();
    if (
      !url.startsWith("http://127.0.0.1:") &&
      !url.startsWith("http://localhost:") &&
      !url.startsWith("blob:") &&
      !url.startsWith("data:")
    ) {
      externalRequests.push(url);
    }
  });
  return externalRequests;
}

test.describe("Issue #391: Community Archive + Browser-Local Backend", () => {
  test("1. Static archive integrity: all 887 historical levels parse cleanly with UTF-8 preserved and zero remote calls", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const externalRequests = attachNetworkGuard(page);

    await bootToMenu(page);

    const check = await page.evaluate(async () => {
      const { default: LevelXmlParser } = await import("/src/LevelXmlParser.js");
      const OB = window.OnlineBackend;
      const LAB = window.localArchiveBackend;

      const summary = await LAB.getSummary();
      const totalCount = await OB.getNumLevels();
      const lvl27 = await OB.getById(27);
      const lvl106 = await OB.getById(106);

      const parser = new LevelXmlParser();
      const xmlMap = await LAB._ensureArchiveLevelsXml();
      const index = await LAB._ensureArchiveIndex();
      const parseFailures = [];
      for (const item of index) {
        const xml = xmlMap[String(item.id)];
        try {
          const parsed = parser.parse(xml, `id_${item.id}`);
          if (
            !parsed ||
            !Array.isArray(parsed.objects) ||
            parsed.objects.length === 0 ||
            parsed.unsupported.length > 0
          ) {
            parseFailures.push({
              id: item.id,
              error: `unsupported=${JSON.stringify(parsed && parsed.unsupportedCounts)}`,
            });
          }
        } catch (err) {
          parseFailures.push({ id: item.id, error: String(err) });
        }
      }

      // Check Online submenu footer clearly communicates browser-local scope
      const main = window.jumpDieCreateMain;
      const { default: JumpDieCreateMenu } = await import(
        "/src/currentfunction/JumpDieCreateMenu.js"
      );
      main.curfunction.swapMenu(JumpDieCreateMenu.ONLINE);
      await new Promise((r) => setTimeout(r, 80));

      return {
        renderMode: window.renderModeManager.getMode(),
        isConfigured: OB.isConfigured(),
        isLocalMode: OB.isLocalMode(),
        totalCount,
        summary,
        lvl27: lvl27
          ? {
              id: lvl27.id,
              level_name: lvl27.level_name,
              creator_name: lvl27.creator_name,
              playcount: lvl27.playcount,
              ratingcount: lvl27.ratingcount,
              ratingavg: lvl27.ratingavg,
            }
          : null,
        lvl106HasCleanUtf8: Boolean(
          lvl106 &&
            lvl106.level_data.includes("viel spaß") &&
            !lvl106.level_data.includes("ÃŸ")
        ),
        parsedCount: index.length,
        parseFailures,
        footer1: main.curfunction.statusdisplay.text,
        footer2: main.curfunction.statusdisplay2.text,
      };
    });

    expect(check.renderMode).toBe("2d");
    expect(check.isConfigured).toBe(true);
    expect(check.isLocalMode).toBe(true);
    expect(check.totalCount).toBe(887);
    expect(check.summary.archiveCount).toBe(887);
    expect(check.summary.provenance.historicalPlayCountTotal).toBe(79923);
    expect(check.summary.provenance.historicalRatingCountTotal).toBe(10461);
    expect(check.summary.provenance.distinctCreators).toBe(409);
    expect(check.lvl27).toEqual({
      id: 27,
      level_name: "firsttestlevel",
      creator_name: "spotco",
      playcount: 79,
      ratingcount: 20,
      ratingavg: 3.75,
    });
    expect(check.lvl106HasCleanUtf8).toBe(true);
    expect(check.parsedCount).toBe(887);
    expect(check.parseFailures).toEqual([]);
    expect(check.footer1).toContain("LOCAL ARCHIVE");
    expect(check.footer2).toContain("887");
    expect(externalRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("2. Browse Most Played, Recent, Random, and ID/Name Search play real historical levels cleanly", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const externalRequests = attachNetworkGuard(page);

    await bootToMenu(page);

    // A. Most Played -> verify sorted DESC and launch row 0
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

    const mpInfo = await page.evaluate(() => {
      const cur = window.jumpDieCreateMain.curfunction;
      return cur.selectionarray.map((r) => ({
        id: r.info.id,
        name: r.info.level_name,
        plays: r.info.playcount,
      }));
    });
    for (let i = 1; i < mpInfo.length; i += 1) {
      expect(mpInfo[i - 1].plays).toBeGreaterThanOrEqual(mpInfo[i].plays);
    }

    // Click row 0 to play the #1 most played historical level
    await clickCanvasAt(page, 180, 50);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.currentgame && !cur.currentgame.cleared);
        })
      )
      .toBe(true);

    // Step 15 logic ticks to ensure gameplay runs cleanly
    const mpTicksOk = await page.evaluate(() => {
      const eng = window.jumpDieCreateMain.curfunction.currentgame;
      for (let i = 0; i < 15; i += 1) {
        eng.tick();
      }
      return !eng.cleared && Boolean(eng.testguy);
    });
    expect(mpTicksOk).toBe(true);

    // Return to Most Played list, then back to menu
    await page.evaluate(() => {
      window.jumpDieCreateMain.curfunction.currentgame.loadnextlevel(false);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray ? cur.selectionarray.length : 0;
        })
      )
      .toBe(5);

    // B. Newest Submitted -> verify sorted by date_created DESC
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.NEWESTONLINE);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray ? cur.selectionarray.length : 0;
        })
      )
      .toBe(5);

    const recentDates = await page.evaluate(() =>
      window.jumpDieCreateMain.curfunction.selectionarray.map((r) => r.info.date_created)
    );
    for (let i = 1; i < recentDates.length; i += 1) {
      expect(recentDates[i - 1] >= recentDates[i]).toBe(true);
    }

    // C. Search by numeric ID ("27") via BrowseSpecificGame -> finds firsttestlevel by spotco
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.SPECIFICONLINE);
    });
    await page.locator("input:not([type='file'])").first().fill("27");
    await clickCanvasAt(page, 370, 240); // btn_ok at (355, 230)

    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray && cur.selectionarray.length > 0
            ? cur.selectionarray[0].info.id
            : null;
        })
      )
      .toBe(27);

    // Play historical level #27
    await clickCanvasAt(page, 180, 50);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(
            cur &&
              cur.currentgame &&
              !cur.currentgame.cleared &&
              cur.currentgame.displayname === "firsttestlevel"
          );
        })
      )
      .toBe(true);

    // D. Search by ID ("106") -> UTF-8 level plays cleanly
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.SPECIFICONLINE);
    });
    await page.locator("input:not([type='file'])").first().fill("106");
    await clickCanvasAt(page, 370, 240);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray && cur.selectionarray.length > 0
            ? cur.selectionarray[0].info.id
            : null;
        })
      )
      .toBe(106);

    await clickCanvasAt(page, 180, 50);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.currentgame && !cur.currentgame.cleared);
        })
      )
      .toBe(true);

    const utf8TextOk = await page.evaluate(() => {
      const eng = window.jumpDieCreateMain.curfunction.currentgame;
      return eng.textdisplays.some(
        (td) => td && typeof td.internaltext === "function" && td.internaltext().includes("viel spaß")
      );
    });
    expect(utf8TextOk).toBe(true);

    // E. Random Online -> loads a real archived level and plays cleanly
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.RANDOMONLINE);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(
            cur &&
              cur.constructor.name === "RandomOnlineGame" &&
              cur.currentgame &&
              !cur.currentgame.cleared &&
              cur.currentlevelinfo &&
              cur.currentlevelinfo.id >= 27
          );
        })
      )
      .toBe(true);

    expect(externalRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("3. Editor publish, duplicate rejection, replay, rating, and reload persistence", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const externalRequests = attachNetworkGuard(page);

    await bootToMenu(page);

    // Open LevelEditor, build a valid 3-block level, beat playtest to open SubmitMenu
    await page.evaluate(async () => {
      const { default: LevelEditor } = await import("/src/currentfunction/LevelEditor.js");
      const main = window.jumpDieCreateMain;
      const editor = main.menuStart(main.constructor.LEVELEDITOR);
      editor.addBlock(
        editor.makeBoxBlock(LevelEditor.WALL, 180, 310, 140, 30),
        '<wall x="180" y="310" width="140" height="30"></wall>'
      );
      editor.addBlock(
        editor.makeBoxBlock(LevelEditor.WALL, 100, 200, 30, 140),
        '<wall x="100" y="200" width="30" height="140"></wall>'
      );
      editor.addBlock(
        editor.makeBoxBlock(LevelEditor.GOAL, 220, 140, 60, 40),
        '<goal x="220" y="140" width="60" height="40"></goal>'
      );
      editor.startLevel();
      editor.starttime = Date.now() - 6500;
      editor.currentgame.loadnextlevel(true);
    });

    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.submitMenu && cur.submitMenu.yesbutton);
        })
      )
      .toBe(true);

    // Verify browser-local scope prompt text
    const promptCopy = await page.evaluate(() => {
      const sm = window.jumpDieCreateMain.curfunction.submitMenu;
      const txt = sm.displayarea.list.find((c) => c && c.type === "Text");
      return txt ? txt.text : "";
    });
    expect(promptCopy.toLowerCase()).toContain("local archive");

    // Click Yes at (188, 300)
    await clickCanvasAt(page, 205, 312);
    await expect(page.locator("input[type='text'], input:not([type])")).toHaveCount(2);

    // First test duplicate against historical level name "firsttestlevel" -> rejected (406)
    const inputs = page.locator("input:not([type='file'])");
    await inputs.nth(0).fill("firsttestlevel");
    await inputs.nth(1).fill("LocalDev");
    await clickCanvasAt(page, 325, 328); // OK at (309, 317)

    await expect
      .poll(() =>
        page.evaluate(() => {
          const sm = window.jumpDieCreateMain.curfunction.submitMenu;
          return sm && sm.errordisplayarea ? sm.errordisplayarea.text : "";
        })
      )
      .toContain("Name already used");

    // Now submit with a fresh name "LocalTower1"
    await inputs.nth(0).fill("LocalTower1");
    await inputs.nth(1).fill("LocalDev");
    await clickCanvasAt(page, 325, 328);

    await expect
      .poll(() =>
        page.evaluate(() => {
          const sm = window.jumpDieCreateMain.curfunction.submitMenu;
          return sm ? sm.httpstatus : 0;
        })
      )
      .toBe(200);

    // Verify local-scope confirmation message & click OK to return to menu
    const successMsg = await page.evaluate(() => {
      const sm = window.jumpDieCreateMain.curfunction.submitMenu;
      const txt = sm.displayarea.list.find((c) => c && c.type === "Text");
      return txt ? txt.text : "";
    });
    expect(successMsg).toContain("LocalTower1");
    expect(successMsg.toLowerCase()).toContain("local");

    await clickCanvasAt(page, 240, 312); // post-upload OK at (225, 300)
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return Boolean(cur && cur.menubuttonwrapper);
        })
      )
      .toBe(true);

    // Verify LocalTower1 appears first in Recent, play it, win, and rate it 5 stars
    await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      main.menuStart(main.constructor.NEWESTONLINE);
    });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const cur = window.jumpDieCreateMain.curfunction;
          return cur && cur.selectionarray && cur.selectionarray.length > 0
            ? cur.selectionarray[0].info.level_name
            : null;
        })
      )
      .toBe("LocalTower1");

    const localId = await page.evaluate(
      () => window.jumpDieCreateMain.curfunction.selectionarray[0].info.id
    );
    expect(localId).toBeGreaterThanOrEqual(1000);

    // Click row 0 to replay LocalTower1 -> complete -> rate 5 stars
    await clickCanvasAt(page, 180, 50);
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
          return Boolean(cur && cur.reviewMenu && cur.reviewMenu.stararray[5]);
        })
      )
      .toBe(true);

    // Click 5th star (90 + 5*32 = 250, y = 250)
    await clickCanvasAt(page, 260, 260);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const rm = window.jumpDieCreateMain.curfunction.reviewMenu;
          return rm && rm.loadingmessagedisplay ? rm.loadingmessagedisplay.text : "";
        })
      )
      .toContain("Rating saved locally!");

    const ratedText = await page.evaluate(
      () => window.jumpDieCreateMain.curfunction.reviewMenu.loadingmessagedisplay.text
    );
    expect(ratedText).toContain("Stored in this browser only");
    expect(ratedText).toContain("Avg Rating: 5");

    // Also record a play + 4-star rating on historical level #27 (79 plays, 20 ratings @ 3.75)
    const histAfter = await page.evaluate(async () => {
      await window.OnlineBackend.updatePlayCount(27);
      const rev = await window.OnlineBackend.submitReview(27, 4);
      const meta = await window.OnlineBackend.getById(27);
      return { rev, meta };
    });
    expect(histAfter.meta.playcount).toBe(80);
    expect(histAfter.meta.local_playcount).toBe(1);
    expect(histAfter.meta.ratingcount).toBe(21);
    expect(histAfter.meta.local_ratingcount).toBe(1);
    // (3.75 * 20 + 4) / 21 = 79 / 21 = 3.7619 -> 3.76
    expect(histAfter.meta.ratingavg).toBe(3.76);

    // Full browser reload -> verify persistence across restart
    await page.reload();
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(window.jumpDieCreateMain && window.localArchiveBackend))
      )
      .toBe(true);

    const persisted = await page.evaluate(async (lid) => {
      const total = await window.OnlineBackend.getNumLevels();
      const custom = await window.OnlineBackend.getById(lid);
      const hist = await window.OnlineBackend.getById(27);
      return { total, custom, hist };
    }, localId);

    expect(persisted.total).toBe(888);
    expect(persisted.custom.level_name).toBe("LocalTower1");
    expect(persisted.custom.creator_name).toBe("LocalDev");
    expect(persisted.custom.playcount).toBe(1);
    expect(persisted.custom.ratingcount).toBe(1);
    expect(persisted.custom.ratingavg).toBe(5);
    expect(persisted.hist.playcount).toBe(80);
    expect(persisted.hist.ratingcount).toBe(21);
    expect(persisted.hist.ratingavg).toBe(3.76);

    expect(externalRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("4. Export/Import into fresh browser profile, conflict resolution, malformed import safety, and campaign check", async ({
    browser,
    baseURL,
  }) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jgj-archive-test-"));
    const exportPath = path.join(tmpDir, "backup.json");

    try {
      // --- Browser Profile A: create local level + local activity, then click real Export UI ---
      const ctxA = await browser.newContext({ acceptDownloads: true });
      const pageA = await ctxA.newPage();
      const extA = attachNetworkGuard(pageA);
      const errA = [];
      pageA.on("pageerror", (e) => errA.push(String(e)));

      await pageA.goto(baseURL + "/");
      await expect
        .poll(() =>
          pageA.evaluate(() => Boolean(window.localArchiveBackend && window.jumpDieCreateMain))
        )
        .toBe(true);

      const xmlA =
        '<level name="PortBridge" bg="2">' +
        '<wall x="180" y="310" width="140" height="30"></wall>' +
        '<wall x="120" y="210" width="30" height="100"></wall>' +
        '<goal x="220" y="140" width="60" height="40"></goal>' +
        "</level>";

      const createdA = await pageA.evaluate(async (xml) => {
        const sub = await window.OnlineBackend.submitLevel({
          level_name: "PortBridge",
          creator_name: "Mover",
          level_data: xml,
        });
        await window.OnlineBackend.updatePlayCount(sub.id);
        await window.OnlineBackend.submitReview(sub.id, 5);
        await window.OnlineBackend.updatePlayCount(27);
        await window.OnlineBackend.submitReview(27, 5);
        return sub;
      }, xmlA);
      expect(createdA.success).toBe(true);

      const [download] = await Promise.all([
        pageA.waitForEvent("download"),
        pageA.locator("#local-archive-export").click(),
      ]);
      await download.saveAs(exportPath);
      const exportedJson = JSON.parse(fs.readFileSync(exportPath, "utf8"));
      expect(exportedJson.format).toBe("jump-goober-jump-local-archive");
      expect(exportedJson.localLevels.length).toBe(1);
      expect(exportedJson.localLevels[0].level_name).toBe("PortBridge");

      await ctxA.close();
      expect(extA).toEqual([]);
      expect(errA).toEqual([]);

      // --- Browser Profile B (fresh empty localStorage): import backup via real UI ---
      const ctxB = await browser.newContext();
      const pageB = await ctxB.newPage();
      const extB = attachNetworkGuard(pageB);
      const errB = [];
      pageB.on("pageerror", (e) => errB.push(String(e)));

      await pageB.goto(baseURL + "/");
      await expect
        .poll(
          () =>
            pageB.evaluate(() => {
              const game = window.jumpGooberJumpGame;
              const menu = game && game.scene.getScene("MenuScene");
              const main = window.jumpDieCreateMain;
              return Boolean(
                game &&
                  menu &&
                  menu.scene.isActive() &&
                  main &&
                  main.curfunction &&
                  main.curfunction.menubuttonwrapper &&
                  window.localArchiveBackend
              );
            }),
          { timeout: 120000 }
        )
        .toBe(true);

      // Confirm fresh profile starts with 0 local levels
      const beforeImport = await pageB.evaluate(() => window.localArchiveBackend.getSummary());
      expect(beforeImport.archiveCount).toBe(887);
      expect(beforeImport.localCount).toBe(0);

      // Import the exported file through #local-archive-import-input
      await pageB.locator("#local-archive-import-input").setInputFiles(exportPath);
      await expect(pageB.locator("#local-archive-status")).toContainText("Imported: +1 level(s)");

      const afterImport = await pageB.evaluate(async () => {
        const matches = await window.OnlineBackend.getByName("PortBridge", 0);
        const imported = matches[0] ? await window.OnlineBackend.getById(matches[0].id) : null;
        const hist27 = await window.OnlineBackend.getById(27);
        const summary = await window.localArchiveBackend.getSummary();
        return { imported, hist27, summary };
      });
      expect(afterImport.summary.localCount).toBe(1);
      expect(afterImport.imported.level_name).toBe("PortBridge");
      expect(afterImport.imported.playcount).toBe(1);
      expect(afterImport.imported.ratingavg).toBe(5);
      expect(afterImport.hist27.playcount).toBe(80);
      expect(afterImport.hist27.local_playcount).toBe(1);
      expect(afterImport.hist27.ratingcount).toBe(21);

      // Re-importing the exact same backup must be idempotent (no duplicate level, no double-counted activity)
      await pageB.locator("#local-archive-import-input").setInputFiles(exportPath);
      await expect(pageB.locator("#local-archive-status")).toContainText("1 duplicate(s) skipped");
      await expect(pageB.locator("#local-archive-status")).toContainText("snapshot already applied");

      const afterReimport = await pageB.evaluate(async () => ({
        summary: await window.localArchiveBackend.getSummary(),
        hist27: await window.OnlineBackend.getById(27),
      }));
      expect(afterReimport.summary.localCount).toBe(1);
      expect(afterReimport.hist27.playcount).toBe(80);

      // Non-destructive conflict strategy: import colliding ID + colliding level_name with DIFFERENT XML
      const conflictPath = path.join(tmpDir, "conflict.json");
      fs.writeFileSync(
        conflictPath,
        JSON.stringify({
          format: "jump-goober-jump-local-archive",
          schemaVersion: 1,
          exportId: "exp-conflict-test",
          exportedAt: new Date().toISOString(),
          scope: "browser-local",
          localLevels: [
            {
              id: afterImport.imported.id, // collides with existing PortBridge
              level_name: "PortBridge", // collides with existing PortBridge
              creator_name: "OtherUser",
              date_created: "2026-12-30 12:00:00",
              xml:
                '<level name="PortBridge" bg="3">' +
                '<wall x="150" y="340" width="200" height="30"></wall>' +
                '<goal x="230" y="150" width="50" height="50"></goal>' +
                "</level>",
            },
          ],
          activity: {
            [String(afterImport.imported.id)]: { plays: 2, ratingSum: 8, ratingCount: 2 },
          },
        }),
        "utf8"
      );

      await pageB.locator("#local-archive-import-input").setInputFiles(conflictPath);
      await expect(pageB.locator("#local-archive-status")).toContainText("1 renamed");

      const afterConflict = await pageB.evaluate(async () => {
        const matches = await window.OnlineBackend.getByName("PortBridge", 0);
        const orig = matches.find((m) => m.level_name === "PortBridge");
        const renamed = matches.find((m) => m.level_name !== "PortBridge");
        return {
          count: matches.length,
          orig: orig ? await window.OnlineBackend.getById(orig.id) : null,
          renamed: renamed ? await window.OnlineBackend.getById(renamed.id) : null,
        };
      });
      expect(afterConflict.count).toBe(2);
      expect(afterConflict.orig.creator_name).toBe("Mover"); // Original preserved intact!
      expect(afterConflict.orig.playcount).toBe(1);
      expect(afterConflict.renamed.creator_name).toBe("OtherUser");
      expect(afterConflict.renamed.id).not.toBe(afterConflict.orig.id);
      expect(afterConflict.renamed.playcount).toBe(2);
      expect(afterConflict.renamed.ratingavg).toBe(4);

      // Malformed import file must fail cleanly and preserve existing browser data untouched
      const badPath = path.join(tmpDir, "malformed.json");
      fs.writeFileSync(
        badPath,
        JSON.stringify({
          format: "jump-goober-jump-local-archive",
          schemaVersion: 1,
          localLevels: [
            {
              id: 2000,
              level_name: "BadXmlLevel",
              creator_name: "Hacker",
              date_created: "2026-12-30 12:00:00",
              xml: "<level><script>alert(1)</script></level>",
            },
          ],
          activity: {},
        }),
        "utf8"
      );

      const snapshotBeforeBad = await pageB.evaluate(() =>
        localStorage.getItem("jgj-local-community-v1")
      );
      await pageB.locator("#local-archive-import-input").setInputFiles(badPath);
      await expect(pageB.locator("#local-archive-status")).toContainText("Import failed");
      await expect(pageB.locator("#local-archive-status")).toContainText("Existing data preserved");

      const snapshotAfterBad = await pageB.evaluate(() =>
        localStorage.getItem("jgj-local-community-v1")
      );
      expect(snapshotAfterBad).toBe(snapshotBeforeBad);

      // Corrupt localStorage JSON recovers gracefully without crashing
      await pageB.evaluate(() => {
        localStorage.setItem("jgj-local-community-v1", "{corrupt-json!!!");
        window.localArchiveBackend.reloadLocalState();
      });
      const recoveredCount = await pageB.evaluate(() => window.OnlineBackend.getNumLevels());
      expect(recoveredCount).toBe(887);

      // Campaign World 1-1 remains playable in default 2D mode
      await pageB.evaluate(async () => {
        const { MODES } = await import("/src/Constants.js");
        const main = window.jumpDieCreateMain;
        const w1 = main.menuStart(MODES.WORLD1);
        w1.playGame();
      });
      await expect
        .poll(() =>
          pageB.evaluate(() => {
            const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
            return Boolean(gs && gs.scene.isActive() && gs.gameEngine && !gs.gameEngine.cleared);
          })
        )
        .toBe(true);

      const campaignOk = await pageB.evaluate(() => {
        const gs = window.jumpGooberJumpGame.scene.getScene("GameScene");
        return {
          mode: window.renderModeManager.getMode(),
          walls: gs.gameEngine.walls.length,
        };
      });
      expect(campaignOk.mode).toBe("2d");
      expect(campaignOk.walls).toBeGreaterThan(0);

      await ctxB.close();
      expect(extB).toEqual([]);
      expect(errB).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
