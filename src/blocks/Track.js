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

        // Rail line and endpoint trackballs, mirroring blocks/Track.as.
        this.railGraphics = scene.add.graphics();
        this.railGraphics.lineStyle(3, 0x333333, 0.85);
        let startX, startY, endX, endY;
        if (this.direction === Track.HORIZ) {
            startX = 0;
            startY = this.h / 2;
            endX = this.w;
            endY = this.h / 2;
        } else {
            startX = this.w / 2;
            startY = 0;
            endX = this.w / 2;
            endY = this.h;
        }
        this.railGraphics.beginPath();
        this.railGraphics.moveTo(startX, startY);
        this.railGraphics.lineTo(endX, endY);
        this.railGraphics.strokePath();
        this.container.add(this.railGraphics);

        if (scene.textures.exists('trackball_img')) {
            this.startBall = scene.add.image(startX, startY, 'trackball_img').setOrigin(0.5, 0.5);
            this.endBall = scene.add.image(endX, endY, 'trackball_img').setOrigin(0.5, 0.5);
        } else {
            this.startBall = scene.add.circle(startX, startY, 5, 0xd8e6f2, 0.9);
            this.endBall = scene.add.circle(endX, endY, 5, 0xd8e6f2, 0.9);
        }
        this.container.add([this.startBall, this.endBall]);
    }

    type() {
        return 'track';
    }
}
