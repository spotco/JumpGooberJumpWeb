// BrowseSpecificGame.js - Search online levels by name or partial name.
// Mirrors currentfunction/BrowseSpecificGame.as.

import BrowseMostPlayedGame from './BrowseMostPlayedGame.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import TextWindow from '../misc/TextWindow.js';

export default class BrowseSpecificGame extends BrowseMostPlayedGame {
    constructor(main) {
        super(main, true);
        this.searchquery = '';
        this.entryInput = null;
        this.entryfield = null;
        this.okbutton = null;
        this._onKeyDown = null;
        this.prompt();
    }

    prompt() {
        this._cleanupPrompt();

        if (this.loadingdisplay && this.loadingdisplay.active) {
            this.loadingdisplay.setPosition(120, 80);
            this.loadingdisplay.setStyle({
                ...this.main.getTextFormat(18),
                color: '#000000',
                wordWrap: { width: 300 },
            });
            this.loadingdisplay.setText('Please enter a level name, partial name, or ID to search for.');
            this.loadingdisplay.setVisible(true);
        }

        const input = TextWindow.makeEntryInput(this.scene, 120, 190, 270, 28);
        document.body.appendChild(input);
        this._onKeyDown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.start();
            }
        };
        input.addEventListener('keydown', this._onKeyDown);
        this.entryInput = input;
        this.entryfield = {
            input,
            get text() {
                return input.value;
            },
            set text(value) {
                input.value = value;
            },
        };

        this.okbutton = this.scene.add.container(355, 230);
        const okImg = TextWindow.addButtonImage(
            this.scene, this.okbutton, TextWindow.OK_BUTTON_KEY);
        if (okImg) {
            // Omit setSize so Container displayOrigin stays (0, 0), matching
            // the origin(0, 0) child image and top-left [0, 0, w, h] hitArea.
            this.okbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, okImg.width, okImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        this.okbutton.on('pointerdown', () => this.start());
    }

    _cleanupPrompt() {
        if (this.entryInput) {
            if (this._onKeyDown) {
                this.entryInput.removeEventListener('keydown', this._onKeyDown);
                this._onKeyDown = null;
            }
            TextWindow.destroyEntry(this.entryInput);
            this.entryInput = null;
        }
        this.entryfield = null;
        if (this.okbutton) {
            this.okbutton.destroy();
            this.okbutton = null;
        }
    }

    start() {
        this.searchquery = this.entryfield ? this.entryfield.text : '';
        this._cleanupPrompt();
        this.currentoffset = 0;
        this.initbg();
        this.loaddisplay();
    }

    async fetchLevelList(offset) {
        return OnlineBackend.getByName(this.searchquery, offset);
    }

    getXMLListURL() {
        return `${this.main.constructor.ONLINE_DB_URL}getbyname.php`;
    }

    addURLParam(a) {
        a.targetname = this.searchquery;
        return a;
    }

    getSelectionDisplayMode() {
        return true;
    }

    destroy() {
        this._cleanupPrompt();
        super.destroy();
    }
}
