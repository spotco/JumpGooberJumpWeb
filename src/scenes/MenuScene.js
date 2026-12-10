// MenuScene.js - Thin Phaser wrapper around currentfunction/JumpDieCreateMenu.js.

export default class MenuScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MenuScene' });
    }

    create() {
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
    }
}
