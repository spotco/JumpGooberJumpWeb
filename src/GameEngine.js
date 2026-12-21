// GameEngine.js - First Phaser runtime skeleton.
// Mirrors core/GameEngine.as.

import LevelXmlParser from './LevelXmlParser.js';
import Wall from './blocks/Wall.js';
import FalldownBlock from './blocks/FalldownBlock.js';
import Goal from './blocks/Goal.js';
import Textdisplay from './blocks/Textdisplay.js';
import Boost from './blocks/Boost.js';
import BoostFruit from './blocks/BoostFruit.js';
import Track from './blocks/Track.js';
import TrackWall from './blocks/TrackWall.js';
import ActivateTrackWall from './blocks/ActivateTrackWall.js';
import TrackBlade from './blocks/TrackBlade.js';
import RocketLauncher from './blocks/RocketLauncher.js';
import LaserLauncher from './blocks/LaserLauncher.js';
import BossActivate from './blocks/BossActivate.js';
import FlowerBoss from './blocks/FlowerBoss.js';
import CloudBoss from './blocks/CloudBoss.js';
import RocketBoss from './blocks/RocketBoss.js';
import Guy from './core/Guy.js';

export default class GameEngine {
    // Fixed logic tick mirroring the original's Timer(30) = 33.3ms.
    // (The tuned escape hatch steps at 60fps; see update().)
    static LOGIC_TICK_MS = 1000 / 30;
    static CLEAR_ABOVE_MARGIN = -400;
    static CLEAR_BELOW_MARGIN = 1000;
    static OFFSCREEN_LEFT = -64;
    static OFFSCREEN_RIGHT = 564;
    static OFFSCREEN_TOP = -220;
    static OFFSCREEN_BOTTOM = 620;
    static DEFAULT_PLAYER_X = 238;
    static DEFAULT_PLAYER_Y = 400;

    constructor(scene, options) {
        this.scene = scene;
        this.main = scene;
        this.curfunction = options.curfunction || null;
        this.clvlxml = options.clvlxml;
        this.displayname = options.name || 'Untitled Level';
        this.usebackbutton = Boolean(options.usebackbutton);
        this.useBg = options.useBg || 1;
        this.hasskip = options.hasskip !== false;
        this.deathcount = options.deathcount || 0;
        this.sceneData = options.sceneData || null;

        this.deathwall = [];
        this.bulletsreuse = [];
        this.particlesreuse = [];
        this.rocketparticlesreuse = [];
        this.bgcounter = 0;
        this.boostlist = [];
        this.textdisplays = [];
        this.walls = [];
        this.goals = [];
        this.boostfruits = [];
        this.tracks = [];
        this.particles = [];
        this.particlesreuse = [];
        this.rocketparticlesreuse = [];
        this.bulletsreuse = [];
        this.otherblocks = [];
        this.blocksarrays = [
            this.walls,
            this.goals,
            this.deathwall,
            this.boostlist,
            this.textdisplays,
            this.boostfruits,
            this.tracks,
            this.particles,
        ];

        this.currenty = 0;
        this.bg_y = -940;
        this.game_time = 0;
        this.prev_time = 0;
        this.ispaused = false;
        this.kill = false;
        this.cleared = false;
        this.pendingReload = false;
        this.pendingLevelAdvance = false;
        this.pendingLevelAdvanceHitGoal = false;
        this.debugScrollSpeed = 0;
        this.justWallJumped = false;
        this.testguy = null;
        this.storekey = [];
        this.jumpUnpressed = true;
        this.tickAccumulator = 0;
        this.e2eManualStep = false;
        this.inputx = 0;
        this.inputy = 0;
        this.inputRecording = null;
        this.inputRecordStart = 0;
        this.tickCount = 0;
        this.keyState = {
            ArrowLeft: false,
            ArrowRight: false,
            ArrowUp: false,
            ArrowDown: false,
            Space: false,
        };
        this.keyDownHandler = this.onKeyPress.bind(this);
        this.keyUpHandler = this.onKeyUp.bind(this);
        this.parser = new LevelXmlParser();

        this.rootContainer = scene.add.container(0, 0);
        // Mirrors GameEngine.as: useBg == N or the level XML's bg attribute
        // == N selects bgN; anything else (including useBg -1) falls back
        // to bg1. The XML attribute is only known after parsing, so the
        // texture is resolved in loadfromXML() once parsedLevel.bg is read.
        this.background = scene.add.image(0, this.bg_y, this._backgroundKey()).setOrigin(0, 0);
        this.worldContainer = scene.add.container(0, 0);
        this.rootContainer.add([this.background, this.worldContainer]);
        this.createScrollRectMask();

        this.attachToCurrentFunction();
        this.loadfromXML(this.clvlxml);
        this.createPlayer();
        this.makeui();
        this.registerInputListeners();
    }

    // Background selection mirroring GameEngine.as: useBg == N or the
    // level XML's bg attribute == N selects bgN; otherwise bg1.
    _backgroundKey() {
        if (this.useBg === 1 || this.levelData?.bg === 1) {
            return 'bg1';
        }
        if (this.useBg === 2 || this.levelData?.bg === 2) {
            return 'bg2';
        }
        if (this.useBg === 3 || this.levelData?.bg === 3) {
            return 'bg3';
        }
        return 'bg1';
    }

