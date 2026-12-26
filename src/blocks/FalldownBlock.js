// FalldownBlock.js - Red death wall block.
// Mirrors blocks/FalldownBlock.as.
//
// Uses preloaded textures from BootScene.js:
//   'redblock', 'red_top', 'red_left', 'red_bottom', 'red_right'.

import BaseBlock from './BaseBlock.js';

export default class FalldownBlock extends BaseBlock {
    constructor(scene, parentContainer, x, y, w, h, noedge = false) {
        super(scene, parentContainer, x, y, w, h);
        this.noedge = Boolean(noedge);

        // noedge=true: the AS3 drew invisible zero-size red strips here.
        // Do NOT create the fill at all: Phaser's TileSprite falls back to
        // the native texture size (84x130 for redblock.png) when w/h are 0,
        // so a "zero-size" fill rendered as a full red block behind every
        // noedge block (rocket trail particles, rockets, bosses, ...).
        if (noedge) {
            this.fill = null;
            return;
        }

        this.fill = scene.add.tileSprite(0, 0, this.w, this.h, 'redblock')
            .setOrigin(0, 0);
        this.container.add(this.fill);

        // Edge strips mirror the AS3 top/left/bottom/right repeat containers.
        // The AS3 used beginBitmapFill (tiled); tileSprite is the port equivalent.
        this.addEdge(scene, 'red_top', 0, -9, this.w, 9);
        this.addEdge(scene, 'red_left', -11, 0, 11, this.h);
        this.addEdge(scene, 'red_bottom', 0, this.h, this.w, 10);
        this.addEdge(scene, 'red_right', this.w, 0, 8, this.h);
    }

    addEdge(scene, key, x, y, w, h) {
        if (!scene.textures.exists(key)) {
            return;
        }
        const edge = scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0);
        this.container.add(edge);
    }

    type() {
        return 'deathwall';
    }

    update(g) {
        // Flash: g.main.setChildIndex(this, g.main.numChildren - 1).
        // Port: bring the container to the top of its parent.
        if (this.container && this.container.parentContainer) {
            this.container.parentContainer.bringToTop(this.container);
        }

        if (g.testguy && this.overlapsInnerHitbox(g.testguy)) {
            return FalldownBlock.guyhit(g);
        }
        return false;
    }

    overlapsInnerHitbox(guy) {
        if (!guy.innerhitbox) {
            return false;
        }
        // Mirrors FalldownBlock.as: innerhitbox.hitTestObject(this) tests
        // against the full display bounds including the red edge strips
        // (left -11, top -9, right +8, bottom +10) when edges are present.
        const rect = this.noedge
            ? new Phaser.Geom.Rectangle(this.x, this.y, this.w, this.h)
            : new Phaser.Geom.Rectangle(this.x - 11, this.y - 9, this.w + 19, this.h + 19);
        return Phaser.Geom.Intersects.RectangleToRectangle(guy.innerhitbox, rect);
    }

    static guyhit(g) {
        if (g.kill || (g.testguy && g.testguy.exploded)) {
            return true;
        }
        g.moveUiToFront();
        g.kill = true;
        // Flash: g.timer.stop(), play explode sound once, run Guy.explode(),
        // then reload after 1200ms (36 ticks). GameEngine.tick() freezes the
        // world while g.kill is true and steps Guy.updateExplosion() until
        // it calls g.queueReload().
        if (g.testguy && typeof g.testguy.explode === 'function') {
            g.testguy.explode();
        } else {
            const main = window.jumpDieCreateMain;
            if (main && typeof main.playsfx === 'function') {
                main.playsfx('explode');
            }
            g.queueReload();
        }
        return true;
    }
}
