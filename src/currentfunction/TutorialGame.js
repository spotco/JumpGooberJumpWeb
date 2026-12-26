// TutorialGame.js - Campaign world select/progression port.

import { MUSIC } from '../Constants.js';
import WinAnimation from '../misc/WinAnimation.js';
import Fireworks from '../misc/Fireworks.js';
import GameEngine from '../GameEngine.js';
import CurrentFunction from './CurrentFunction.js';
import JumpDieCreateMenu from './JumpDieCreateMenu.js';

export default class TutorialGame extends CurrentFunction {
    constructor(main, options = {}) {
        super(main);
        this.levels = [];
        this.clvl = 1;
        this.currentGame = null;
        this.switchsong = false;
        this.buttonarray = [];
        this.thisnametext = options.name || 'World 1';
        this.thisworld = options.world || 1;
        this.maxlvl = 1;
        this.prev_game_time_store = 0;
        this.keyHandler = this.kblmanager.bind(this);
        this.selector = null;
        this.besttimebubble = null;
        this.besttimeText = null;

        this.makeLevelArray();
        this.getsave();
        this.levelSelect();
    }

    getsave() {
        this.maxlvl = this.main.localdata.data[`world${this.thisworld}`] || 1;
    }

    makeKbListeners() {
        this.scene.input.keyboard.on('keyup', this.keyHandler);
    }

    kblmanager(e) {
        if (e.key === 'ArrowUp') {
            this.clvl -= 1;
            if (this.clvl === 0) {
                this.clvl = -1;
            } else if (this.clvl < -1) {
                this.clvl = 11;
            }
            if (this.clvl > this.maxlvl) {
                this.clvl = this.maxlvl;
            }
            this.moveclvl();
        } else if (e.key === 'ArrowDown') {
            this.clvl += 1;
            if (this.clvl > 11) {
                this.clvl = -1;
            } else if (this.clvl === 0) {
                this.clvl = 1;
            }
            if (this.clvl > this.maxlvl) {
                this.clvl = -1;
            }
            this.moveclvl();
        } else if (e.code === 'Space') {
            if (this.clvl === -1) {
                this.destroy();
            } else {
                this.playGame();
            }
        }
    }

    moveclvl() {
        const target = this.buttonarray.find((button) => button.clvl === this.clvl);
        if (!target) {
            return;
        }
        for (const button of this.buttonarray) {
            button.drawState(button === target);
        }
        // Goober sits in the reserved cursor area inside the button.
        this.selector.setPosition(target.x + 8, target.y + 4);
        this.updateRecordPanel();
    }

    // Stationary record panel (72,348,356,64): never moves with the
    // selector, and never carries a previous level's time/rank forward.
    updateRecordPanel() {
        if (!this.recordLabel) {
            return;
        }
        if (this.clvl === -1) {
            this.recordLabel.setText('Return to the main menu');
            this.recordLabel.setOrigin(0.5, 0.5);
            this.recordLabel.setPosition(250, 380);
            this.recordTime.setText('');
            this.recordRank.setVisible(false);
            this.recordRankText.setVisible(false);
            return;
        }
        this.recordLabel.setOrigin(0, 0.5);
        this.recordLabel.setPosition(88, 364);
        this.recordLabel.setText(`Level ${this.clvl} best time`);
        const stostr = `${this.thisworld}-${this.clvl}`;
        const saved = this.main.localdata.data[stostr];
        if (saved) {
            const rank = TutorialGame.parserank(
                TutorialGame.parsetime(saved),
                this.thisworld,
                this.clvl,
                this.main.rankdata,
            );
            this.recordTime.setText(saved);
            this.recordRankText.setText(`RANK ${rank}`);
            this.recordRank.setVisible(true);
            this.recordRankText.setVisible(true);
        } else {
            this.recordTime.setText('No time yet');
            this.recordRank.setVisible(false);
            this.recordRankText.setVisible(false);
        }
    }

