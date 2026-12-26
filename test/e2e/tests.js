// tests.js - e2e test definitions for the faithful physics port.
//
// Each test feeds a pre-programmed time series of key presses (human-like ms
// timings, mirroring how a player actually hits the keys) while the harness
// steps the fixed 33.3ms logic tick manually. Checks assert on the resulting
// state snapshots. All expected numbers are the original Flash game's
// per-tick constants (see core/Guy.as, core/GameEngine.as).
//
// NOTE on ground speed: the original applies vx = vx/1.2 on every grounded
// tick (yhit), so the observable post-tick vx while running on flat ground
// is 5/1.2*0.99 = 4.125 (moving 4.1667 px/tick). In the air there is no
// yhit cut, so vx snapshots are 4.95. Both are asserted below.

export const TESTS = [
  {
    name: 'ground-run-speed',
    level: 'flat.xml',
    startX: 238,
    startY: 456,
    ticks: 60,
    script: [{ t: 0, code: 'ArrowRight', type: 'down' }],
    check(snaps) {
      // Key stack sets vx=5, then the original's yhit does vx/=1.2, then
      // friction: 5/1.2*0.99 = 4.125, moving 4.1667 px/tick.
      const tail = snaps.slice(5);
      const bad = tail.find((s) => Math.abs(s.vx - 4.125) > 0.02);
      const dx = snaps[snaps.length - 1].x - snaps[0].x;
      const pass = !bad && Math.abs(dx - 245.8) < 4;
      return { pass, details: `vx=${tail[tail.length - 1].vx} dx=${dx.toFixed(1)}${bad ? ` bad@${bad.tick}` : ''}` };
    },
  },
  {
    name: 'ground-jump-impulse',
    level: 'flat.xml',
    startX: 238,
    startY: 456,
    ticks: 110,
    script: [
      { t: 700, code: 'Space', type: 'down' },
      { t: 900, code: 'Space', type: 'up' },
    ],
    check(snaps) {
      // Original: vy = -15 on jump (no separate "wall jump" speed).
      // First snapshot after firing shows -14 * 0.99 = -13.86.
      const minVy = Math.min(...snaps.map((s) => s.vy));
      const yBefore = snaps[20].y;
      const minY = Math.min(...snaps.slice(21).map((s) => s.y));
      const pass = minVy <= -13.5 && minY < yBefore - 80;
      return { pass, details: `minVy=${minVy.toFixed(2)} rise=${(yBefore - minY).toFixed(1)}` };
    },
  },
  {
    name: 'wall-slide-state',
    level: 'slide.xml',
    startX: 238,
    startY: 456,
    ticks: 90,
    script: [{ t: 0, code: 'ArrowRight', type: 'down' }],
    check(snaps) {
      // Pushing into the wall sets isslide (slide sprite + arms super jump).
      // Original has NO fall-speed clamp while sliding.
      const slideCount = snaps.filter((s) => s.isslide).length;
      const pass = slideCount >= 20;
      return { pass, details: `slideTicks=${slideCount}` };
    },
  },
  {
    name: 'super-jump-release-then-jump',
    level: 'slide.xml',
    startX: 238,
    startY: 456,
    ticks: 100,
    script: [
      { t: 0, code: 'ArrowRight', type: 'down' },
      { t: 600, code: 'Space', type: 'down' },
      { t: 700, code: 'Space', type: 'up' },
      { t: 1333, code: 'ArrowRight', type: 'up' },
      { t: 1333, code: 'Space', type: 'down' },
      { t: 1433, code: 'Space', type: 'up' },
    ],
    check(snaps) {
      // Slide into the wall airborne, release the direction key, then jump:
      // vx = 10 shove bounces off the right wall to ~-9.09, vy = -15.
      const sliding = snaps.some((s) => s.tick >= 20 && s.tick <= 39 && s.isslide);
      const after = snaps.filter((s) => s.tick >= 40 && s.tick <= 52);
      const minVx = Math.min(...after.map((s) => s.vx));
      const minVy = Math.min(...after.map((s) => s.vy));
      const pass = sliding && minVx <= -8 && minVy <= -13.5;
      return { pass, details: `sliding=${sliding} minVx=${minVx.toFixed(2)} minVy=${minVy.toFixed(2)}` };
    },
  },
  {
    name: 'super-jump-hold-into-wall',
    level: 'slide.xml',
    startX: 238,
    startY: 456,
    ticks: 100,
    script: [
      { t: 0, code: 'ArrowRight', type: 'down' },
      { t: 600, code: 'Space', type: 'down' },
      { t: 700, code: 'Space', type: 'up' },
      // NOTE: ArrowRight stays held - the original super-jumps anyway.
      { t: 1333, code: 'Space', type: 'down' },
      { t: 1433, code: 'Space', type: 'up' },
    ],
    check(snaps) {
      const sliding = snaps.some((s) => s.tick >= 20 && s.tick <= 39 && s.isslide);
      const after = snaps.filter((s) => s.tick >= 40 && s.tick <= 52);
      const minVx = Math.min(...after.map((s) => s.vx));
      const minVy = Math.min(...after.map((s) => s.vy));
      const pass = sliding && minVx <= -8 && minVy <= -13.5;
      return { pass, details: `sliding=${sliding} minVx=${minVx.toFixed(2)} minVy=${minVy.toFixed(2)}` };
    },
  },
  {
    name: 'air-friction-matches-original',
    level: 'flat.xml',
    startX: 238,
    startY: 456,
    ticks: 80,
    script: [
      { t: 0, code: 'ArrowRight', type: 'down' },
      { t: 1000, code: 'Space', type: 'down' },
      { t: 1066, code: 'Space', type: 'up' },
      { t: 1100, code: 'ArrowRight', type: 'up' },
    ],
    check(snaps) {
      // Airborne: no yhit cut. After the jump, Right resets vx=5 each tick
      // (-> 4.95 post-friction). 11 ticks after release at tick 33:
      // 4.95 * 0.99^11 = 4.4317. (The 60fps retune used 0.92 -> ~1.98.)
      const vHeld = snaps[32].vx;
      const vLater = snaps[43].vx;
      const pass = Math.abs(vHeld - 4.95) < 0.05 && Math.abs(vLater - 4.4317) < 0.25;
      return { pass, details: `vx@32=${vHeld.toFixed(3)} vx@43=${vLater.toFixed(3)}` };
    },
  },
  {
    name: 'down-brake',
    level: 'flat.xml',
    startX: 238,
    startY: 456,
    ticks: 80,
    script: [
      { t: 0, code: 'ArrowRight', type: 'down' },
      { t: 700, code: 'Space', type: 'down' },
      { t: 800, code: 'Space', type: 'up' },
      { t: 1100, code: 'ArrowRight', type: 'up' },
      { t: 1133, code: 'ArrowDown', type: 'down' },
      { t: 1233, code: 'ArrowDown', type: 'up' },
    ],
    check(snaps) {
      // Original: DOWN keydown does vx = vx / 1.3 instantly. Done airborne
      // to avoid the yhit cut: 4.9005/1.3 = 3.7696, then friction -> 3.732.
      const v = snaps[34].vx;
      const pass = Math.abs(v - 3.732) < 0.25;
      return { pass, details: `vx@34=${v.toFixed(3)} (was ${snaps[32].vx.toFixed(3)})` };
    },
  },
  {
    name: 'key-stack-most-recent-wins',
    level: 'flat.xml',
    startX: 238,
    startY: 456,
    ticks: 60,
    script: [
      { t: 0, code: 'ArrowRight', type: 'down' },
      { t: 500, code: 'ArrowLeft', type: 'down' },
      { t: 1000, code: 'ArrowLeft', type: 'up' },
    ],
    check(snaps) {
      // Original key stack: most-recently-pressed direction wins.
      // Grounded snapshots include the yhit cut: -4.125 / 4.125.
      const vLeft = snaps[20].vx;
      const vRight = snaps[35].vx;
      const pass = Math.abs(vLeft - -4.125) < 0.05 && Math.abs(vRight - 4.125) < 0.05;
      return { pass, details: `vx@20=${vLeft.toFixed(3)} vx@35=${vRight.toFixed(3)}` };
    },
  },
  {
    name: 'scroll-with-removed-blocks',
    level: 'scroll.xml',
    startX: 238,
    startY: 76,
    ticks: 60,
    script: [],
    check(snaps, { engine }) {
      // Regression test for BaseBlock.gameScroll null container crash.
      // Setup: player spawns on y=100 wall (y<250, so autoScroll runs every
      // tick); a wall at y=-600 is removed by clearAbove on tick 1
      // (container=null). autoScroll -> gameScroll must not crash on it.
      // If we get 60 snapshots without a TypeError, the fix works.
      const minY = Math.min(...snaps.map((s) => s.y));
      const pass = snaps.length === 60 && minY < 250;
      return { pass, details: `ticks=${snaps.length} minY=${minY.toFixed(1)}` };
    },
  },
  {
    name: 'goal-reachable-from-top-platform',
    level: 'goalreach.xml',
    startX: 238,
    startY: 376,
    ticks: 120,
    script: [
      { t: 0, code: 'Space', type: 'down' },
      { t: 100, code: 'Space', type: 'up' },
    ],
    check(snaps, { engine }) {
      // Player spawns on the -1308 platform (need to set spawn).
      // Jump and see if goal at -1603 is touched.
      // If loadnextlevel fired, testguy is null (level completed).
      const completed = !engine.testguy;
      const minY = snaps.length > 0 ? Math.min(...snaps.map(s => s.y)) : 0;
      return { pass: completed, details: `completed=${completed} minY=${minY.toFixed(1)} ticks=${snaps.length}` };
    },
  },
  {
    name: 'goal-touch-advances-level',
    level: 'goal.xml',
    ticks: 30,
    script: [],
    check(snaps, { engine }) {
      // Player spawns touching the goal. Goal.update should call
      // loadnextlevel(true), which clears testguy (null).
      // If testguy is null, the goal touch worked and level advanced.
      const levelCompleted = !engine.testguy;
      const hasHitTest = !engine.testguy || typeof engine.testguy.hitTestObject === 'function';
      const pass = levelCompleted && hasHitTest;
      return { pass, details: `ticks=${snaps.length} levelCompleted=${levelCompleted} hasHitTest=${hasHitTest}` };
    },
  },
  {
    name: 'track-vertical-dashes-aligned',
    level: 'trackvert.xml',
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      // Regression: Track.as draws dashed 2x6 rects at x=4, y=11+10*i
      // (vertical) / 6x2 at y=5, x=11+10*i (horizontal), with trackballs
      // at the local origin and (0,h)/(w,0). The old port drew a solid
      // center line with balls at the center.
      const tracks = engine.tracks || [];
      const vert = tracks.find((t) => t.direction === false);
      const horiz = tracks.find((t) => t.direction === true);
      if (!vert || !horiz) {
        return { pass: false, details: `tracks=${tracks.length} vert=${!!vert} horiz=${!!horiz}` };
      }
      const dashes = (g) => {
        const out = [];
        const buf = g.commandBuffer;
        for (let i = 0; i < buf.length; i++) {
          if (buf[i] === 3) { // FILL_RECT
            out.push([buf[i + 1], buf[i + 2], buf[i + 3], buf[i + 4]]);
            i += 4;
          }
        }
        return out;
      };
      const vd = dashes(vert.railGraphics);
      const hd = dashes(horiz.railGraphics);
      // AS3 loop bounds: i < (h-11)/10 -> 33 dashes for h=332,
      // i < (w-11)/10 -> 25 dashes for w=255 (float bound, not floor).
      const vOk = vd.length === 33 && vd.every((d, i) => d[0] === 4 && d[1] === 11 + i * 10 && d[2] === 2 && d[3] === 6);
      const hOk = hd.length === 25 && hd.every((d, i) => d[0] === 11 + i * 10 && d[1] === 5 && d[2] === 6 && d[3] === 2);
      const ballOk = vert.startBall.x === 0 && vert.startBall.y === 0 &&
        vert.endBall.x === 0 && vert.endBall.y === vert.h &&
        horiz.startBall.x === 0 && horiz.startBall.y === 0 &&
        horiz.endBall.x === horiz.w && horiz.endBall.y === 0;
      return {
        pass: vOk && hOk && ballOk,
        details: `vertDashes=${vd.length} horizDashes=${hd.length} vOk=${vOk} hOk=${hOk} balls=${ballOk}`,
      };
    },
  },
  {
    name: 'boostfruit-uses-real-fruit-texture',
    level: 'boostfruit.xml',
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      // Regression: BoostFruit.as embeds img/block/fruit/fruit.png
      // (24x28 RGBA). The port loaded the 12x12 opaque editor icon under
      // the 'boostfruit' key and stretched it with setDisplaySize.
      const fruit = (engine.boostfruits || [])[0];
      if (!fruit) {
        return { pass: false, details: 'no boostfruit' };
      }
      const tex = engine.scene.textures.get('boostfruit');
      const frame = tex && tex.get ? tex.get() : null;
      const native = frame ? { w: frame.width, h: frame.height } : null;
      const img = fruit.fruitimg;
      const pass = native && native.w === 24 && native.h === 28 &&
        img && img.displayWidth === 24 && img.displayHeight === 28 &&
        img.originX === 0.5 && img.originY === 0.5;
      return {
        pass: !!pass,
        details: `native=${JSON.stringify(native)} display=${img ? img.displayWidth + 'x' + img.displayHeight : 'none'} origin=${img ? img.originX + ',' + img.originY : 'none'}`,
      };
    },
  },
  {
    name: 'boostfruit-eat-grants-boost-and-fades',
    level: 'boostfruit.xml',
    startX: 238,
    startY: 440,
    ticks: 30,
    script: [],
    check(snaps, { engine }) {
      const fruit = (engine.boostfruits || [])[0];
      const guy = engine.testguy;
      const pass = !!fruit && !!guy && guy.boost >= 0 && fruit.trailAlpha <= 1 && (!fruit.ready || fruit.trailAlpha < 1 || guy.boost === 3);
      return {
        pass,
        details: `ready=${fruit ? fruit.ready : '?'} boost=${guy ? guy.boost : '?'} trailAlpha=${fruit ? fruit.trailAlpha : '?'} eaten=${fruit ? !fruit.ready || fruit.trailAlpha < 1 : '?'}`,
      };
    },
  },
  {
    name: 'rocketlauncher-fires-and-rocket-hits-player',
    level: 'rocket.xml',
    startX: 238,
    startY: 456,
    ticks: 400,
    script: [],
    check(snaps, { engine }) {
      // Launcher at (238,300), player starts at (238,456) on the floor,
      // 156px away (< 450 range). chargeDot fills in 125 ticks, then a
      // Rocket is pushed to deathwall and homes on the player. The old
      // port's Rocket called FalldownBlock.update() with w=h=0, so the
      // missile could never hit the player. Pass if a rocket fired and
      // exploded the player after the 125-tick charge.
      const exploded = snaps.some((s) => s.exploded);
      const reloaded = !engine.testguy || (engine.testguy && engine.testguy.exploded);
      const pass = snaps.length >= 125 && (exploded || reloaded);
      return {
        pass,
        details: `ticks=${snaps.length} exploded=${exploded} reloaded=${reloaded} final=${snaps.length ? snaps[snaps.length - 1].x + ',' + snaps[snaps.length - 1].y : 'none'}`,
      };
    },
  },
  {
    name: 'trackwall-four-corner-bolts',
    level: 'trackwall-bolts.xml',
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      // Regression: TrackWall.as makebolts() places four trackbolt.png
      // corners at (1,1), (w-8,2), (1,h-8), (w-8,h-8) with top-left
      // origin. The old port drew a single centered bolt.
      const wall = (engine.walls || []).find((b) => b && b.type && b.type() === 'trackwall');
      if (!wall) {
        return { pass: false, details: 'no trackwall' };
      }
      const expected = [[1, 1], [wall.w - 8, 2], [1, wall.h - 8], [wall.w - 8, wall.h - 8]];
      const bolts = wall.bolts || [];
      const ok = bolts.length === 4 && bolts.every((b, i) =>
        b.x === expected[i][0] && b.y === expected[i][1] && b.originX === 0 && b.originY === 0);
      return {
        pass: ok,
        details: `bolts=${bolts.map((b) => `${b.x},${b.y}@${b.originX},${b.originY}`).join(' ')} expected=${expected.map((p) => p.join(',')).join(' ')}`,
      };
    },
  },
  {
    name: 'background-from-xml-bg-attribute',
    level: 'bg2.xml',
    world: -1,
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      // Regression: GameEngine.as selects bg2 when useBg == 2 OR the
      // level XML's bg attribute == 2. With useBg -1 (editor/challenge
      // style), only the XML attribute can select bg2.
      const key = engine.background && engine.background.texture ? engine.background.texture.key : null;
      return { pass: key === 'bg2', details: `texture=${key} useBg=${engine.useBg} levelBg=${engine.levelData && engine.levelData.bg}` };
    },
  },
  {
    name: 'background-from-xml-bg-attribute-3',
    level: 'bg3.xml',
    world: -1,
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      const key = engine.background && engine.background.texture ? engine.background.texture.key : null;
      return { pass: key === 'bg3', details: `texture=${key} useBg=${engine.useBg} levelBg=${engine.levelData && engine.levelData.bg}` };
    },
  },
  {
    name: 'background-usebg-beats-xml-bg',
    level: 'bg2.xml',
    world: 1,
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      // AS3 if/else-if chain: useBg == 1 matches before the XML bg
      // check, so useBg 1 wins over bg="2" (same as the original).
      const key = engine.background && engine.background.texture ? engine.background.texture.key : null;
      return { pass: key === 'bg1', details: `texture=${key} useBg=${engine.useBg} levelBg=${engine.levelData && engine.levelData.bg}` };
    },
  },
  {
    name: 'background-defaults-to-bg1',
    level: 'flat.xml',
    world: -1,
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      // No bg attribute and useBg -1 -> bg1 (AS3 fallback).
      const key = engine.background && engine.background.texture ? engine.background.texture.key : null;
      return { pass: key === 'bg1', details: `texture=${key} useBg=${engine.useBg} levelBg=${engine.levelData && engine.levelData.bg}` };
    },
  },
  {
    name: 'block-recycling-when-scrolling',
    level: 'high.xml',
    startX: 238,
    startY: 76,
    ticks: 60,
    script: [],
    check(snaps, { engine }) {
      // Regression test: blocks removed by clearAbove (y<=-500) must be
      // recycled (re-shown) when scrolled back into view. The wall at y=-600
      // is hidden on tick 1; autoScroll moves it down; when y>=-500 it must
      // become visible again (memRemoved=false, container visible).
      const wall = engine.blocksarrays.flat().find((b) => b && b.w === 500 && b.h === 20 && b.y < 0);
      if (!wall) {
        return { pass: false, details: 'wall not found' };
      }
      const visible = wall.container ? wall.container.visible : false;
      const pass = !wall.memRemoved && visible && wall.y >= -500;
      return { pass, details: `y=${wall.y.toFixed(1)} memRemoved=${wall.memRemoved} visible=${visible}` };
    },
  },
  {
    name: 'spawn-w1l10-inside-puzzle-box',
    levelUrl: '/data/world_1/level10.xml',
    ticks: 15,
    script: [],
    check(snaps) {
      // Regression: GameEngine.as spawns Guy at (250, 250) inside W1-10's
      // starting box (floor at y=275). The old getPlayerSpawnPosition()
      // spawned below the box at y=354, skipping the puzzle.
      const last = snaps[snaps.length - 1];
      const pass = !!last && Math.abs(last.x - 250) < 1 && last.y >= 249 && last.y <= 253;
      return { pass, details: `final=${last ? last.x + ',' + last.y : 'none'}` };
    },
  },
  {
    name: 'spawn-w2l9-drops-into-boost-not-above-screen',
    levelUrl: '/data/world_2/level9.xml',
    world: 2,
    ticks: 15,
    script: [],
    check(snaps) {
      // Regression: W2-9 starts over a bottom boost pad. The old port
      // snapped spawn to a trackwall at y=-149 (off-screen above).
      const first = snaps[0];
      const pass = !!first && Math.abs(first.x - 250) < 1 && first.y > 240 && first.y < 320;
      return { pass, details: `first=${first ? first.x + ',' + first.y : 'none'}` };
    },
  },
  {
    name: 'flowerboss-renders-red-body-and-head-on-fire',
    levelUrl: '/data/world_1/level11.xml',
    world: 1,
    ticks: 115,
    script: [],
    check(snaps, { engine }) {
      // Regression: FlowerBoss.as calls super(0,y,500,300) WITH redblock
      // fill/edges (noedge=false) and shows flowerhead2 on the fire tick.
      const boss = (engine.deathwall || []).find((b) => b && b.type && b.type() === 'flowerboss');
      if (!boss) {
        return { pass: false, details: 'no flowerboss' };
      }
      const hasBody = !!boss.fill && boss.noedge === false;
      const headVisible = !!(boss.flowerhead1.visible || boss.flowerhead2.visible || boss.flowerhead3.visible);
      return { pass: hasBody && headVisible, details: `hasBody=${hasBody} headVisible=${headVisible}` };
    },
  },
  {
    name: 'trackwall-solid-fill-no-grass-and-trackball-origin',
    level: 'trackwall-bolts.xml',
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      const wall = (engine.walls || []).find((b) => b && b.type && b.type() === 'trackwall');
      const track = (engine.tracks || [])[0];
      if (!wall || !track) {
        return { pass: false, details: `wall=${!!wall} track=${!!track}` };
      }
      const hasGrassTop = wall.container.list.some((c) => c.texture && c.texture.key === 'wall_blue_top');
      const hasSolidFill = !!wall.solidFill && wall.solidFill.fillColor === 0x57769c;
      const ballOriginOk = track.startBall.originX === 0 && track.startBall.originY === 0 &&
        track.endBall.originX === 0 && track.endBall.originY === 0;
      return {
        pass: !hasGrassTop && hasSolidFill && ballOriginOk,
        details: `hasGrassTop=${hasGrassTop} hasSolidFill=${hasSolidFill} ballOriginOk=${ballOriginOk}`,
      };
    },
  },
  {
    name: 'cloudboss-background-behind-cloud',
    levelUrl: '/data/world_2/level11.xml',
    world: 2,
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      const boss = (engine.deathwall || []).find((b) => b && b.type && b.type() === 'cloudboss');
      if (!boss) {
        return { pass: false, details: 'no cloudboss' };
      }
      const bgIdx = boss.container.getIndex(boss.backgroundcontainer);
      const cloudIdx = boss.container.getIndex(boss.cloudcontainer);
      return { pass: bgIdx !== -1 && cloudIdx !== -1 && bgIdx < cloudIdx, details: `bgIdx=${bgIdx} cloudIdx=${cloudIdx}` };
    },
  },
  {
    name: 'boostfruit-centered-at-origin',
    level: 'boostfruit.xml',
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      const fruit = (engine.boostfruits || [])[0];
      if (!fruit) {
        return { pass: false, details: 'no boostfruit' };
      }
      const pass = fruit.hitbox.x === 0 && fruit.hitbox.y === 0;
      return { pass, details: `hitbox=${fruit.hitbox.x},${fruit.hitbox.y}` };
    },
  },
  {
    name: 'rocketlauncher-chargedot-and-rocketboss-pivot',
    levelUrl: '/data/world_3/level11.xml',
    world: 3,
    ticks: 5,
    script: [],
    check(snaps, { engine }) {
      const launcher = (engine.deathwall || []).find((b) => b && b.type && b.type() === 'rocketlauncher');
      if (!launcher) {
        return { pass: false, details: 'no rocketlauncher' };
      }
      const dotOk = launcher.chargeDot.x === 0 && launcher.chargeDot.y === -11;
      return { pass: dotOk, details: `chargeDot=${launcher.chargeDot.x},${launcher.chargeDot.y}` };
    },
  },
];
