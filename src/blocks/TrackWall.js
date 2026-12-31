// TrackWall.js - Wall riding a track, carries the player.
// Mirrors blocks/TrackWall.as.
//
// Track direction constants live on TrackBlade (the port's Track.js is
// still first-pass and does not expose direction/start/end yet).

import Wall from './Wall.js';
import TrackBlade from './TrackBlade.js';
import FalldownBlock from './FalldownBlock.js';

export default class TrackWall extends Wall {
    constructor(scene, parentContainer, x, y, w, h) {
        // Mirrors TrackWall.as: super(x, y, w, h, true) (nodetails=true, no
        // blue grass top), clears the blue tile fill, fills with solid
        // 0x57769c, draws 4 corner bolts, and adds a 1px 0x7788BB frame.
        super(scene, parentContainer, x, y, w, h, true);
        if (this.container) {
            this.container.removeAll(true);
        }

        this.solidFill = scene.add.rectangle(0, 0, this.w, this.h, 0x57769c, 1)
            .setOrigin(0, 0);
        this.container.add(this.solidFill);

        this.direction = null;
        // AS3 `public var start:Number;` defaults to NaN so ActivateTrackWall
        // (which never calls findTrack) never hits bogus 0-boundary reversals.
        this.start = NaN;
        this.end = NaN;
        this.hasFoundDirection = false;

        this.directiontoggle = false; // t left/up, f right/down
        this.speed = 0;

        // Friction box: rect (0,-1,w,h/2) in block-local coordinates.
        // Used to detect the guy standing on top.
        this.frictionbox = { x: 0, y: -1, w: this.w, h: this.h / 2 };

        // Bolt visuals: mirrors blocks/TrackWall.as makebolts() - four
        // trackbolt.png corners at (1,1), (w-8,2), (1,h-8), (w-8,h-8)
        // (top-left origin, matching the AS3 Bitmap placement).
        this.makebolts();

        // 1px border frame matching TrackWall.as: lineStyle(1, 0x7788BB).
        this.frame = scene.add.graphics();
        this.frame.lineStyle(1, 0x7788BB, 1);
        this.frame.strokeRect(0, 0, this.w, this.h);
        this.container.add(this.frame);

        this.syncPosition();
    }

    makebolts() {
        const positions = [
            [1, 1],
            [this.w - 8, 2],
            [1, this.h - 8],
            [this.w - 8, this.h - 8],
        ];
        this.bolts = positions.map(([bx, by]) => {
            if (this.scene.textures.exists('trackbolt_img')) {
                return this.scene.add.image(bx, by, 'trackbolt_img').setOrigin(0, 0);
            }
            return this.scene.add.rectangle(bx + 3.5, by + 3.5, 7, 7, 0xd9e7f4, 0.95)
                .setStrokeStyle(1, 0x5e7387, 1);
        });
        this.container.add(this.bolts);
    }

    syncPosition() {
        if (this.container) {
            this.container.x = this.x;
            this.container.y = this.y;
        }
    }

    // Block rect in world coordinates.
    blockRect() {
        return { x: this.x, y: this.y, w: this.w, h: this.h };
    }

    // Friction box rect in world coordinates.
    frictionRect() {
        return {
            x: this.x + this.frictionbox.x,
            y: this.y + this.frictionbox.y,
            w: this.frictionbox.w,
            h: this.frictionbox.h,
        };
    }

    rectsOverlap(a, b) {
        return a.x < b.x + b.w && a.x + a.w > b.x &&
               a.y < b.y + b.h && a.y + a.h > b.y;
    }

    guyRect(g) {
        if (!g.testguy || !g.testguy.hitbox) {
            return null;
        }
        const hb = g.testguy.hitbox;
        return { x: hb.x, y: hb.y, w: hb.width, h: hb.height };
    }

    hitboxHitsGuy(g) {
        const gr = this.guyRect(g);
        return gr !== null && this.rectsOverlap(this.blockRect(), gr);
    }

    frictionHitsGuy(g) {
        const gr = this.guyRect(g);
        return gr !== null && this.rectsOverlap(this.frictionRect(), gr);
    }

