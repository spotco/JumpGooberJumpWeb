// Rocket.js - Homing rocket projectile.
// Mirrors blocks/Rocket.as.
//
// 'rocket_img' <- img/block/red/rocket.png (preloaded in BootScene.js).
//
// PORT NOTE: the homing math (getTarAngle / rotDir) is source-mapped from
// RocketLauncher.as. It lives here as Rocket.getTarAngle / Rocket.rotDir
// because RocketLauncher.js is still first-pass and existing files must not
// be modified. Move these to RocketLauncher.js when it is completed.

import FalldownBlock from './FalldownBlock.js';
import RocketParticle from './RocketParticle.js';
import RocketBoss from './RocketBoss.js';

export default class Rocket extends FalldownBlock {
    constructor(scene, parentContainer, x, y, rotation) {
        // noedge=true: the AS3 drew invisible zero-size red strips here.
        super(scene, parentContainer, 0, 0, 0, 0, true);

        this.x = x;
        this.y = y;
        this.speed = 7;
        this.hitRadius = 25 / 2;

        // Mirrors the AS3 rocketBody/flipimg nesting. flipimg is rotated 180
        // degrees; rocketBody carries the flight rotation (degrees, like AS3).
        this.rocketBody = scene.add.container(0, 0);
        this.flipimg = scene.add.container(0, 0);
        this.flipimg.setAngle(180);
        if (scene.textures.exists('rocket_img')) {
            this.rocketimg = scene.add.image(0, 0, 'rocket_img')
                .setOrigin(0.5, 0.5);
            this.flipimg.add(this.rocketimg);
        }
        this.rocketBody.add(this.flipimg);
        this.rocketBody.setAngle(rotation);
        this.container.add(this.rocketBody);

        this.syncPosition();
    }

    syncPosition() {
        if (this.container) {
            this.container.x = this.x;
            this.container.y = this.y;
        }
    }

    playSound(key) {
        const main = window.jumpDieCreateMain;
        if (main && typeof main.playsfx === 'function') {
            main.playsfx(key);
        }
    }

    rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
        return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    // Mirrors Rocket.as: hitbox draws a circle of radius 25/2 and uses Flash
    // DisplayObject.hitTestObject(), which tests the 25x25 AABB [x-12.5, y-12.5, 25, 25].
    hitboxHitsRect(rect) {
        const rw = rect.w !== undefined ? rect.w : rect.width;
        const rh = rect.h !== undefined ? rect.h : rect.height;
        return this.rectsOverlap(
            this.x - 12.5, this.y - 12.5, 25, 25,
            rect.x, rect.y, rw, rh
        );
    }

    // Mirrors Rocket.as: this.hitbox.hitTestObject(b) against RocketBoss's
    // 0.75-scaled rotated display bounds (105x144 * 0.75 = 78.75x108).
    hitboxHitsBoss(boss) {
        const rad = (boss.bossbody ? boss.bossbody.angle : 0) * (Math.PI / 180);
        const c = Math.abs(Math.cos(rad));
        const s = Math.abs(Math.sin(rad));
        const baseW = 78.75;
        const baseH = 108;
        const bw = baseW * c + baseH * s;
        const bh = baseW * s + baseH * c;
        return this.rectsOverlap(
            this.x - 12.5, this.y - 12.5, 25, 25,
            boss.x - bw / 2, boss.y - bh / 2, bw, bh
        );
    }

    removeFromDeathwall(g) {
        const idx = g.deathwall.indexOf(this);
        if (idx !== -1) {
            g.deathwall.splice(idx, 1);
        }
        this.removeFromMemory();
    }

