// MenuOption.js - Clickable main-menu option with guy cursor anchor.
// Mirrors misc/MenuOption.as.
//
// PORT NOTE: This module is the standalone source-mapped port of
// misc/MenuOption.as (bitmap image placed at (x, y) with relative guycursorX /
// guycursorY offsets and pointerover/pointerdown handlers). JumpDieCreateMenu.js
// uses its own inline Astra-styled row-card MenuOption class for the redesigned
// main menu surface, so the two intentionally diverge in visual layout.

export default class MenuOption {
    constructor(scene, x, y, imageKey, menuoption) {
        this.scene = scene;
        this.x = x;
        this.y = y;
        this.imageKey = imageKey;
        this.menuoption = menuoption;
        this.guycursor = null;
        this.image = scene.add.image(x, y, imageKey)
            .setDepth(15)
            .setVisible(false);
        this.guycursorX = -(this.image.width / 2) - 30;
        this.guycursorY = -(this.image.height / 2) - 4;
        this.image.buttonmaster = this;
        this._onPointerOver = null;
        this._onPointerDown = null;
    }

    addEvents(menu) {
        this.removeEvents();
        this._onPointerOver = () => {
            menu.menupos = menu.use_menu.indexOf(this);
            menu.updateCursor();
        };
        this._onPointerDown = () => {
            menu.activate();
        };
        this.image.setVisible(true);
        this.image.setActive(true);
        this.image.setInteractive({ useHandCursor: true });
        this.image.on('pointerover', this._onPointerOver);
        this.image.on('pointerdown', this._onPointerDown);
    }

    // AS3 spelled these onmouseover / onclick; the port wires them as
    // pointerover / pointerdown handlers (see addEvents).
    removeEvents() {
        if (!this.image || !this.image.active) {
            return;
        }
        if (this._onPointerOver) {
            this.image.off('pointerover', this._onPointerOver);
        }
        if (this._onPointerDown) {
            this.image.off('pointerdown', this._onPointerDown);
        }
        this._onPointerOver = null;
        this._onPointerDown = null;
        this.image.disableInteractive();
        this.image.setVisible(false);
    }

    destroy() {
        this.removeEvents();
        if (this.image && typeof this.image.destroy === 'function') {
            this.image.destroy();
        }
        this.image = null;
        this.guycursor = null;
    }
}
