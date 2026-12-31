// Textdisplay.js - Text bubble helper.
// Mirrors blocks/Textdisplay.as at first-pass rendering fidelity.

import BaseBlock from './BaseBlock.js';

export default class Textdisplay extends BaseBlock {
    constructor(scene, parentContainer, x, y, text) {
        super(scene, parentContainer, x, y, 156, 70);

        this.message = text;
        this.buganimationtimer = 0;
        this.buganimationphase = 0;

        this.textcontainer = scene.add.container(0, 0);
        this.bubble = scene.add.image(0, 0, 'text_speechbubble').setOrigin(0, 0);
        this.textObject = scene.add.text(5, 3, text, {
            fontFamily: 'Bienvenu, Arial, sans-serif',
            fontSize: '10px',
            color: '#000000',
            fixedWidth: 145,
            fixedHeight: 45,
            wordWrap: { width: 145 },
        });
        this.textcontainer.add([this.bubble, this.textObject]);
        this.container.add(this.textcontainer);

        this.bugcontainer = scene.add.container(0, 0);
        this.bug = scene.add.image(0, 0, 'text_bug_1').setOrigin(0, 0);
        this.bugcontainer.add(this.bug);
        this.container.add(this.bugcontainer);

        if (x > 250) {
            this.bubble.setScale(-1, 1);
            this.bubble.x += this.bubble.width;
            this.bug.setScale(-1, 1);
            this.bug.x += this.bug.width;
            this.bugcontainer.x += 148;
            this.bugcontainer.y += 62;
        } else {
            this.bugcontainer.x -= 15;
            this.bugcontainer.y += 47;
        }
    }

    update(gameEngine) {
        this.animate(gameEngine);
        // Mirrors Textdisplay.as: keep speech bubbles in front of walls/blocks.
        if (this.container && this.container.parentContainer) {
            this.container.parentContainer.bringToTop(this.container);
        }
        return false;
    }

    animate(gameEngine) {
        if (this.y < -200 || this.y > 700) {
            return false;
        }

        this.buganimationtimer++;
        if (this.buganimationtimer > 5) {
            this.buganimationtimer = 0;
            this.buganimationphase = this.buganimationphase === 0 ? 1 : 0;
            this.bug.setTexture(this.buganimationphase === 0 ? 'text_bug_1' : 'text_bug_2');
        }

        // Mirrors Textdisplay.as lines 118-126: fade smoothly by distance
        // from speech bubble center (x+78, y+35) to player (guy.x, guy.y).
        const guy = gameEngine ? gameEngine.testguy : null;
        if (guy && this.textcontainer) {
            const cx = this.x + (156 / 2);
            const cy = this.y + (70 / 2);
            const dist = Math.sqrt(Math.pow(cx - guy.x, 2) + Math.pow(cy - guy.y, 2));
            if (dist < 110) {
                this.textcontainer.setAlpha(dist / 110);
            } else {
                this.textcontainer.setAlpha(1);
            }
        }
        return false;
    }

    type() {
        return 'textfield';
    }

    get text() {
        return this.message;
    }

    internaltext() {
        return this.message;
    }
}
