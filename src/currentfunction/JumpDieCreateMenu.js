// JumpDieCreateMenu.js - Main menu port of currentfunction/JumpDieCreateMenu.as.
//
// UI REDESIGN (round 0, Astra spec): the menu surfaces are exempt from
// Flash fidelity. Options are dark indigo rows with the original bitmap
// lettering, a stationary description bubble, and a footer panel.
// Behavior (arrays, routes, keyboard/mouse selection, mute, sounds) is
// unchanged from the source-mapped port.

import { FLAGS, MODES, MUSIC } from '../Constants.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import CurrentFunction from './CurrentFunction.js';

// UI palette (Astra spec section 1).
const UI_INK = 0x202440;
const UI_ROW = 0x343962;
const UI_ACCENT = 0xffe339;
const UI_CREAM = 0xfff9e9;
const UI_SECONDARY = 0x4b536d;

const ROW_X = 16;
const ROW_WIDTH = 264;
const ROW_HEIGHT = 40;
const ROW_PITCH = 48;

class MenuOption {
    constructor(scene, x, y, imageKey, menuoption) {
        this.scene = scene;
        this.x = x;
        this.y = y;
        this.imageKey = imageKey;
        this.menuoption = menuoption;
        this.guycursor = null;
        // Row surface: full 264x40 pointer target behind the bitmap label.
        this.rowBg = scene.add.graphics().setDepth(14).setVisible(false);
        this.drawRow(false);
        this.image = scene.add.image(x + 166, y + ROW_HEIGHT / 2, imageKey)
            .setOrigin(0.5, 0.5)
            .setDepth(16)
            .setVisible(false);
        this.image.buttonmaster = this;
        this._onPointerOver = null;
        this._onPointerDown = null;
        this._onPointerOut = null;
    }

    drawRow(selected) {
        if (!this.rowBg) {
            return;
        }
        this.rowBg.clear();
        this.rowBg.fillStyle(selected ? UI_INK : UI_ROW, 1);
        this.rowBg.fillRoundedRect(this.x, this.y, ROW_WIDTH, ROW_HEIGHT, 8);
        this.rowBg.lineStyle(2, selected ? UI_ACCENT : UI_INK, 1);
        this.rowBg.strokeRoundedRect(this.x + 1, this.y + 1, ROW_WIDTH - 2, ROW_HEIGHT - 2, 7);
    }

    addEvents(menu) {
        this.removeEvents();
        this._onPointerOver = () => {
            menu.menupos = menu.use_menu.indexOf(this);
            menu.updateCursor();
        };
        this._onPointerDown = () => {
            // Select before activating so touch taps behave like hover+click.
            menu.menupos = menu.use_menu.indexOf(this);
            menu.updateCursor();
            this.image.setY(this.y + ROW_HEIGHT / 2 + 1);
            this.scene.time.delayedCall(80, () => {
                if (this.image) {
                    this.image.setY(this.y + ROW_HEIGHT / 2);
                }
            });
            menu.activate();
        };
        this._onPointerOut = () => {
            this.drawRow(menu.menupos === menu.use_menu.indexOf(this));
        };
        this.rowBg.setVisible(true);
        this.image.setVisible(true);
        this.image.setActive(true);
        // Graphics object sits at scene origin, so the hit area is in
        // absolute canvas coordinates.
        this.rowBg.setInteractive(
            new Phaser.Geom.Rectangle(this.x, this.y, ROW_WIDTH, ROW_HEIGHT),
            Phaser.Geom.Rectangle.Contains,
        );
        this.rowBg.input.useHandCursor = true;
        this.rowBg.on('pointerover', this._onPointerOver);
        this.rowBg.on('pointerdown', this._onPointerDown);
        this.rowBg.on('pointerout', this._onPointerOut);
    }

