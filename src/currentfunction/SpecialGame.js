import { MUSIC } from '../Constants.js';
import RenderModeManager from '../RenderModeManager.js';
import GameEngine from '../GameEngine.js';
import WinAnimation from '../misc/WinAnimation.js';
import Fireworks from '../misc/Fireworks.js';
import CurrentFunction from './CurrentFunction.js';
import JumpDieCreateMenu from './JumpDieCreateMenu.js';

export default class SpecialGame extends CurrentFunction {
    constructor(main) {
        super(main);
        this.currentgame = null;
        this.clvl = 1;
        this.lvl_select_options = {};
        this.deathcount = -1;
        this.scrollTween = null;
        this._winCleanup = null;
        this._startingGame = false;
        this.keyHandler = this.kbl_press.bind(this);
        this.make_level_select();
        this.scene.input.keyboard.on('keyup', this.keyHandler);
        this.moveclvl();
    }

    clearObjects() {
        if (this.scrollTween) {
            this.scrollTween.stop();
            this.scrollTween = null;
        }
        super.clearObjects();
    }

    kbl_press(e) {
        if (e.key === 'ArrowUp') {
            this.clvl -= 1;
            if (this.clvl < 1) {
                this.clvl = 4;
            }
            this.moveclvl();
        } else if (e.key === 'ArrowDown') {
            this.clvl += 1;
            if (this.clvl > 4) {
                this.clvl = 1;
            }
            this.moveclvl();
        } else if (e.code === 'Space') {
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.off('keyup', this.keyHandler);
            }
            if (this.clvl === 4) {
                this.destroy();
            } else {
                this.start_game(this.clvl);
            }
        }
    }

    make_level_select() {
        const bg = this.add(this.scene.add.tileSprite(250, 260, 500, 520, 'bg1'));
        this.scrollTween = this.scene.tweens.add({
            targets: bg,
            tilePositionY: -1050,
            duration: 42000,
            repeat: -1,
        });
        this.add(this.scene.add.image(250, 260, 'transparentmenu').setAlpha(0.85));
        const bgmenu = JumpDieCreateMenu.getTextBubble(this.scene);
        if (bgmenu && typeof bgmenu.setAlpha === 'function') {
            bgmenu.setAlpha(0.7);
        }
        this.add(bgmenu);
        this.add(this.scene.add.text(175, 131, 'Challenge Levels', this.main.getTextFormat(16)));
        this.cursor = this.add(this.scene.add.image(-100, -100, 'guy_stand').setOrigin(0, 0).setScale(1));
        for (let i = 1; i < 4; i += 1) {
            this.lvl_select_options[i] = this.makeOption(185, 165 + 28 * (i - 1), i, `Challenge ${i}`);
        }
        // Mirrors SpecialGame.as:100-115: Back button uses GameEngine.mb2 (btn_back) at (227, 349)
        // inside the bubble so the cursor at (option.x - 26, option.y) stays visible onscreen.
        if (this.scene.textures && this.scene.textures.exists('btn_back')) {
            const backBtn = this.add(
                this.scene.add.image(227, 349, 'btn_back')
                    .setOrigin(0, 0)
                    .setInteractive({ useHandCursor: true })
            );
            backBtn.clvl = 4;
            backBtn.on('pointerover', () => {
                this.clvl = 4;
                this.moveclvl();
            });
            backBtn.on('pointerdown', () => {
                this.destroy();
            });
            this.lvl_select_options[4] = backBtn;
        } else {
            this.lvl_select_options[4] = this.makeOption(227, 349, 4, 'Back');
        }
    }

    makeOption(x, y, clvl, label) {
        const button = this.add(this.scene.add.text(x, y, label, this.main.getTextFormat(14))
            .setInteractive({ useHandCursor: true }));
        button.clvl = clvl;
        button.on('pointerover', () => {
            this.clvl = clvl;
            this.moveclvl();
        });
        button.on('pointerdown', () => {
            if (clvl === 4) {
                this.destroy();
            } else {
                this.start_game(clvl);
            }
        });
        return button;
    }

    moveclvl() {
        const option = this.lvl_select_options[this.clvl];
        if (option) {
            this.cursor.setPosition(option.x - 26, option.y);
        }
    }

    start_game(clvl) {
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.off('keyup', this.keyHandler);
        }
        if (this.currentgame != null || this._startingGame) {
            return;
        }
        this._startingGame = true;
        this.clvl = clvl;
        this.xml = `challenge_level${clvl}`;
        this.main.playSpecific(MUSIC.BOSSSONG);
        this.clearObjects();
        this.startLevel();
    }

    startLevel() {
        this.deathcount += 1;
        this.clearObjects();
        this.scene.scene.start('GameScene', {
            mode: null,
            world: -1,
            useBg: -1,
            hasskip: false,
            level: this.clvl,
            cacheKey: this.xml,
            currentfunction: 'SpecialGame',
            deathcount: this.deathcount,
        });
    }

    nextLevel(hitgoal) {
        this._startingGame = false;
        if (hitgoal) {
            this.win_screen();
        } else {
            this.destroy();
        }
    }

    playWinSound() {
        this.main.playSpecific(MUSIC.BOSSENDSONG, false);
    }

    win_screen() {
        if (this._winCleanup) {
            this._winCleanup();
        }
        RenderModeManager.applySceneMode('MenuScene');
        const gameTime = this.lastGameTime != null
            ? this.lastGameTime
            : (this.currentgame ? this.currentgame.game_time : 0);
        const displaytime = GameEngine.gettimet(gameTime);
        this.clearObjects();
        this.add(this.scene.add.image(250, 260, 'menu_bg'));
        const bub = JumpDieCreateMenu.getTextBubble(this.scene);
        if (bub && typeof bub.setAlpha === 'function') {
            bub.setAlpha(0.7);
        }
        this.add(bub);
        this.add(this.scene.add.text(20, 15, 'Level Complete!', this.main.getTextFormat(60, 2)));

        // Mirrors SpecialGame.as:164-195 — show Time & Deaths centered in a 230px
        // box and wait 1000ms before blinking the prompt and enabling Space continue.
        const baseText = `Time: ${displaytime}\nDeaths: ${this.deathcount}`;
        const promptText = `${baseText}\n\nPress Space\nto Continue`;
        const displayText = this.scene.add.text(127, 210, baseText, {
            ...this.main.getTextFormat(17),
            fixedWidth: 230,
            align: 'center',
        });
        this.add(displayText);

        const winanim = new WinAnimation(this.scene);
        winanim.container.setPosition(140, 140);
        this.add(winanim.container);
        winanim.start();

        this.main.stop();
        this.playWinSound();

        const fireworks = new Fireworks(this.scene);
        this.add(fireworks.container);
        const fireworksTimer = this.scene.time.addEvent({
            delay: 30,
            loop: true,
            callback: () => fireworks.update(),
        });

        let showPrompt = false;
        let freshPressSeen = false;
        let enableTimer = null;
        const downHandler = (e) => {
            if (e.code === 'Space') {
                freshPressSeen = true;
            }
        };
        const upHandler = (e) => {
            if (e.code === 'Space' && freshPressSeen) {
                cleanup();
                this.destroy();
            }
        };
        const blinkTimer = this.scene.time.addEvent({
            delay: 1000,
            loop: true,
            callback: () => {
                showPrompt = !showPrompt;
                if (displayText && displayText.scene) {
                    displayText.setText(showPrompt ? promptText : baseText);
                }
            },
        });
        const cleanup = () => {
            this._winCleanup = null;
            if (enableTimer) {
                enableTimer.remove(false);
                enableTimer = null;
            }
            if (blinkTimer) {
                blinkTimer.remove(false);
            }
            if (fireworksTimer) {
                fireworksTimer.remove(false);
            }
            fireworks.destroy();
            winanim.destroy();
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.off('keydown', downHandler);
                this.scene.input.keyboard.off('keyup', upHandler);
            }
        };
        this._winCleanup = cleanup;

        enableTimer = this.scene.time.delayedCall(1000, () => {
            enableTimer = null;
            if (this._winCleanup && this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.on('keydown', downHandler);
                this.scene.input.keyboard.on('keyup', upHandler);
            }
        });
    }

    destroy() {
        this._startingGame = false;
        if (this._winCleanup) {
            this._winCleanup();
        }
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.off('keyup', this.keyHandler);
        }
        this.clearObjects();
        if (this.main.curfunction === this) {
            this.main.curfunction = null;
        }
        this.currentgame = null;
        this.currentGame = null;
        if (this.main.suppressMenuRecreate) {
            return;
        }
        if (this.scene && this.scene.scene && this.scene.scene.key !== 'MenuScene') {
            this.scene.scene.start('MenuScene');
        } else {
            this.main.curfunction = new JumpDieCreateMenu(this.main);
        }
    }
}
