// OnlineBrowseSelection.js - Online level browser list entry.
// Mirrors misc/OnlineBrowseSelection.as.
//
// ASSET NOTE (preloaded in BootScene.js):
//   'starfill'  <- img/misc/starfill.png
//   'starempty' <- img/misc/starempty.png

import SubmitMenu from './SubmitMenu.js';

export default class OnlineBrowseSelection {
    constructor(scene, parentContainer, x, y, info, mode, onSelect = null) {
        this.scene = scene;
        this.info = info;
        this.mode = mode;
        this.onSelect = onSelect;

        this.container = scene.add.container(x, y);
        if (parentContainer) {
            parentContainer.add(this.container);
        }

        this.graphics = scene.add.graphics();
        this.container.add(this.graphics);
        this.draw(0);

        this.inittext();

        // Explicit top-left hit area (omit setSize so Container displayOrigin
        // stays (0, 0), matching the [0, 0, 355, 60] drawn row rect).
        this.container.setInteractive({
            hitArea: new Phaser.Geom.Rectangle(0, 0, 355, 60),
            hitAreaCallback: Phaser.Geom.Rectangle.Contains,
            useHandCursor: true,
        });
        this.container.on('pointerover', () => {
            this.draw(0.2);
        });
        this.container.on('pointerout', () => {
            this.draw(0);
        });
        this.container.on('pointerdown', (pointer, localX, localY, event) => {
            if (typeof this.onSelect === 'function') {
                this.onSelect(this.info, this, pointer, event);
            }
        });
    }

    inittext() {
        const namedisplay = SubmitMenu.maketextdisplay(
            this.scene, 0, -8, this.info.level_name, 23, 355, 60);
        this.container.add(namedisplay);

        const creatordisplay = SubmitMenu.maketextdisplay(
            this.scene, 0, 42, 'Created by: ' + this.info.creator_name,
            12, 200, 20);
        this.container.add(creatordisplay);

        let topleftdisplay;
        if (this.mode) {
            topleftdisplay = SubmitMenu.maketextdisplay(
                this.scene, 207, 0,
                '\tDate created:\n' + this.info.date_created, 12, 200, 50);
        } else {
            topleftdisplay = SubmitMenu.maketextdisplay(
                this.scene, 230, 0,
                'Play count: ' + this.info.playcount, 12, 200, 20);
        }
        this.container.add(topleftdisplay);

        const ratingavg = Math.round(Number(this.info.ratingavg));
        for (let i = 1; i <= 5; i++) {
            const star = this.scene.add.container(164 + 31 * i, 30);
            let img = null;
            if (i <= ratingavg) {
                // AS3: new ReviewSubmitMenu.starfill as Bitmap.
                if (this.scene.textures.exists('starfill')) {
                    img = this.scene.add.image(0, 0, 'starfill');
                }
            } else {
                // AS3: new ReviewSubmitMenu.starempty as Bitmap.
                if (this.scene.textures.exists('starempty')) {
                    img = this.scene.add.image(0, 0, 'starempty');
                }
            }
            if (img) {
                img.setOrigin(0, 0);
                star.add(img);
            }
            this.container.add(star);
        }
    }

    draw(a) {
        this.graphics.clear();
        this.graphics.lineStyle(2, 0x000000);
        this.graphics.strokeRect(0, 0, 355, 60);
        this.graphics.fillStyle(0x000000, a);
        this.graphics.fillRect(0, 0, 355, 60);
    }

    destroy() {
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
    }
}
