// RandomOnlineGame.js - Random online level mode.
// Mirrors currentfunction/RandomOnlineGame.as.

import { MUSIC } from '../Constants.js';
import CurrentFunction from './CurrentFunction.js';
import JumpDieCreateMenu from './JumpDieCreateMenu.js';
import GameEngine from '../GameEngine.js';
import RenderModeManager from '../RenderModeManager.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import ReviewSubmitMenu from '../misc/ReviewSubmitMenu.js';
import SubmitMenu from '../misc/SubmitMenu.js';

function extractLevelName(xml, fallback = '') {
    if (typeof xml === 'string') {
        const match = xml.match(/<level\b[^>]*\bname="([^"]*)"/i);
        if (match && match[1]) {
            return match[1];
        }
    }
    return fallback;
}

export default class RandomOnlineGame extends CurrentFunction {
    constructor(main) {
        super(main);
        this.currentGame = null;
        this.currentgame = null;
        this.currentlevelxml = null;
        this.currentlevelinfo = null;
        this.loadingmessagedisplay = null;
        this.backbutton = null;
        this.reviewMenu = null;
        this.error = false;
        this.die = false;
        this.numdeath = -1;
        this.startsong = true;
        this._requestSeq = 0;

        this.makeloadbg();
        this.getNewLevel();
    }

    makeloadbg(message = 'Loading...') {
        this.clearObjects();
        RenderModeManager.applySceneMode('MenuScene');

        const bg = this.add(this.scene.add.container(0, 0));
        bg.add(this.scene.add.image(0, 0, 'menu_bg').setOrigin(0, 0));

        const spbubble = JumpDieCreateMenu.getTextBubble(this.scene);
        spbubble.setAlpha(0.8);
        bg.add(spbubble);

        this.loadingmessagedisplay = SubmitMenu.maketextdisplay(
            this.scene, 200, 230, message, 20, 200, 250);
        bg.add(this.loadingmessagedisplay);

        const backbutton = this.scene.add.container(0, 503);
        if (this.scene.textures.exists('btn_back')) {
            const backImg = this.scene.add.image(0, 0, 'btn_back').setOrigin(0, 0);
            backbutton.add(backImg);
            // Omit setSize so Container displayOrigin stays (0, 0), matching
            // the origin(0, 0) child image and top-left [0, 0, w, h] hitArea.
            backbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, backImg.width, backImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        backbutton.on('pointerdown', () => this.destroy());
        this.backbutton = backbutton;
        bg.add(backbutton);
    }

    async getNewLevel() {
        if (this.die) {
            return;
        }
        this.error = false;
        const reqSeq = ++this._requestSeq;

        if (!OnlineBackend.isConfigured()) {
            this.errorhandle('Online server unavailable.\nPlease try again later.');
            return;
        }

        try {
            const meta = await OnlineBackend.getRandomId();
            if (this.die || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            if (!meta || meta.id === undefined || meta.id === null) {
                this.errorhandle('No online levels available.');
                return;
            }

            this.currentlevelinfo = {
                id: meta.id,
                creator_name: meta.creator_name || 'Anonymous',
                level_name: meta.level_name || 'Untitled',
                date_created: meta.date_created || '',
                playcount: meta.playcount ?? 0,
                ratingavg: meta.ratingavg ?? 0,
                ratingcount: meta.ratingcount ?? 0,
            };

            const levelFull = await OnlineBackend.getById(this.currentlevelinfo.id);
            if (this.die || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            const xml = typeof levelFull === 'string'
                ? levelFull
                : (levelFull && levelFull.level_data);
            if (!xml) {
                this.errorhandle('Failed to load level data.');
                return;
            }

            if (levelFull && typeof levelFull === 'object') {
                if (
                    (!this.currentlevelinfo.level_name || this.currentlevelinfo.level_name === 'Untitled')
                    && levelFull.level_name
                ) {
                    this.currentlevelinfo.level_name = levelFull.level_name;
                }
                if (
                    (!this.currentlevelinfo.creator_name || this.currentlevelinfo.creator_name === 'Anonymous')
                    && levelFull.creator_name
                ) {
                    this.currentlevelinfo.creator_name = levelFull.creator_name;
                }
            }
            this.currentlevelxml = xml;
            this.startLevel();
        } catch (err) {
            if (this.die || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            this.errorhandle(
                err && err.message ? err.message : 'Network error loading level.');
        }
    }

    errorhandle(message) {
        this.error = true;
        if (this.loadingmessagedisplay && this.loadingmessagedisplay.active) {
            this.loadingmessagedisplay.setPosition(145, 140);
            this.loadingmessagedisplay.setStyle({
                ...this.main.getTextFormat(10),
                color: '#ff0000',
                wordWrap: { width: 220 },
            });
            this.loadingmessagedisplay.setText(String(message || 'Network error.'));
        }
    }

    startLevel() {
        if (this.die || !this.currentlevelxml) {
            return;
        }
        this.clearObjects();
        this.loadingmessagedisplay = null;
        this.backbutton = null;

        if (this.startsong) {
            this.main.playSpecific(MUSIC.ONLINE);
            this.startsong = false;
        }
        this.numdeath += 1;

        const nom = extractLevelName(
            this.currentlevelxml,
            this.currentlevelinfo ? this.currentlevelinfo.level_name : ''
        );
        const engine = new GameEngine(this.scene, {
            clvlxml: this.currentlevelxml,
            name: nom,
            usebackbutton: false,
            useBg: -1,
            hasskip: true,
            deathcount: Math.max(0, this.numdeath),
            curfunction: this,
            sceneData: null,
        });
        this.currentGame = engine;
        this.currentgame = engine;
    }

    nextLevel(hitgoal) {
        this.numdeath = -1;
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        this.currentGame = null;
        RenderModeManager.applySceneMode('MenuScene');

        if (hitgoal) {
            this.reviewMenu = new ReviewSubmitMenu(
                this.scene, null, this, this.processNext, this.main, this.currentlevelinfo);
        } else {
            this.processNext();
        }
    }

    processNext() {
        if (this.die) {
            return;
        }
        if (this.reviewMenu) {
            this.reviewMenu.destroy();
            this.reviewMenu = null;
        }
        this.numdeath = -1;
        this.startsong = true;
        this.makeloadbg();
        this.getNewLevel();
    }

    destroy() {
        if (this.die) {
            return;
        }
        this.die = true;
        this._requestSeq += 1;
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        this.currentGame = null;
        if (this.reviewMenu) {
            this.reviewMenu.destroy();
            this.reviewMenu = null;
        }
        this.clearObjects();
        this.loadingmessagedisplay = null;
        this.backbutton = null;
        this.currentlevelxml = null;
        this.currentlevelinfo = null;
        RenderModeManager.applySceneMode('MenuScene');

        const main = this.main;
        this.main = null;
        if (main) {
            main.stop();
            if (!main.suppressMenuRecreate) {
                main.curfunction = new JumpDieCreateMenu(main);
            }
        }
    }
}