    removeEvents() {
        if (!this.rowBg || !this.rowBg.active) {
            return;
        }
        if (this._onPointerOver) {
            this.rowBg.off('pointerover', this._onPointerOver);
        }
        if (this._onPointerDown) {
            this.rowBg.off('pointerdown', this._onPointerDown);
        }
        if (this._onPointerOut) {
            this.rowBg.off('pointerout', this._onPointerOut);
        }
        this._onPointerOver = null;
        this._onPointerDown = null;
        this._onPointerOut = null;
        this.rowBg.disableInteractive();
        this.rowBg.setVisible(false);
        if (this.image) {
            this.image.disableInteractive();
            this.image.setVisible(false);
        }
    }

    destroy() {
        this.removeEvents();
        if (this.rowBg && typeof this.rowBg.destroy === 'function') {
            this.rowBg.destroy();
        }
        this.rowBg = null;
        if (this.image && typeof this.image.destroy === 'function') {
            this.image.destroy();
        }
        this.image = null;
        this.guycursor = null;
    }
}

export default class JumpDieCreateMenu extends CurrentFunction {
    constructor(main) {
        super(main);
        this.menubuttonwrapper = [];
        this.mutebutton = null;
        this.menupos = 0;
        this.cursor = null;
        this.use_menu = null;
        this.main_menu = null;
        this.world_menu = null;
        this.online_menu = null;
        this.statusdisplaycontainer = null;
        this.statusdisplay = null;
        this.statusdisplay2 = null;
        this.desc = {};
        this.titlelogo = null;
        this.logo = null;
        this.sponsorlogo = null;
        this.destroyed = false;
        this.onlineStatus = 'connecting';
        this.onlineLevelCount = null;
        this._lastCursorMenu = null;
        this._lastCursorPos = -1;
        this._lastBeepTime = 0;
        this.keyPressed = this.keyPressed.bind(this);

        this.initdesc();
        this.initmenu();
        if (!main.pmenufix) {
            main.playSpecific(MUSIC.MENU_MUSIC);
        }
        this.add(this.scene.add.image(250, 260, 'menu_bg'));
        this.titlelogo = this.add(this.scene.add.image(250, 95.5, 'title_logo'));
        this.makelogo();
        this.use_menu = this.main_menu;
        this.loadOptions();
        this.makeCursor();
        this.makeDescBubble();
        this.checkonline();
        this.makemutebutton();
        this.updateCursor();
        this.scene.input.keyboard.on('keyup', this.keyPressed);
    }

    // Footer panel (16,452,264,44): credits on normal menus, service
    // status on the online submenu. Never both at once.
    makelogo() {
        const container = this.scene.add.container(16, 452).setDepth(20);
        const bg = this.scene.add.graphics();
        bg.fillStyle(UI_INK, 1);
        bg.fillRoundedRect(0, 0, 264, 44, 8);
        bg.lineStyle(2, UI_ACCENT, 1);
        bg.strokeRoundedRect(1, 1, 262, 42, 7);
        this.statusdisplay = this.scene.add.text(132, 12, '', {
            fontFamily: 'Arial, sans-serif', fontSize: '12px', color: '#ffffff',
        }).setOrigin(0.5, 0.5);
        this.statusdisplay2 = this.scene.add.text(132, 30, '', {
            fontFamily: 'Arial, sans-serif', fontSize: '12px', color: '#ffffff',
        }).setOrigin(0.5, 0.5);
        container.add([bg, this.statusdisplay, this.statusdisplay2]);
        this.statusdisplaycontainer = this.add(container);
        this.logo = container;
        this.sponsorlogo = null;
        this.updateFooter();
    }

    checkonline() {
        this.onlineStatus = 'connecting';
        this.onlineLevelCount = null;
        this.updateFooter();

        const hasConfigCheck = typeof OnlineBackend.isConfigured === 'function';
        const configured = hasConfigCheck ? Boolean(OnlineBackend.isConfigured()) : null;

        let request;
        try {
            request = Promise.resolve(OnlineBackend.getNumLevels());
        } catch (err) {
            request = Promise.reject(err);
        }

        request
            .then((count) => {
                if (this.destroyed) {
                    return;
                }
                const validCount = typeof count === 'number' && Number.isFinite(count);
                const isOnline = hasConfigCheck
                    ? (configured && validCount)
                    : (validCount && count > 0);
                if (isOnline) {
                    this.onlineLevelCount = count;
                    this.onlineStatus = 'online';
                } else {
                    this.onlineLevelCount = null;
                    this.onlineStatus = 'offline';
                }
                this.updateFooter();
            })
            .catch(() => {
                if (this.destroyed) {
                    return;
                }
                this.onlineLevelCount = null;
                this.onlineStatus = 'offline';
                this.updateFooter();
            });
    }

