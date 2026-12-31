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
import RenderModeManager from './RenderModeManager.js';
import GameplayRenderer from './render/GameplayRenderer.js';
import GameplayThreeSurface from './three/GameplayThreeSurface.js';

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
    static DEFAULT_PLAYER_X = 250;
    static DEFAULT_PLAYER_Y = 250;
    static DEBUG_SCROLL = false;

    constructor(scene, options) {
        this.scene = scene;
        this.main = scene;
        this.curfunction = options.curfunction || null;
        this.clvlxml = options.clvlxml;
        this.displayname = options.name || '';
        this.usebackbutton = Boolean(options.usebackbutton);
        this.useBg = options.useBg !== undefined ? options.useBg : -1;
        this.hasskip = options.hasskip !== false;
        this.deathcount = options.deathcount || 0;
        this.sceneData = options.sceneData || null;

        this.deathwall = [];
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
        this.simEvents = [];
        this.superJumpActive = false;
        this.superJumpDir = 0;
        this._pendingWallJumpCheck = 0;
        this._pendingWallJumpSide = 0;
        this.showHitboxOverlay = false;
        this.debugHitboxGraphics = null;
        this.gameplayRenderer = null;
        this._unsubscribeRenderMode = null;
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
        this.blurHandler = this.onWindowBlur.bind(this);
        this.parser = new LevelXmlParser();

        if (typeof window !== 'undefined' && window.jumpDieCreateMain && window.jumpDieCreateMain.soundManager
            && typeof window.jumpDieCreateMain.soundManager.resetJumpSound === 'function') {
            window.jumpDieCreateMain.soundManager.resetJumpSound();
        }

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
        this.initGameplayRenderer();
        this.registerInputListeners();
    }

    initGameplayRenderer() {
        this.gameplayRenderer = new GameplayRenderer(
            this.scene,
            GameplayThreeSurface.getShared(this.scene)
        );
        const mode = RenderModeManager.applySceneMode('GameScene');
        this.gameplayRenderer.setMode(mode, this);
        this._applyHudTheme(mode);
        this._unsubscribeRenderMode = RenderModeManager.subscribe((nextMode) => {
            if (!this.cleared && this.gameplayRenderer) {
                this.gameplayRenderer.setMode(nextMode, this);
                this._applyHudTheme(nextMode);
            }
        });
    }

    // Dedicated 3D-mode Paper & Brass HUD textures (Codex Spec 3.11) matching exact
    // Flash button dimensions & hitboxes, restoring unmodified yellow Flash HUD in 2D!
    _ensure3dHudTextures() {
        const tm = this.scene && this.scene.textures;
        if (!tm || tm.exists('hud3d_menu')) {
            return;
        }
        const getDims = (key, defW, defH) => {
            if (tm.exists(key)) {
                const src = tm.get(key).getSourceImage();
                if (src && src.width && src.height) return { w: src.width, h: src.height };
            }
            return { w: defW, h: defH };
        };
        const makePaperCard = (outKey, srcKey, defW, defH, drawContent) => {
            const { w, h } = getDims(srcKey, defW, defH);
            const ct = tm.createCanvas(outKey, w, h);
            const ctx = ct.getContext();
            ctx.clearRect(0, 0, w, h);

            // Chamfered cream cardstock (#F3E9D9 -> #DED0BF) with 1px plum ink edge & brass pin accent
            const ch = Math.min(3, Math.floor(h * 0.2));
            const x0 = 0.5, y0 = 0.5, bw = w - 2, bh = h - 2;
            ctx.save();
            ctx.shadowColor = 'rgba(73, 54, 78, 0.35)';
            ctx.shadowBlur = 1.5;
            ctx.shadowOffsetX = 0.8;
            ctx.shadowOffsetY = 1.0;

            ctx.beginPath();
            ctx.moveTo(x0 + ch, y0);
            ctx.lineTo(x0 + bw - ch, y0);
            ctx.lineTo(x0 + bw, y0 + ch);
            ctx.lineTo(x0 + bw, y0 + bh - ch);
            ctx.lineTo(x0 + bw - ch, y0 + bh);
            ctx.lineTo(x0 + ch, y0 + bh);
            ctx.lineTo(x0, y0 + bh - ch);
            ctx.lineTo(x0, y0 + ch);
            ctx.closePath();

            const grad = ctx.createLinearGradient(0, y0, 0, y0 + bh);
            grad.addColorStop(0, '#F6EEE0');
            grad.addColorStop(0.75, '#EDE1CF');
            grad.addColorStop(1, '#DED0BF');
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.restore();

            // Top paper fold highlight + crisp 1px plum ink outline
            ctx.fillStyle = 'rgba(255, 252, 245, 0.65)';
            ctx.fillRect(x0 + ch, y0 + 1, Math.max(0, bw - ch * 2), 1.2);
            ctx.strokeStyle = '#53415A';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x0 + ch, y0);
            ctx.lineTo(x0 + bw - ch, y0);
            ctx.lineTo(x0 + bw, y0 + ch);
            ctx.lineTo(x0 + bw, y0 + bh - ch);
            ctx.lineTo(x0 + bw - ch, y0 + bh);
            ctx.lineTo(x0 + ch, y0 + bh);
            ctx.lineTo(x0, y0 + bh - ch);
            ctx.lineTo(x0, y0 + ch);
            ctx.closePath();
            ctx.stroke();

            // Subtle brass corner tack
            ctx.fillStyle = '#BC925B';
            ctx.fillRect(x0 + bw - 3.5, y0 + 2, 1.8, 1.8);

            if (drawContent) {
                drawContent(ctx, w, h);
            }
            ct.refresh();
        };

        const drawLabel = (ctx, w, h, label) => {
            ctx.fillStyle = '#332638';
            ctx.font = 'bold 9px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, w * 0.5 - 0.5, h * 0.5 + 0.5);
        };

        makePaperCard('hud3d_leveldisplay', 'btn_leveldisplay', 120, 20, null);
        makePaperCard('hud3d_menu', 'btn_menu', 45, 20, (ctx, w, h) => drawLabel(ctx, w, h, 'MENU'));
        makePaperCard('hud3d_skip', 'btn_skip', 45, 20, (ctx, w, h) => drawLabel(ctx, w, h, 'SKIP'));
        makePaperCard('hud3d_back', 'btn_back', 45, 20, (ctx, w, h) => drawLabel(ctx, w, h, 'BACK'));

        // Cut-paper plum pause bars
        makePaperCard('hud3d_pause', 'btn_pause', 45, 20, (ctx, w, h) => {
            const cx = w * 0.5 - 0.5;
            const cy = h * 0.5;
            ctx.fillStyle = '#332638';
            ctx.fillRect(cx - 5, cy - 4.5, 3.2, 9);
            ctx.fillRect(cx + 1.8, cy - 4.5, 3.2, 9);
            ctx.fillStyle = '#BC925B';
            ctx.fillRect(cx - 5, cy - 4.5, 3.2, 1.2);
            ctx.fillRect(cx + 1.8, cy - 4.5, 3.2, 1.2);
        });

        // Cut-paper plum play/resume triangle
        makePaperCard('hud3d_unpause', 'btn_unpause', 45, 20, (ctx, w, h) => {
            const cx = w * 0.5;
            const cy = h * 0.5;
            ctx.fillStyle = '#332638';
            ctx.beginPath();
            ctx.moveTo(cx - 4, cy - 4.5);
            ctx.lineTo(cx + 5, cy);
            ctx.lineTo(cx - 4, cy + 4.5);
            ctx.closePath();
            ctx.fill();
        });

        // Plum speaker silhouette with warm brass sound arcs
        const drawSpeaker = (ctx, w, h, muted) => {
            const cx = w * 0.5 - 3;
            const cy = h * 0.5;
            ctx.fillStyle = '#332638';
            ctx.fillRect(cx - 5, cy - 2.2, 3, 4.4);
            ctx.beginPath();
            ctx.moveTo(cx - 2, cy - 2.2);
            ctx.lineTo(cx + 2.5, cy - 5);
            ctx.lineTo(cx + 2.5, cy + 5);
            ctx.lineTo(cx - 2, cy + 2.2);
            ctx.closePath();
            ctx.fill();

            if (muted) {
                ctx.strokeStyle = '#A8323B';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(cx + 5, cy - 3.2);
                ctx.lineTo(cx + 10.5, cy + 3.2);
                ctx.moveTo(cx + 10.5, cy - 3.2);
                ctx.lineTo(cx + 5, cy + 3.2);
                ctx.stroke();
            } else {
                ctx.strokeStyle = '#BC925B';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(cx + 3, cy, 3.6, -0.75, 0.75);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(cx + 3, cy, 6.2, -0.75, 0.75);
                ctx.stroke();
            }
        };
        makePaperCard('hud3d_soundon', 'btn_soundon', 45, 20, (ctx, w, h) => drawSpeaker(ctx, w, h, false));
        makePaperCard('hud3d_soundoff', 'btn_soundoff', 45, 20, (ctx, w, h) => drawSpeaker(ctx, w, h, true));
    }

    _is3dHudActive() {
        return Boolean(
            this.gameplayRenderer
            && typeof this.gameplayRenderer.getMode === 'function'
            && this.gameplayRenderer.getMode() === '3d'
        );
    }

    _applyHudTheme(mode) {
        const is3d = mode === '3d';
        if (is3d) {
            this._ensure3dHudTextures();
        }
        const swapBtn = (btn, key2d, key3d) => {
            if (!btn || typeof btn.setTexture !== 'function') return;
            const targetKey = is3d && this.scene.textures.exists(key3d) ? key3d : key2d;
            btn.setTexture(targetKey);
            btn.clearTint();
            btn.setAlpha(1);
        };

        swapBtn(this.leveldisplayimg, 'btn_leveldisplay', 'hud3d_leveldisplay');
        swapBtn(this.menubutton, 'btn_menu', 'hud3d_menu');
        swapBtn(this.pausebutton, this.ispaused ? 'btn_unpause' : 'btn_pause', this.ispaused ? 'hud3d_unpause' : 'hud3d_pause');
        const muted = Boolean(window.jumpDieCreateMain && window.jumpDieCreateMain.mute);
        swapBtn(this.mutebutton, muted ? 'btn_soundoff' : 'btn_soundon', muted ? 'hud3d_soundoff' : 'hud3d_soundon');
        if (this.skipbutton) {
            swapBtn(
                this.skipbutton,
                this.usebackbutton ? 'btn_back' : 'btn_skip',
                this.usebackbutton ? 'hud3d_back' : 'hud3d_skip'
            );
        }

        if (this.leveldisplay) {
            this.leveldisplay.setColor(is3d ? '#332638' : '#000000');
        }
        if (this.toprightBg) {
            this.toprightBg.setVisible(is3d);
        }
        if (this.toprighttext) {
            if (is3d) {
                this.toprighttext.setColor('#332638');
                this.toprighttext.setShadow(0, 1, 'rgba(243,233,217,0.85)', 1, false, true);
            } else {
                this.toprighttext.setColor('#000000');
                this.toprighttext.setShadow(0, 0, 'rgba(0,0,0,0)', 0, false, false);
            }
        }
        if (this.pausedcoverbg) {
            this.pausedcoverbg.setFillStyle(is3d ? 0x2c1f35 : 0x000000, is3d ? 0.56 : 0.5);
        }
        if (this.pausedcovertext) {
            this.pausedcovertext.setColor(is3d ? '#F3E9D9' : '#ffffff');
        }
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
        if (!this.displayname) {
            this.displayname = parsedLevel.name;
        }
        // Re-resolve now that the XML bg attribute is known (the
        // constructor's first guess only had useBg).
        if (this.background) {
            this.background.setTexture(this._backgroundKey());
        }

        if (parsedLevel.unsupported.length > 0) {
            console.warn(`[LevelXmlParser] Unsupported nodes in ${parsedLevel.sourceName}:`, parsedLevel.unsupportedCounts);
        }

        // Mirrors GameEngine.as loadfromXML(): construct blocks by type in
        // source order so initial display z-order matches Flash (boosts at
        // bottom, walls above, then goals/text/fruits/tracks/bosses).
        const typeOrder = [
            'boost',
            'deathwall',
            'wall',
            'goal',
            'textfield',
            'boostfruit',
            'trackwall',
            'trackblade',
            'activatetrackwall',
            'flowerboss',
            'track',
            'cloudboss',
            'rocketlauncher',
            'laserlauncher',
            'rocketboss',
            'bossactivate',
        ];
        const byType = new Map();
        for (const record of parsedLevel.objects) {
            let list = byType.get(record.type);
            if (!list) {
                list = [];
                byType.set(record.type, list);
            }
            list.push(record);
        }
        for (const t of typeOrder) {
            const list = byType.get(t);
            if (!list) {
                continue;
            }
            for (const record of list) {
                this._createBlockFromRecord(record);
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
        // Exact port of core/GameEngine.as makeui() layout:
        // top-right transparent TIME/DEATHS text, compact bottom-edge
        // leveldisplayimg + buttons at y=503, and a 0.5-alpha pause cover.
        this.uiContainer = this.scene.add.container(0, 0);

        // Pause cover (0,0,500,520, black 0.5 alpha, white "PAUSED" text at 0,0).
        // Added first so HUD controls stay above it (mirrors moveUiToFront).
        this.pausedcover = this.scene.add.container(0, 0);
        this.pausedcoverbg = this.scene.add.rectangle(0, 0, 500, 520, 0x000000, 0.5)
            .setOrigin(0, 0);
        this.pausedcovertext = this.scene.add.text(0, 0, 'PAUSED', {
            fontFamily: 'Game, Bienvenu, Arial, sans-serif',
            fontSize: '14px',
            color: '#ffffff',
        }).setOrigin(0, 0);
        this.pausedcover.add([this.pausedcoverbg, this.pausedcovertext]);
        this.pausedcover.setVisible(false);

        // Restrained translucent paper backing for top-right timer in 3D mode only!
        this.toprightBg = this.scene.add.rectangle(386, 1, 113, 30, 0xf3e9d9, 0.72)
            .setOrigin(0, 0)
            .setStrokeStyle(1, 0x53415a, 0.45)
            .setVisible(false);

        // Top-right TIME / DEATHS text: mirrors SubmitMenu.maketextdisplay(380,0,...,12,120,60)
        // right-aligned with no background box in Classic mode.
        this.toprighttext = this.scene.add.text(380, 0, 'TIME: 0:00:000\nDEATHS:0', {
            fontFamily: 'Game, Bienvenu, Arial, sans-serif',
            fontSize: '12px',
            color: '#000000',
            fixedWidth: 120,
            align: 'right',
        }).setOrigin(0, 0);

        // Bottom-left level name pill tucked at (-10, 503) + text at (2, 504).
        this.leveldisplayimg = this.scene.add.image(-10, 503, 'btn_leveldisplay').setOrigin(0, 0);
        this.leveldisplay = this.scene.add.text(2, 504, this.displayname, {
            fontFamily: 'Game, Bienvenu, Arial, sans-serif',
            fontSize: '10px',
            color: '#000000',
        }).setOrigin(0, 0);

        // Bottom-right buttons tucked at y=503 (mirrors GameEngine.as size=45).
        const size = 45;
        const menuX = 503 - size * 1;
        let muteX = 503 - size * 2;
        let pauseX = 503 - size * 3;
        let skipX = 503 - size * 4;

        if (this.usebackbutton) {
            skipX = 503 - size * 2;
            muteX = 503 - size * 3;
            pauseX = 503 - size * 4;
        }

        this.menubutton = this.makeUiButton('btn_menu', menuX, 503, () => {
            this.handleMenuButton();
        });
        this.pausebutton = this.makeUiButton('btn_pause', pauseX, 503, () => {
            this.togglePause();
        });
        this.mutebutton = this.makeUiButton(this.getMuteButtonTexture(), muteX, 503, () => {
            this.handleMuteButton();
        });
        this.skipbutton = null;
        if (this.hasskip) {
            this.skipbutton = this.makeUiButton(this.usebackbutton ? 'btn_back' : 'btn_skip', skipX, 503, () => {
                this.handleSkipButton();
            });
        }

        this.uiContainer.add([
            this.pausedcover,
            this.toprightBg,
            this.toprighttext,
            this.leveldisplayimg,
            this.leveldisplay,
            this.menubutton,
            this.pausebutton,
            this.mutebutton,
        ]);
        if (this.skipbutton) {
            this.uiContainer.add(this.skipbutton);
        }
        this.debugHitboxGraphics = this.scene.add.graphics();
        this.debugHitboxGraphics.setVisible(false);
        this.uiContainer.add(this.debugHitboxGraphics);
        this.uiContainer.setDepth(1000);
        this.updateUiText();
    }

    toggleHitboxOverlay() {
        this.showHitboxOverlay = !this.showHitboxOverlay;
        if (this.debugHitboxGraphics) {
            this.debugHitboxGraphics.setVisible(this.showHitboxOverlay);
            if (!this.showHitboxOverlay) {
                this.debugHitboxGraphics.clear();
            }
        }
        return this.showHitboxOverlay;
    }

    drawHitboxOverlay() {
        if (!this.debugHitboxGraphics) {
            return;
        }
        if (!this.showHitboxOverlay) {
            this.debugHitboxGraphics.clear();
            return;
        }
        const g = this.debugHitboxGraphics;
        g.clear();
        // Walls (cyan-blue)
        g.lineStyle(1.5, 0x38c6ff, 0.9);
        for (const w of this.walls) {
            if (w && !w.memRemoved) g.strokeRect(w.x, w.y, w.w, w.h);
        }
        // Goals (bright lime)
        g.lineStyle(2, 0x4dff4d, 0.95);
        for (const goal of this.goals) {
            if (goal && !goal.memRemoved) {
                const r = typeof goal.getCollisionRect === 'function' ? goal.getCollisionRect() : { x: goal.x, y: goal.y, width: goal.w, height: goal.h };
                g.strokeRect(r.x, r.y, r.width, r.height);
            }
        }
        // Boosts (gold)
        g.lineStyle(1.5, 0xffd23f, 0.95);
        for (const b of this.boostlist) {
            if (b && !b.memRemoved) g.strokeRect(b.x, b.y, b.w, b.h);
        }
        // BoostFruits (warm amber AABB matching BoostFruit.js overlapsGuy!)
        g.lineStyle(1.5, 0xffae2b, 0.95);
        for (const bf of this.boostfruits) {
            if (bf && !bf.memRemoved && bf.activated !== false && bf.ready) {
                g.strokeRect(bf.x - 12, bf.y - 14, 24, 28);
            }
        }
        // Hazards / Deathwalls (bright red)
        g.lineStyle(1.5, 0xff3b3b, 0.95);
        for (const d of this.deathwall) {
            if (!d || d.memRemoved) continue;
            const t = typeof d.type === 'function' ? d.type() : 'deathwall';
            if (t === 'trackblade') {
                g.strokeCircle(d.x, d.y, 22);
            } else if (t === 'rocket') {
                g.strokeCircle(d.x, d.y, d.hitRadius || 12.5);
            } else if (t === 'rocketlauncher' || t === 'laserlauncher') {
                g.strokeRect(d.x - 30, d.y - 30, 60, 60);
            } else if (t === 'flowerboss') {
                g.strokeRect(d.x, d.y, 500, 300);
                g.strokeRect(d.x + 232, d.y - 40, 32, 40);
                g.strokeRect(d.x + 218, d.y - 80, 60, 60);
            } else if (t === 'rocketboss') {
                g.strokeCircle(d.x + d.hitboxX, d.y + d.hitboxY, 55);
            } else if (t === 'cloudboss') {
                if (d.thunderbody && d.thunderbody.visible && d.thunderbody.alpha > 0.3) {
                    const cx = d.cloudcontainer ? d.cloudcontainer.x : 0;
                    const cy = d.cloudcontainer ? d.cloudcontainer.y : 0;
                    g.strokeRect(d.x + cx, d.y + cy, 28, 520);
                }
            } else if (t === 'bullet') {
                // Exact Bullet.overlapsInnerHitbox centered 14x14 rectangle!
                g.strokeRect(d.x - 7, d.y - 7, 14, 14);
            } else {
                const rx = d.noedge ? d.x : d.x - 11;
                const ry = d.noedge ? d.y : d.y - 9;
                const rw = d.noedge ? d.w : d.w + 19;
                const rh = d.noedge ? d.h : d.h + 19;
                g.strokeRect(rx, ry, rw, rh);
            }
        }
        // Player hitboxes (outer lime, inner cyan)
        if (this.testguy && !this.testguy.exploded) {
            const hb = this.testguy.hitbox;
            const ihb = this.testguy.innerhitbox;
            if (hb) {
                g.lineStyle(2, 0x00ff66, 1);
                g.strokeRect(hb.x, hb.y, hb.width, hb.height);
            }
            if (ihb) {
                g.lineStyle(1, 0x00ffff, 0.9);
                g.strokeRect(ihb.x, ihb.y, ihb.width, ihb.height);
            }
        }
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

        this.soundfadein(frameDelta);

        if (this.ispaused) {
            this.updateUiText();
            this.drawHitboxOverlay();
            if (this.gameplayRenderer) {
                this.gameplayRenderer.render(this, _time, 0);
            }
            this.moveUiToFront();
            return;
        }

        if (!this.kill) {
            this.game_time += frameDelta;
        }
        this.updateUiText();

        if (this.e2eManualStep) {
            // E2E harness (test/e2e/) drives tick() manually.
            if (this.gameplayRenderer) {
                this.gameplayRenderer.render(this, _time, frameDelta);
            }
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
        this.drawHitboxOverlay();
        if (this.gameplayRenderer) {
            this.gameplayRenderer.render(this, _time, frameDelta);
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
            this._updateSuperJumpTelemetry();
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
                // If block.update() removed itself from blockArray (e.g.
                // Rocket, Bullet, RocketParticle, BossActivate, RocketBoss),
                // step back so we don't skip the next element or run
                // clearAbove/clearBelow on an already-deactivated/pooled item.
                if (blockArray[bi] !== block) {
                    bi--;
                    continue;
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
            if (this.bg_y > 0) {
                this.bg_y = 0;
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

    soundfadein(frameDelta = GameEngine.LOGIC_TICK_MS) {
        const main = typeof window !== 'undefined' ? window.jumpDieCreateMain : null;
        if (main && main.soundManager && typeof main.soundManager.soundfadein === 'function') {
            const step = 0.03 * (frameDelta / GameEngine.LOGIC_TICK_MS);
            main.soundManager.soundfadein(step);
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
        // Mirrors GameEngine.as line 101: testguy = new Guy(250, 250).
        // Spawning at (250, 250) is required for levels like W1-10 (box
        // puzzle), W2-9 (bottom boost pad), and W3-8 (under-platform boost).
        this.testguy = new Guy(
            this.scene,
            this.worldContainer,
            GameEngine.DEFAULT_PLAYER_X,
            GameEngine.DEFAULT_PLAYER_Y,
        );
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
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.on('keydown', this.keyDownHandler);
            this.scene.input.keyboard.on('keyup', this.keyUpHandler);
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('blur', this.blurHandler);
        }
    }

    onWindowBlur() {
        if (this.cleared) {
            return;
        }
        this.storekey = [];
        for (const key of Object.keys(this.keyState)) {
            this.keyState[key] = false;
        }
        this.jumpUnpressed = true;
        this.inputx = 0;
        this.inputy = 0;
        this.setDebugScrollSpeed(0);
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
        if (!this.toprighttext) {
            return;
        }
        this.toprighttext.setText(`TIME: ${GameEngine.gettimet(this.game_time)}\nDEATHS:${this.deathcount}`);
    }

    makeUiButton(texture, x, y, callback) {
        const button = this.scene.add.image(x, y, texture)
            .setOrigin(0, 0)
            .setInteractive({ useHandCursor: true });
        button.on('pointerdown', callback);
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
        const muted = Boolean(main && main.mute);
        if (this._is3dHudActive()) {
            this._ensure3dHudTextures();
            return muted ? 'hud3d_soundoff' : 'hud3d_soundon';
        }
        return muted ? 'btn_soundoff' : 'btn_soundon';
    }

    handleMenuButton() {
        const currentFunction = this.curfunction;
        const scene = this.scene;
        this.clear();
        if (currentFunction && typeof currentFunction.destroy === 'function') {
            currentFunction.destroy();
            return;
        }
        if (scene && scene.scene) {
            scene.scene.start('MenuScene');
        }
    }

    handleSkipButton() {
        this.loadnextlevel(false);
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
        if (this.kill) {
            return;
        }
        const nextState = forceState == null ? !this.ispaused : Boolean(forceState);
        if (this.ispaused === nextState) {
            return;
        }

        this.ispaused = nextState;
        this.pausedcover.setVisible(this.ispaused);
        if (this._is3dHudActive()) {
            this._ensure3dHudTextures();
            this.pausebutton.setTexture(this.ispaused ? 'hud3d_unpause' : 'hud3d_pause');
        } else {
            this.pausebutton.setTexture(this.ispaused ? 'btn_unpause' : 'btn_pause');
        }
        if (window.jumpDieCreateMain) {
            window.jumpDieCreateMain.playsfx(this.ispaused ? 'pause' : 'unpause', 0.1);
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
            level: levelName || (this.sceneData && this.sceneData.name) || this.displayname || 'unknown',
            world: (this.sceneData && this.sceneData.world) || (this.scene && this.scene.world) || this.world || 1,
            levelNum: (this.sceneData && this.sceneData.level) || (this.scene && this.scene.level) || this.level || 1,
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

        const target = event.target;
        const tag = target && target.tagName ? String(target.tagName).toUpperCase() : '';
        const isTextEntry = tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(target && target.isContentEditable);
        if (
            !isTextEntry
            && typeof event.preventDefault === 'function'
            && (
                event.code === 'F1'
                || event.code === 'Space'
                || event.code === 'ArrowUp'
                || event.code === 'ArrowDown'
                || event.code === 'ArrowLeft'
                || event.code === 'ArrowRight'
            )
        ) {
            event.preventDefault();
        }

        this._recordInput(event.code, 'down');

        switch (event.code) {
        case 'F8':
            if (!event.repeat) {
                this.toggleHitboxOverlay();
            }
            return;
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
            if (GameEngine.DEBUG_SCROLL) {
                this.keyState.PageUp = true;
                this.setDebugScrollSpeed(8);
            }
            return;
        case 'PageDown':
            if (GameEngine.DEBUG_SCROLL) {
                this.keyState.PageDown = true;
                this.setDebugScrollSpeed(-8);
            }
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
            if (GameEngine.DEBUG_SCROLL) {
                this.keyState.PageUp = false;
                this.setDebugScrollSpeed(this.keyState.PageDown ? -8 : 0);
            }
            return;
        case 'PageDown':
            if (GameEngine.DEBUG_SCROLL) {
                this.keyState.PageDown = false;
                this.setDebugScrollSpeed(this.keyState.PageUp ? 8 : 0);
            }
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
                    const slideWallSide = this.testguy.vx >= 0 ? 1 : -1;
                    this.testguy.vx = 10;
                    // if wall is to the right, bounce off and this is to reduce friction-loss for next cycle
                    this.justWallJumped = true;
                    // Read-only cosmetic telemetry for Wall-Slide Super-Jump VFX
                    this._pendingWallJumpCheck = 2;
                    this._pendingWallJumpSide = slideWallSide;
                    this.simEvents.push({
                        type: 'wall_jump',
                        x: this.testguy.x + 13,
                        y: this.testguy.y + 12,
                        dir: -slideWallSide,
                    });
                } else {
                    this.simEvents.push({
                        type: 'jump',
                        x: this.testguy.x + 13,
                        y: this.testguy.y + 24,
                    });
                }
                this.playjumpsound();
            }
        }
    }

    // Purely read-only observer of faithful Flash Wall-Slide Super-Jump state.
    // Never modifies physics or inputs; drives unmistakable paper-starburst &
    // scalloped streamer animation when the player lets go during a wall-slide jump.
    _updateSuperJumpTelemetry() {
        const guy = this.testguy;
        if (!guy || guy.exploded) {
            this.superJumpActive = false;
            this._pendingWallJumpCheck = 0;
            return;
        }
        if (this._pendingWallJumpCheck > 0) {
            this._pendingWallJumpCheck--;
            if (Math.abs(guy.vx) > 5.8 && !guy.isslide) {
                this._pendingWallJumpCheck = 0;
                this.superJumpActive = true;
                this.superJumpDir = Math.sign(guy.vx);
                const wallX = this.superJumpDir > 0 ? guy.x : guy.x + 26;
                this.simEvents.push({
                    type: 'super_jump_start',
                    x: guy.x + 13,
                    y: guy.y + 12,
                    wallX,
                    dir: this.superJumpDir,
                });
            }
        } else if (this.superJumpActive) {
            // Note: Guy.updateFaithful() leaves canJump=true after wall bounce, so
            // only end super-jump on real floor landing (vy===0 && hashitwall) or brake!
            const landedOnFloor = guy.vy === 0 && guy.hashitwall && !guy.isslide;
            if (landedOnFloor || guy.isslide || Math.abs(guy.vx) <= 5.5) {
                this.superJumpActive = false;
                this.simEvents.push({ type: 'super_jump_end' });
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
            // Mirrors TutorialGame.as startLevel(): accumulate time spent
            // on failed attempts into prev_game_time_store for Total Time.
            if (typeof currentFunction.prev_game_time_store === 'number') {
                currentFunction.prev_game_time_store += this.game_time || 0;
            }
            currentFunction.currentGame = null;
            currentFunction.currentgame = null;
        }
        this.clear();

        if (restartData) {
            this.scene.scene.restart(restartData);
        } else if (currentFunction && typeof currentFunction.startLevel === 'function') {
            currentFunction.startLevel();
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
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('blur', this.blurHandler);
        }

        this.cleared = true;

        if (this._unsubscribeRenderMode) {
            this._unsubscribeRenderMode();
            this._unsubscribeRenderMode = null;
        }
        if (this.gameplayRenderer) {
            this.gameplayRenderer.shutdown(this);
            this.gameplayRenderer = null;
        }
        this.debugHitboxGraphics = null;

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