    getScrollingBg() {
        return `bg${this.thisworld}`;
    }

    levelSelect() {
        const bg = this.add(this.scene.add.tileSprite(250, 260, 500, 520, this.getScrollingBg()));
        this.scene.tweens.add({ targets: bg, tilePositionY: -1050, duration: 42000, repeat: -1 });
        this.add(this.scene.add.image(250, 260, 'transparentmenu').setAlpha(0.85));

        // Centered cream panel (48,40,404,440) replacing the oversized
        // speech-bubble panel. All twelve controls live inside it.
        const panel = this.scene.add.graphics();
        panel.fillStyle(0xfff9e9, 1);
        panel.fillRoundedRect(48, 40, 404, 440, 20);
        panel.lineStyle(2, 0x202440, 1);
        panel.strokeRoundedRect(49, 41, 402, 438, 19);
        this.add(panel);
        this.add(this.scene.add.text(250, 72, this.thisnametext, {
            fontFamily: 'Bienvenu, Arial, sans-serif',
            fontSize: '28px',
            color: '#202440',
        }).setOrigin(0.5, 0.5));

        const rowTops = [104, 144, 184, 224, 264];
        for (let i = 1; i <= 10; i += 1) {
            const x = i <= 5 ? 72 : 256;
            const y = rowTops[(i - 1) % 5];
            this.createLevelButton(x, y, i, `Level ${i}`, i > this.maxlvl);
        }
        this.createLevelButton(164, 304, 11, 'Level 11 (boss)', 11 > this.maxlvl);
        this.createLevelButton(164, 424, -1, 'Back', false);

        // Stationary record panel (72,348,356,64).
        const recordBg = this.scene.add.graphics();
        recordBg.fillStyle(0x202440, 1);
        recordBg.fillRoundedRect(72, 348, 356, 64, 8);
        recordBg.lineStyle(2, 0xffe339, 1);
        recordBg.strokeRoundedRect(73, 349, 354, 62, 7);
        this.add(recordBg);
        this.recordLabel = this.scene.add.text(88, 364, '', {
            fontFamily: 'Arial, sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#ffffff',
        }).setOrigin(0, 0.5);
        this.recordTime = this.scene.add.text(88, 388, '', {
            fontFamily: 'Courier New, monospace', fontSize: '17px', color: '#8be6cf',
        }).setOrigin(0, 0.5);
        this.recordRank = this.scene.add.rectangle(364, 380, 96, 36, 0x8be6cf, 1)
            .setStrokeStyle(2, 0x202440, 1);
        this.recordRankText = this.scene.add.text(364, 380, '', {
            fontFamily: 'Arial, sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#202440',
        }).setOrigin(0.5, 0.5);
        this.add(this.recordLabel);
        this.add(this.recordTime);
        this.add(this.recordRank);
        this.add(this.recordRankText);
        // Rank badge is a container-like pair; keep visibility in sync.
        this.recordRank.setVisible(false);
        this.recordRankText.setVisible(false);

        this.selector = this.add(this.scene.add.container(0, 0).setDepth(30));
        // Origin (0,0) so (x+8, y+4) is the sprite's top-left corner,
        // fully inside the button's reserved cursor area.
        this.selector.add(this.scene.add.image(0, 0, 'guy_stand').setOrigin(0, 0));
        this.makeKbListeners();
        this.moveclvl();
        // The record panel is built after the buttons; re-run so the
        // initial selection paints its record correctly.
        this.updateRecordPanel();
    }

