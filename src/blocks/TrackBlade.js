// TrackBlade.js - Track-mounted spinning hazard.
// Mirrors blocks/TrackBlade.as.
//
// The AS3 extends FalldownBlock. Track direction constants (Track.HORIZ,
// Track.VERT) are defined here because the port's Track.js is still
// first-pass and does not expose direction/start/end yet; findTrack() reads
// them defensively.

import FalldownBlock from './FalldownBlock.js';

export default class TrackBlade extends FalldownBlock {
    // Mirrors Track.HORIZ / Track.VERT in Track.as.
    static HORIZ = true;
    static VERT = false;

    constructor(scene, parentContainer, x, y, w = 50, h = 55) {
        // noedge=true: the AS3 clears the red-block graphics.
        super(scene, parentContainer, x, y, w, h, true);
        if (this.fill) {
            this.fill.setVisible(false);
        }

        this.direction = null;
        this.start = 0;
        this.end = 0;
        this.hasFoundDirection = false;

        this.directiontoggle = false; // t left/up, f right/down
        this.speed = 0;

        // Spinning blade wrapper centered on (this.x, this.y), matching the
        // AS3 TrackBlade.as origin and the 22px-radius hitbox circle.
        this.wrapper = scene.add.container(0, 0);
        if (scene.textures.exists('trackblade_img')) {
            this.bladeimg = scene.add.image(0, 0, 'trackblade_img')
                .setOrigin(0.5, 0.5);
            this.wrapper.add(this.bladeimg);
        } else {
            this.blade = scene.add.rectangle(0, 0, this.w, this.h, 0xcd3535, 0.85)
                .setStrokeStyle(2, 0x6e1111, 1);
            this.wrapper.add(this.blade);
        }
        this.container.add(this.wrapper);

        this.syncPosition();
    }

    syncPosition() {
        if (this.container) {
            this.container.x = this.x;
            this.container.y = this.y;
        }
    }

    // Mirrors TrackBlade.as: hitbox draws a 22px-radius circle and uses Flash
    // DisplayObject.hitTestObject(), which tests its 44x44 AABB [x-22, y-22, 44, 44].
    hitboxHitsRect(rect) {
        const rw = rect.w !== undefined ? rect.w : rect.width;
        const rh = rect.h !== undefined ? rect.h : rect.height;
        return this.rectsOverlap(
            this.x - 22, this.y - 22, 44, 44,
            rect.x, rect.y, rw, rh
        );
    }

    rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
        return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    update(g) {
        return this.rupdate(g, false);
    }

    rupdate(g, simple) {
        if (!simple) {
            this.wrapper.angle += 8;
        }

        // Bring to front (mirrors g.main.setChildIndex).
        if (this.container && this.container.parentContainer) {
            this.container.parentContainer.bringToTop(this.container);
        }

        if (!this.hasFoundDirection) {
            this.hasFoundDirection = true;
            this.findTrack(g);
        }

        if (this.direction === TrackBlade.VERT && this.speed !== 0) {
            if (this.directiontoggle) { // up
                this.y -= this.speed;
                if (this.y - g.currenty < Math.min(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            } else { // down
                this.y += this.speed;
                if (this.y - g.currenty > Math.max(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            }
        } else if (this.direction === TrackBlade.HORIZ && this.speed !== 0) {
            if (this.directiontoggle) { // left
                this.x -= this.speed;
                if (this.x < Math.min(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            } else { // right
                this.x += this.speed;
                if (this.x > Math.max(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            }
        }
        this.syncPosition();

        if (!simple && g.testguy && g.testguy.innerhitbox &&
            this.hitboxHitsRect(g.testguy.innerhitbox)) {
            return FalldownBlock.guyhit(g);
        }
        return false;
    }

    simpleupdate(g) {
        this.rupdate(g, true);
    }

    findTrack(g) {
        if (!g.tracks) {
            return;
        }
        // Mirrors TrackBlade.as: this.hitTestObject(t) tests TrackBlade's
        // display AABB (50x55 blade rotated by wrapper.angle, centered at
        // (this.x, this.y)) against Track's 11px display bounds (including
        // tracks hidden above y=-500 by clearAbove).
        const rad = (this.wrapper ? this.wrapper.angle : 0) * (Math.PI / 180);
        const c = Math.abs(Math.cos(rad));
        const s = Math.abs(Math.sin(rad));
        const bw = this.w * c + this.h * s;
        const bh = this.w * s + this.h * c;
        const bx = this.x - bw / 2;
        const by = this.y - bh / 2;
        for (const t of g.tracks) {
            if (!t) {
                continue;
            }
            const tb = typeof t.getDisplayBounds === 'function'
                ? t.getDisplayBounds()
                : { x: t.x, y: t.y, w: t.w, h: t.h };
            if (this.rectsOverlap(bx, by, bw, bh, tb.x, tb.y, tb.w, tb.h)) {
                if (t.direction !== undefined && t.start !== undefined && t.end !== undefined) {
                    this.direction = t.direction;
                    this.start = t.start;
                    this.end = t.end;
                    this.speed += 3;
                }
            }
        }
    }

    type() {
        return 'trackblade';
    }
}
