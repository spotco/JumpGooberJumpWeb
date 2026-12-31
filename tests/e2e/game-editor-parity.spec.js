const { test, expect } = require("@playwright/test");

// Repro & regression suite for LevelEditor parity with currentfunction/LevelEditor.as.

async function bootToMenu(page) {
  await page.goto("/");
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const game = window.jumpGooberJumpGame;
          const menu = game && game.scene.getScene("MenuScene");
          return Boolean(game && menu && menu.scene.isActive());
        }),
      { timeout: 120000, message: "MenuScene active" }
    )
    .toBe(true);
}

async function openEditor(page) {
  await bootToMenu(page);
  await page.evaluate(async () => {
    const { MODES } = await import("/src/Constants.js");
    const main = window.jumpDieCreateMain;
    main.menuStart(MODES.LEVELEDITOR);
    window.__editor = main.curfunction;
  });
  await waitFrame(page);
}

async function waitFrame(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
}

async function gameToClient(page, gx, gy) {
  return page.evaluate(
    ({ x, y }) => {
      const game = window.jumpGooberJumpGame;
      const rect = game.canvas.getBoundingClientRect();
      return {
        x: rect.left + (x / game.scale.width) * rect.width,
        y: rect.top + (y / game.scale.height) * rect.height,
      };
    },
    { x: gx, y: gy }
  );
}

