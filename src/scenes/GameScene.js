// GameScene.js - Phaser wrapper for the GameEngine runtime.

import GameEngine from '../GameEngine.js';

export default class GameScene extends Phaser.Scene {
    constructor() {
        super({ key: 'GameScene' });
    }

    init(data = {}) {
        const safeData = data && typeof data === 'object' ? data : {};
        this.sceneData = { ...safeData };
        this.mode = safeData.mode;
        this.world = safeData.world || 1;
        this.level = safeData.level || 1;
        this.useBg = safeData.useBg !== undefined ? safeData.useBg : (safeData.world ? safeData.world : -1);
        this.cacheKey = safeData.cacheKey || `world${this.world}_level${this.level}`;
        this.clvlxml = safeData.clvlxml || null;
        this.levelName = safeData.name || (safeData.world > 0 ? `world ${this.world}-${this.level}` : '');
        this.usebackbutton = Boolean(safeData.usebackbutton);
        this.hasskip = safeData.hasskip !== false;
        this.deathcount = safeData.deathcount || 0;
    }

    create() {
        if (window.jumpDieCreateMain) {
            window.jumpDieCreateMain.setScene(this);
        }
        const cleanupEngine = () => {
            this.events.off('shutdown', cleanupEngine);
            this.events.off('destroy', cleanupEngine);
            if (this.gameEngine && !this.gameEngine.cleared) {
                this.gameEngine.clear();
            }
        };
        this.events.once('shutdown', cleanupEngine);
        this.events.once('destroy', cleanupEngine);
        this._createGameEngine();
    }

    _createGameEngine() {
        // Source XML remains canonical for campaign/challenge levels during the direct port.
        const levelText = this.clvlxml || this.cache.text.get(this.cacheKey) || this.cache.text.get('world1_level1');
        this.gameEngine = new GameEngine(this, {
            clvlxml: levelText,
            name: this.levelName,
            usebackbutton: this.usebackbutton,
            useBg: this.useBg,
            hasskip: this.hasskip,
            deathcount: this.deathcount,
            curfunction: window.jumpDieCreateMain ? window.jumpDieCreateMain.curfunction : null,
            sceneData: this.sceneData,
        });
    }

    update(time, delta) {
        if (this.gameEngine) {
            this.gameEngine.update(time, delta);
        }
    }
}