    updateFooter() {
        if (!this.statusdisplay || !this.statusdisplay2) {
            return;
        }
        if (this.use_menu === this.online_menu) {
            if (this.onlineStatus === 'online' && typeof this.onlineLevelCount === 'number') {
                if (typeof OnlineBackend.isLocalMode === 'function' && OnlineBackend.isLocalMode()) {
                    this.statusdisplay.setText('LOCAL ARCHIVE (BROWSER ONLY)');
                    this.statusdisplay2.setText(`${this.onlineLevelCount} levels available (saved locally)`);
                } else {
                    this.statusdisplay.setText('SERVER STATUS: ONLINE');
                    this.statusdisplay2.setText(`${this.onlineLevelCount} levels available!`);
                }
            } else if (this.onlineStatus === 'connecting') {
                this.statusdisplay.setText('SERVER STATUS: Connecting...');
                this.statusdisplay2.setText('Checking online levels...');
            } else {
                this.statusdisplay.setText('Local web port');
                this.statusdisplay2.setText('Online server unavailable');
            }
        } else {
            this.statusdisplay.setText('Game by SPOTCO (www.spotcos.com)');
            this.statusdisplay2.setText('Music by www.openheartsound.com');
        }
    }

    activate() {
        const option = this.use_menu[this.menupos];
        if (option.menuoption > 0) {
            this.main.menuStart(option.menuoption);
        } else if (option.menuoption < 0) {
            this.swapMenu(option.menuoption);
        }
    }

    swapMenu(n) {
        this.menupos = 0;
        if (n === JumpDieCreateMenu.ADVENTURE) {
            this.use_menu = this.world_menu;
        } else if (n === JumpDieCreateMenu.BACK_TO_MAIN) {
            this.use_menu = this.main_menu;
        } else if (n === JumpDieCreateMenu.ONLINE) {
            this.use_menu = this.online_menu;
        }
        this.loadOptions();
        this.updateCursor();
    }

    loadOptions() {
        for (const option of this.all_menu_options) {
            option.removeEvents();
        }
        this.menubuttonwrapper = [];
        for (const option of this.use_menu) {
            option.addEvents(this);
            this.menubuttonwrapper.push(option);
        }
    }

    makemutebutton() {
        const bg = this.scene.add.rectangle(464, 38, 48, 52, UI_INK, 1)
            .setStrokeStyle(2, UI_ACCENT, 1)
            .setInteractive({ useHandCursor: true })
            .setDepth(20);
        this.add(bg);
        this.mutebutton = this.add(this.scene.add.image(464, 38, this.main.mute ? 'soundoff' : 'soundon')
            .setDisplaySize(40, 42)
            .setDepth(21));
        bg.on('pointerdown', () => {
            this.main.stop();
            this.main.setMute(!this.main.mute);
            this.changemutebuttonicon();
            if (!this.main.mute) {
                this.main.pmenufix = false;
                this.main.playSpecific(MUSIC.MENU_MUSIC);
            }
        });
    }

    changemutebuttonicon() {
        if (this.mutebutton) {
            this.mutebutton.setTexture(this.main.mute ? 'soundoff' : 'soundon');
        }
    }

    keyPressed(e) {
        if (!this.use_menu) {
            return;
        }
        if (e.key === 'ArrowDown') {
            this.menupos += 1;
            if (this.menupos >= this.use_menu.length) {
                this.menupos = 0;
            }
            this.updateCursor();
        } else if (e.key === 'ArrowUp') {
            this.menupos -= 1;
            if (this.menupos < 0) {
                this.menupos = this.use_menu.length - 1;
            }
            this.updateCursor();
        } else if (e.code === 'Space') {
            this.activate();
        }
    }

