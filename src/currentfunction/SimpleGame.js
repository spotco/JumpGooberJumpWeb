import CurrentFunction from './CurrentFunction.js';

export default class SimpleGame extends CurrentFunction {
    constructor(main, xml, name) {
        super(main);
        this.currentgame = null;
        this.xml = xml;
        this.lname = name;
    }

    destroy() {
        if (this.currentgame && !this.currentgame.cleared && typeof this.currentgame.clear === 'function') {
            this.currentgame.clear();
        }
        this.clearObjects();
        this.currentgame = null;
        this.currentGame = null;
        if (this.main.curfunction === this) {
            this.main.curfunction = null;
        }
        if (this.main.suppressMenuRecreate) {
            return;
        }
        if (this.scene && this.scene.scene && this.scene.scene.key !== 'MenuScene') {
            this.scene.scene.start('MenuScene');
        } else {
            this.main.showMenu();
        }
    }

    startLevel() {
        this.clearObjects();
        this.scene.scene.start('GameScene', {
            mode: null,
            world: -1,
            level: 1,
            clvlxml: this.xml,
            name: this.lname,
            currentfunction: 'SimpleGame',
        });
    }

    nextLevel(hitgoal) {
        this.destroy();
    }
}
