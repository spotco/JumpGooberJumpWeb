// BossActivate.js - Rocket boss battle trigger zone.
// Mirrors blocks/BossActivate.as.
//
// When the guy enters the zone, spawns the RocketBoss, shows the HP bar,
// and arms nearby RocketLaunchers. When the boss HP hits zero, ends the
// battle and reveals the hidden BoostFruits.

import BaseBlock from './BaseBlock.js';
import RocketBoss from './RocketBoss.js';
import Rocket from './Rocket.js';

export default class BossActivate extends BaseBlock {
    constructor(scene, parentContainer, x, y, w, h, hp = 6, explode = 'no') {
        super(scene, parentContainer, x, y, w, h);

        this.hp = Number(hp) || 6;
        this.maxhp = this.hp;
        this.initialfillcounter = 0;

        this.startbattle = false;
        this.startbattledoneanim = false;

        this.init = false;

        this.battlelaunchers = [];
        this.showafter = [];
        this.theboss = null;

        this.doExplode = (explode === 'yes');

        // HP bar visuals (created in initbattle).
        this.hpbar = null;
        this.hpinnerbar = null;

        // Editor preview zone matching BossActivate.as L36-37:
        // graphics.beginFill(0xFF0000, 0.5); graphics.drawRect(0, 0, w, h);
        this.zone = scene.add.rectangle(0, 0, this.w, this.h, 0xff0000, 0.5)
            .setOrigin(0, 0);
        this.container.add(this.zone);
    }

    rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
        return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    zoneHitsGuy(g) {
        if (!g.testguy || !g.testguy.hitbox) {
            return false;
        }
        const hb = g.testguy.hitbox;
        return this.rectsOverlap(
            this.x, this.y, this.w, this.h,
            hb.x, hb.y, hb.width, hb.height
        );
    }

    zoneHitsBlock(b) {
        if (!b) {
            return false;
        }
        const t = typeof b.type === 'function' ? b.type() : '';
        if (t === 'rocketlauncher' || t === 'laserlauncher') {
            // Mirrors RocketLauncher.as display bounds: baseimg (-37.5,-34,75x68)
            // + launcher1img (-19.5,-44,39x88) -> centered 75x88.
            return this.rectsOverlap(
                this.x, this.y, this.w, this.h,
                b.x - 37.5, b.y - 44, 75, 88
            );
        }
        if (t === 'boostfruit') {
            // Mirrors BoostFruit.as display bounds: fruit.png 24x28 centered at (b.x, b.y).
            const fw = b.w || 24;
            const fh = b.h || 28;
            return this.rectsOverlap(
                this.x, this.y, this.w, this.h,
                b.x - fw / 2, b.y - fh / 2, fw, fh
            );
        }
        return this.rectsOverlap(
            this.x, this.y, this.w, this.h,
            b.x, b.y, b.w, b.h
        );
    }

    playSound(key) {
        const main = window.jumpDieCreateMain;
        if (main && typeof main.playsfx === 'function') {
            main.playsfx(key);
        }
    }

    simpleupdate(g) {
        // Because BaseBlock.normalizeBounds shifts negative-height XML zones
        // upward (so this.y may be <= -500 while the zone's bottom edge is in
        // view), ensure ingameinit runs cleanly even above y=-500 and step
        // update() whenever any part of the zone extends below y=-500.
        if (!this.init) {
            this.init = true;
            this.ingameinit(g);
        }
        if (this.y + this.h > -500) {
            this.update(g);
        }
    }

    update(g) {
        if (!this.init) {
            this.init = true;
            this.ingameinit(g);
        }
        if (!this.startbattle && this.zoneHitsGuy(g)) {
            this.startbattle = true;
            this.initbattle(g);
        }
        if (this.initialfillcounter > 0) {
            this.initialfillcounter--;
            if (this.hpinnerbar) {
                this.hpinnerbar.scaleX = (70 - this.initialfillcounter) / 70;
            }
        }
        if (this.initialfillcounter === 0 && this.startbattle && this.hp > 0) {
            const tarscale = this.hp / this.maxhp;
            if (this.hpinnerbar && this.hpinnerbar.scaleX > tarscale) {
                this.hpinnerbar.scaleX -= 0.02;
            }
        }
        if (this.hp <= 0 && !this.startbattledoneanim) {
            this.startbattledoneanim = true;
            this.endbattle(g);
        }
        return false;
    }