    loadfromXML(clvlxml) {
        // GameEngine continues to consume the original level XML directly.
        const sourceName = this.displayname || 'unknown';
        const parsedLevel = this.parser.parse(clvlxml, sourceName);
        this.levelData = parsedLevel;
        this.displayname = parsedLevel.name;
        // Re-resolve now that the XML bg attribute is known (the
        // constructor's first guess only had useBg).
        if (this.background) {
            this.background.setTexture(this._backgroundKey());
        }

        if (parsedLevel.unsupported.length > 0) {
            console.warn(`[LevelXmlParser] Unsupported nodes in ${parsedLevel.sourceName}:`, parsedLevel.unsupportedCounts);
        }

        for (const record of parsedLevel.objects) {
            const block = this._createBlockFromRecord(record);
            if (!block) {
                continue;
            }
        }
    }

    _createBlockFromRecord(record) {
        switch (record.type) {
        case 'wall': {
            const wall = new Wall(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.walls.push(wall);
            return wall;
        }
        case 'deathwall': {
            const deathwall = new FalldownBlock(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.deathwall.push(deathwall);
            return deathwall;
        }
        case 'goal': {
            const goal = new Goal(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.goals.push(goal);
            return goal;
        }
        case 'textfield': {
            const textdisplay = new Textdisplay(this.scene, this.worldContainer, record.x, record.y, record.text);
            this.textdisplays.push(textdisplay);
            return textdisplay;
        }
        case 'boost': {
            const boost = new Boost(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.boostlist.push(boost);
            return boost;
        }
        case 'boostfruit': {
            const boostfruit = new BoostFruit(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.boostfruits.push(boostfruit);
            return boostfruit;
        }
        case 'track': {
            const track = new Track(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.tracks.push(track);
            return track;
        }
        case 'trackwall': {
            const trackwall = new TrackWall(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.walls.push(trackwall);
            return trackwall;
        }
        case 'activatetrackwall': {
            const activator = new ActivateTrackWall(this.scene, this.worldContainer, record.x, record.y, record.width, record.height);
            this.walls.push(activator);
            return activator;
        }
        case 'trackblade': {
            const trackblade = new TrackBlade(this.scene, this.worldContainer, record.x, record.y);
            this.deathwall.push(trackblade);
            return trackblade;
        }
        case 'rocketlauncher': {
            const rocketlauncher = new RocketLauncher(this.scene, this.worldContainer, record.x, record.y);
            this.deathwall.push(rocketlauncher);
            return rocketlauncher;
        }
        case 'laserlauncher': {
            const laserlauncher = new LaserLauncher(this.scene, this.worldContainer, record.x, record.y, record.dir);
            this.deathwall.push(laserlauncher);
            return laserlauncher;
        }
        case 'bossactivate': {
            const bossactivate = new BossActivate(this.scene, this.worldContainer, record.x, record.y, record.width, record.height, record.hp, record.explode);
            this.particles.push(bossactivate);
            return bossactivate;
        }
        case 'flowerboss': {
            const flowerboss = new FlowerBoss(this.scene, this.worldContainer, record.x, record.y);
            this.deathwall.push(flowerboss);
            return flowerboss;
        }
        case 'cloudboss': {
            const cloudboss = new CloudBoss(this.scene, this.worldContainer, record.x, record.y);
            this.deathwall.push(cloudboss);
            return cloudboss;
        }
        case 'rocketboss': {
            const rocketboss = new RocketBoss(this.scene, this.worldContainer, record.x, record.y);
            this.deathwall.push(rocketboss);
            return rocketboss;
        }
        default:
            return null;
        }
    }

    makeui() {
        // HUD redesign (Astra spec section 4): two dark surfaces — a
        // top-right statistics panel and a bottom control bar — with a
        // centered pause card. All callbacks/behavior are unchanged.
        this.uiContainer = this.scene.add.container(0, 0);

        // Pause dimmer + card, built first so every control stays above it.
        this.pausedcover = this.scene.add.container(0, 0);
        this.pausedcoverbg = this.scene.add.rectangle(250, 260, 500, 520, 0x15172a, 0.62);
        const pauseCard = this.scene.add.graphics();
        pauseCard.fillStyle(0xfff9e9, 1);
        pauseCard.fillRoundedRect(92, 200, 316, 120, 20);
        pauseCard.lineStyle(2, 0x202440, 1);
        pauseCard.strokeRoundedRect(93, 201, 314, 118, 19);
        this.pausedcovertext = this.scene.add.text(250, 234, 'PAUSED', {
            fontFamily: 'Bienvenu, Arial, sans-serif',
            fontSize: '32px',
            color: '#202440',
        }).setOrigin(0.5, 0.5);
        this.pausedcoverhelp = this.scene.add.text(250, 276, 'Press P or Esc to resume', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#202440',
        }).setOrigin(0.5, 0.5);
        this.pausedcoverhelp2 = this.scene.add.text(250, 298, 'or click the play button below.', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            color: '#4b536d',
        }).setOrigin(0.5, 0.5);
        this.pausedcover.add([this.pausedcoverbg, pauseCard, this.pausedcovertext, this.pausedcoverhelp, this.pausedcoverhelp2]);
        this.pausedcover.setVisible(false);

        // Statistics panel (236,8,256,24): separate label/value objects
        // so digits never shift the labels.
        const statsBg = this.scene.add.graphics();
        statsBg.fillStyle(0x202440, 1);
        statsBg.fillRoundedRect(236, 8, 256, 24, 8);
        statsBg.lineStyle(2, 0xffe339, 1);
        statsBg.strokeRoundedRect(237, 9, 254, 22, 7);
        this.statsBg = statsBg;
        this.timeLabel = this.scene.add.text(244, 20, 'TIME', {
            fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#8be6cf',
        }).setOrigin(0, 0.5);
        this.timeValue = this.scene.add.text(372, 20, '0:00:000', {
            fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#ffffff',
        }).setOrigin(1, 0.5);
        this.statsDivider = this.scene.add.rectangle(380, 20, 2, 16, 0xffffff, 0.3);
        this.deathsLabel = this.scene.add.text(388, 20, 'DEATHS', {
            fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#8be6cf',
        }).setOrigin(0, 0.5);
        this.deathsValue = this.scene.add.text(484, 20, '0', {
            fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#ffffff',
        }).setOrigin(1, 0.5);
        // Back-compat alias used by updateUiText() callers/tests.
        this.toprighttext = this.timeValue;

        // Bottom control bar (8,464,484,32).
        const barBg = this.scene.add.graphics();
        barBg.fillStyle(0x202440, 1);
        barBg.fillRoundedRect(8, 464, 484, 32, 8);
        barBg.lineStyle(2, 0xffe339, 1);
        barBg.strokeRoundedRect(9, 465, 482, 30, 7);
        this.leveldisplay = this.scene.add.text(16, 480, this.displayname, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#ffe339',
        }).setOrigin(0, 0.5);
        this.helptext = this.scene.add.text(116, 480, 'PgUp/Dn scroll · P/Esc pause', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '12px',
            color: '#ffffff',
        }).setOrigin(0, 0.5);

        this.menubutton = this.makeUiButton(this.usebackbutton ? 'btn_back' : 'btn_menu', 300, 469, () => {
            this.handleMenuButton();
        });
        this.skipbutton = null;
        if (this.hasskip) {
            this.skipbutton = this.makeUiButton('btn_skip', 348, 469, () => {
                this.handleSkipButton();
            });
        }
        this.mutebutton = this.makeUiButton(this.getMuteButtonTexture(), 396, 469, () => {
            this.handleMuteButton();
        });
        this.pausebutton = this.makeUiButton('btn_pause', 444, 469, () => {
            this.togglePause();
        });

        this.uiContainer.add([
            this.pausedcover,
            statsBg,
            this.timeLabel,
            this.timeValue,
            this.statsDivider,
            this.deathsLabel,
            this.deathsValue,
            barBg,
            this.leveldisplay,
            this.helptext,
            this.menubutton,
            this.mutebutton,
            this.pausebutton,
        ]);
        if (this.skipbutton) {
            this.uiContainer.add(this.skipbutton);
        }
        this.uiContainer.setDepth(1000);
        this.updateUiText();
    }

    update(_time, delta) {
        if (this.cleared) {
            return;
        }

        this.attachToCurrentFunction();

        if (this.prev_time === 0) {
            this.prev_time = _time;
        }
        const frameDelta = Math.max(0, Math.min(100, delta || (_time - this.prev_time)));
        this.frameDeltaSeconds = frameDelta / 1000;
        this.prev_time = _time;

        if (this.ispaused) {
            this.updateUiText();
            this.moveUiToFront();
            return;
        }

        this.game_time += frameDelta;
        this.updateUiText();

        if (this.e2eManualStep) {
            // E2E harness (test/e2e/) drives tick() manually.
            return;
        }

        // Fixed-timestep logic: the original stepped update() on a Timer(30).
        const tickMs = Guy.USE_TUNED_JUMP ? 1000 / 60 : GameEngine.LOGIC_TICK_MS;
        this.tickAccumulator += frameDelta;
        let steps = 0;
        while (this.tickAccumulator >= tickMs && steps < 5 && !this.cleared) {
            this.tickAccumulator -= tickMs;
            steps += 1;
            if (this.tick()) {
                return;
            }
        }
        if (steps === 5) {
            this.tickAccumulator = 0;
        }
        this.moveUiToFront();
    }

    // tick() - one fixed logic step, mirroring the original's update(e:TimerEvent).
    // Returns true when the level ended during this tick.
    tick() {
        if (typeof window !== 'undefined' && window.__e2eDebug) {
            console.log('[tick] testguy=' + (this.testguy ? this.testguy.x + ',' + this.testguy.y : 'null') +
                ' pendingReload=' + this.pendingReload + ' kill=' + this.kill);
        }
        if (this.pendingReload) {
            this.reload();
            return true;
        }

        if (this.pendingLevelAdvance) {
            this.loadnextlevel(this.pendingLevelAdvanceHitGoal);
            return true;
        }

        // Mirrors Flash FalldownBlock.guyhit(): g.timer.stop() freezes the
        // world while Guy.explode() runs its 36-tick (1200ms) animation,
        // then Guy.updateExplosion() calls queueReload().
        if (this.kill) {
            if (this.testguy && this.testguy.exploded && typeof this.testguy.updateExplosion === 'function') {
                this.testguy.updateExplosion(this);
                return false;
            }
            this.reload();
            return true;
        }

        if (!Guy.USE_TUNED_JUMP) {
            this.inputStackMove(); // per-tick key-stack handling, mirrors GameEngine.as
            // NOTE: the original assigns justWallJumped inside inputStackMove
            // and clears it on the very next line, so guy.update always
            // observed false. Mirrored exactly.
            this.justWallJumped = false;
        }

        if (this.checkOffScreenDeath()) {
            return false;
        }

        if (this.testguy && this.testguy.activated !== false && typeof this.testguy.update === 'function') {
            const playerHandled = this.testguy.update(this.walls, this.justWallJumped);
            this.justWallJumped = false;
            if (playerHandled === true || this.pendingReload || this.pendingLevelAdvance) {
                if (this.pendingReload) {
                    this.reload();
                } else if (this.pendingLevelAdvance) {
                    this.loadnextlevel(this.pendingLevelAdvanceHitGoal);
                }
                return true;
            }
        }

        this.tickCount++;
        this.soundfadein();
        this.updateRecTimer();

        for (const blockArray of this.blocksarrays) {
            for (let bi = 0; bi < blockArray.length; bi++) {
                const block = blockArray[bi];
                if (!block || block.activated === false) {
                    continue;
                }

                // Mirrors GameEngine.as: full update() only in y-window;
                // simpleupdate() for blocks far above.
                if (!block.memRemoved && block.y > -500 && block.y < 1000) {
                    if (typeof block.update === 'function') {
                        const shouldReturn = block.update(this);
                        if (shouldReturn === true || this.pendingReload || this.pendingLevelAdvance || this.kill) {
                            if (this.pendingReload) {
                                this.reload();
                                return true;
                            }
                            if (this.pendingLevelAdvance) {
                                this.loadnextlevel(this.pendingLevelAdvanceHitGoal);
                                return true;
                            }
                            if (this.kill) {
                                // Hazard hit: world freezes here while Guy's explode animation plays.
                                return false;
                            }
                            return true;
                        }
                    }
                } else if (block.y <= -500) {
                    if (typeof block.simpleupdate === 'function') {
                        block.simpleupdate(this);
                    }
                }
                this.clearAbove(block);
                if (this.clearBelow(block, blockArray, bi)) {
                    bi--;
                }
            }
        }

        this.autoScroll();
        if (this.debugScrollSpeed !== 0) {
            this.gameScroll(this.debugScrollSpeed);
        }

        if (this.pendingReload) {
            this.reload();
            return true;
        }

        return false;
    }

    autoScroll() {
        // Mirrors GameEngine.as gameScroll(): called every tick; scrolls the
        // world when the player climbs above y=250.
        if (!this.testguy || this.testguy.memRemoved) {
            return;
        }
        const scrollSpd = Guy.roundDec((250 - this.testguy.y) / 9, 1);
        if (this.testguy.y < 250) {
            this.bgcounter++;
            if (this.bgcounter > 0 && this.bg_y < -1) {
                this.bg_y += scrollSpd / 3;
                this.bgcounter = 0;
            }
            this.calcBgScrollRect();
            this.gameScroll(scrollSpd);
        }
        if (this.bg_y > 0) {
            this.bg_y = 0;
        }
    }

    calcBgScrollRect() {
        // Mirrors calc_bg_scroll_rect(): pans the background with the camera.
        if (this.background) {
            this.background.y = this.bg_y;
        }
    }

    soundfadein() {
        const main = typeof window !== 'undefined' ? window.jumpDieCreateMain : null;
        if (main && main.soundManager && typeof main.soundManager.soundfadein === 'function') {
            main.soundManager.soundfadein();
        }
    }

    gameScroll(scroll_spd) {
        if (this.testguy && !this.testguy.memRemoved && this.testguy.activated !== false) {
            this.testguy.gameScroll(scroll_spd);
        }

        for (const blockArray of this.blocksarrays) {
            for (const block of blockArray) {
                block.gameScroll(scroll_spd);
            }
        }

        this.currenty += scroll_spd;
        if (this.debugScrollSpeed !== 0) {
            this.bg_y = Math.min(0, this.bg_y + scroll_spd / 3);
            this.background.y = this.bg_y;
        }
    }

    createScrollRectMask() {
        this.scrollRectGraphics = this.scene.add.graphics();
        this.scrollRectGraphics.fillStyle(0xffffff, 1);
        this.scrollRectGraphics.fillRect(0, 0, 500, 520);
        this.scrollRectMask = this.scrollRectGraphics.createGeometryMask();
        this.rootContainer.setMask(this.scrollRectMask);
        this.scrollRectGraphics.setVisible(false);
    }

    createPlayer() {
        const spawn = this.getPlayerSpawnPosition();
        this.testguy = new Guy(this.scene, this.worldContainer, spawn.x, spawn.y);
    }

    getPlayerSpawnPosition() {
        const spawnX = GameEngine.DEFAULT_PLAYER_X;
        let spawnY = GameEngine.DEFAULT_PLAYER_Y;
        const hitboxLeft = spawnX + Guy.HITBOX_OFFSET_X;
        const hitboxRight = hitboxLeft + Guy.HITBOX_WIDTH;
        let bestFloor = null;

        for (const wall of this.walls) {
            if (!wall || wall.memRemoved || wall.activated === false) {
                continue;
            }

            const wallLeft = wall.x;
            const wallRight = wall.x + wall.w;
            if (hitboxRight <= wallLeft || hitboxLeft >= wallRight) {
                continue;
            }

            if (wall.y > 500) {
                continue;
            }

            if (!bestFloor || wall.y > bestFloor.y) {
                bestFloor = wall;
            }
        }

        if (bestFloor) {
            spawnY = bestFloor.y - Guy.HITBOX_OFFSET_Y - Guy.HITBOX_HEIGHT;
        }

        return { x: spawnX, y: spawnY };
    }

    registerInputListeners() {
        if (!this.scene || !this.scene.input || !this.scene.input.keyboard) {
            return;
        }

        this.scene.input.keyboard.on('keydown', this.keyDownHandler);
        this.scene.input.keyboard.on('keyup', this.keyUpHandler);
    }

    setDebugScrollSpeed(scrollSpeed) {
        this.debugScrollSpeed = scrollSpeed;
    }

    attachToCurrentFunction() {
        if (!this.curfunction || typeof this.curfunction !== 'object') {
            return;
        }

        this.curfunction.currentGame = this;
        this.curfunction.currentgame = this;
        // Keep the current function pointed at the ACTIVE scene. It caches
        // main.scene at construction (often the MenuScene), but gameplay runs
        // in GameScene — without this, post-level screens (level complete)
        // are added to an inactive scene and the player sees a black screen.
        this.curfunction.scene = this.scene;
    }

    updateUiText() {
        if (!this.timeValue) {
            return;
        }
        this.timeValue.setText(GameEngine.gettimet(this.game_time));
        if (this.deathsValue) {
            this.deathsValue.setText(String(this.deathcount));
        }
        if (this.helptext) {
            this.helptext.setText(this.ispaused ? 'PgUp/Dn scroll · P/Esc resume' : 'PgUp/Dn scroll · P/Esc pause');
        }
        // Baseline layout is fixed (spec 4.3): TIME label at 244, time
        // value right edge at 372, divider at 380-382, DEATHS label at
        // 388, death count right edge at 484. Labels/divider never move
        // with the digits. Only when a value exceeds its allocation
        // (e.g. 10:00:000, 4-digit deaths) does the panel expand
        // leftward from x=492, shifting the whole group together.
        if (this.statsBg && this.deathsValue) {
            const timeW = this.timeValue.width;
            const deathsW = this.deathsValue.width;
            const needed = 8 + 34 + 8 + Math.max(timeW, 90) + 8 + 2 + 8 + 52 + 8 + Math.max(deathsW, 40) + 8;
            const width = Math.max(256, needed);
            const left = 492 - width;
            this.statsBg.clear();
            this.statsBg.fillStyle(0x202440, 1);
            this.statsBg.fillRoundedRect(left, 8, width, 24, 8);
            this.statsBg.lineStyle(2, 0xffe339, 1);
            this.statsBg.strokeRoundedRect(left + 1, 9, width - 2, 22, 7);
            const shift = left - 236;
            this.timeLabel.setX(244 + shift);
            this.timeValue.setX(372 + shift);
            if (this.statsDivider) {
                this.statsDivider.setX(380 + shift);
            }
            this.deathsLabel.setX(388 + shift);
            this.deathsValue.setX(484 + shift);
        }
    }

    makeUiButton(texture, x, y, callback) {
        const button = this.scene.add.image(x, y, texture)
            .setOrigin(0, 0)
            .setInteractive(
                new Phaser.Geom.Rectangle(-2, -3, 46, 28),
                Phaser.Geom.Rectangle.Contains,
                { useHandCursor: true },
            );
        button.on('pointerdown', () => {
            button.setY(y + 1);
            this.scene.time.delayedCall(80, () => {
                if (button.active) {
                    button.setY(y);
                }
            });
            callback();
        });
        button.on('pointerover', () => {
            button.setAlpha(0.85);
        });
        button.on('pointerout', () => {
            button.setAlpha(1);
        });
        return button;
    }

    getMuteButtonTexture() {
        const main = window.jumpDieCreateMain;
        return main && main.mute ? 'btn_soundoff' : 'btn_soundon';
    }

    handleMenuButton() {
        if (this.curfunction && this.usebackbutton && typeof this.curfunction.destroy === 'function') {
            this.clear();
            this.curfunction.destroy();
            return;
        }

        this.clear();
        this.scene.scene.start('MenuScene');
    }

    handleSkipButton() {
        this.pendingLevelAdvance = true;
        this.pendingLevelAdvanceHitGoal = false;
    }

    handleMuteButton() {
        const main = window.jumpDieCreateMain;
        if (!main) {
            return;
        }

        main.setMute(!main.mute);
        this.mutebutton.setTexture(this.getMuteButtonTexture());
    }

    togglePause(forceState = null) {
        const nextState = forceState == null ? !this.ispaused : Boolean(forceState);
        if (this.ispaused === nextState) {
            return;
        }

        this.ispaused = nextState;
        this.pausedcover.setVisible(this.ispaused);
        this.pausebutton.setTexture(this.ispaused ? 'btn_unpause' : 'btn_pause');
        if (window.jumpDieCreateMain) {
            window.jumpDieCreateMain.playsfx(this.ispaused ? 'pause' : 'unpause');
        }
    }

    checkOffScreenDeath() {
        if (!this.testguy || this.testguy.memRemoved || this.testguy.activated === false) {
            return false;
        }

        if (this.testguy.exploded) {
            return false;
        }

        const px = typeof this.testguy.x === 'number' ? this.testguy.x : 0;
        const py = typeof this.testguy.y === 'number' ? this.testguy.y : 0;

        // Mirrors GameEngine.as: x < -25 || x > 525 || y > 505 || y < -300.
        // Original plays fallsound ONLY and reloads (no explode sound or animation).
        if (px < -25 || px > 525 || py > 505 || py < -300) {
            const main = typeof window !== 'undefined' ? window.jumpDieCreateMain : null;
            if (main && typeof main.playsfx === 'function') {
                main.playsfx('fall');
            }
            // Mark exploded=true (without calling explode()) so e2e harness
            // detects offscreen death without playing the explode SFX/anim.
            this.testguy.exploded = true;
            this.queueReload();
            return true;
        }

        return false;
    }

    moveUiToFront() {
        if (!this.uiContainer || !this.scene || !this.scene.children) {
            return;
        }

        // Mirrors GameEngine.as moveUiToFront(): bosses in deathwall come
        // forward (in array order), then the player, then UI on top.
        const bringForward = (obj) => {
            if (!obj) {
                return;
            }
            if (obj.parentContainer) {
                obj.parentContainer.bringToTop(obj);
            } else {
                this.scene.children.bringToTop(obj);
            }
        };
        for (const b of this.deathwall) {
            if (!b || b.memRemoved || !b.container) {
                continue;
            }
            const t = typeof b.type === 'function' ? b.type() : '';
            if (t === 'flowerboss' || t === 'bullet' || t === 'cloudboss' || t === 'rocketboss') {
                bringForward(b.container);
            }
        }
        if (this.testguy && this.testguy.container) {
            bringForward(this.testguy.container);
        }
        this.scene.children.bringToTop(this.uiContainer);
    }

    startRecording(levelName) {
        // Opt-in input recorder for e2e replay. Captures key time series
        // in the same format as test/e2e/tests.js scripts.
        const guy = this.testguy;
        this.inputRecording = {
            name: 'recording-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-'),
            level: levelName || (this.sceneData && this.sceneData.name) || 'unknown',
            world: this.world || 1,
            levelNum: this.level || 1,
            startTick: this.tickCount,
            startX: guy ? guy.x : 0,
            startY: guy ? guy.y : 0,
            events: [],
        };
        this.inputRecordStart = performance.now();
        console.log('[recorder] Started recording: ' + this.inputRecording.name + ' at tick ' + this.tickCount);
        this.updateRecUI();
    }

    updateRecUI() {
        // Recording UI lives in the web page (index.html), which polls
        // engine.inputRecording. Nothing to update in the game canvas.
    }

    updateRecTimer() {
        // Recording indicator/timer live in the web page now (index.html).
    }

    stopRecording() {
        if (!this.inputRecording) {
            return null;
        }
        const rec = this.inputRecording;
        rec.durationMs = performance.now() - this.inputRecordStart;
        rec.totalTicks = this.tickCount - (rec.startTick || 0);
        rec.gameVersion = '1.0';
        this.inputRecording = null;
        console.log('[recorder] Stopped. ' + rec.events.length + ' events over ' + Math.round(rec.durationMs) + 'ms');
        this.updateRecUI();
        return rec;
    }

    downloadRecording() {
        const rec = this.stopRecording();
        if (!rec) {
            console.log('[recorder] No active recording');
            return;
        }
        const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = rec.name + '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        console.log('[recorder] Downloaded: ' + rec.name + '.json');
    }

    _recordInput(code, type) {
        if (!this.inputRecording) {
            return;
        }
        // Only record gameplay keys (not UI shortcuts like P, F1, etc.)
        const gameplayKeys = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowUp', 'KeyW',
                              'ArrowDown', 'Space', 'Enter', 'KeyZ'];
        if (!gameplayKeys.includes(code)) {
            return;
        }
        // Use tick count (not wall-clock) for deterministic replay.
        // Wall-clock drifts from tick count under jank/throttling.
        this.inputRecording.events.push({
            tick: this.tickCount,
            code: code,
            type: type,
        });
    }

    onKeyPress(event) {
        if (this.cleared || !event || !event.code) {
            return;
        }

        this._recordInput(event.code, 'down');

        switch (event.code) {
        case 'F9':
            if (!event.repeat) {
                if (this.inputRecording) {
                    this.downloadRecording();
                } else {
                    this.startRecording();
                }
            }
            return;
        case 'KeyP':
            if (!event.repeat) {
                this.togglePause();
            }
            return;
        case 'PageUp':
            this.setDebugScrollSpeed(8);
            return;
        case 'PageDown':
            this.setDebugScrollSpeed(-8);
            return;
        case 'ArrowLeft':
        case 'KeyA':
        case 'ArrowRight':
        case 'KeyD':
        case 'ArrowUp':
        case 'KeyW':
        case 'ArrowDown':
        case 'Space':
        case 'Enter':
        case 'KeyZ':
            this.keyState[event.code] = true;
            this.updateKeyStack(event.code, true);
            if (Guy.USE_TUNED_JUMP && event.code === 'Space' && !event.repeat) {
                this.playjumpsound();
            }
            return;
        default:
            return;
        }
    }

    onKeyUp(event) {
        if (this.cleared || !event || !event.code) {
            return;
        }

        this._recordInput(event.code, 'up');

        switch (event.code) {
        case 'Escape':
            this.togglePause();
            return;
        case 'F1':
            this.handleMuteButton();
            return;
        case 'PageUp':
            this.setDebugScrollSpeed(this.keyState.PageDown ? -8 : 0);
            return;
        case 'PageDown':
            this.setDebugScrollSpeed(this.keyState.PageUp ? 8 : 0);
            return;
        case 'ArrowLeft':
        case 'KeyA':
        case 'ArrowRight':
        case 'KeyD':
        case 'ArrowUp':
        case 'KeyW':
        case 'ArrowDown':
        case 'Space':
        case 'Enter':
        case 'KeyZ':
            this.keyState[event.code] = false;
            this.updateKeyStack(event.code, false);
            return;
        default:
            return;
        }
    }

    updateKeyStack(inputCode, pressed) {
        // Key-event side of the key stack (mirrors onKeyPress/onKeyUp in
        // GameEngine.as). Per-tick movement reads the stack top.
        const existingIndex = this.storekey.indexOf(inputCode);
        if (pressed) {
            if (existingIndex !== -1) {
                this.storekey.splice(existingIndex, 1);
            }
            if (!this.isJumpKey(inputCode)) {
                this.storekey.push(inputCode);
            } else if (this.jumpUnpressed) {
                this.jumpUnpressed = false;
                this.storekey.push(inputCode);
            }
            if (inputCode === 'ArrowDown' && this.testguy) {
                this.testguy.vx = this.testguy.vx / 1.3;
            }
        } else if (existingIndex !== -1) {
            this.storekey.splice(existingIndex, 1);
        }
        if (this.isJumpKey(inputCode) && !pressed) {
            this.jumpUnpressed = true;
        }

        // Tuned-path compat: keep the old sampled input fields fresh.
        this.inputx = 0;
        if (this.keyState.ArrowLeft && !this.keyState.ArrowRight) {
            this.inputx = -1;
        } else if (this.keyState.ArrowRight && !this.keyState.ArrowLeft) {
            this.inputx = 1;
        }

        this.inputy = 0;
        if (this.keyState.ArrowUp && !this.keyState.ArrowDown) {
            this.inputy = -1;
        } else if (this.keyState.ArrowDown && !this.keyState.ArrowUp) {
            this.inputy = 1;
        }
    }

    isJumpKey(code) {
        return code === 'Space' || code === 'Enter' || code === 'ArrowUp' || code === 'KeyW' || code === 'KeyZ';
    }

    inputStackMove() { // move based on top key in keystack - mirrors GameEngine.as
        if (!this.testguy) {
            return;
        }
        const topkey = this.storekey[this.storekey.length - 1];
        if (this.storekey.length > 0) {
            if (topkey === 'ArrowLeft' || topkey === 'KeyA') {
                if (this.testguy.vx < -5) {
                    // this.testguy.vx += 1; (commented out in source)
                } else if (this.testguy.vx > 5) {
                    this.testguy.vx -= 1;
                } else {
                    this.testguy.vx = -5;
                }
            } else if (topkey === 'ArrowRight' || topkey === 'KeyD') {
                if (this.testguy.vx < -5) {
                    this.testguy.vx += 1;
                } else if (this.testguy.vx > 5) {
                    // this.testguy.vx -= 1; (commented out in source)
                } else {
                    this.testguy.vx = 5;
                }
            } else if (this.isJumpKey(topkey) && ((this.testguy.canJump && this.testguy.hashitwall || this.testguy.justtouched > 0) || this.testguy.boost > 0)) {
                if (!this.testguy.jumpavailable) { // cooldown not off, stop
                    return;
                }
                this.testguy.jumpavailable = false;
                this.testguy.jumpcd = this.testguy.JUMPCDTIMER;
                if (this.testguy.boost > 0) { // if boost(boostfruit), subtract boost counter
                    this.testguy.boost--;
                }
                this.storekey.pop();

                this.testguy.jumpCounter++; // dunno what this is for lol
                this.testguy.vy = -15;

                if (this.testguy.boost === 0) { // if not boosting, cannot jump until
                    this.testguy.canJump = false;
                }
                if (this.testguy.isslide) { // if sliding side of wall, add additional vx
                    this.testguy.vx = 10;
                    // if wall is to the right, bounce off and this is to reduce friction-loss for next cycle
                    this.justWallJumped = true;
                }
                this.playjumpsound();
            }
        }
    }

    clearAbove(b) {
        // Mirrors GameEngine.as clearAbove(): hide blocks scrolled far above
        // (WITHOUT destroying, so they can be recycled), re-show them if they
        // come back into view.
        if (!b || b === this.testguy) {
            return;
        }
        if (b.y <= -500 && !b.memRemoved) {
            b.memRemoved = true;
            if (b.container) {
                b.container.setVisible(false);
            }
        } else if (b.y >= -500 && b.y <= 1000 && b.memRemoved) {
            b.memRemoved = false;
            if (b.container) {
                b.container.setVisible(true);
            }
        }
    }

    clearBelow(b, blockArray, index) {
        // Mirrors GameEngine.as clearBelow(): permanently drop blocks far below.
        if (!b || b === this.testguy) {
            return false;
        }
        if (b.y >= 1000 && !b.memRemoved) {
            this.removeBlockFromMemory(b);
            if (blockArray && typeof index === 'number') {
                blockArray.splice(index, 1);
            }
            return true;
        }
        return false;
    }

    _clearByBounds(shouldClear) {
        for (const blockArray of this.blocksarrays) {
            for (const block of blockArray) {
                if (!block || block.memRemoved || block === this.testguy) {
                    continue;
                }

                if (shouldClear(block)) {
                    this.removeBlockFromMemory(block);
                }
            }
        }
    }

    removeBlockFromMemory(block) {
        if (!block || block.memRemoved) {
            return;
        }

        if (typeof block.removeFromMemory === 'function') {
            block.removeFromMemory();
            return;
        }

        block.memRemoved = true;
        block.activated = false;
        if (block.container && typeof block.container.destroy === 'function') {
            block.container.destroy();
            block.container = null;
        }
    }

    getBlockHeight(block) {
        if (typeof block.h === 'number') {
            return block.h;
        }
        if (block.container && block.container.height) {
            return block.container.height;
        }
        return 0;
    }

    queueReload() {
        this.pendingReload = true;
        this.kill = true;
    }

    playjumpsound() {
        const main = window.jumpDieCreateMain;
        if (!main || !main.soundManager || typeof main.soundManager.playJumpSound !== 'function') {
            if (main && typeof main.playsfx === 'function') {
                main.playsfx('jump1', 0.5);
            }
            return null;
        }

        return main.soundManager.playJumpSound();
    }

    reload() {
        if (this.cleared) {
            return;
        }

        this.pendingReload = false;
        this.kill = false;
        this.ispaused = false;
        this.incrementDeathCounters();

        const restartData = this.sceneData ? { ...this.sceneData, deathcount: this.deathcount } : null;
        const currentFunction = this.curfunction;
        if (currentFunction && typeof currentFunction === 'object') {
            currentFunction.currentGame = null;
            currentFunction.currentgame = null;
        }
        this.clear();

        if (restartData) {
            this.scene.scene.restart(restartData);
        }
    }

    loadnextlevel(hitgoal) {
        if (this.cleared) {
            return;
        }

        // [recorder] Auto-save an in-progress recording when the level ends
        // (e.g. goal touched) so the playthrough is not lost.
        if (this.inputRecording) {
            console.log('[recorder] Level ended - auto-saving recording.');
            this.downloadRecording();
        }

        this.pendingLevelAdvance = false;
        this.pendingLevelAdvanceHitGoal = false;
        this.ispaused = false;
        this.attachToCurrentFunction();

        const currentFunction = this.curfunction;
        if (currentFunction && typeof currentFunction === 'object') {
            // Preserve final time for the complete screen before detaching.
            currentFunction.lastGameTime = this.game_time;
            currentFunction.currentGame = null;
            currentFunction.currentgame = null;
        }
        this.clear();

        if (currentFunction && typeof currentFunction.nextLevel === 'function') {
            currentFunction.nextLevel(hitgoal);
        }
    }

    incrementDeathCounters() {
        this.deathcount += 1;

        if (this.curfunction && typeof this.curfunction === 'object') {
            if (typeof this.curfunction.numDeath === 'number') {
                this.curfunction.numDeath += 1;
            }
            if (typeof this.curfunction.deathcount === 'number') {
                this.curfunction.deathcount += 1;
            }
        }
    }

    clear() {
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.off('keydown', this.keyDownHandler);
            this.scene.input.keyboard.off('keyup', this.keyUpHandler);
        }

        this.cleared = true;

        for (const blockArray of this.blocksarrays) {
            for (const block of blockArray) {
                block.destroy();
            }
            blockArray.length = 0;
        }

        for (const pool of [this.particlesreuse, this.rocketparticlesreuse, this.bulletsreuse]) {
            if (!Array.isArray(pool)) {
                continue;
            }
            for (const item of pool) {
                if (item && typeof item.destroy === 'function') {
                    item.destroy();
                }
            }
            pool.length = 0;
        }

        if (this.testguy && typeof this.testguy.destroy === 'function' && !this.testguy.memRemoved) {
            this.testguy.destroy();
        }
        this.testguy = null;
        this.storekey.length = 0;
        this.jumpUnpressed = true;
        this.inputx = 0;
        this.inputy = 0;
        this.keyState.ArrowLeft = false;
        this.keyState.ArrowRight = false;
        this.keyState.ArrowUp = false;
        this.keyState.ArrowDown = false;
        this.keyState.Space = false;
        this.setDebugScrollSpeed(0);

        if (this.uiContainer) {
            this.uiContainer.destroy();
        }
        if (this.rootContainer) {
            this.rootContainer.clearMask(true);
            this.rootContainer.destroy();
        }
        if (this.scrollRectGraphics) {
            this.scrollRectGraphics.destroy();
            this.scrollRectGraphics = null;
        }
        this.scrollRectMask = null;
        this.uiContainer = null;
        this.rootContainer = null;
        this.worldContainer = null;
        this.background = null;
        if (this.scene && this.scene.gameEngine === this) {
            this.scene.gameEngine = null;
        }
    }

    static gettimet(n) {
        const min = Math.floor(n / (60 * 1000));
        const sectotal = Math.floor(n / 1000);
        const seconds = sectotal % 60;
        const ms = Math.floor(n % 1000);
        const secondText = seconds < 10 ? `0${seconds}` : `${seconds}`;
        let msText;

        if (ms < 10) {
            msText = `00${ms}`;
        } else if (ms < 100) {
            msText = `0${ms}`;
        } else {
            msText = `${ms}`;
        }

        return `${min}:${secondText}:${msText}`;
    }
}
