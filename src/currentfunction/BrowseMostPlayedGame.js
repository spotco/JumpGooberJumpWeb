// BrowseMostPlayedGame.js - Paginated online level browser (most played).
// Mirrors currentfunction/BrowseMostPlayedGame.as.

import { MUSIC } from '../Constants.js';
import CurrentFunction from './CurrentFunction.js';
import JumpDieCreateMenu from './JumpDieCreateMenu.js';
import GameEngine from '../GameEngine.js';
import RenderModeManager from '../RenderModeManager.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import OnlineBrowseSelection from '../misc/OnlineBrowseSelection.js';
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

export default class BrowseMostPlayedGame extends CurrentFunction {
    constructor(main, noload = false) {
        super(main);
        this.currentgame = null;
        this.clvlxml = null;
        this.thislevelinfo = null;
        this.currentlevelinfo = null;

        this.bg = null;
        this.loadingdisplay = null;
        this.browsedisplay = null;
        this.backbutton = null;
        this.prevbutton = null;
        this.nextbutton = null;
        this.pagedisp = null;
        this.emptyMessage = null;
        this.reviewMenu = null;

        this.currentoffset = 0;
        this.selectionarray = [];
        this.startsong = true;
        this.KILL = false;
        this.numdeath = -1;
        this._requestSeq = 0;

        this.initbg();
        if (!noload) {
            this.loaddisplay();
        }
    }

