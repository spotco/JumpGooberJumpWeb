// Track.js - Moving track guide.
// Mirrors blocks/Track.as.

import BaseBlock from './BaseBlock.js';

export default class Track extends BaseBlock {
    static HORIZ = true;
    static VERT = false;

    constructor(scene, parentContainer, x, y, w, h) {
        // BaseBlock.normalizeBounds normalizes negative w/h.
        super(scene, parentContainer, x, y, w, h);

        // Mirrors Track.as: direction is HORIZ if w > h, else VERT.
        // start/end are the track endpoints for followers.
        if (this.w > this.h) {
            this.direction = Track.HORIZ;
            this.start = this.x;
            this.end = this.x + this.w;
        } else {
            this.direction = Track.VERT;
            this.start = this.y;
            this.end = this.y + this.h;
        }

        // Rail dashes and endpoint trackballs, mirroring blocks/Track.as.
        // The AS3 draws NO continuous line: it fills 0x5f95b1 dashes of
        // 6x2 (horizontal) / 2x6 (vertical) every 10px, starting at offset
        // 11, and places the start trackball at the local origin (0,0) and
        // the end trackball at (w,0) / (0,h). The previous port drew a
        // solid center line with balls at the center, which misaligned
        // vertical tracks (e.g. World 2) against their followers.
        this.railGraphics = scene.add.graphics();
        this.railGraphics.fillStyle(0x5f95b1, 1);
        let startX, startY, endX, endY;
        if (this.direction === Track.HORIZ) {
            for (let i = 0; i < (this.w - 11) / 10; i++) {
                this.railGraphics.fillRect((i * 10) + 11, 5, 6, 2);
            }
            startX = 0;
            startY = 0;
            endX = this.w;
            endY = 0;
        } else {
            for (let i = 0; i < (this.h - 11) / 10; i++) {
                this.railGraphics.fillRect(4, (i * 10) + 11, 2, 6);
            }
            startX = 0;
            startY = 0;
            endX = 0;
            endY = this.h;
        }
        this.container.add(this.railGraphics);

        // Mirrors Track.as: strackball/etrackball are 11x11 Bitmaps with
        // top-left origin at (0,0) and (w,0)/(0,h), centering them on the
        // dashes at y=5..7 (horiz) and x=4..6 (vert).
        if (scene.textures.exists('trackball_img')) {
            this.startBall = scene.add.image(startX, startY, 'trackball_img').setOrigin(0, 0);
            this.endBall = scene.add.image(endX, endY, 'trackball_img').setOrigin(0, 0);
        } else {
            this.startBall = scene.add.circle(startX + 5.5, startY + 5.5, 5, 0xd8e6f2, 0.9);
            this.endBall = scene.add.circle(endX + 5.5, endY + 5.5, 5, 0xd8e6f2, 0.9);
        }
        this.container.add([this.startBall, this.endBall]);
    }

    // Mirrors Track.as display bounds: strackball (11x11) at (0,0) and
    // etrackball (11x11) at (w,0) for HORIZ or (0,h) for VERT.
    getDisplayBounds() {
        if (this.direction === Track.HORIZ) {
            return { x: this.x, y: this.y, w: this.w + 11, h: 11 };
        }
        return { x: this.x, y: this.y, w: 11, h: this.h + 11 };
    }

    type() {
        return 'track';
    }
}