    update(g) {
        const rad = this.rocketBody.angle * Math.PI / 180;
        const dx = -Math.sin(rad) * this.speed;
        const dy = Math.cos(rad) * this.speed;
        this.x += dx;
        this.y += dy;
        this.syncPosition();

        const tarAngle = Rocket.getTarAngle(this.x, this.y, g);
        this.rocketBody.angle += Rocket.rotDir(this.rocketBody.angle, tarAngle) * 3;

        if (this.x < -20 || this.x > 520 || this.y < -20 || this.y > 590) {
            this.removeFromDeathwall(g);
            return false;
        }

        // Mirrors FalldownBlock.update() called via super.update(g) in
        // Rocket.as: keep rockets rendered in front of walls/launchers.
        if (this.container && this.container.parentContainer) {
            this.container.parentContainer.bringToTop(this.container);
        }

        // Player collision: AS3 Rocket.update() calls super.update(g)
        // (FalldownBlock.update), which tests g.testguy.innerhitbox
        // against the rocket's hitbox circle (radius 25/2). The port's
        // FalldownBlock.update() tests a (this.x, this.y, this.w, this.h)
        // rect, but Rocket is constructed with w=h=0, so that test could
        // never fire and missiles flew through the player. Test the
        // 25px-diameter hitbox circle against the player's inner hitbox
        // directly, mirroring the AS3 hitbox.
        if (g.testguy && !g.testguy.exploded && g.testguy.innerhitbox &&
            this.hitboxHitsRect(g.testguy.innerhitbox)) {
            return FalldownBlock.guyhit(g);
        }

        for (const w of g.walls) {
            if (!w || w.memRemoved) {
                continue;
            }
            if (this.hitboxHitsRect(w)) {
                this.playSound('rocketexplode');
                return this.explode(g);
            }
        }

        for (const b of g.deathwall) {
            if (b instanceof RocketBoss && b.deathanimcounter <= 0 && this.hitboxHitsBoss(b)) {
                b.hitByRocket();
                this.playSound('rocketexplode');
                return this.explode(g);
            }
        }

        let newp;
        if (g.rocketparticlesreuse.length === 0) {
            newp = new RocketParticle(this.scene);
        } else {
            newp = g.rocketparticlesreuse.pop();
        }

        newp.x = this.x + dx * -2;
        newp.y = this.y + dy * -2;
        newp.vx = -dx + Math.random() * 3 - 1.5;
        newp.vy = -dy + Math.random() * 3 - 1.5;
        newp.graphics.fillStyle(0xcc6666, 1);
        newp.graphics.fillCircle(0, 0, Math.random() * 4);
        newp.activate();
        if (newp.container && newp.container.parentContainer !== this.parentContainer && this.parentContainer) {
            this.parentContainer.add(newp.container);
        }
        g.particles.push(newp);
        return false;
    }

    explode(g) {
        for (let i = 0; i < 24; i++) {
            let particle;
            if (g.rocketparticlesreuse.length === 0) {
                particle = new RocketParticle(this.scene);
            } else {
                particle = g.rocketparticlesreuse.pop();
            }

            const randSpd = Math.random() * 10;
            particle.graphics.fillStyle(0xcc6666, 1);
            particle.graphics.fillCircle(0, 0, 3 * Math.random());
            particle.alphaspd = 0.05;
            particle.x = this.x;
            particle.y = this.y;
            particle.vx = Math.sin(i * (Math.PI / 12)) * randSpd;
            particle.vy = Math.cos(i * (Math.PI / 12)) * randSpd;
            particle.ay = 0.5;
            particle.activate();
            if (particle.container && particle.container.parentContainer !== this.parentContainer && this.parentContainer) {
                this.parentContainer.add(particle.container);
            }
            g.particles.push(particle);
        }
        this.removeFromDeathwall(g);
        return false;
    }

    type() {
        return 'rocket';
    }

    // Source-mapped from RocketLauncher.getTarAngle in RocketLauncher.as.
    static getTarAngle(x, y, g) {
        let tarAngle = Math.round(
            Rocket.getAngle(x, y, g.testguy.x + 13, g.testguy.y + 12) - 90
        );
        if (tarAngle < -180) {
            tarAngle = 360 - Math.abs(tarAngle);
        }
        return tarAngle;
    }

    // Source-mapped from FlowerBoss.getangle in FlowerBoss.as.
    static getAngle(ax, ay, bx, by) {
        return Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
    }

    // Source-mapped from RocketLauncher.rotDir in RocketLauncher.as.
    // Returns -1, 0, or 1: the shortest rotation direction from cur to tar.
    // Rounds angles to avoid infinite loops from Phaser's radian/degree float jitter.
    static rotDir(cur, tar) {
        const c = Math.round(cur);
        const t = Math.round(tar);
        if (c === t) {
            return 0;
        }
        const diff = ((t - c) % 360 + 540) % 360 - 180;
        if (diff === 0) {
            return 0;
        }
        return diff > 0 ? 1 : -1;
    }
}