    makeCursor() {
        this.cursor = this.add(this.scene.add.container(0, 0).setDepth(30));
        // Origin (0,0) so the (28, rowY+8) position is the sprite's
        // top-left corner, fully inside the row.
        this.cursor.add(this.scene.add.image(0, 0, 'guy_stand').setOrigin(0, 0));
    }

    // Stationary description bubble at (292,216,192,124) with a tail
    // toward the background Goober. Kept separate from the moving cursor.
    makeDescBubble() {
        const container = this.scene.add.container(292, 216).setDepth(25);
        const bg = this.scene.add.graphics();
        bg.fillStyle(UI_CREAM, 1);
        bg.fillRoundedRect(0, 0, 192, 124, 16);
        bg.lineStyle(2, UI_INK, 1);
        bg.strokeRoundedRect(1, 1, 190, 122, 15);
        // Tail: (344,338) (368,338) (358,356) in canvas coords.
        bg.fillStyle(UI_CREAM, 1);
        bg.fillTriangle(52, 122, 76, 122, 66, 140);
        bg.lineStyle(2, UI_INK, 1);
        bg.beginPath();
        bg.moveTo(52, 122);
        bg.lineTo(66, 140);
        bg.lineTo(76, 122);
        bg.strokePath();
        bg.fillStyle(UI_INK, 0.3);
        bg.fillRect(16, 88, 160, 2);
        // Top-anchored: up to 3 lines at 18px spacing fit in 12..66,
        // clear of the divider at 88 and the hint at 104.
        this.descText = this.scene.add.text(16, 12, '', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            color: '#202440',
            // Phaser lineSpacing is additive on top of the ~17px line
            // height; 4 keeps 3 lines inside 12..71, clear of the
            // divider at 88 and the hint at 104.
            lineSpacing: 4,
            wordWrap: { width: 160 },
        }).setOrigin(0, 0);
        this.descHint = this.scene.add.text(96, 104, 'Up/Down · Space to select', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '12px',
            color: '#4b536d',
        }).setOrigin(0.5, 0.5);
        container.add([bg, this.descText, this.descHint]);
        this.descBubble = this.add(container);
    }

    updateCursor() {
        if (!this.use_menu || !this.use_menu[this.menupos]) {
            return;
        }
        const sameMenu = this._lastCursorMenu === this.use_menu;
        const oldpos = sameMenu ? this._lastCursorPos : -1;
        for (let i = 0; i < this.use_menu.length; i += 1) {
            this.use_menu[i].guycursor = null;
            this.use_menu[i].drawRow(i === this.menupos);
        }
        const selected = this.use_menu[this.menupos];
        selected.guycursor = this.cursor;
        this.cursor.setPosition(28, selected.y + 8);
        if (this.descText) {
            this.descText.setText(this.desc[this.getopt()] || '');
        }
        this.updateFooter();
        // Mirrors JumpDieCreateMenu.as:255-277 — only play beep when selection
        // actually changes within the active menu, with a 50ms debounce.
        const now = Date.now();
        if (oldpos !== -1 && oldpos !== this.menupos && (now - this._lastBeepTime) > 50) {
            this.main.playsfx('beep', 0.35);
            this._lastBeepTime = now;
        }
        this._lastCursorMenu = this.use_menu;
        this._lastCursorPos = this.menupos;
    }

    getopt() {
        // Back must be checked first: the menu-specific lookups below
        // return '' for the Back slot (it is past their key arrays).
        if (this.use_menu[this.menupos] && this.use_menu[this.menupos].menuoption === JumpDieCreateMenu.BACK_TO_MAIN) {
            return 'back';
        }
        if (this.use_menu === this.main_menu) {
            return ['adventure', 'online', 'level editor', 'challenge'][this.menupos] || '';
        }
        if (this.use_menu === this.online_menu) {
            return ['random online', 'newest online', 'most plays online', 'specific online'][this.menupos] || '';
        }
        if (this.use_menu === this.world_menu) {
            return ['world 1', 'world 2', 'world 3'][this.menupos] || '';
        }
        return '';
    }

    initdesc() {
        this.desc.adventure = 'Play the levels!\nLots of surprises await!';
        this.desc.online = 'Browse and play user-made levels online!';
        this.desc['level editor'] = 'Create and submit your own levels!';
        this.desc['random online'] = 'Play a randomly selected level.';
        this.desc['world 1'] = "The first world and tutorial! You don't want to skip this!";
        this.desc['world 2'] = 'The second world!\nIt only gets harder from here!';
        this.desc['world 3'] = 'The third and final world! Only for the truly hardcore.';
        this.desc['newest online'] = 'Browse the newest submitted levels online!';
        this.desc['most plays online'] = 'Browse the most played levels online!';
        this.desc['specific online'] = 'Enter a specific level to play online!';
        this.desc.challenge = 'Exclusive challenge levels!';
        this.desc.back = 'Return to the main menu.';
        if (FLAGS.CONTEST_MODE) {
            this.desc.adventure = 'Contest entry database!';
            this.desc.online = 'Create and submit your own entry!';
        }
    }

    // Row tops: firstY = 204 + (5 - length) * 24, pitch 48.
    makeMenuOption(imageKey, menuoption, index, length) {
        const firstY = 204 + (5 - length) * 24;
        return new MenuOption(this.scene, ROW_X, firstY + index * ROW_PITCH, imageKey, menuoption);
    }

    initmenu() {
        if (FLAGS.HAS_CHALLENGE_LEVELS) {
            this.main_menu = [
                this.makeMenuOption('adventure', JumpDieCreateMenu.ADVENTURE, 0, 4),
                this.makeMenuOption('online_menu_img', JumpDieCreateMenu.ONLINE, 1, 4),
                this.makeMenuOption('leveleditor', MODES.LEVELEDITOR, 2, 4),
                this.makeMenuOption('challenge', MODES.WORLD_SPECIAL, 3, 4),
            ];
        } else if (FLAGS.CONTEST_MODE) {
            this.main_menu = [
                this.makeMenuOption('online_menu_img', JumpDieCreateMenu.ONLINE, 0, 2),
                this.makeMenuOption('leveleditor', MODES.LEVELEDITOR, 1, 2),
            ];
        } else {
            this.main_menu = [
                this.makeMenuOption('adventure', JumpDieCreateMenu.ADVENTURE, 0, 3),
                this.makeMenuOption('online_menu_img', JumpDieCreateMenu.ONLINE, 1, 3),
                this.makeMenuOption('leveleditor', MODES.LEVELEDITOR, 2, 3),
            ];
        }

        this.world_menu = [
            this.makeMenuOption('world1', MODES.WORLD1, 0, 4),
            this.makeMenuOption('world2', MODES.WORLD2, 1, 4),
            this.makeMenuOption('world3', MODES.WORLD3, 2, 4),
            this.makeMenuOption('back_menu', JumpDieCreateMenu.BACK_TO_MAIN, 3, 4),
        ];

        this.online_menu = [
            this.makeMenuOption('playrandom', MODES.RANDOMONLINE, 0, 5),
            this.makeMenuOption('newestsubmitted', MODES.NEWESTONLINE, 1, 5),
            this.makeMenuOption('mostplayed', MODES.MOSTPLAYEDONLINE, 2, 5),
            this.makeMenuOption('entername', MODES.SPECIFICONLINE, 3, 5),
            this.makeMenuOption('back_menu', JumpDieCreateMenu.BACK_TO_MAIN, 4, 5),
        ];

        this.all_menu_options = [
            ...this.main_menu,
            ...this.world_menu,
            ...this.online_menu,
        ];
    }

    destroy() {
        this.destroyed = true;
        if (this.scene && this.scene.input && this.scene.input.keyboard) {
            this.scene.input.keyboard.off('keyup', this.keyPressed);
        }
        for (const option of this.all_menu_options) {
            option.destroy();
        }
        this.clearObjects();
    }

    static getTextBubble(scene) {
        return scene.add.image(100, 118, 'menububble').setOrigin(0, 0);
    }
}

JumpDieCreateMenu.ADVENTURE = -3;
JumpDieCreateMenu.ONLINE = -1;
JumpDieCreateMenu.BACK_TO_MAIN = -2;
