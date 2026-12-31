// TutorialGame.js - Campaign world select/progression port.

import { MUSIC } from '../Constants.js';
import RenderModeManager from '../RenderModeManager.js';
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
        this.scrollTween = null;
        this.worldCompleteBanner = null;
        this._completeCleanup = null;
        this._worldCompleteCleanup = null;
        this._creditsCleanup = null;

        this.makeLevelArray();
        this.getsave();
        this.levelSelect();
    }

    clearObjects() {
        if (this.scrollTween) {
            this.scrollTween.stop();
            this.scrollTween = null;
        }
        super.clearObjects();
    }

    _cleanupAsyncScreens() {
        if (this._completeCleanup) {
            this._completeCleanup();
        }
        if (this._worldCompleteCleanup) {
            this._worldCompleteCleanup();
        }
        if (this._creditsCleanup) {
            this._creditsCleanup();
        }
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
        this.scrollTween = this.scene.tweens.add({ targets: bg, tilePositionY: -1050, duration: 42000, repeat: -1 });
        this.add(this.scene.add.image(250, 260, 'transparentmenu').setAlpha(0.85));

        if (this.maxlvl >= 12) {
            // Mirrors TutorialGame.as:82-87 — placed cleanly in the top band
            // above the level-select panel so it never overlaps the header or grid.
            this.worldCompleteBanner = this.add(
                this.scene.add.text(250, 20, 'World Complete!', this.main.getTextFormat(32, 2))
                    .setOrigin(0.5, 0.5)
            );
        }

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
        this.clearObjects();
        this.scene.scene.start('GameScene', {
            mode: this.main.currentMode,
            world: this.thisworld,
            level: this.clvl,
            hasskip,
            currentfunction: this.constructor.name,
        });
    }

    worldcompleteart() {
        this._cleanupAsyncScreens();
        RenderModeManager.applySceneMode('MenuScene');
        this.main.stop();
        this.clearObjects();
        this.main.playsfx('wow');
        this.add(this.scene.add.image(250, 260, `complete${this.thisworld}`));
        const textbg = this.add(this.scene.add.graphics());
        const wc = this.add(this.scene.add.text(60, 470, `World ${this.thisworld} complete!`, this.main.getTextFormat(45, 2)));
        const wcd = this.add(this.scene.add.text(0, 0, '(Press space to continue)', this.main.getTextFormat(10)));
        // Keep both lines cleanly inside the 520px canvas with zero overlap,
        // matching TutorialGame.as:300-309 right-alignment and backing rect.
        const maxWcY = 520 - wc.height - wcd.height - 4;
        if (wc.y > maxWcY) {
            wc.setY(Math.max(0, maxWcY));
        }
        wcd.setPosition(wc.x + wc.width - wcd.width, wc.y + wc.height + 2);
        textbg.fillStyle(0xffffff, 0.5);
        textbg.fillRect(wc.x - 4, wc.y, Math.max(wc.width, wcd.width) + 8, (wcd.y + wcd.height) - wc.y + 2);

        let waitTimer = null;
        const handler = (e) => {
            if (e.code === 'Space') {
                cleanup();
                if (this.thisworld === 3) {
                    this.credits();
                } else {
                    this.destroy();
                }
            }
        };
        const cleanup = () => {
            this._worldCompleteCleanup = null;
            if (waitTimer) {
                waitTimer.remove(false);
                waitTimer = null;
            }
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.off('keyup', handler);
            }
        };
        this._worldCompleteCleanup = cleanup;
        // Mirrors TutorialGame.as: wait 400ms before attaching Space-to-continue
        // so releasing Space from the boss level cannot accidentally skip it.
        waitTimer = this.scene.time.delayedCall(400, () => {
            waitTimer = null;
            if (this._worldCompleteCleanup && this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.on('keyup', handler);
            }
        });
    }

    credits() {
        this._cleanupAsyncScreens();
        RenderModeManager.applySceneMode('MenuScene');
        this.clearObjects();
        this.add(this.scene.add.image(250, 260, 'menu_bg'));
        const creditslist = this.add(this.scene.add.image(250, 0, 'creditslist').setOrigin(0.5, 0).setAlpha(0));
        this.add(this.scene.add.image(250, 260, 'transparentmenu'));
        const skipText = this.add(this.scene.add.text(0, 0, '(Press space to skip)', this.main.getTextFormat(10)));
        skipText.setPosition(500 - skipText.width, 520 - skipText.height);
        this.main.playSpecific(MUSIC.ONLINE);

        // Mirrors TutorialGame.as:317-345 3-phase sequence:
        // Phase 1: fade in (0 -> 1 over ~2000ms) while stationary at y = 0.
        // Phase 2: scroll at full opacity (y: 0 -> -1950 over ~32500ms).
        // Phase 3: fade out (alpha -> 0 over ~5000ms), then destroy().
        let phase = 1;
        let activeTween = null;
        let enableTimer = null;

        const stopActiveTween = () => {
            if (activeTween) {
                activeTween.stop();
                activeTween = null;
            }
        };

        const cleanup = () => {
            this._creditsCleanup = null;
            stopActiveTween();
            if (enableTimer) {
                enableTimer.remove(false);
                enableTimer = null;
            }
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.off('keyup', handler);
            }
        };

        const startPhase3 = () => {
            if (!this._creditsCleanup || !creditslist || !creditslist.scene) {
                return;
            }
            phase = 3;
            stopActiveTween();
            if (this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.off('keyup', handler);
            }
            const fadeDuration = Math.max(50, Math.round(creditslist.alpha * 5000));
            activeTween = this.scene.tweens.add({
                targets: creditslist,
                alpha: 0,
                duration: fadeDuration,
                onComplete: () => {
                    activeTween = null;
                    cleanup();
                    this.destroy();
                },
            });
        };

        const startPhase2 = () => {
            if (!this._creditsCleanup || !creditslist || !creditslist.scene) {
                return;
            }
            phase = 2;
            activeTween = this.scene.tweens.add({
                targets: creditslist,
                y: -1950,
                duration: 32500,
                onComplete: () => {
                    activeTween = null;
                    startPhase3();
                },
            });
        };

        const handler = (e) => {
            if (e.code === 'Space' && phase < 3) {
                stopActiveTween();
                creditslist.y = -1950;
                startPhase3();
            }
        };

        this._creditsCleanup = cleanup;

        activeTween = this.scene.tweens.add({
            targets: creditslist,
            alpha: 1,
            duration: 2000,
            onComplete: () => {
                activeTween = null;
                startPhase2();
            },
        });

        // Wait 400ms before attaching Space-to-skip so releasing Space from
        // worldcompleteart() cannot immediately jump into fade-out.
        enableTimer = this.scene.time.delayedCall(400, () => {
            enableTimer = null;
            if (this._creditsCleanup && phase < 3 && this.scene && this.scene.input && this.scene.input.keyboard) {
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
        this._cleanupAsyncScreens();
        RenderModeManager.applySceneMode('MenuScene');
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
        let enableTimer = null;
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
            this._completeCleanup = null;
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
        this._completeCleanup = cleanup;
        // AS3 attaches the continue listener at the first timer tick (1s).
        enableTimer = this.scene.time.delayedCall(1000, () => {
            enableTimer = null;
            if (this._completeCleanup && this.scene && this.scene.input && this.scene.input.keyboard) {
                this.scene.input.keyboard.on('keydown', downHandler);
                this.scene.input.keyboard.on('keyup', upHandler);
            }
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
        this._cleanupAsyncScreens();
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.off('keyup', this.keyHandler);
        }
        this.clearObjects();
        if (this.main.curfunction === this) {
            this.main.curfunction = null;
        }
        this.currentGame = null;
        this.levels = null;
        if (this.main.suppressMenuRecreate) {
            return;
        }
        if (this.scene && this.scene.scene && this.scene.scene.key !== 'MenuScene') {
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