    destroyHpBar() {
        if (this.hpbar) {
            this.hpbar.destroy();
            this.hpbar = null;
        }
        if (this.hpinnerbar) {
            this.hpinnerbar.destroy();
            this.hpinnerbar = null;
        }
    }

    addShowAfter(g) {
        this.destroyHpBar();
        for (const bf of this.showafter) {
            if (!bf || !bf.container) {
                continue;
            }
            // Clear memRemoved in case clearAbove hid the fruit before
            // ingameinit set activated=false (which paused clearAbove recycling).
            bf.memRemoved = false;
            bf.visible = true;
            bf.activated = true;
            bf.initgrowth = 20;
            bf.container.setScale(0, 0);
            bf.container.setVisible(true);
        }
        // Remove self from the world and the particle list.
        this.removeFromMemory();
        if (g.particles) {
            const idx = g.particles.indexOf(this);
            if (idx !== -1) {
                g.particles.splice(idx, 1);
            }
        }
    }

    endbattle(g) {
        if (this.hpinnerbar) {
            this.hpinnerbar.scaleX = 0;
        }
        for (const b of this.battlelaunchers) {
            if (b && b.container) {
                b.range = 2;
            }
        }
        // Explode all active rockets.
        for (const r of [...g.deathwall]) {
            if (r instanceof Rocket) {
                r.explode(g);
            }
        }
        this.playSound('rocketbossdie');
        if (this.theboss && typeof this.theboss.tempdeathanim === 'function') {
            this.theboss.tempdeathanim();
        }
    }

    hit() {
        if (this.hp > 0) {
            this.hp--;
        }
    }

    initbattle(g) {
        // HP bar frame (attached to uiContainer when available so it stays on top
        // and cleans up with the game UI).
        this.hpbar = this.scene.add.graphics();
        this.hpbar.lineStyle(3, 0xff0000, 0.7);
        this.hpbar.beginPath();
        this.hpbar.moveTo(25, 15);
        this.hpbar.lineTo(475, 15);
        this.hpbar.lineTo(475, 50);
        this.hpbar.lineTo(25, 50);
        this.hpbar.lineTo(25, 15);
        this.hpbar.strokePath();

        this.hpinnerbar = this.scene.add.rectangle(30, 20, 440, 25, 0xff0000, 0.7)
            .setOrigin(0, 0);
        this.hpinnerbar.scaleX = 0;
        if (g && g.uiContainer) {
            // Mirrors GameEngine.as moveUiToFront(): HP bar sits above the
            // game world, but behind the TIME/DEATHS HUD and pause cover.
            g.uiContainer.addAt([this.hpbar, this.hpinnerbar], 0);
        }
        this.initialfillcounter = 70;

        this.theboss = new RocketBoss(this.scene, this.parentContainer, -99, 250);
        if (g.testguy.x > 250) {
            this.theboss.side = RocketBoss.RIGHT;
        } else {
            this.theboss.side = RocketBoss.LEFT;
        }

        this.theboss.activatecontroller = this;
        if (this.doExplode) {
            this.theboss.doExplode = true;
        }
        g.deathwall.push(this.theboss);

        for (const b of this.battlelaunchers) {
            if (b && b.container) {
                b.range = 450;
            }
        }
    }

    ingameinit(g) {
        // Hide editor preview zone during gameplay.
        if (this.zone) {
            this.zone.setVisible(false);
        }
        for (const b of g.deathwall) {
            if (b && b.type() === 'rocketlauncher' && this.zoneHitsBlock(b)) {
                this.battlelaunchers.push(b);
                b.range = 2;
            }
        }
        for (const bf of g.boostfruits) {
            if (bf && this.zoneHitsBlock(bf)) {
                this.showafter.push(bf);
                bf.visible = false;
                bf.activated = false;
                if (bf.container) {
                    bf.container.setVisible(false);
                }
            }
        }
    }

    removeFromMemory() {
        this.destroyHpBar();
        super.removeFromMemory();
    }

    type() {
        return 'bossactivate';
    }
}