    initbg() {
        if (this.bg) {
            this.bg.destroy();
            this.bg = null;
        }
        if (this.loadingdisplay) {
            this.loadingdisplay.destroy();
            this.loadingdisplay = null;
        }
        RenderModeManager.applySceneMode('MenuScene');

        this.bg = this.scene.add.container(0, 0);
        this.bg.add(this.scene.add.image(0, 0, 'menu_bg').setOrigin(0, 0));

        const spbubble = JumpDieCreateMenu.getTextBubble(this.scene);
        // Defensively call setOrigin(0, 0) before scale/position so alignment
        // matches Flash regardless of getTextBubble origin defaults.
        spbubble.setOrigin(0, 0).setAlpha(0.8).setScale(1.4).setPosition(50, 12);
        this.bg.add(spbubble);

        const backbutton = this.scene.add.container(0, 503);
        if (this.scene.textures.exists('btn_back')) {
            const backImg = this.scene.add.image(0, 0, 'btn_back').setOrigin(0, 0);
            backbutton.add(backImg);
            backbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, backImg.width, backImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        backbutton.on('pointerdown', () => this.destroy());
        this.backbutton = backbutton;
        this.bg.add(backbutton);

        this.loadingdisplay = SubmitMenu.maketextdisplay(
            this.scene, 200, 100, 'Loading...', 20, 200, 250);
    }

    async fetchLevelList(offset) {
        return OnlineBackend.getMostPlayed(offset);
    }

    addURLParam(a) {
        return a;
    }

    getXMLListURL() {
        return `${this.main.constructor.ONLINE_DB_URL}getmostplayed.php`;
    }

    getSelectionDisplayMode() {
        return false;
    }

    async loaddisplay() {
        if (this.browsedisplay) {
            this.browsedisplay.destroy();
            this.browsedisplay = null;
        }
        this.selectionarray = [];
        this.prevbutton = null;
        this.nextbutton = null;
        this.pagedisp = null;
        this.emptyMessage = null;

        if (this.loadingdisplay && this.loadingdisplay.active) {
            this.loadingdisplay.setPosition(200, 100);
            this.loadingdisplay.setStyle({
                ...this.main.getTextFormat(20),
                color: '#000000',
                wordWrap: { width: 200 },
            });
            this.loadingdisplay.setText('Loading...');
            this.loadingdisplay.setVisible(true);
        }

        const reqSeq = ++this._requestSeq;

        if (!OnlineBackend.isConfigured()) {
            this.makexmldisplay([], { offline: true });
            return;
        }

        try {
            const levels = await this.fetchLevelList(this.currentoffset);
            if (this.KILL || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            this.makexmldisplay(Array.isArray(levels) ? levels : []);
        } catch (err) {
            if (this.KILL || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            this.errorhandle(err);
        }
    }

    makexmldisplay(levels, { offline = false } = {}) {
        if (this.KILL || !this.main) {
            return;
        }
        if (this.browsedisplay) {
            this.browsedisplay.destroy();
        }
        this.browsedisplay = this.scene.add.container(0, 0);
        this.selectionarray = [];
        this.emptyMessage = null;
        if (this.loadingdisplay && this.loadingdisplay.active) {
            this.loadingdisplay.setVisible(false);
        }

        const pageLevels = Array.isArray(levels) ? levels.slice(0, 5) : [];
        let i = 0;

        if (pageLevels.length === 0) {
            const msg = offline ? 'Online server unavailable.' : 'No levels found.';
            this.emptyMessage = SubmitMenu.maketextdisplay(
                this.scene, 130, 150, msg, 14, 280, 120);
            this.browsedisplay.add(this.emptyMessage);
        } else {
            for (const s of pageLevels) {
                const info = {
                    id: s.id,
                    level_name: s.level_name || 'Untitled',
                    creator_name: s.creator_name || 'Anonymous',
                    ratingavg: s.ratingavg ?? 0,
                    ratingcount: s.ratingcount ?? 0,
                    playcount: s.playcount ?? 0,
                    date_created: s.date_created || '',
                };
                const o = new OnlineBrowseSelection(
                    this.scene,
                    this.browsedisplay,
                    90,
                    25 + 65 * i,
                    info,
                    this.getSelectionDisplayMode(),
                    (selectedInfo) => {
                        if (this.KILL) {
                            return;
                        }
                        this.KILL = true;
                        this.loadwithid(selectedInfo);
                    }
                );
                o.container.on('pointerover', () => {
                    this.bdispclr();
                    o.draw(0.2);
                });
                this.selectionarray.push(o);
                i += 1;
            }
        }

        const prevbutton = this.scene.add.container(93, 356);
        if (this.scene.textures.exists('btn_prev')) {
            const prevImg = this.scene.add.image(0, 0, 'btn_prev').setOrigin(0, 0);
            prevbutton.add(prevImg);
            prevbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, prevImg.width, prevImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        prevbutton.on('pointerdown', () => {
            this.currentoffset = Math.max(0, this.currentoffset - 5);
            this.loaddisplay();
        });
        prevbutton.setVisible(this.currentoffset > 0);
        this.prevbutton = prevbutton;
        this.browsedisplay.add(prevbutton);

        const nextbutton = this.scene.add.container(400, 356);
        if (this.scene.textures.exists('btn_next')) {
            const nextImg = this.scene.add.image(0, 0, 'btn_next').setOrigin(0, 0);
            nextbutton.add(nextImg);
            nextbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, nextImg.width, nextImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        nextbutton.on('pointerdown', () => {
            this.currentoffset += 5;
            this.loaddisplay();
        });
        nextbutton.setVisible(i >= 5);
        this.nextbutton = nextbutton;
        this.browsedisplay.add(nextbutton);

        // Mirrors BrowseMostPlayedGame.as line 149 ("Page " + (this.currentoffset / 5)).
        const pagedisp = SubmitMenu.maketextdisplay(
            this.scene, 228, 358, 'Page ' + Math.floor(this.currentoffset / 5), 12, 100, 30);
        this.pagedisp = pagedisp;
        this.browsedisplay.add(pagedisp);
    }

    async loadwithid(info) {
        this.thislevelinfo = info;
        this.currentlevelinfo = info;
        this.KILL = false;

        if (this.browsedisplay) {
            this.browsedisplay.destroy();
            this.browsedisplay = null;
        }
        this.selectionarray = [];
        if (this.loadingdisplay && this.loadingdisplay.active) {
            this.loadingdisplay.setPosition(200, 100);
            this.loadingdisplay.setStyle({
                ...this.main.getTextFormat(20),
                color: '#000000',
                wordWrap: { width: 200 },
            });
            this.loadingdisplay.setText('Loading...');
            this.loadingdisplay.setVisible(true);
        }

        const reqSeq = ++this._requestSeq;
        try {
            const levelFull = await OnlineBackend.getById(info.id);
            if (this.KILL || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            const xml = typeof levelFull === 'string'
                ? levelFull
                : (levelFull && levelFull.level_data);
            if (!xml) {
                this.errorhandle(new Error('Failed to load level data.'));
                return;
            }
            this.clvlxml = xml;
            if (this.bg) {
                this.bg.setVisible(false);
            }
            if (this.loadingdisplay) {
                this.loadingdisplay.setVisible(false);
            }
            this.KILL = false;
            this.startLevel();
        } catch (err) {
            if (this.KILL || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            this.errorhandle(err);
        }
    }

    startLevel() {
        if (this.KILL || !this.clvlxml) {
            return;
        }
        if (this.startsong) {
            this.main.playSpecific(MUSIC.ONLINE);
            this.startsong = false;
        }
        this.numdeath += 1;

        const nom = extractLevelName(
            this.clvlxml,
            this.thislevelinfo ? this.thislevelinfo.level_name : ''
        );
        this.currentgame = new GameEngine(this.scene, {
            clvlxml: this.clvlxml,
            name: nom,
            usebackbutton: true,
            useBg: -1,
            hasskip: true,
            deathcount: Math.max(0, this.numdeath),
            curfunction: this,
            sceneData: null,
        });
    }

    nextLevel(hitgoal) {
        this.startsong = true;
        this.numdeath = -1;
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        RenderModeManager.applySceneMode('MenuScene');

        if (hitgoal) {
            this.reviewMenu = new ReviewSubmitMenu(
                this.scene, null, this, this.remakeUI, this.main, this.thislevelinfo);
        } else {
            this.remakeUI();
        }
    }

    remakeUI() {
        if (this.KILL) {
            return;
        }
        if (this.reviewMenu) {
            this.reviewMenu.destroy();
            this.reviewMenu = null;
        }
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        RenderModeManager.applySceneMode('MenuScene');
        this.main.playSpecific(MUSIC.MENU_MUSIC);

        if (!this.bg || !this.bg.active) {
            this.initbg();
        } else {
            this.bg.setVisible(true);
            if (this.loadingdisplay && this.loadingdisplay.active) {
                this.loadingdisplay.setVisible(true);
            }
        }
        this.loaddisplay();
    }

    bdispclr() {
        if (!this.selectionarray) {
            return;
        }
        for (const t of this.selectionarray) {
            if (t && typeof t.draw === 'function') {
                t.draw(0);
            }
        }
    }

    errorhandle(e) {
        if (this.browsedisplay) {
            this.browsedisplay.setVisible(false);
        }
        if (this.loadingdisplay && this.loadingdisplay.active) {
            this.loadingdisplay.setVisible(true);
            this.loadingdisplay.setPosition(145, 140);
            this.loadingdisplay.setStyle({
                ...this.main.getTextFormat(10),
                color: '#ff0000',
                wordWrap: { width: 220 },
            });
            const msg = e && e.message ? e.message : String(e || 'Unknown error');
            this.loadingdisplay.setText('Network error: ' + msg + '\nPlease try again.');
        }
    }

    destroy() {
        if (this.KILL && !this.bg && !this.browsedisplay && !this.loadingdisplay && !this.currentgame && !this.reviewMenu) {
            return;
        }
        this.KILL = true;
        this._requestSeq += 1;

        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        if (this.reviewMenu) {
            this.reviewMenu.destroy();
            this.reviewMenu = null;
        }
        if (this.browsedisplay) {
            this.browsedisplay.destroy();
            this.browsedisplay = null;
        }
        if (this.loadingdisplay) {
            this.loadingdisplay.destroy();
            this.loadingdisplay = null;
        }
        if (this.bg) {
            this.bg.destroy();
            this.bg = null;
        }
        this.backbutton = null;
        this.prevbutton = null;
        this.nextbutton = null;
        this.pagedisp = null;
        this.emptyMessage = null;
        this.selectionarray = null;
        this.clvlxml = null;
        this.clearObjects();
        RenderModeManager.applySceneMode('MenuScene');

        const main = this.main;
        this.main = null;
        if (main && !main.suppressMenuRecreate) {
            main.curfunction = new JumpDieCreateMenu(main);
        }
    }
}