    update(g) {
        if (this.container && this.container.parentContainer) {
            this.container.parentContainer.bringToTop(this.container);
        }

        if (!this.hasFoundDirection) {
            this.hasFoundDirection = true;
            this.findTrack(g);
        }
        if (this.speed === 0) {
            return false;
        }

        if (this.direction === TrackBlade.VERT) {
            if (this.directiontoggle) { // up
                this.y -= this.speed;
                this.syncPosition();
                if (this.y - g.currenty + this.h / 2 < Math.min(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
                if (this.hitboxHitsGuy(g)) {
                    g.testguy.changePos(0, -this.speed);
                    // For non-standard sizes, keep moving until out.
                    let guard = 0;
                    while (this.hitboxHitsGuy(g) && guard < 1000) {
                        g.testguy.changePos(0, -0.1);
                        guard++;
                    }
                    return this.checkSmash(g);
                }
            } else { // down
                let hitfriction = false;
                if (this.frictionHitsGuy(g)) {
                    g.testguy.changePos(0, this.speed);
                    hitfriction = true;
                }
                this.y += this.speed;
                this.syncPosition();
                if (hitfriction) {
                    let guard = 0;
                    while (this.hitboxHitsGuy(g) && g.testguy.y < this.y && guard < 1000) {
                        g.testguy.changePos(0, -0.1);
                        guard++;
                    }
                    // Mirrors TrackWall.as L97-101: do not skip `b === this` so
                    // guy.y === this.y is still pushed cleanly above this wall.
                    for (const b of g.walls) {
                        if (!b || b.memRemoved) {
                            continue;
                        }
                        guard = 0;
                        while (this.guyHitsWall(g, b) && guard < 1000) {
                            g.testguy.changePos(0, -0.1);
                            guard++;
                        }
                    }
                }
                let guard = 0;
                while (this.hitboxHitsGuy(g) && g.testguy.y > this.y && guard < 1000) {
                    g.testguy.changePos(0, 0.1);
                    guard++;
                }
                if (this.y - g.currenty + this.h / 2 > Math.max(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
                return this.checkSmash(g);
            }
        } else if (this.direction === TrackBlade.HORIZ) {
            if (this.directiontoggle) { // left
                this.x -= this.speed;
                this.syncPosition();
                if (this.x + this.w / 2 < Math.min(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
                if (this.hitboxHitsGuy(g)) {
                    g.testguy.changePos(-this.speed, 0);
                    let guard = 0;
                    while (this.hitboxHitsGuy(g) && guard < 1000) {
                        g.testguy.changePos(-0.1, 0);
                        guard++;
                    }
                    return this.checkSmash(g);
                }
                if (this.frictionHitsGuy(g)) {
                    g.testguy.changePos(-this.speed, 0);
                    if (this.guyhitting(g)) {
                        g.testguy.changePos(this.speed, 0);
                    }
                }
            } else { // right
                this.x += this.speed;
                this.syncPosition();
                if (this.x + this.w / 2 > Math.max(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
                if (this.hitboxHitsGuy(g)) {
                    g.testguy.changePos(this.speed, 0);
                    let guard = 0;
                    while (this.hitboxHitsGuy(g) && guard < 1000) {
                        g.testguy.changePos(0.1, 0);
                        guard++;
                    }
                    return this.checkSmash(g);
                }
                if (this.frictionHitsGuy(g)) {
                    g.testguy.changePos(this.speed, 0);
                    if (this.guyhitting(g)) {
                        g.testguy.changePos(-this.speed, 0);
                    }
                }
            }
        }
        return false;
    }

    simpleupdate(g) {
        if (!this.hasFoundDirection) {
            this.hasFoundDirection = true;
            this.findTrack(g);
        }
        if (this.speed === 0) {
            return;
        }
        if (this.direction === TrackBlade.VERT) {
            if (this.directiontoggle) { // up
                this.y -= this.speed;
                if (this.y - g.currenty + this.h / 2 < Math.min(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            } else { // down
                this.y += this.speed;
                if (this.y - g.currenty + this.h / 2 > Math.max(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            }
        } else if (this.direction === TrackBlade.HORIZ) {
            if (this.directiontoggle) { // left
                this.x -= this.speed;
                if (this.x + this.w / 2 < Math.min(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            } else { // right
                this.x += this.speed;
                if (this.x + this.w / 2 > Math.max(this.start, this.end)) {
                    this.directiontoggle = !this.directiontoggle;
                }
            }
        }
        this.syncPosition();
    }

    guyhitting(g) {
        const gr = this.guyRect(g);
        if (!gr) {
            return false;
        }
        for (const w of g.walls) {
            if (!w || w.memRemoved || w === this) {
                continue;
            }
            if (this.rectsOverlap(gr, { x: w.x, y: w.y, w: w.w, h: w.h })) {
                return true;
            }
        }
        return false;
    }

    guyHitsWall(g, wall) {
        const gr = this.guyRect(g);
        if (!gr) {
            return false;
        }
        return this.rectsOverlap(gr, { x: wall.x, y: wall.y, w: wall.w, h: wall.h });
    }

    checkSmash(g) {
        const gr = this.guyRect(g);
        if (!gr) {
            return false;
        }
        for (const w of g.walls) {
            if (!w || w.memRemoved) {
                continue;
            }
            if (this.rectsOverlap(gr, { x: w.x, y: w.y, w: w.w, h: w.h })) {
                return FalldownBlock.guyhit(g);
            }
        }
        return false;
    }

    findTrack(g) {
        if (!g.tracks) {
            return;
        }
        // Include tracks hidden above y=-500 by clearAbove; their logical bounds remain valid.
        // Mirrors TrackWall.as: this.hitbox.hitTestObject(t) tests against Track's 11px display bounds.
        for (const t of g.tracks) {
            if (!t) {
                continue;
            }
            const tb = typeof t.getDisplayBounds === 'function'
                ? t.getDisplayBounds()
                : { x: t.x, y: t.y, w: t.w, h: t.h };
            if (this.rectsOverlap(this.blockRect(), tb)) {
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
        return 'trackwall';
    }
}