test.describe("LevelEditor parity repro & regression suite", () => {
  test("Bug 1a: TEXT tool opens TextWindow cleanly, stays interactive, places Textdisplay at (cboxx, cboxy), and destroys DOM input + resize listener", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await openEditor(page);

    // Track resize listeners added/removed during TextWindow lifecycle.
    await page.evaluate(async () => {
      const { default: LevelEditor } = await import(
        "/src/currentfunction/LevelEditor.js"
      );
      window.__resizeAdds = 0;
      window.__resizeRemoves = 0;
      const origAdd = window.addEventListener.bind(window);
      const origRem = window.removeEventListener.bind(window);
      window.__origAdd = origAdd;
      window.__origRem = origRem;
      window.addEventListener = function (type, listener, opts) {
        if (type === "resize") window.__resizeAdds += 1;
        return origAdd(type, listener, opts);
      };
      window.removeEventListener = function (type, listener, opts) {
        if (type === "resize") window.__resizeRemoves += 1;
        return origRem(type, listener, opts);
      };
      window.__editor.setType(LevelEditor.TEXT);
    });

    // Click & slightly drag on canvas (120, 180) -> (145, 220) to verify
    // placement uses (cboxx, cboxy) = (120, 180) per LevelEditor.as:253.
    const pDown = await gameToClient(page, 120, 180);
    const pUp = await gameToClient(page, 145, 220);
    await page.mouse.move(pDown.x, pDown.y);
    await page.mouse.down();
    await page.mouse.move(pUp.x, pUp.y);
    await page.mouse.up();
    await waitFrame(page);

    expect(errors).toEqual([]);

    const openState = await page.evaluate(() => {
      const inputs = document.querySelectorAll('input[type="text"]');
      const editor = window.__editor;
      const win = editor.textWindow;
      const okBounds =
        win && win.ok && win.ok.list && win.ok.list[0]
          ? {
              x: win.ok.x,
              y: win.ok.y,
              w: win.ok.list[0].width,
              h: win.ok.list[0].height,
            }
          : null;
      // Check that TextWindow sits above toolbar (or toolbar is not on top of it).
      const winDepth =
        win && win.container && win.container.parentContainer
          ? win.container.parentContainer.depth
          : win && win.container
            ? win.container.depth
            : -1;
      const toolbarDepth = editor.menubutton ? editor.menubutton.depth : -1;
      return {
        inputCount: inputs.length,
        hasWin: Boolean(win),
        okBounds,
        winDepth,
        toolbarDepth,
      };
    });

    expect(openState.inputCount).toBe(1);
    expect(openState.hasWin).toBe(true);
    expect(openState.okBounds).not.toBeNull();
    expect(openState.winDepth).toBeGreaterThan(openState.toolbarDepth);

    // Type text containing '&' and click OK.
    await page.locator('input[type="text"]').fill("Goober & Co");
    const okPt = await gameToClient(
      page,
      openState.okBounds.x + openState.okBounds.w * 0.5,
      openState.okBounds.y + openState.okBounds.h * 0.5
    );
    await page.mouse.click(okPt.x, okPt.y);
    await waitFrame(page);

    const afterOk = await page.evaluate(() => {
      window.addEventListener = window.__origAdd;
      window.removeEventListener = window.__origRem;
      const editor = window.__editor;
      const td = editor.rectList[0];
      return {
        inputCount: document.querySelectorAll('input[type="text"]').length,
        resizeAdds: window.__resizeAdds,
        resizeRemoves: window.__resizeRemoves,
        rectCount: editor.rectList.length,
        cboxx: editor.cboxx,
        cboxy: editor.cboxy,
        tdX: td ? td.x : null,
        tdY: td ? td.y : null,
        tdText: td ? td.internaltext() : null,
        xml: editor.xmllist[0] || "",
      };
    });

    expect(errors).toEqual([]);
    expect(afterOk.inputCount).toBe(0);
    expect(afterOk.resizeAdds).toBeGreaterThan(0);
    expect(afterOk.resizeRemoves).toBe(afterOk.resizeAdds);
    expect(afterOk.rectCount).toBe(1);
    expect(afterOk.tdX).toBe(afterOk.cboxx);
    expect(afterOk.tdY).toBe(afterOk.cboxy);
    expect(Math.abs(afterOk.tdX - 120)).toBeLessThan(2);
    expect(Math.abs(afterOk.tdY - 180)).toBeLessThan(2);
    expect(afterOk.tdText).toBe("Goober & Co");
    expect(afterOk.xml).toContain("Goober &amp; Co");
  });

  test("Bug 1b: destroy() opens ConfirmationWindow cleanly, handles No -> remake, Yes -> MenuScene, and bypasses when suppressMenuRecreate is true", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await openEditor(page);

    // Place one wall so we can verify work survives No.
    await page.evaluate(async () => {
      const { default: LevelEditor } = await import(
        "/src/currentfunction/LevelEditor.js"
      );
      const ed = window.__editor;
      ed.cboxx = 100;
      ed.cboxy = 200;
      ed.ststo = 200;
      ed.currenttype = LevelEditor.WALL;
      ed.createAtPointer(180, 260);
    });

    // Click Menu button -> opens ConfirmationWindow.
    await page.evaluate(() => window.__editor.destroy());
    await waitFrame(page);
    expect(errors).toEqual([]);

    const cwInfo = await page.evaluate(() => {
      const win = window.__editor.confirmWindow;
      if (!win || !win.yes || !win.no) return null;
      const yImg = win.yes.list[0];
      const nImg = win.no.list[0];
      return {
        yes: { x: win.yes.x, y: win.yes.y, w: yImg.width, h: yImg.height },
        no: { x: win.no.x, y: win.no.y, w: nImg.width, h: nImg.height },
      };
    });
    expect(cwInfo).not.toBeNull();

    // Clicking canvas while confirmation is open must NOT place another block.
    const canvasPt = await gameToClient(page, 250, 120);
    await page.mouse.move(canvasPt.x, canvasPt.y);
    await page.mouse.down();
    await page.mouse.move(canvasPt.x + 40, canvasPt.y + 40);
    await page.mouse.up();
    expect(await page.evaluate(() => window.__editor.rectList.length)).toBe(1);

    // Click No -> destroys confirmation window & calls remake().
    const noPt = await gameToClient(
      page,
      cwInfo.no.x + cwInfo.no.w * 0.5,
      cwInfo.no.y + cwInfo.no.h * 0.5
    );
    await page.mouse.click(noPt.x, noPt.y);
    await waitFrame(page);

    const afterNo = await page.evaluate(() => {
      const ed = window.__editor;
      return {
        confirmWindowNull: ed.confirmWindow === null,
        rectCount: ed.rectList.length,
        toolbarVisible: Boolean(ed.selectorbutton && ed.selectorbutton.visible),
      };
    });
    expect(afterNo.confirmWindowNull).toBe(true);
    expect(afterNo.rectCount).toBe(1);
    expect(afterNo.toolbarVisible).toBe(true);

    // Open ConfirmationWindow again and click Yes -> returns cleanly to JumpDieCreateMenu.
    await page.evaluate(() => window.__editor.destroy());
    await waitFrame(page);
    const yesPt = await gameToClient(
      page,
      cwInfo.yes.x + cwInfo.yes.w * 0.5,
      cwInfo.yes.y + cwInfo.yes.h * 0.5
    );
    await page.mouse.click(yesPt.x, yesPt.y);
    await waitFrame(page);

    const afterYes = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      return {
        isMenu: Boolean(main.curfunction && main.curfunction.menubuttonwrapper),
        editorObjectsCleared: window.__editor.objects.length === 0,
      };
    });
    expect(afterYes.isMenu).toBe(true);
    expect(afterYes.editorObjectsCleared).toBe(true);

    // Re-open editor and verify external main.showMenu() (suppressMenuRecreate = true)
    // cleans up immediately without opening a ConfirmationWindow.
    await page.evaluate(async () => {
      const { MODES } = await import("/src/Constants.js");
      const main = window.jumpDieCreateMain;
      main.menuStart(MODES.LEVELEDITOR);
      window.__editor2 = main.curfunction;
      main.showMenu();
    });
    await waitFrame(page);

    const afterSuppress = await page.evaluate(() => {
      const main = window.jumpDieCreateMain;
      return {
        isMenu: Boolean(main.curfunction && main.curfunction.menubuttonwrapper),
        confirmOpened: Boolean(window.__editor2.confirmWindow),
        editorObjectsCleared: window.__editor2.objects.length === 0,
      };
    });
    expect(afterSuppress.isMenu).toBe(true);
    expect(afterSuppress.confirmOpened).toBe(false);
    expect(afterSuppress.editorObjectsCleared).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Bug 2: SubmitMenu is tracked and completely destroyed on No, Back (with DOM inputs), and Upload Complete", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await openEditor(page);

    // Trigger nextLevel(true) -> SubmitMenu created and tracked.
    const submit1 = await page.evaluate(() => {
      const ed = window.__editor;
      ed.clearEditorDisplay();
      ed.starttime = Date.now() - 6000;
      ed.nextLevel(true);
      return {
        tracked: Boolean(ed.submitMenu),
        hasContainer: Boolean(ed.submitMenu && ed.submitMenu.container),
      };
    });
    expect(submit1.tracked).toBe(true);
    expect(submit1.hasContainer).toBe(true);

    // Advance SubmitMenu to info entry (adds 2 DOM <input> elements), then click Back (clear + remake).
    const afterBack = await page.evaluate(() => {
      const ed = window.__editor;
      const sm = ed.submitMenu;
      const smContainer = sm.container;
      sm.cleardisplayarea();
      sm.makeinfoentry();
      const inputsBefore = document.querySelectorAll('input[type="text"]').length;
      // Simulate Back button callback: clear() + remake()
      ed.clear();
      ed.remake();
      return {
        inputsBefore,
        inputsAfter: document.querySelectorAll('input[type="text"]').length,
        submitMenuCleared: ed.submitMenu === null,
        containerDestroyed: !smContainer.scene,
        editorVisible: Boolean(ed.canvasbg && ed.canvasbg.visible && ed.selectorbutton),
      };
    });
    expect(afterBack.inputsBefore).toBe(2);
    expect(afterBack.inputsAfter).toBe(0);
    expect(afterBack.submitMenuCleared).toBe(true);
    expect(afterBack.containerDestroyed).toBe(true);
    expect(afterBack.editorVisible).toBe(true);

    // Trigger nextLevel(true) again -> simulate Upload Complete OK (clear + new Menu).
    const afterUpload = await page.evaluate(() => {
      const ed = window.__editor;
      ed.clearEditorDisplay();
      ed.starttime = Date.now() - 6000;
      ed.nextLevel(true);
      const sm = ed.submitMenu;
      const smContainer = sm.container;
      sm.uploadcomplete("Upload complete!");
      ed.clear();
      return {
        submitMenuCleared: ed.submitMenu === null,
        containerDestroyed: !smContainer.scene,
        editorHidden: Boolean(ed.canvasbg && !ed.canvasbg.visible),
      };
    });
    expect(afterUpload.submitMenuCleared).toBe(true);
    expect(afterUpload.containerDestroyed).toBe(true);
    expect(afterUpload.editorHidden).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Bug 3: bottombar uses top-left (0, 500), all 7 toolbar buttons use top-left AS3 coords, and BG popup attaches to helpbutton at global x=48", async ({
    page,
  }) => {
    await openEditor(page);

    const layout = await page.evaluate(() => {
      const ed = window.__editor;
      const bb = ed.bottombar.getBounds();
      const selBg = ed.selectorbutton.list[0];
      const selIcon = ed.selectorbutton.list[1];
      const selBgBounds = selBg.getBounds();
      const selIconBounds = selIcon.getBounds();
      const infoBounds = ed.infobutton.list[0].getBounds();
      const helpBounds = ed.helpbutton.list[0].getBounds();
      const bgBounds = ed.bgbutton.list[0].getBounds();
      const undoBounds = ed.undobutton.getBounds();
      const playBounds = ed.playbutton.getBounds();
      const menuBounds = ed.menubutton.getBounds();
      return {
        bb: { x: bb.x, y: bb.y, w: bb.width, h: bb.height },
        selBg: { x: selBgBounds.x, y: selBgBounds.y, w: selBgBounds.width, h: selBgBounds.height },
        selIcon: { x: selIconBounds.x, y: selIconBounds.y, w: selIconBounds.width, h: selIconBounds.height },
        info: { x: infoBounds.x, y: infoBounds.y },
        help: { x: helpBounds.x, y: helpBounds.y },
        bg: { x: bgBounds.x, y: bgBounds.y, w: bgBounds.width, h: bgBounds.height },
        undo: { x: undoBounds.x, y: undoBounds.y },
        play: { x: playBounds.x, y: playBounds.y },
        menu: { x: menuBounds.x, y: menuBounds.y, right: menuBounds.right },
      };
    });

    // bottombar spans (0, 500) -> 500x40 (must NOT bleed above y=500).
    expect(layout.bb.x).toBe(0);
    expect(layout.bb.y).toBe(500);
    expect(layout.bb.w).toBe(500);
    expect(layout.bb.h).toBe(40);

    // Selector button starts at x=0, y=502 (not clipped off left edge).
    expect(layout.selBg.x).toBe(0);
    expect(layout.selBg.y).toBe(502);
    // selicon sits cleanly inside selbg at (16, 506).
    expect(layout.selIcon.x).toBe(16);
    expect(layout.selIcon.y).toBe(506);
    expect(layout.selIcon.x + layout.selIcon.w).toBeLessThanOrEqual(
      layout.selBg.x + layout.selBg.w
    );
    expect(layout.selIcon.y + layout.selIcon.h).toBeLessThanOrEqual(
      layout.selBg.y + layout.selBg.h
    );

    // Exact AS3 button coordinates (top-left origin at y=502).
    expect(layout.info).toEqual({ x: 48, y: 502 });
    expect(layout.help).toEqual({ x: 96, y: 502 });
    expect(layout.bg.x).toBe(144);
    expect(layout.bg.y).toBe(502);
    expect(layout.undo).toEqual({ x: 362, y: 502 });
    expect(layout.play).toEqual({ x: 410, y: 502 });
    expect(layout.menu.x).toBe(458);
    expect(layout.menu.y).toBe(502);
    expect(layout.menu.right).toBe(500);

    // Click bgbutton (in the right half of its 42x22 top-left box) and verify
    // 'bg' popup attaches to helpbutton (global x = 96 + (-48) = 48).
    const bgClick = await gameToClient(
      page,
      layout.bg.x + layout.bg.w * 0.75,
      layout.bg.y + layout.bg.h * 0.5
    );
    await page.mouse.click(bgClick.x, bgClick.y);
    await waitFrame(page);

    const bgPopup = await page.evaluate(() => {
      const ed = window.__editor;
      const helpHasPopup = ed.helpbutton.list.length > 1;
      const bgHasPopup = ed.bgbutton.list.length > 1;
      const popup = helpHasPopup ? ed.helpbutton.list[1] : null;
      const bounds = popup ? popup.getBounds() : null;
      return {
        helpHasPopup,
        bgHasPopup,
        globalX: bounds ? bounds.x : null,
      };
    });

    expect(bgPopup.helpHasPopup).toBe(true);
    expect(bgPopup.bgHasPopup).toBe(false);
    expect(bgPopup.globalX).toBe(48);
  });

  test("Bug 4: Vertical scroll updates gridlayer.y += n so grid lines & px labels stay on screen", async ({
    page,
  }) => {
    await openEditor(page);

    const afterScroll = await page.evaluate(() => {
      const ed = window.__editor;
      // Scroll upward by 600px (beyond the 520px viewport height).
      for (let i = 0; i < 24; i += 1) {
        ed.levelEditorScroll(25);
      }
      const labels = ed.gridlayer.list.filter((c) => c.type === "Text");
      const visibleLabels = labels.filter((lbl) => {
        const wy = lbl.y + ed.gridlayer.y;
        return wy >= -10 && wy <= 520;
      });
      // Also check gridlines actually emits stroke commands (Phaser Graphics commandBuffer).
      const hasStroke =
        ed.gridlines &&
        Array.isArray(ed.gridlines.commandBuffer) &&
        ed.gridlines.commandBuffer.length > 0;
      return {
        currenty: ed.currenty,
        gridlayerY: ed.gridlayer.y,
        totalLabels: labels.length,
        visibleLabelsCount: visibleLabels.length,
        sampleLabelTexts: visibleLabels.map((l) => l.text),
        hasStroke,
      };
    });

    expect(afterScroll.currenty).toBe(-600);
    expect(afterScroll.gridlayerY).toBe(600);
    expect(afterScroll.visibleLabelsCount).toBeGreaterThanOrEqual(8);
    expect(afterScroll.hasStroke).toBe(true);
  });

  test("Bug 5: Move & Delete work on Textdisplay, LASERCW/LASERCCW, CloudBoss, centered point blocks, FlowerBoss, and ROCKETBOSS XML", async ({
    page,
  }) => {
    await openEditor(page);

    const res = await page.evaluate(async () => {
      const { default: LevelEditor } = await import(
        "/src/currentfunction/LevelEditor.js"
      );
      const { default: Textdisplay } = await import("/src/blocks/Textdisplay.js");
      const ed = window.__editor;

      // 1) ROCKETBOSS (BossActivate) serializes hp="6" explode="no".
      ed.setType(LevelEditor.ROCKETBOSS);
      ed.cboxx = 50;
      ed.cboxy = 100;
      ed.ststo = 100;
      ed.createAtPointer(120, 160);
      const rocketBossXml = ed.xmllist[ed.xmllist.length - 1];

      // 2) LASERCW & LASERCCW set distinct angles (-90 vs 90) and preserve dir on Move.
      ed.setType(LevelEditor.LASERCW);
      ed.cboxx = 200;
      ed.cboxy = 150;
      ed.ststo = 150;
      ed.createAtPointer(200, 150);
      const cwLaser = ed.rectList[ed.rectList.length - 1];
      const cwAngle = cwLaser.launcherContainer.angle;

      ed.setType(LevelEditor.LASERCCW);
      ed.cboxx = 320;
      ed.cboxy = 150;
      ed.ststo = 150;
      ed.createAtPointer(320, 150);
      const ccwLaser = ed.rectList[ed.rectList.length - 1];
      const ccwAngle = ccwLaser.launcherContainer.angle;

      // Click top-left quadrant of centered CCW laser (320 - 25, 150 - 20) to move it!
      ed.setType(LevelEditor.MOVE);
      const hitCcwTopLeft = ed.getTopMouseOverBlock(320 - 25, 150 - 20);
      ed.draggingBlock = hitCcwTopLeft;
      ed.createAtPointer(340 - 25, 170 - 20);
      const ccwMovedXml = ed.xmllist[ed.rectList.indexOf(ccwLaser)];

      // 3) Textdisplay move preserves internaltext() and XML-escapes special chars.
      const td = new Textdisplay(ed.scene, ed.blocklayer, 50, 300, 'A & B "hi" <x>');
      ed.addBlock(td, '<textfield x="50" y="300" text="A &amp; B &quot;hi&quot; &lt;x&gt;"></textfield>');
      ed.setType(LevelEditor.MOVE);
      ed.draggingBlock = ed.getTopMouseOverBlock(80, 320);
      ed.createAtPointer(100, 340);
      const tdMovedXml = ed.xmllist[ed.rectList.indexOf(td)];

      // 4) CloudBoss: backgroundvisible === false, hit-testable & deletable on visible cloud!
      ed.setType(LevelEditor.CLOUDBOSS);
      ed.cboxx = 60;
      ed.cboxy = 40;
      ed.ststo = 40;
      ed.createAtPointer(60, 40);
      const cb = ed.rectList[ed.rectList.length - 1];
      const cloudBgVisible =
        (cb.backgroundcontainer && cb.backgroundcontainer.visible) ||
        (cb.backgroundfill && cb.backgroundfill.visible);
      ed.setType(LevelEditor.MOVE);
      const hitCloud = ed.getTopMouseOverBlock(80, 50);
      ed.setType(LevelEditor.DELETE);
      ed.createAtPointer(80, 50);
      const cloudDeleted = !ed.rectList.includes(cb);

      // 5) Centered point blocks (BoostFruit, TrackBlade, RocketLauncher) hit-test top-left quadrant & delete!
      ed.setType(LevelEditor.BOOSTFRUIT);
      ed.cboxx = 400;
      ed.cboxy = 260;
      ed.ststo = 260;
      ed.createAtPointer(400, 260);
      const bf = ed.rectList[ed.rectList.length - 1];
      const hitFruitTopLeft = ed.getTopMouseOverBlock(400 - 8, 260 - 10) === bf;
      ed.setType(LevelEditor.DELETE);
      ed.createAtPointer(400 - 8, 260 - 10);
      const fruitDeleted = !ed.rectList.includes(bf);

      ed.setType(LevelEditor.TRACKBLADE);
      ed.cboxx = 400;
      ed.cboxy = 330;
      ed.ststo = 330;
      ed.createAtPointer(400, 330);
      const tb = ed.rectList[ed.rectList.length - 1];
      const hitBladeTopLeft = ed.getTopMouseOverBlock(400 - 18, 330 - 18) === tb;
      ed.setType(LevelEditor.DELETE);
      ed.createAtPointer(400 - 18, 330 - 18);
      const bladeDeleted = !ed.rectList.includes(tb);

      ed.setType(LevelEditor.ROCKETLAUNCHER);
      ed.cboxx = 400;
      ed.cboxy = 400;
      ed.ststo = 400;
      ed.createAtPointer(400, 400);
      const rl = ed.rectList[ed.rectList.length - 1];
      const hitLauncherTopLeft = ed.getTopMouseOverBlock(400 - 25, 400 - 25) === rl;
      ed.setType(LevelEditor.DELETE);
      ed.createAtPointer(400 - 25, 400 - 25);
      const launcherDeleted = !ed.rectList.includes(rl);

      // 6) FlowerBoss: hit-testable on head/stem above body AND deletable.
      ed.setType(LevelEditor.FLOWERBOSS);
      ed.cboxx = 250;
      ed.cboxy = 380;
      ed.ststo = 380;
      ed.createAtPointer(250, 380);
      const fb = ed.rectList[ed.rectList.length - 1];
      const hitFlowerHead = ed.getTopMouseOverBlock(253, 380 - 48) === fb;
      ed.setType(LevelEditor.DELETE);
      ed.createAtPointer(253, 380 - 48);
      const flowerDeleted = !ed.rectList.includes(fb);

      return {
        rocketBossXml,
        cwAngle,
        ccwAngle,
        hitCcwTopLeft: hitCcwTopLeft === ccwLaser,
        ccwMovedXml,
        tdMovedXml,
        cloudBgVisible,
        hitCloud: hitCloud === cb,
        cloudDeleted,
        hitFruitTopLeft,
        fruitDeleted,
        hitBladeTopLeft,
        bladeDeleted,
        hitLauncherTopLeft,
        launcherDeleted,
        hitFlowerHead,
        flowerDeleted,
      };
    });

    expect(res.rocketBossXml).toContain('hp="6"');
    expect(res.rocketBossXml).toContain('explode="no"');
    expect(res.cwAngle).toBe(-90);
    expect(res.ccwAngle).toBe(90);
    expect(res.hitCcwTopLeft).toBe(true);
    expect(res.ccwMovedXml).toContain('dir="-3"');
    expect(res.tdMovedXml).toContain('text="A &amp; B &quot;hi&quot; &lt;x&gt;"');
    expect(res.cloudBgVisible).toBe(false);
    expect(res.hitCloud).toBe(true);
    expect(res.cloudDeleted).toBe(true);
    expect(res.hitFruitTopLeft).toBe(true);
    expect(res.fruitDeleted).toBe(true);
    expect(res.hitBladeTopLeft).toBe(true);
    expect(res.bladeDeleted).toBe(true);
    expect(res.hitLauncherTopLeft).toBe(true);
    expect(res.launcherDeleted).toBe(true);
    expect(res.hitFlowerHead).toBe(true);
    expect(res.flowerDeleted).toBe(true);
  });

  test("Bug 6: Playtest ONLINE music continuity, moveplacesign, key dismisses popup, XML error fallback, playerspawn depth, RenderModeManager restore, Menu vs Back, solid ghost preview", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await openEditor(page);

    const staticChecks = await page.evaluate(async () => {
      const { default: LevelEditor } = await import(
        "/src/currentfunction/LevelEditor.js"
      );
      const { default: ButtonMessage } = await import(
        "/src/misc/ButtonMessage.js"
      );
      const ed = window.__editor;

      // 1) moveplacesign at (400, 0) top-left origin.
      const sign = ed.moveplaceindicator;
      const signBounds = sign ? sign.getBounds() : null;

      // 2) playerspawn depth > blocklayer depth.
      const spawnAboveBlocks = ed.playerspawn.depth > ed.blocklayer.depth;

      // 3) Ghost preview uses solid translucent fill (fillRect / fillStyle, not stroke-only).
      ed.setType(LevelEditor.WALL);
      ed.cboxx = 100;
      ed.cboxy = 100;
      ed.drawPreview(180, 160);
      // Phaser Graphics Command IDs: FILL_RECT=3, FILL_STYLE=7.
      const previewCmds = [...(ed.previewgfx.commandBuffer || [])];
      const hasFillCmd = previewCmds.includes(7) && previewCmds.includes(3);
      ed.previewgfx.clear();

      // 4) onKeyPress dismisses open ButtonMessage popups.
      ed.clearButtonMessage();
      const bm = new ButtonMessage(ed.scene, "info", ed);
      ed.infobutton.add(bm.container);
      const popupOpenBeforeKey = ed.infobutton.list.length > 1;
      ed.onKeyPress({ code: "ArrowUp" });
      const popupOpenAfterKey = ed.infobutton.list.length > 1;

      return {
        hasSign: Boolean(sign),
        signX: signBounds ? signBounds.x : null,
        signY: signBounds ? signBounds.y : null,
        spawnAboveBlocks,
        hasFillCmd,
        popupOpenBeforeKey,
        popupOpenAfterKey,
      };
    });

    expect(staticChecks.hasSign).toBe(true);
    expect(staticChecks.signX).toBe(400);
    expect(staticChecks.signY).toBe(0);
    expect(staticChecks.spawnAboveBlocks).toBe(true);
    expect(staticChecks.hasFillCmd).toBe(true);
    expect(staticChecks.popupOpenBeforeKey).toBe(true);
    expect(staticChecks.popupOpenAfterKey).toBe(false);

    // 5) Playtest ONLINE music + continuous music on death/reload + RenderModeManager restore + Back vs Menu!
    const playtestChecks = await page.evaluate(async () => {
      const { MUSIC } = await import("/src/Constants.js");
      const { default: RenderModeManager } = await import(
        "/src/RenderModeManager.js"
      );
      const main = window.jumpDieCreateMain;
      const ed = window.__editor;

      // Enable 3D render preference so GameEngine switches scene mode to 3D.
      RenderModeManager.setMode("3d", { persist: false });

      const playCalls = [];
      const origPlay = main.playSpecific.bind(main);
      main.playSpecific = function (id, repeat) {
        playCalls.push(id);
        return origPlay(id, repeat);
      };

      // Start playtest.
      ed.startLevel();
      const playCallsAfterStart = [...playCalls];
      const sceneModeInGame = document.body.dataset.jgjActiveScene;

      // Simulate death -> GameEngine.reload() -> LevelEditor.startLevel().
      ed.currentgame.reload();
      const playCallsAfterDeath = [...playCalls];

      // Click Back (handleSkipButton) -> returns to editor (remake) & restores MenuScene mode.
      ed.currentgame.handleSkipButton();
      const afterBackInGame = ed.ingame;
      const sceneModeAfterBack = document.body.dataset.jgjActiveScene;
      const renderSceneModeAfterBack = document.body.dataset.jgjRenderSceneMode;
      const playCallsAfterBack = [...playCalls];

      // Start playtest again and click Menu (handleMenuButton) -> opens ConfirmationWindow!
      ed.startLevel();
      ed.currentgame.handleMenuButton();
      const menuOpenedConfirm = Boolean(ed.confirmWindow);
      if (ed.confirmWindow) {
        ed.confirmWindow.destroy();
        ed.confirmWindow = null;
        ed.remake();
      }

      // 6) Malformed XML in xmllist -> startLevel catches error and falls back to remake() cleanly.
      ed.xmllist.push("<broken xml");
      ed.startLevel();
      const afterBadXml = {
        ingame: ed.ingame,
        currentgameNull: ed.currentgame === null,
        editorVisible: Boolean(ed.canvasbg && ed.canvasbg.visible && ed.selectorbutton),
      };
      ed.xmllist.pop();

      main.playSpecific = origPlay;
      RenderModeManager.setMode("2d", { persist: false });

      return {
        ONLINE: MUSIC.ONLINE,
        LEVELEDITOR_MUSIC: MUSIC.LEVELEDITOR_MUSIC,
        playCallsAfterStart,
        playCallsAfterDeath,
        playCallsAfterBack,
        sceneModeInGame,
        afterBackInGame,
        sceneModeAfterBack,
        renderSceneModeAfterBack,
        menuOpenedConfirm,
        afterBadXml,
      };
    });

    expect(playtestChecks.playCallsAfterStart).toEqual([playtestChecks.ONLINE]);
    // Death/reload must NOT restart music!
    expect(playtestChecks.playCallsAfterDeath).toEqual([playtestChecks.ONLINE]);
    expect(playtestChecks.sceneModeInGame).toBe("GameScene");
    expect(playtestChecks.afterBackInGame).toBe(false);
    expect(playtestChecks.sceneModeAfterBack).toBe("MenuScene");
    expect(playtestChecks.renderSceneModeAfterBack).toBe("2d");
    expect(playtestChecks.playCallsAfterBack).toEqual([
      playtestChecks.ONLINE,
      playtestChecks.LEVELEDITOR_MUSIC,
    ]);
    expect(playtestChecks.menuOpenedConfirm).toBe(true);
    expect(playtestChecks.afterBadXml).toEqual({
      ingame: false,
      currentgameNull: true,
      editorVisible: true,
    });
    expect(errors).toEqual([]);
  });

  test("Bug 7: Live QA fixes — rapid scroll precision, popup click-outside dismiss, Enter submit, commit-display bounds & browse row title", async ({
    page,
  }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.setViewportSize({ width: 1280, height: 800 });
    await openEditor(page);

    // 1. Rapid back-to-back scroll keys must NOT replay Phaser queue events or overscroll.
    await page.keyboard.press("PageUp");
    await page.keyboard.press("PageUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    const yAfterUp = await page.evaluate(() => window.__editor.currenty);
    expect(yAfterUp).toBe(-60);

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    const yAfterDown = await page.evaluate(() => window.__editor.currenty);
    expect(yAfterDown).toBe(0);

    // 2. #commit-display must stay strictly inside the left letterbox and never overlap the game canvas.
    const commitOverlap = await page.evaluate(() => {
      const commit = document.getElementById("commit-display");
      const canvas = document.querySelector("#game-container canvas");
      if (!commit || !canvas) return null;
      const cr = commit.getBoundingClientRect();
      const gr = canvas.getBoundingClientRect();
      return { commitRight: cr.right, canvasLeft: gr.left };
    });
    expect(commitOverlap).not.toBeNull();
    expect(commitOverlap.commitRight).toBeLessThanOrEqual(commitOverlap.canvasLeft + 1);

    // 3. Clicking empty canvas while BG popup is open dismisses popup without invoking active TEXT tool.
    await page.evaluate(async () => {
      const { default: LevelEditor } = await import("/src/currentfunction/LevelEditor.js");
      window.__editor.currenttype = LevelEditor.TEXT;
    });
    const bgBtnPt = await gameToClient(page, 160, 510);
    await page.mouse.click(bgBtnPt.x, bgBtnPt.y);
    expect(await page.evaluate(() => window.__editor.hasOpenButtonMessage())).toBe(true);

    const emptyCanvasPt = await gameToClient(page, 350, 200);
    await page.mouse.click(emptyCanvasPt.x, emptyCanvasPt.y);
    const afterOutsideDismiss = await page.evaluate(() => ({
      popupOpen: window.__editor.hasOpenButtonMessage(),
      textWindowOpen: Boolean(window.__editor.textWindow),
      rectCount: window.__editor.rectList.length,
    }));
    expect(afterOutsideDismiss).toEqual({
      popupOpen: false,
      textWindowOpen: false,
      rectCount: 0,
    });

    // 4. TextWindow submits on Enter key cleanly without leaking DOM <input>.
    await page.mouse.click(emptyCanvasPt.x, emptyCanvasPt.y);
    await expect(page.locator("input:not([type='file'])")).toHaveCount(1);
    await page.locator("input:not([type='file'])").first().fill("EnterSubmitOK");
    await page.keyboard.press("Enter");
    await expect(page.locator("input:not([type='file'])")).toHaveCount(0);
    const afterTextEnter = await page.evaluate(() => ({
      textWindowNull: window.__editor.textWindow === null,
      rectCount: window.__editor.rectList.length,
      textValue: window.__editor.rectList[0] && window.__editor.rectList[0].internaltext(),
    }));
    expect(afterTextEnter).toEqual({
      textWindowNull: true,
      rectCount: 1,
      textValue: "EnterSubmitOK",
    });

    // 5. SubmitMenu submits on Enter key cleanly.
    await page.evaluate(async () => {
      const { default: LevelEditor } = await import("/src/currentfunction/LevelEditor.js");
      const ed = window.__editor;
      ed.addBlock(
        ed.makeBoxBlock(LevelEditor.WALL, 180, 310, 140, 30),
        '<wall x="180" y="310" width="140" height="30"></wall>'
      );
      ed.addBlock(
        ed.makeBoxBlock(LevelEditor.GOAL, 220, 140, 60, 40),
        '<goal x="220" y="140" width="60" height="40"></goal>'
      );
      ed.clearEditorDisplay();
      ed.starttime = Date.now() - 6500;
      ed.nextLevel(true);
      ed.submitMenu.cleardisplayarea();
      ed.submitMenu.makeinfoentry();
    });
    const submitInputs = page.locator("input:not([type='file'])");
    await expect(submitInputs).toHaveCount(2);
    await submitInputs.nth(0).fill("ab"); // invalid short name triggers validation via Enter
    await submitInputs.nth(0).press("Enter");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const sm = window.__editor.submitMenu;
          return sm && sm.errordisplayarea ? sm.errordisplayarea.text : "";
        })
      )
      .toContain("Error with your level name");

    // 6. OnlineBrowseSelection title text sits inside top row border (y >= 0).
    const rowTitleY = await page.evaluate(async () => {
      const { default: OnlineBrowseSelection } = await import(
        "/src/misc/OnlineBrowseSelection.js"
      );
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const sel = new OnlineBrowseSelection(
        scene,
        null,
        0,
        0,
        {
          id: 27,
          level_name: "firsttestlevel",
          creator_name: "spotco",
          date_created: "2011-09-12",
          playcount: 79,
          ratingavg: 3.75,
        },
        false
      );
      const titleText = sel.container.list.find(
        (c) => c && c.type === "Text" && c.text === "firsttestlevel"
      );
      const y = titleText ? titleText.y : null;
      sel.destroy();
      return y;
    });
    expect(rowTitleY).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});
