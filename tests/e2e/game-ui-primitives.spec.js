const { test, expect } = require("@playwright/test");

// Repro & regression tests for UI primitives:
//   - BootScene UI asset preloads & font readiness
//   - Container top-left hit areas (TextWindow, ConfirmationWindow, ButtonMessage, OnlineBrowseSelection)
//   - ButtonMessage selector background scaling & canvas click-through prevention
//   - OnlineBrowseSelection interactivity & graphics clear
//   - Fireworks particle destruction (finish & destroy), 3D card-flip rotation, fill-before-stroke
//   - TextWindow DOM <input> resize tracking & listener cleanup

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

// Waits two animation frames so Phaser's InputPlugin flushes _pendingInsertion.
async function waitFrame(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
}

// Converts Phaser game coordinates (500x520) to viewport client coordinates.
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

test.describe("UI primitives repro & regression suite", () => {
  test("Bug 1: BootScene preloads all 8 UI assets and loads custom fonts before MenuScene", async ({
    page,
  }) => {
    await bootToMenu(page);

    const result = await page.evaluate(() => {
      const game = window.jumpGooberJumpGame;
      const keys = [
        "btn_yes",
        "btn_no",
        "btn_ok",
        "btn_next",
        "btn_prev",
        "starfill",
        "starempty",
        "moveplacesign",
      ];
      const missing = [];
      const sizes = {};
      for (const key of keys) {
        if (!game.textures.exists(key)) {
          missing.push(key);
        } else {
          const src = game.textures.get(key).getSourceImage();
          sizes[key] = { w: src ? src.width : 0, h: src ? src.height : 0 };
        }
      }
      const fontsLoaded = {
        bienvenu: document.fonts ? document.fonts.check("16px Bienvenu") : true,
        menu: document.fonts ? document.fonts.check("16px Menu") : true,
      };
      return { missing, sizes, fontsLoaded };
    });

    expect(result.missing).toEqual([]);
    for (const [key, dim] of Object.entries(result.sizes)) {
      expect(dim.w, `${key} width`).toBeGreaterThan(0);
      expect(dim.h, `${key} height`).toBeGreaterThan(0);
    }
    expect(result.fontsLoaded.bienvenu).toBe(true);
    expect(result.fontsLoaded.menu).toBe(true);
  });

  test("Bug 2a: TextWindow OK button uses top-left hit area (bottom-right hits, outside top-left misses)", async ({
    page,
  }) => {
    await bootToMenu(page);

    const info = await page.evaluate(async () => {
      const { default: TextWindow } = await import("/src/misc/TextWindow.js");
      const main = window.jumpDieCreateMain;
      if (main && main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
        main.curfunction = null;
      }
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      window.__twClicks = 0;
      const win = new TextWindow(scene, null, "Enter name:", null, () => {
        window.__twClicks += 1;
      });
      window.__tw = win;
      const img = win.ok.list[0];
      const w = img ? img.width : 0;
      const h = img ? img.height : 0;
      return { x: win.ok.x, y: win.ok.y, w, h, hasInput: Boolean(win.ok.input) };
    });

    expect(info.hasInput).toBe(true);
    expect(info.w).toBeGreaterThan(0);
    expect(info.h).toBeGreaterThan(0);

    await waitFrame(page);

    // Click outside top-left: must NOT trigger
    const outside = await gameToClient(page, info.x - 5, info.y - 5);
    await page.mouse.click(outside.x, outside.y);
    expect(await page.evaluate(() => window.__twClicks)).toBe(0);

    // Click bottom-right quadrant: MUST trigger
    const inside = await gameToClient(
      page,
      info.x + info.w * 0.8,
      info.y + info.h * 0.8
    );
    await page.mouse.click(inside.x, inside.y);
    expect(await page.evaluate(() => window.__twClicks)).toBe(1);

    await page.evaluate(() => {
      if (window.__tw) window.__tw.destroy();
    });
  });

  test("Bug 2b: ConfirmationWindow Yes/No buttons use top-left hit areas", async ({
    page,
  }) => {
    await bootToMenu(page);

    const info = await page.evaluate(async () => {
      const { default: ConfirmationWindow } = await import(
        "/src/misc/ConfirmationWindow.js"
      );
      const main = window.jumpDieCreateMain;
      if (main && main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
        main.curfunction = null;
      }
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      window.__cwYes = 0;
      window.__cwNo = 0;
      const win = new ConfirmationWindow(
        scene,
        null,
        "Quit?",
        null,
        () => {
          window.__cwYes += 1;
        },
        () => {
          window.__cwNo += 1;
        }
      );
      window.__cw = win;
      const yesImg = win.yes.list[0];
      const noImg = win.no.list[0];
      return {
        yes: {
          x: win.yes.x,
          y: win.yes.y,
          w: yesImg ? yesImg.width : 0,
          h: yesImg ? yesImg.height : 0,
          hasInput: Boolean(win.yes.input),
        },
        no: {
          x: win.no.x,
          y: win.no.y,
          w: noImg ? noImg.width : 0,
          h: noImg ? noImg.height : 0,
          hasInput: Boolean(win.no.input),
        },
      };
    });

    expect(info.yes.hasInput).toBe(true);
    expect(info.no.hasInput).toBe(true);
    expect(info.yes.w).toBeGreaterThan(0);
    expect(info.no.w).toBeGreaterThan(0);

    await waitFrame(page);

    // Outside top-left of YES -> miss
    const yesOut = await gameToClient(page, info.yes.x - 5, info.yes.y - 5);
    await page.mouse.click(yesOut.x, yesOut.y);
    expect(await page.evaluate(() => window.__cwYes)).toBe(0);

    // Bottom-right of YES -> hit
    const yesIn = await gameToClient(
      page,
      info.yes.x + info.yes.w * 0.8,
      info.yes.y + info.yes.h * 0.8
    );
    await page.mouse.click(yesIn.x, yesIn.y);
    expect(await page.evaluate(() => window.__cwYes)).toBe(1);

    // Outside top-left of NO -> miss
    const noOut = await gameToClient(page, info.no.x - 5, info.no.y - 5);
    await page.mouse.click(noOut.x, noOut.y);
    expect(await page.evaluate(() => window.__cwNo)).toBe(0);

    // Bottom-right of NO -> hit
    const noIn = await gameToClient(
      page,
      info.no.x + info.no.w * 0.8,
      info.no.y + info.no.h * 0.8
    );
    await page.mouse.click(noIn.x, noIn.y);
    expect(await page.evaluate(() => window.__cwNo)).toBe(1);

    await page.evaluate(() => {
      if (window.__cw) window.__cw.destroy();
    });
  });

  test("Bug 2c & 3: ButtonMessage does not scale background 1.5x, uses top-left icon hit areas, fires on pointerup, and never leaks clicks to LevelEditor canvas", async ({
    page,
  }) => {
    await bootToMenu(page);

    // Part A: Check selector child scales (background Image = 1x, icon Containers = 1.5x, Text = 1x)
    const scaleCheck = await page.evaluate(async () => {
      const { default: ButtonMessage } = await import(
        "/src/misc/ButtonMessage.js"
      );
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const mockEditor = {
        currenttype: 0,
        bg: 1,
        rectList: [],
        xmllist: [],
        currenty: 0,
        unmakeui() {},
        makeui() {},
        clearButtonMessage() {},
        makeBitmapWrapper(key) {
          return scene.add.image(0, 0, key).setOrigin(0, 0);
        },
      };
      const bm = new ButtonMessage(scene, "selector", mockEditor);
      const bgImg = bm.container.list.find((c) => c.type === "Image");
      const textObj = bm.container.list.find((c) => c.type === "Text");
      const iconContainers = bm.container.list.filter(
        (c) => c.type === "Container"
      );
      const res = {
        bgScaleX: bgImg ? bgImg.scaleX : null,
        bgScaleY: bgImg ? bgImg.scaleY : null,
        textScaleX: textObj ? textObj.scaleX : null,
        iconCount: iconContainers.length,
        allIconsScaled15: iconContainers.every(
          (c) => c.scaleX === 1.5 && c.scaleY === 1.5
        ),
      };
      bm.destroy();
      return res;
    });

    expect(scaleCheck.bgScaleX).toBe(1);
    expect(scaleCheck.bgScaleY).toBe(1);
    expect(scaleCheck.textScaleX).toBe(1);
    expect(scaleCheck.iconCount).toBe(18);
    expect(scaleCheck.allIconsScaled15).toBe(true);

    // Part B: Real LevelEditor + selector popup:
    // 1. Open LevelEditor and open selector popup.
    // 2. Click outside top-left of icon 0 (blue wall) -> does not trigger.
    // 3. Click bottom-right quadrant of BoostFruit icon (index 7, row 2 col 0):
    //    - fires on pointerup (NOT pointerdown)
    //    - sets currenttype = LevelEditor.BOOSTFRUIT
    //    - sets _suppressNextCanvasUp = true
    //    - places ZERO stray blocks on the LevelEditor canvas!
    const editorSetup = await page.evaluate(async () => {
      const { default: LevelEditor } = await import(
        "/src/currentfunction/LevelEditor.js"
      );
      const { default: ButtonMessage } = await import(
        "/src/misc/ButtonMessage.js"
      );
      const main = window.jumpDieCreateMain;
      if (main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
      }
      const editor = new LevelEditor(main);
      main.curfunction = editor;
      window.__editor = editor;

      editor.clearButtonMessage();
      const msg = new ButtonMessage(editor.scene, "selector", editor);
      editor.selectorbutton.add(msg.container);
      editor.selectorMessage = msg;

      const icons = msg.container.list.filter((c) => c.type === "Container");
      // Icon 0 = WALL, Icon 7 = BOOSTFRUIT (first icon of 2nd row)
      const icon0 = icons[0];
      const icon7 = icons[7];
      const b0 = icon0.getBounds();
      const b7 = icon7.getBounds();

      return {
        boostFruitConst: LevelEditor.BOOSTFRUIT,
        icon0: { x: b0.x, y: b0.y, w: b0.width, h: b0.height },
        icon7: { x: b7.x, y: b7.y, w: b7.width, h: b7.height },
      };
    });

    await waitFrame(page);

    // Click outside top-left of icon 0 (still inside popup padding): should NOT close popup or pick
    const outsideIcon0 = await gameToClient(
      page,
      editorSetup.icon0.x - 5,
      editorSetup.icon0.y - 5
    );
    await page.mouse.click(outsideIcon0.x, outsideIcon0.y);
    const afterOutside = await page.evaluate(() => ({
      currenttype: window.__editor.currenttype,
      rectCount: window.__editor.rectList.length,
    }));
    expect(afterOutside.currenttype).toBe(0);
    expect(afterOutside.rectCount).toBe(0);

    // Clicking empty canvas while selector popup is open dismisses the popup
    // cleanly without placing a block, and dragging onto a popup icon without
    // pressing on it first must NOT select the icon.
    const canvasStart = await gameToClient(page, 300, 200);
    const icon7BR = await gameToClient(
      page,
      editorSetup.icon7.x + editorSetup.icon7.w * 0.8,
      editorSetup.icon7.y + editorSetup.icon7.h * 0.8
    );
    await page.mouse.click(canvasStart.x, canvasStart.y);
    const afterDismissClick = await page.evaluate(() => ({
      popupOpen: window.__editor.hasOpenButtonMessage(),
      currenttype: window.__editor.currenttype,
      rectCount: window.__editor.rectList.length,
    }));
    expect(afterDismissClick.popupOpen).toBe(false);
    expect(afterDismissClick.currenttype).toBe(0);
    expect(afterDismissClick.rectCount).toBe(0);

    // Re-open selector popup, then start a canvas drag BEFORE opening popup and
    // release over icon7: ButtonMessage's pressed guard must NOT activate icon7
    // and must let LevelEditor.onPointerUp reset keydown = false.
    await page.mouse.move(canvasStart.x, canvasStart.y);
    await page.mouse.down();
    expect(await page.evaluate(() => window.__editor.keydown)).toBe(true);
    await page.evaluate(async () => {
      const { default: ButtonMessage } = await import("/src/misc/ButtonMessage.js");
      const editor = window.__editor;
      const msg = new ButtonMessage(editor.scene, "selector", editor);
      editor.selectorbutton.add(msg.container);
      editor.selectorMessage = msg;
    });
    await page.mouse.move(icon7BR.x, icon7BR.y);
    await page.mouse.up();
    const afterCanvasDragOntoIcon = await page.evaluate(() => ({
      currenttype: window.__editor.currenttype,
      keydown: window.__editor.keydown,
      rectCount: window.__editor.rectList.length,
    }));
    expect(afterCanvasDragOntoIcon.currenttype).toBe(0);
    expect(afterCanvasDragOntoIcon.keydown).toBe(false);
    expect(afterCanvasDragOntoIcon.rectCount).toBe(0);

    // Move to bottom-right quadrant of BoostFruit icon (icon7), press mouse DOWN first
    await page.mouse.move(icon7BR.x, icon7BR.y);
    await page.mouse.down();

    // Must NOT have fired on pointerdown (Flash MouseEvent.CLICK fires on pointerup)
    const afterDown = await page.evaluate(() => ({
      currenttype: window.__editor.currenttype,
      keydown: window.__editor.keydown,
    }));
    expect(afterDown.currenttype).toBe(0);
    expect(afterDown.keydown).toBe(false);

    // Now release mouse UP -> should select BOOSTFRUIT and place ZERO blocks on canvas
    await page.mouse.up();

    const afterUp = await page.evaluate(() => ({
      currenttype: window.__editor.currenttype,
      rectCount: window.__editor.rectList.length,
      xmlCount: window.__editor.xmllist.length,
    }));
    expect(afterUp.currenttype).toBe(editorSetup.boostFruitConst);
    expect(afterUp.rectCount).toBe(0);
    expect(afterUp.xmlCount).toBe(0);

    // Immediately clicking on the canvas right after selecting a popup icon
    // must still place a block normally (no stale suppression flag).
    await waitFrame(page);
    const canvasClick = await gameToClient(page, 260, 200);
    await page.mouse.click(canvasClick.x, canvasClick.y);
    const afterNormalCanvasClick = await page.evaluate(() => ({
      rectCount: window.__editor.rectList.length,
      xmlCount: window.__editor.xmllist.length,
    }));
    expect(afterNormalCanvasClick.rectCount).toBe(1);
    expect(afterNormalCanvasClick.xmlCount).toBe(1);

    // Part C: Check 'bg' popup offset (-48 per ButtonMessage.as L38-41), top-left hit area, and non-leaking pointerup
    const bgSetup = await page.evaluate(async () => {
      const { default: ButtonMessage } = await import(
        "/src/misc/ButtonMessage.js"
      );
      const editor = window.__editor;
      editor.clearButtonMessage();
      const bm = new ButtonMessage(editor.scene, "bg", editor);
      // Mirror LevelEditor.as L563 (attach to helpbutton at x=96 -> global x=48)
      editor.helpbutton.add(bm.container);
      const bgBtns = bm.container.list.filter((c) => c.type === "Container");
      const b1 = bgBtns[1].getBounds(); // bg2sel
      return {
        offsetX: bm.container.x,
        bg2: { x: b1.x, y: b1.y, w: b1.width, h: b1.height },
        rectCountBefore: editor.rectList.length,
      };
    });

    expect(bgSetup.offsetX).toBe(-48);
    await waitFrame(page);

    const bg2BR = await gameToClient(
      page,
      bgSetup.bg2.x + bgSetup.bg2.w * 0.8,
      bgSetup.bg2.y + bgSetup.bg2.h * 0.8
    );
    await page.mouse.click(bg2BR.x, bg2BR.y);

    const afterBg = await page.evaluate(() => ({
      bg: window.__editor.bg,
      rectCount: window.__editor.rectList.length,
    }));
    expect(afterBg.bg).toBe(2);
    expect(afterBg.rectCount).toBe(bgSetup.rectCountBefore);

    // Part D: Check 'help' next button fires on pointerup and advances phase without canvas leak
    const helpSetup = await page.evaluate(async () => {
      const { default: ButtonMessage } = await import(
        "/src/misc/ButtonMessage.js"
      );
      const editor = window.__editor;
      editor.clearButtonMessage();
      const bm = new ButtonMessage(editor.scene, "help", editor, 0);
      editor.helpbutton.add(bm.container);
      const nextBtn = bm.container.list.find((c) => c.type === "Container");
      const nb = nextBtn.getBounds();
      return {
        x: nb.x,
        y: nb.y,
        w: nb.width,
        h: nb.height,
        rectCountBefore: editor.rectList.length,
      };
    });

    await waitFrame(page);
    const nextBR = await gameToClient(
      page,
      helpSetup.x + helpSetup.w * 0.8,
      helpSetup.y + helpSetup.h * 0.8
    );
    await page.mouse.click(nextBR.x, nextBR.y);

    const afterHelp = await page.evaluate(() => {
      const editor = window.__editor;
      const popup = editor.helpbutton.list[editor.helpbutton.list.length - 1];
      const txt = popup && popup.list ? popup.list.find((c) => c.type === "Text") : null;
      return {
        text: txt ? txt.text : "",
        rectCount: editor.rectList.length,
      };
    });
    expect(afterHelp.text).toContain("click and drag");
    expect(afterHelp.rectCount).toBe(helpSetup.rectCountBefore);
  });

  test("Bug 2d & 4: OnlineBrowseSelection has top-left interactive hit area (355x60) and draw(a) clears graphics", async ({
    page,
  }) => {
    await bootToMenu(page);

    const setup = await page.evaluate(async () => {
      const { default: OnlineBrowseSelection } = await import(
        "/src/misc/OnlineBrowseSelection.js"
      );
      const main = window.jumpDieCreateMain;
      if (main && main.curfunction && main.curfunction.destroy) {
        main.curfunction.destroy();
        main.curfunction = null;
      }
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const info = {
        id: 42,
        level_name: "Test Level",
        creator_name: "Goober",
        ratingavg: 4,
        ratingcount: 10,
        playcount: 123,
        date_created: "2026-01-01",
      };
      window.__obsSelected = [];
      const sel = new OnlineBrowseSelection(scene, null, 90, 25, info, false);
      sel.onSelect = (selectedInfo) => {
        window.__obsSelected.push(selectedInfo.id);
      };
      window.__obs = sel;

      const initialCmdLen = sel.graphics.commandBuffer.length;
      for (let i = 0; i < 6; i++) {
        sel.draw(0.2);
        sel.draw(0);
      }
      const afterRepeatedCmdLen = sel.graphics.commandBuffer.length;

      return {
        hasInput: Boolean(sel.container.input),
        initialCmdLen,
        afterRepeatedCmdLen,
        x: sel.container.x,
        y: sel.container.y,
      };
    });

    expect(setup.hasInput).toBe(true);
    expect(setup.afterRepeatedCmdLen).toBe(setup.initialCmdLen);

    await waitFrame(page);

    // Click outside top-left (x - 5, y - 5) -> must NOT select
    const outPt = await gameToClient(page, setup.x - 5, setup.y - 5);
    await page.mouse.click(outPt.x, outPt.y);
    expect(await page.evaluate(() => window.__obsSelected)).toEqual([]);

    // Click bottom-right quadrant (x + 355 * 0.8, y + 60 * 0.8) -> MUST select
    const inPt = await gameToClient(
      page,
      setup.x + 355 * 0.8,
      setup.y + 60 * 0.8
    );
    await page.mouse.click(inPt.x, inPt.y);
    expect(await page.evaluate(() => window.__obsSelected)).toEqual([42]);

    await page.evaluate(() => {
      if (window.__obs) window.__obs.destroy();
    });
  });

  test("Bug 5: Fireworks destroys all recycled Particles on finish & destroy(), tumbles confetti, and fills before stroke", async ({
    page,
  }) => {
    await bootToMenu(page);

    const res = await page.evaluate(async () => {
      const { default: Fireworks } = await import("/src/misc/Fireworks.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");

      // Part 1: Rotation & fill-before-stroke order
      const drawOrder = [];
      const { default: Particle } = await import("/src/misc/Particle.js");
      const origFillRect = Particle.prototype.fillRect;
      const origStrokeRect = Particle.prototype.strokeRect;
      Particle.prototype.fillRect = function (...args) {
        drawOrder.push("fillRect");
        return origFillRect.apply(this, args);
      };
      Particle.prototype.strokeRect = function (...args) {
        drawOrder.push("strokeRect");
        return origStrokeRect.apply(this, args);
      };
      const fw1 = new Fireworks(scene, null);
      fw1.update(); // generates 2 particles
      Particle.prototype.fillRect = origFillRect;
      Particle.prototype.strokeRect = origStrokeRect;
      const p0 = fw1.particles[0];
      const fillRectIdx = drawOrder.indexOf("fillRect");
      const strokeRectIdx = drawOrder.indexOf("strokeRect");

      const beforeRot = {
        angle: p0.angle,
        scaleX: p0.scaleX,
        scaleY: p0.scaleY,
        rotX: p0.rotationX,
        rotY: p0.rotationY,
        rotZ: p0.rotationZ,
      };
      for (let i = 0; i < 15; i++) {
        fw1.update();
      }
      const afterRot = {
        angle: p0.angle,
        scaleX: p0.scaleX,
        scaleY: p0.scaleY,
        rotX: p0.rotationX,
        rotY: p0.rotationY,
        rotZ: p0.rotationZ,
      };

      // Track every particle created during fw1's entire lifetime
      const allParticles1 = new Set(fw1.particles);
      let safety = 0;
      while (!fw1.finished && safety < 500) {
        fw1.update();
        if (fw1.particles) {
          for (const p of fw1.particles) allParticles1.add(p);
        }
        safety += 1;
      }
      // Calling update() after finish must be a safe no-op
      fw1.update();
      const leakedAfterFinish = [...allParticles1].filter(
        (p) => Boolean(p.scene) || p.active
      ).length;

      // Part 2: Early destroy() while BOTH particles and recycle are non-empty
      const fw2 = new Fireworks(scene, null);
      const allParticles2 = new Set();
      let ticks = 0;
      while (fw2.recycle.length === 0 && !fw2.finished && ticks < 200) {
        fw2.update();
        if (fw2.particles) {
          for (const p of fw2.particles) allParticles2.add(p);
        }
        ticks += 1;
      }
      const hadRecycledBeforeDestroy = fw2.recycle ? fw2.recycle.length : 0;
      const hadActiveBeforeDestroy = fw2.particles ? fw2.particles.length : 0;
      fw2.destroy();
      // Calling update() after destroy must be a safe no-op
      fw2.update();
      const leakedAfterDestroy = [...allParticles2].filter(
        (p) => Boolean(p.scene) || p.active
      ).length;

      return {
        fillRectIdx,
        strokeRectIdx,
        beforeRot,
        afterRot,
        finished: fw1.finished,
        totalParticles1: allParticles1.size,
        leakedAfterFinish,
        hadRecycledBeforeDestroy,
        hadActiveBeforeDestroy,
        leakedAfterDestroy,
      };
    });

    // Fill before stroke
    expect(res.fillRectIdx).toBeGreaterThanOrEqual(0);
    expect(res.strokeRectIdx).toBeGreaterThanOrEqual(0);
    expect(res.fillRectIdx).toBeLessThan(res.strokeRectIdx);

    // Visual tumble/rotation applied from rotationX/Y/Z
    const DEG = Math.PI / 180;
    expect(res.afterRot.scaleX).toBeCloseTo(
      Math.cos(res.afterRot.rotY * DEG),
      3
    );
    expect(res.afterRot.scaleY).toBeCloseTo(
      Math.cos(res.afterRot.rotX * DEG),
      3
    );
    expect(res.afterRot.scaleX).not.toBeCloseTo(res.beforeRot.scaleX, 4);
    expect(res.afterRot.scaleY).not.toBeCloseTo(res.beforeRot.scaleY, 4);
    // Angle matches rotationZ (Phaser wraps angle to [-180, 180])
    const expectedAngle = ((res.afterRot.rotZ + 180) % 360 + 360) % 360 - 180;
    expect(res.afterRot.angle).toBeCloseTo(expectedAngle, 2);

    // Zero particle leaks on finish and early destroy
    expect(res.finished).toBe(true);
    expect(res.totalParticles1).toBeGreaterThan(0);
    expect(res.leakedAfterFinish).toBe(0);
    expect(res.hadRecycledBeforeDestroy).toBeGreaterThan(0);
    expect(res.hadActiveBeforeDestroy).toBeGreaterThan(0);
    expect(res.leakedAfterDestroy).toBe(0);
  });

  test("Bug 6: TextWindow DOM <input> repositions on window resize and cleans up resize listener on destroy", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await bootToMenu(page);

    // Track window resize listeners added/removed during TextWindow lifecycle
    const before = await page.evaluate(async () => {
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

      const { default: TextWindow } = await import("/src/misc/TextWindow.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const win = new TextWindow(scene, null, "Resize test", null, () => {});
      window.__resizeWin = win;

      const canvasRect = scene.game.canvas.getBoundingClientRect();
      const inputRect = win.entryInput.getBoundingClientRect();
      return {
        canvasRect: {
          left: canvasRect.left,
          top: canvasRect.top,
          width: canvasRect.width,
          height: canvasRect.height,
        },
        inputRect: {
          left: inputRect.left,
          top: inputRect.top,
          width: inputRect.width,
          height: inputRect.height,
        },
        resizeAdds: window.__resizeAdds,
      };
    });

    const expectAligned = (canvasRect, inputRect) => {
      const sx = canvasRect.width / 500;
      const sy = canvasRect.height / 520;
      expect(Math.abs(inputRect.left - (canvasRect.left + 150 * sx))).toBeLessThan(3);
      expect(Math.abs(inputRect.top - (canvasRect.top + 284 * sy))).toBeLessThan(3);
      expect(Math.abs(inputRect.width - 150 * sx)).toBeLessThan(3);
      expect(Math.abs(inputRect.height - 20 * sy)).toBeLessThan(3);
    };

    expectAligned(before.canvasRect, before.inputRect);

    // Resize viewport to a different size and aspect ratio
    await page.setViewportSize({ width: 700, height: 500 });
    await page.waitForTimeout(200);

    const after = await page.evaluate(() => {
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const win = window.__resizeWin;
      const canvasRect = scene.game.canvas.getBoundingClientRect();
      const inputRect = win.entryInput.getBoundingClientRect();
      return {
        canvasRect: {
          left: canvasRect.left,
          top: canvasRect.top,
          width: canvasRect.width,
          height: canvasRect.height,
        },
        inputRect: {
          left: inputRect.left,
          top: inputRect.top,
          width: inputRect.width,
          height: inputRect.height,
        },
      };
    });

    expectAligned(after.canvasRect, after.inputRect);

    // Destroy TextWindow and verify DOM node removed & resize listener cleaned up
    const cleanup = await page.evaluate(() => {
      const win = window.__resizeWin;
      const inputEl = win.entryInput;
      win.destroy();
      const res = {
        stillConnected: inputEl ? inputEl.isConnected : false,
        resizeAdds: window.__resizeAdds,
        resizeRemoves: window.__resizeRemoves,
      };
      window.addEventListener = window.__origAdd;
      window.removeEventListener = window.__origRem;
      return res;
    });

    expect(cleanup.stillConnected).toBe(false);
    expect(cleanup.resizeAdds).toBeGreaterThan(0);
    expect(cleanup.resizeRemoves).toBe(cleanup.resizeAdds);
  });
});
