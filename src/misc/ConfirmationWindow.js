// ConfirmationWindow.js - Yes/No confirmation dialog.
// Mirrors misc/ConfirmationWindow.as.
//
// The AS3 passes stop=true to the TextWindow constructor so TextWindow skips
// its own UI build; ConfirmationWindow then rebuilds the window via
// makewindow(). The port mirrors that flow exactly.

import TextWindow from './TextWindow.js';

export default class ConfirmationWindow extends TextWindow {
    constructor(scene, parentContainer, questiontext, currentfunction, yfunction, nfunction) {
        super(scene, parentContainer, '', currentfunction, () => {}, true);

        this.gamefont = TextWindow.getTextFormat(13);

        this.makewindow(questiontext);

        this.yes = scene.add.container(180, 276);
        const yesImg = TextWindow.addButtonImage(scene, this.yes, TextWindow.YES_BUTTON_KEY);
        if (yesImg) {
            // Omit setSize so Container displayOrigin stays (0, 0), matching
            // the origin(0, 0) child image and the top-left [0, 0, w, h] hitArea.
            this.yes.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, yesImg.width, yesImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        this.yes.on('pointerdown', () => {
            yfunction();
        });
        this.container.add(this.yes);

        this.no = scene.add.container(270, 276);
        const noImg = TextWindow.addButtonImage(scene, this.no, TextWindow.NO_BUTTON_KEY);
        if (noImg) {
            this.no.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, noImg.width, noImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        this.no.on('pointerdown', () => {
            nfunction();
        });
        this.container.add(this.no);
    }
}
