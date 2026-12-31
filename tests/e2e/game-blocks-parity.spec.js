const { test, expect } = require("@playwright/test");

// Source-matching parity tests for src/blocks/*.js and src/misc/Bullet.js
// against the original Flash AS3 blocks/*.as and misc/Bullet.as.

async function bootMenuScene(page) {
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

test.describe("blocks parity", () => {
  test("1. Track display bounds (11px) fix TrackWall/TrackBlade speeds across 5 campaign levels", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const result = await page.evaluate(async () => {
      const { default: GameEngine } = await import("/src/GameEngine.js");
      const { default: Track } = await import("/src/blocks/Track.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");

      // Direct Track.getDisplayBounds() unit check
      const holder = scene.add.container(0, 0);
      const hTrack = new Track(scene, holder, 100, 200, 150, 40);
      const vTrack = new Track(scene, holder, 100, 200, 40, 150);
      const hasHelper = typeof hTrack.getDisplayBounds === "function";
      const hBounds = hasHelper ? hTrack.getDisplayBounds() : null;
      const vBounds = hasHelper ? vTrack.getDisplayBounds() : null;
      hTrack.removeFromMemory();
      vTrack.removeFromMemory();
      holder.destroy();

      function inspectCampaignLevel(cacheKey, checks) {
        const xml = scene.cache.text.get(cacheKey);
        const engine = new GameEngine(scene, {
          clvlxml: xml,
          name: cacheKey,
          useBg: 2,
          hasskip: false,
        });
        engine.e2eManualStep = true;
        // Record initial XML positions before tick 1 moves them
        const bladeInitial = new Map();
        for (const b of engine.deathwall) {
          if (b && b.type && b.type() === "trackblade") {
            bladeInitial.set(b, { x: b.x, y: b.y });
          }
        }
        const wallInitial = new Map();
        for (const w of engine.walls) {
          if (w && w.type && w.type() === "trackwall") {
            wallInitial.set(w, { x: w.x, y: w.y });
          }
        }

        engine.tick();

        const out = {};
        for (const c of checks) {
          if (c.kind === "trackblade") {
            let found = null;
            for (const [b, pos] of bladeInitial.entries()) {
              if (pos.x === c.x && pos.y === c.y) {
                found = b;
                break;
              }
            }
            out[c.label] = found ? found.speed : null;
          } else if (c.kind === "trackwall") {
            let found = null;
            for (const [w, pos] of wallInitial.entries()) {
              if (pos.x === c.x && pos.y === c.y) {
                found = w;
                break;
              }
            }
            out[c.label] = found ? found.speed : null;
          }
        }
        engine.clear();
        return out;
      }

      const speeds = {
        ...inspectCampaignLevel("world2_level5", [
          { kind: "trackblade", x: 377, y: -2508, label: "w2_5_blade_377" },
          { kind: "trackblade", x: 438, y: -1110, label: "w2_5_blade_438" },
        ]),
        ...inspectCampaignLevel("world2_level6", [
          { kind: "trackblade", x: 388, y: 57, label: "w2_6_blade_388" },
          { kind: "trackwall", x: 366, y: -1784, label: "w2_6_wall_366" },
        ]),
        ...inspectCampaignLevel("world2_level8", [
          { kind: "trackblade", x: 167, y: 108, label: "w2_8_blade_167" },
        ]),
        ...inspectCampaignLevel("world3_level3", [
          { kind: "trackblade", x: 292, y: -1606, label: "w3_3_blade_292" },
        ]),
        ...inspectCampaignLevel("world3_level10", [
          { kind: "trackblade", x: 243, y: -836, label: "w3_10_blade_243" },
        ]),
      };

      return { hasHelper, hBounds, vBounds, speeds };
    });

    expect(result).toEqual({
      hasHelper: true,
      hBounds: { x: 100, y: 200, w: 161, h: 11 },
      vBounds: { x: 100, y: 200, w: 11, h: 161 },
      speeds: {
        w2_5_blade_377: 6,
        w2_5_blade_438: 9,
        w2_6_blade_388: 3,
        w2_6_wall_366: 3,
        w2_8_blade_167: 3,
        w3_3_blade_292: 3,
        w3_10_blade_243: 3,
      },
    });
  });

  test("2. BossActivate uses centered bounds for RocketLauncher/BoostFruit, solid red editor preview, and W3-11 init/restore", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const result = await page.evaluate(async () => {
      const { default: GameEngine } = await import("/src/GameEngine.js");
      const { default: BossActivate } = await import("/src/blocks/BossActivate.js");
      const { default: RocketLauncher } = await import("/src/blocks/RocketLauncher.js");
      const { default: BoostFruit } = await import("/src/blocks/BoostFruit.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");

      const holder = scene.add.container(0, 0);
      const zone = new BossActivate(scene, holder, 100, 100, 200, 200, 6, "no");

      const preview = {
        fillColor: zone.zone.fillColor,
        fillAlpha: zone.zone.fillAlpha,
        isStroked: zone.zone.isStroked,
      };

      // RocketLauncher centered bounds: [x-37.5, y-44, 75, 88]
      const rlOverlapRight = new RocketLauncher(scene, holder, 320, 200);
      const rlOutsideRight = new RocketLauncher(scene, holder, 340, 200);
      // BoostFruit centered bounds: [x-12, y-14, 24, 28]
      const bfOverlapRight = new BoostFruit(scene, holder, 308, 200);
      const bfOutsideLeft = new BoostFruit(scene, holder, 85, 200);

      const hits = {
        rlOverlapRight: zone.zoneHitsBlock(rlOverlapRight),
        rlOutsideRight: zone.zoneHitsBlock(rlOutsideRight),
        bfOverlapRight: zone.zoneHitsBlock(bfOverlapRight),
        bfOutsideLeft: zone.zoneHitsBlock(bfOutsideLeft),
      };

      zone.removeFromMemory();
      rlOverlapRight.removeFromMemory();
      rlOutsideRight.removeFromMemory();
      bfOverlapRight.removeFromMemory();
      bfOutsideLeft.removeFromMemory();
      holder.destroy();

      // W3-11 negative-height BossActivate zones (both normalized above y=-500)
      const xml = scene.cache.text.get("world3_level11");
      const engine = new GameEngine(scene, {
        clvlxml: xml,
        name: "world 3-11",
        useBg: 3,
        hasskip: false,
      });
      engine.e2eManualStep = true;
      engine.tick();

      const bosses = engine.particles.filter(
        (b) => b && b.type && b.type() === "bossactivate"
      );
      const bossStates = bosses.map((ba) => ({
        init: ba.init,
        launchers: ba.battlelaunchers.length,
        launcherRanges: ba.battlelaunchers.map((l) => l.range),
        showafter: ba.showafter.length,
        fruitsHidden: ba.showafter.every((f) => f.activated === false),
      }));

      // Simulate boss 2 defeat after scrolling down into view: showafter fruit must restore cleanly
      const boss2 = bosses[1];
      let boss2FruitRestored = null;
      if (boss2 && boss2.showafter.length > 0) {
        const fruit = boss2.showafter[0];
        engine.gameScroll(2000);
        boss2.addShowAfter(engine);
        boss2FruitRestored = {
          activated: fruit.activated,
          memRemoved: fruit.memRemoved,
          visible: fruit.container ? fruit.container.visible : false,
        };
      }
      engine.clear();

      return { preview, hits, bossStates, boss2FruitRestored };
    });

    expect(result).toEqual({
      preview: {
        fillColor: 0xff0000,
        fillAlpha: 0.5,
        isStroked: false,
      },
      hits: {
        rlOverlapRight: true,
        rlOutsideRight: false,
        bfOverlapRight: true,
        bfOutsideLeft: false,
      },
      bossStates: [
        {
          init: true,
          launchers: 1,
          launcherRanges: [2],
          showafter: 1,
          fruitsHidden: true,
        },
        {
          init: true,
          launchers: 1,
          launcherRanges: [2],
          showafter: 1,
          fruitsHidden: true,
        },
      ],
      boss2FruitRestored: {
        activated: true,
        memRemoved: false,
        visible: true,
      },
    });
  });

  test("3. CloudBoss supports optional backgroundvisible parameter", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const result = await page.evaluate(async () => {
      const { default: CloudBoss } = await import("/src/blocks/CloudBoss.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const holder = scene.add.container(0, 0);

      const cbDefault = new CloudBoss(scene, holder, 0, 0);
      const cbHidden5 = new CloudBoss(scene, holder, 0, 0, false);
      const cbHidden3 = new CloudBoss(scene, holder, false);

      const state = {
        defaultBgFill: cbDefault.backgroundfill.visible,
        defaultBgCont: cbDefault.backgroundcontainer.visible,
        hidden5BgFill: cbHidden5.backgroundfill.visible,
        hidden5BgCont: cbHidden5.backgroundcontainer.visible,
        hidden5Cloud: cbHidden5.cloudcontainer.visible,
        hidden3BgFill: cbHidden3.backgroundfill.visible,
        hidden3BgCont: cbHidden3.backgroundcontainer.visible,
      };

      cbDefault.removeFromMemory();
      cbHidden5.removeFromMemory();
      cbHidden3.removeFromMemory();
      holder.destroy();
      return state;
    });

    expect(result).toEqual({
      defaultBgFill: true,
      defaultBgCont: true,
      hidden5BgFill: false,
      hidden5BgCont: false,
      hidden5Cloud: true,
      hidden3BgFill: false,
      hidden3BgCont: false,
    });
  });

  test("4. TrackBlade and Rocket use Flash AABB hitTestObject and Rocket skips memRemoved walls", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const result = await page.evaluate(async () => {
      const { default: GameEngine } = await import("/src/GameEngine.js");
      const { default: TrackBlade } = await import("/src/blocks/TrackBlade.js");
      const { default: Rocket } = await import("/src/blocks/Rocket.js");
      const { default: RocketBoss } = await import("/src/blocks/RocketBoss.js");
      const { default: Wall } = await import("/src/blocks/Wall.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");

      const baseXml = '<level name="aabb"><wall x="0" y="480" width="500" height="40"/></level>';
      const placeGuy = (guy, x, y) => {
        guy.x = x;
        guy.y = y;
        guy.syncDisplay();
      };

      // 4a. TrackBlade AABB corner test: offset (19,19) is dist 26.87 > 22 (circle misses)
      // but inside 44x44 AABB [178..222, 178..222].
      const engBlade = new GameEngine(scene, { clvlxml: baseXml, name: "tb" });
      engBlade.e2eManualStep = true;
      const blade = new TrackBlade(scene, engBlade.worldContainer, 200, 200);
      blade.hasFoundDirection = true;
      placeGuy(engBlade.testguy, 219 - 1, 219 - 4); // innerhitbox top-left at (219, 219)
      const bladeCornerHit = blade.update(engBlade);
      engBlade.clear();

      // 4b. Rocket skips memRemoved walls
      const engMem = new GameEngine(scene, { clvlxml: baseXml, name: "rm" });
      engMem.e2eManualStep = true;
      placeGuy(engMem.testguy, 450, 450);
      const removedWall = new Wall(scene, engMem.worldContainer, 180, 180, 60, 60);
      removedWall.memRemoved = true;
      engMem.walls.push(removedWall);
      const rocketMem = new Rocket(scene, engMem.worldContainer, 200, 200, 0);
      engMem.deathwall.push(rocketMem);
      rocketMem.update(engMem);
      const rocketSurvivedRemovedWall = engMem.deathwall.includes(rocketMem);
      engMem.clear();

      // 4c. Rocket AABB corner vs wall: rocket moves +7 on y (rot=0) -> center (200, 207).
      // Wall at (210, 217, 40, 40): corner dx=10, dy=10 -> dist=14.14 > 12.5 (circle misses),
      // but AABB [187.5..212.5, 194.5..219.5] overlaps!
      const engWall = new GameEngine(scene, { clvlxml: baseXml, name: "rw" });
      engWall.e2eManualStep = true;
      placeGuy(engWall.testguy, 450, 450);
      const cornerWall = new Wall(scene, engWall.worldContainer, 210, 217, 40, 40);
      engWall.walls.push(cornerWall);
      const rocketCorner = new Rocket(scene, engWall.worldContainer, 200, 200, 0);
      engWall.deathwall.push(rocketCorner);
      rocketCorner.update(engWall);
      const rocketHitWallCorner = !engWall.deathwall.includes(rocketCorner);
      engWall.clear();

      // 4d. Rocket vs RocketBoss AABB (boss at (250,250), angle=0 -> 78.75x108, half 39.375x54)
      // Side miss: rocket at (250+55, 250-7) moves to (305, 250). Old circle r=62.5 hit;
      // AABB horizontal reach is 39.375+12.5 = 51.875 < 55 -> MUST MISS!
      const engBoss1 = new GameEngine(scene, { clvlxml: baseXml, name: "rb1" });
      engBoss1.e2eManualStep = true;
      placeGuy(engBoss1.testguy, 10, 450);
      const boss1 = new RocketBoss(scene, engBoss1.worldContainer, 250, 250);
      boss1.bossbody.angle = 0;
      let boss1Hits = 0;
      boss1.hitByRocket = () => { boss1Hits++; };
      engBoss1.deathwall.push(boss1);
      const rSide = new Rocket(scene, engBoss1.worldContainer, 305, 243, 0);
      engBoss1.deathwall.push(rSide);
      rSide.update(engBoss1);
      engBoss1.clear();

      // Vertical hit: rocket moves to (250, 314) -> dy=64 > 62.5 (old circle missed!),
      // AABB vertical reach is 54+12.5 = 66.5 > 64 -> MUST HIT!
      const engBoss2 = new GameEngine(scene, { clvlxml: baseXml, name: "rb2" });
      engBoss2.e2eManualStep = true;
      placeGuy(engBoss2.testguy, 10, 450);
      const boss2 = new RocketBoss(scene, engBoss2.worldContainer, 250, 250);
      boss2.bossbody.angle = 0;
      let boss2Hits = 0;
      boss2.hitByRocket = () => { boss2Hits++; };
      engBoss2.deathwall.push(boss2);
      const rVert = new Rocket(scene, engBoss2.worldContainer, 250, 307, 0);
      engBoss2.deathwall.push(rVert);
      rVert.update(engBoss2);
      engBoss2.clear();

      return {
        bladeCornerHit,
        rocketSurvivedRemovedWall,
        rocketHitWallCorner,
        boss1Hits,
        boss2Hits,
      };
    });

    expect(result).toEqual({
      bladeCornerHit: true,
      rocketSurvivedRemovedWall: true,
      rocketHitWallCorner: true,
      boss1Hits: 0,
      boss2Hits: 1,
    });
  });

  test("5. TrackWall downward push-out does not falsely crush guy when guy.y === wall.y", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const result = await page.evaluate(async () => {
      const { default: GameEngine } = await import("/src/GameEngine.js");
      const { default: TrackWall } = await import("/src/blocks/TrackWall.js");
      const { default: TrackBlade } = await import("/src/blocks/TrackBlade.js");
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");

      const xml = '<level name="tw"><wall x="0" y="480" width="500" height="40"/></level>';
      const engine = new GameEngine(scene, { clvlxml: xml, name: "tw" });
      engine.e2eManualStep = true;

      const tw = new TrackWall(scene, engine.worldContainer, 200, 200, 80, 40);
      tw.hasFoundDirection = true;
      tw.direction = TrackBlade.VERT;
      tw.directiontoggle = false; // moving down
      tw.speed = 3;
      tw.start = 100;
      tw.end = 400;
      engine.walls.push(tw);

      // Place guy with guy.y === tw.y overlapping frictionbox and hitbox
      engine.testguy.x = 220;
      engine.testguy.y = 200;
      engine.testguy.syncDisplay();
      const crushed = tw.update(engine);
      const out = {
        crushed,
        kill: engine.kill,
        guyY: engine.testguy.y,
        wallY: tw.y,
      };
      engine.clear();
      return out;
    });

    expect(result.crushed).toBe(false);
    expect(result.kill).toBe(false);
    expect(result.guyY).toBeLessThan(result.wallY);
  });

  test("6. All 9 BaseBlock subclasses guard null container in syncPosition()", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const errors = await page.evaluate(async () => {
      const [
        { default: TrackWall },
        { default: TrackBlade },
        { default: RocketLauncher },
        { default: Rocket },
        { default: RocketParticle },
        { default: FlowerBoss },
        { default: CloudBoss },
        { default: RocketBoss },
        { default: Bullet },
      ] = await Promise.all([
        import("/src/blocks/TrackWall.js"),
        import("/src/blocks/TrackBlade.js"),
        import("/src/blocks/RocketLauncher.js"),
        import("/src/blocks/Rocket.js"),
        import("/src/blocks/RocketParticle.js"),
        import("/src/blocks/FlowerBoss.js"),
        import("/src/blocks/CloudBoss.js"),
        import("/src/blocks/RocketBoss.js"),
        import("/src/misc/Bullet.js"),
      ]);
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const holder = scene.add.container(0, 0);

      const instances = [
        ["TrackWall", new TrackWall(scene, holder, 10, 10, 40, 40)],
        ["TrackBlade", new TrackBlade(scene, holder, 10, 10)],
        ["RocketLauncher", new RocketLauncher(scene, holder, 10, 10)],
        ["Rocket", new Rocket(scene, holder, 10, 10, 0)],
        ["RocketParticle", new RocketParticle(scene)],
        ["FlowerBoss", new FlowerBoss(scene, holder, 0, 100)],
        ["CloudBoss", new CloudBoss(scene, holder, 0, 0)],
        ["RocketBoss", new RocketBoss(scene, holder, 10, 10)],
        ["Bullet", new Bullet(scene, holder, 10, 10, 1, 1)],
      ];

      const failed = [];
      for (const [name, obj] of instances) {
        obj.removeFromMemory();
        try {
          obj.syncPosition();
        } catch (err) {
          failed.push(`${name}: ${err.message}`);
        }
      }
      holder.destroy();
      return failed;
    });

    expect(errors).toEqual([]);
  });

  test("7. Block parity polish: FalldownBlock noedge fill, Textdisplay .text/#000000/45px clip, BoostFruit fadeTimer cleanup, LaserLauncher setDirection", async ({
    page,
  }) => {
    await bootMenuScene(page);
    const result = await page.evaluate(async () => {
      const [
        { default: FalldownBlock },
        { default: Textdisplay },
        { default: BoostFruit },
        { default: LaserLauncher },
      ] = await Promise.all([
        import("/src/blocks/FalldownBlock.js"),
        import("/src/blocks/Textdisplay.js"),
        import("/src/blocks/BoostFruit.js"),
        import("/src/blocks/LaserLauncher.js"),
      ]);
      const scene = window.jumpGooberJumpGame.scene.getScene("MenuScene");
      const holder = scene.add.container(0, 0);

      // 7a. FalldownBlock noedge with w>0, h>0 draws fill, skips 4 edges; w=h=0 has null fill
      const fdNoEdge = new FalldownBlock(scene, holder, 10, 10, 60, 40, true);
      const fdZero = new FalldownBlock(scene, holder, 0, 0, 0, 0, true);
      const falldown = {
        hasFill: Boolean(fdNoEdge.fill),
        fillW: fdNoEdge.fill ? fdNoEdge.fill.width : null,
        fillH: fdNoEdge.fill ? fdNoEdge.fill.height : null,
        childCount: fdNoEdge.container ? fdNoEdge.container.list.length : null,
        zeroFillIsNull: fdZero.fill === null,
      };
      fdNoEdge.removeFromMemory();
      fdZero.removeFromMemory();

      // 7b. Textdisplay .text getter, #000000 color, vertical overflow clamped to 45px
      const longMsg = "Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7\nLine 8";
      const td = new Textdisplay(scene, holder, 100, 100, longMsg);
      const textdisplay = {
        textGetter: td.text,
        internalText: td.internaltext(),
        color: td.textObject.style.color,
        height: td.textObject.height,
        displayHeight: td.textObject.displayHeight,
      };
      td.removeFromMemory();

      // 7c. BoostFruit removeFromMemory cleans up fadeTimer
      const bf = new BoostFruit(scene, holder, 100, 100);
      let timerRemoved = false;
      bf.fadeTimer = {
        remove() {
          timerRemoved = true;
        },
      };
      bf.removeFromMemory();
      const boostfruit = {
        timerRemoved,
        timerNull: bf.fadeTimer === null,
      };

      // 7d. LaserLauncher setDirection(dir)
      const ll = new LaserLauncher(scene, holder, 100, 100, 0);
      const hasSetDir = typeof ll.setDirection === "function";
      let cwAngle = null;
      let cwSpd = null;
      let ccwAngle = null;
      let ccwSpd = null;
      if (hasSetDir) {
        ll.setDirection(3);
        cwAngle = ll.launcherContainer.angle;
        cwSpd = ll.rotspd;
        ll.setDirection(-3);
        ccwAngle = ll.launcherContainer.angle;
        ccwSpd = ll.rotspd;
      }
      ll.removeFromMemory();
      holder.destroy();

      return {
        falldown,
        textdisplay,
        boostfruit,
        laser: { hasSetDir, cwAngle, cwSpd, ccwAngle, ccwSpd },
      };
    });

    expect(result).toEqual({
      falldown: {
        hasFill: true,
        fillW: 60,
        fillH: 40,
        childCount: 1,
        zeroFillIsNull: true,
      },
      textdisplay: {
        textGetter: "Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7\nLine 8",
        internalText: "Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7\nLine 8",
        color: "#000000",
        height: 45,
        displayHeight: 45,
      },
      boostfruit: { timerRemoved: true, timerNull: true },
      laser: {
        hasSetDir: true,
        cwAngle: -90,
        cwSpd: 3,
        ccwAngle: 90,
        ccwSpd: -3,
      },
    });
  });
});
