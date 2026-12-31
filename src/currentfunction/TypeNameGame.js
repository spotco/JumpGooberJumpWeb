// TypeNameGame.js - Direct level lookup by name.
// Mirrors currentfunction/TypeNameGame.as.

import CurrentFunction from './CurrentFunction.js';
import JumpDieCreateMenu from './JumpDieCreateMenu.js';
import GameEngine from '../GameEngine.js';
import RenderModeManager from '../RenderModeManager.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import TextWindow from '../misc/TextWindow.js';
import ConfirmationWindow from '../misc/ConfirmationWindow.js';

function extractLevelName(xml, fallback = '') {
    if (typeof xml === 'string') {
        const match = xml.match(/<level\b[^>]*\bname="([^"]*)"/i);
        if (match && match[1]) {
            return match[1];
        }
    }
    return fallback;
}

export default class TypeNameGame extends CurrentFunction {
    constructor(main) {
        super(main);
        this.currentGame = null;
        this.currentgame = null;
        this.menuprompt = null;
        this.currentlevelxml = null;
        this.currentlevelinfo = null;
        this.die = false;
        this._requestSeq = 0;
        this.promptnew();
    }

    _destroyPrompt() {
        if (this.menuprompt && typeof this.menuprompt.destroy === 'function') {
            this.menuprompt.destroy();
        }
        this.menuprompt = null;
    }

    promptnew() {
        if (this.die) {
            return;
        }
        this._requestSeq += 1;
        this._destroyPrompt();
        RenderModeManager.applySceneMode('MenuScene');
        this.menuprompt = new TextWindow(
            this.scene,
            null,
            'Enter the name of the level you would like to play.',
            this,
            () => {
                const name = this.menuprompt && this.menuprompt.entryfield
                    ? this.menuprompt.entryfield.text
                    : '';
                this.getNewLevel(name);
            }
        );
    }

    async getNewLevel(name) {
        if (this.die) {
            return;
        }
        this._destroyPrompt();
        const reqSeq = ++this._requestSeq;

        const trimmed = String(name || '').trim();
        if (!trimmed) {
            this._showRetry('Invalid request. Retry?');
            return;
        }

        if (!OnlineBackend.isConfigured()) {
            this._showRetry('Online server unavailable. Retry?');
            return;
        }

        try {
            const matches = await OnlineBackend.getByName(trimmed, 0);
            if (this.die || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            if (!Array.isArray(matches) || matches.length === 0) {
                this._showRetry('Level not found. Retry?');
                return;
            }
            const exact = matches.find(
                (m) => String(m.level_name || '').toLowerCase() === trimmed.toLowerCase()
            );
            const target = exact || matches[0];
            const levelFull = await OnlineBackend.getById(target.id);
            if (this.die || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            const xml = typeof levelFull === 'string'
                ? levelFull
                : (levelFull && levelFull.level_data);
            if (!xml) {
                this._showRetry('Level not found. Retry?');
                return;
            }
            this.currentlevelinfo = target;
            this.currentlevelxml = xml;
            this.startLevel();
        } catch (err) {
            if (this.die || !this.main || this.main.curfunction !== this || reqSeq !== this._requestSeq) {
                return;
            }
            this._showRetry('Level not found. Retry?');
        }
    }

    _showRetry(question) {
        this._destroyPrompt();
        this.menuprompt = new ConfirmationWindow(
            this.scene,
            null,
            question,
            this,
            () => this.promptnew(),
            () => this.destroy()
        );
    }

    startLevel() {
        if (this.die || !this.currentlevelxml) {
            return;
        }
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
            curfunction: this,
            sceneData: null,
        });
        this.currentGame = engine;
        this.currentgame = engine;
    }

    nextLevel(hitgoal) {
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        this.currentGame = null;
        this.promptnew();
    }

    destroy() {
        if (this.die) {
            return;
        }
        this.die = true;
        this._requestSeq += 1;
        this._destroyPrompt();
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        this.currentGame = null;
        this.currentlevelxml = null;
        this.currentlevelinfo = null;
        this.clearObjects();
        RenderModeManager.applySceneMode('MenuScene');

        const main = this.main;
        this.main = null;
        if (main && !main.suppressMenuRecreate) {
            main.curfunction = new JumpDieCreateMenu(main);
        }
    }
}