    createLevelButton(x, y, clvl, text, locked) {
        const container = this.add(this.scene.add.container(x, y));
        const bg = this.scene.add.graphics();
        // Centered in the reserved label area (38..134, 4..28): center
        // (86, 16). Shrink long labels (e.g. "Level 11 (boss)") so they
        // stay inside that area and clear the cursor zone.
        const label = this.scene.add.text(86, 16, text, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#202440',
        }).setOrigin(0.5, 0.5);
        if (label.width > 96) {
            label.setFontSize(13);
        }
        if (label.width > 96) {
            label.setFontSize(12);
        }
        container.add([bg, label]);
        container.clvl = clvl;
        container.x = x;
        container.y = y;
        container.locked = locked;
        container.drawState = (selected) => {
            bg.clear();
            if (locked) {
                bg.fillStyle(0xdde1ee, 1);
                bg.fillRoundedRect(0, 0, 172, 32, 8);
                bg.lineStyle(2, 0x4b536d, 1);
                bg.strokeRoundedRect(1, 1, 170, 30, 7);
                label.setColor('#4b536d');
                // Padlock in the reserved (140,6,20,20) area.
                bg.fillStyle(0x4b536d, 1);
                bg.fillRoundedRect(144, 14, 12, 9, 2);
                bg.lineStyle(2, 0x4b536d, 1);
                bg.strokeRoundedRect(146, 8, 8, 7, 4);
            } else if (selected) {
                bg.fillStyle(0x202440, 1);
                bg.fillRoundedRect(0, 0, 172, 32, 8);
                bg.lineStyle(2, 0xffe339, 1);
                bg.strokeRoundedRect(1, 1, 170, 30, 7);
                label.setColor('#ffe339');
            } else {
                bg.fillStyle(0xffffff, 1);
                bg.fillRoundedRect(0, 0, 172, 32, 8);
                bg.lineStyle(2, 0x202440, 1);
                bg.strokeRoundedRect(1, 1, 170, 30, 7);
                label.setColor('#202440');
            }
        };
        container.drawState(false);
        this.buttonarray.push(container);
        if (!locked) {
            bg.setInteractive(
                new Phaser.Geom.Rectangle(0, 0, 172, 32),
                Phaser.Geom.Rectangle.Contains,
            );
            bg.input.useHandCursor = true;
            bg.on('pointerover', () => {
                this.clvl = clvl;
                this.moveclvl();
            });
            bg.on('pointerdown', () => {
                this.clvl = clvl;
                if (clvl === -1) {
                    this.destroy();
                } else {
                    this.playGame();
                }
            });
        }
        return container;
    }

    playGame() {
        this.scene.input.keyboard.off('keyup', this.keyHandler);
        this.numDeath = 0;
        this.switchsong = true;
        this.clearObjects();
        this.main.stop();
        this.startLevel();
    }

    startLevel() {
        if (this.clvl >= this.levels.length) {
            this.worldcompleteart();
            return;
        }
        if (this.currentGame != null) {
            this.prev_game_time_store += this.currentGame.game_time || 0;
        }
        this.currentGame = null;
        if (this.switchsong) {
            this.getsong();
            // Mirrors TutorialGame.as: start music at volume 0.01 so
            // GameEngine.soundfadein() fades it in cleanly.
            if (!this.main.mute && this.main.soundManager && this.main.soundManager.currentMusic) {
                this.main.soundManager.currentMusic.setVolume(0.01);
            }
            this.switchsong = false;
        }
        const hasskip = this.clvl < this.maxlvl;
        this.scene.scene.start('GameScene', {
            mode: this.main.currentMode,
            world: this.thisworld,
            level: this.clvl,
            hasskip,
            currentfunction: this.constructor.name,
        });
    }

    worldcompleteart() {
        this.main.stop();
        this.clearObjects();
        this.main.playsfx('wow');
        this.add(this.scene.add.image(250, 260, `complete${this.thisworld}`));
        this.add(this.scene.add.rectangle(250, 491, 500, 58, 0xffffff, 0.5));
        this.add(this.scene.add.text(60, 470, `World ${this.thisworld} complete!`, this.main.getTextFormat(45, 2)));
        this.add(this.scene.add.text(260, 500, '(Press space to continue)', this.main.getTextFormat(10)));
        const handler = (e) => {
            if (e.code === 'Space') {
                this.scene.input.keyboard.off('keyup', handler);
                if (this.thisworld === 3) {
                    this.credits();
                } else {
                    this.destroy();
                }
            }
        };
        // Mirrors TutorialGame.as: wait 400ms before attaching Space-to-continue
        // so releasing Space from the boss level cannot accidentally skip it.
        this.scene.time.delayedCall(400, () => {
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.on('keyup', handler);
            }
        });
    }

    credits() {
        this.clearObjects();
        this.add(this.scene.add.image(250, 260, 'menu_bg'));
        const creditslist = this.add(this.scene.add.image(250, 0, 'creditslist').setOrigin(0.5, 0).setAlpha(0));
        this.add(this.scene.add.image(250, 260, 'transparentmenu'));
        this.add(this.scene.add.text(365, 502, '(Press space to skip)', this.main.getTextFormat(10)));
        this.main.playSpecific(MUSIC.ONLINE);
        this.scene.tweens.add({
            targets: creditslist,
            y: -1950,
            alpha: 1,
            duration: 34000,
            onComplete: () => this.destroy(),
        });
        const handler = (e) => {
            if (e.code === 'Space') {
                this.scene.input.keyboard.off('keyup', handler);
                this.destroy();
            }
        };
        // Mirrors TutorialGame.as: wait 400ms before attaching Space-to-continue
        // so releasing Space from the boss level cannot accidentally skip it.
        this.scene.time.delayedCall(400, () => {
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.on('keyup', handler);
            }
        });
    }

    getsong() {
        if (this.clvl === 11) {
            this.main.playSpecific(MUSIC.BOSSSONG);
        } else {
            this.main.playSpecific(MUSIC.SONG1);
        }
    }

    nextLevel(hitgoal) {
        if (hitgoal) {
            this.levelcompletescreen();
        } else {
            this.loadNextLevel();
        }
        this.prev_game_time_store = 0;
    }

    save(msectotal, displaytime) {
        const worldKey = `world${this.thisworld}`;
        this.main.localdata.data[worldKey] = Math.max(this.clvl + 1, this.main.localdata.data[worldKey] || 1);
        const stostr = `${this.thisworld}-${this.clvl}`;
        if (!this.main.localdata.data[stostr] || TutorialGame.parsetime(this.main.localdata.data[stostr]) > msectotal) {
            this.main.localdata.data[stostr] = displaytime;
        }
        this.main.localdata.flush();
    }

    static parsetime(t) {
        const saveddat = String(t).split(':');
        let savedsum = 0;
        for (let i = 0; i < saveddat.length; i += 1) {
            if (i === 0) {
                savedsum += 60000 * Number(saveddat[i]);
            } else if (i === 1) {
                savedsum += 1000 * Number(saveddat[i]);
            } else if (i === 2) {
                savedsum += Number(saveddat[i]);
            }
        }
        return savedsum;
    }

    static parserank(ctime, thisworld, clvl, rankdata) {
        const key = `world${thisworld}_level${clvl}_`;
        if (ctime < TutorialGame.parsetime(rankdata[`${key}A`])) {
            return 'A';
        }
        if (ctime < TutorialGame.parsetime(rankdata[`${key}B`])) {
            return 'B';
        }
        if (ctime < TutorialGame.parsetime(rankdata[`${key}C`])) {
            return 'C';
        }
        return 'F';
    }

    levelcompletescreen() {
        const gameTime = this.lastGameTime != null ? this.lastGameTime
            : (this.currentGame ? this.currentGame.game_time : 0);
        const displaytime = GameEngine.gettimet(gameTime);
        const totaldisplaytime = GameEngine.gettimet(this.prev_game_time_store + gameTime);
        this.main.playsfx('cheer');
        this.save(gameTime, displaytime);
        const rank = TutorialGame.parserank(gameTime, this.thisworld, this.clvl, this.main.rankdata);
        this.clearObjects();
        this.add(this.scene.add.image(250, 260, 'menu_bg'));
        const bub = JumpDieCreateMenu.getTextBubble(this.scene);
        if (bub && typeof bub.setAlpha === 'function') {
            bub.setAlpha(0.7);
        }
        this.add(bub);
        this.add(this.scene.add.text(20, 15, 'Level Complete!', this.main.getTextFormat(60, 2)));

        // AS3: the text starts WITHOUT the "Press Space" line; a 1000ms
        // timer blinks it on/off, and the KEY_UP continue-listener is only
        // attached at the first tick. Combined with the fresh-press guard
        // below, a Space held over from gameplay can never skip the screen:
        // it requires a NEW Space press (down, then up) to continue.
        const baseText = `Time: ${displaytime}\nRank: ${rank}\n\nTotal Time: ${totaldisplaytime}\nDeaths: ${this.numDeath}`;
        const promptText = baseText + '\n\nPress Space\nto Continue';
        // Mirrors TutorialGame.as: width=230 at x=127, centered within that box.
        const displayText = this.scene.add.text(127, 210, baseText, {
            ...this.main.getTextFormat(17),
            fixedWidth: 230,
            align: 'center',
        });
        this.add(displayText);

        this.main.stop();
        this.playWinSound();

        // AS3: WinAnimation at (140,140) + Fireworks behind the screen.
        const winanim = new WinAnimation(this.scene);
        winanim.container.setPosition(140, 140);
        this.add(winanim.container);
        winanim.start();
        const fireworks = new Fireworks(this.scene);
        this.add(fireworks.container);
        const fireworksTimer = this.scene.time.addEvent({
            delay: 30,
            loop: true,
            callback: () => fireworks.update(),
        });

        let showPrompt = false;
        let freshPressSeen = false;
        const downHandler = (e) => {
            if (e.code === 'Space') {
                freshPressSeen = true;
            }
        };
        const upHandler = (e) => {
            if (e.code === 'Space' && freshPressSeen) {
                cleanup();
                this.loadNextLevel();
            }
        };
        const cleanup = () => {
            blinkTimer.remove();
            fireworksTimer.remove();
            fireworks.destroy();
            winanim.destroy();
            this.scene.input.keyboard.off('keydown', downHandler);
            this.scene.input.keyboard.off('keyup', upHandler);
        };
        const blinkTimer = this.scene.time.addEvent({
            delay: 1000,
            loop: true,
            callback: () => {
                showPrompt = !showPrompt;
                displayText.setText(showPrompt ? promptText : baseText);
            },
        });
        // AS3 attaches the continue listener at the first timer tick (1s).
        this.scene.time.delayedCall(1000, () => {
            this.scene.input.keyboard.on('keydown', downHandler);
            this.scene.input.keyboard.on('keyup', upHandler);
        });
    }

    playWinSound() {
        if (this.clvl === 11) {
            this.main.playSpecific(MUSIC.BOSSENDSONG, false);
        } else {
            this.main.playSpecific(MUSIC.SONG1END, false);
        }
    }

    loadNextLevel() {
        this.numDeath = 0;
        this.currentGame = null;
        this.clvl += 1;
        this.switchsong = true;
        this.startLevel();
    }

    destroy() {
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.off('keyup', this.keyHandler);
        }
        this.clearObjects();
        this.main.curfunction = null;
        this.currentGame = null;
        this.levels = null;
        if (this.main.suppressMenuRecreate) {
            return;
        }
        if (this.scene && this.scene.scene.key !== 'MenuScene') {
            this.scene.scene.start('MenuScene');
        } else {
            this.main.curfunction = new JumpDieCreateMenu(this.main);
        }
    }

    makeLevelArray() {
        this.levels = [null];
        for (let i = 1; i <= 11; i += 1) {
            this.levels.push(`world${this.thisworld}_level${i}`);
        }
    }
}
