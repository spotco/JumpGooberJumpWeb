// MenuScene.js - Thin Phaser wrapper around currentfunction/JumpDieCreateMenu.js.

import RenderModeManager from '../RenderModeManager.js';

export default class MenuScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MenuScene' });
    }

    create() {
        RenderModeManager.applySceneMode('MenuScene');
        if (window.jumpDieCreateMain) {
            window.jumpDieCreateMain.setScene(this);
            window.jumpDieCreateMain.showMenu();
        }
    }

    update(time, delta) {
        const main = window.jumpDieCreateMain;
        const cur = main && main.curfunction;
        if (cur && cur.currentgame && !cur.currentgame.cleared && typeof cur.currentgame.update === 'function') {
            cur.currentgame.update(time, delta);
        }
        if (cur && cur.reviewMenu && typeof cur.reviewMenu.update === 'function') {
            cur.reviewMenu.update(time, delta);
        }
    }
}
