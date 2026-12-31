// ReviewSubmitMenu.js - Online level rating UI shown after beating an online
// level, with celebration fireworks.
// Mirrors misc/ReviewSubmitMenu.as.
//
// PORT NOTE: submitplaycount() / submitrating() delegate to OnlineBackend
// (mirroring updateplaycount.php / submitreview.php). Mochi achievement calls
// are omitted (MochiManager intentionally not ported).

import Fireworks from './Fireworks.js';
import ReviewStar from './ReviewStar.js';
import SubmitMenu from './SubmitMenu.js';
import TextWindow from './TextWindow.js';
import JumpDieCreateMenu from '../currentfunction/JumpDieCreateMenu.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import RenderModeManager from '../RenderModeManager.js';
import { MUSIC } from '../Constants.js';

export default class ReviewSubmitMenu {
    constructor(scene, parentContainer, caller, callback, main, currentlevelinfo) {
        this.scene = scene;
        this.caller = caller;
        this.callback = callback;
        this.main = main;
        this.currentlevelinfo = {
            id: currentlevelinfo && currentlevelinfo.id,
            level_name: (currentlevelinfo && currentlevelinfo.level_name) || 'Untitled',
            creator_name: (currentlevelinfo && currentlevelinfo.creator_name) || 'Anonymous',
            date_created: (currentlevelinfo && currentlevelinfo.date_created) || '',
            playcount: (currentlevelinfo && currentlevelinfo.playcount) ?? 0,
            ratingavg: (currentlevelinfo && currentlevelinfo.ratingavg) ?? 0,
            ratingcount: (currentlevelinfo && currentlevelinfo.ratingcount) ?? 0,
        };

        this.stararray = [];
        this.ui = null;
        this.fireworks = null;
        this.loadingmessagedisplay = null;
        this.skipbutton = null;
        this.okbutton = null;
        this.backbutton = null;
        this.destroyed = false;

        RenderModeManager.applySceneMode('MenuScene');

        this.container = scene.add.container(0, 0);
        if (parentContainer) {
            parentContainer.add(this.container);
        }

        this.submitplaycount();
        main.playsfx('cheer');
        main.playSpecific(MUSIC.ONLINEEND, false);
        this.initbg();
        this.initratingui();

        this.fireworks = new Fireworks(scene, this.container);

        const localdata = main.localdata;
        if (localdata && localdata.data) {
            if (localdata.data['online_levels_played']) {
                localdata.data['online_levels_played']++;
            } else {
                localdata.data['online_levels_played'] = 1;
            }
            try {
                localdata.flush();
            } catch (e) {
                console.warn('write error');
            }
        }
    }

    // The owner (MenuScene.update) calls this once per game tick to drive fireworks.
    update() {
        if (!this.destroyed && this.fireworks && !this.fireworks.finished) {
            this.fireworks.update();
        }
    }

    submitplaycount() {
        if (!this.currentlevelinfo || this.currentlevelinfo.id === undefined || this.currentlevelinfo.id === null) {
            return;
        }
        OnlineBackend.updatePlayCount(this.currentlevelinfo.id)
            .then((res) => {
                if (this.destroyed || !res || !res.success) {
                    return;
                }
                if (res.playcount !== undefined) {
                    this.currentlevelinfo.playcount = res.playcount;
                }
                if (res.local_playcount !== undefined) {
                    this.currentlevelinfo.local_playcount = res.local_playcount;
                }
            })
            .catch((err) => {
                console.warn('[ReviewSubmitMenu] updatePlayCount failed:', err);
            });
    }

    _formatRatedText() {
        const isLocal =
            typeof OnlineBackend.isLocalMode === 'function' && OnlineBackend.isLocalMode();
        let dispinfo = isLocal ? 'Rating saved locally!\n\n' : 'Rating submitted!\n\n';
        dispinfo += 'Level Name: ' + this.currentlevelinfo.level_name + '\n';
        dispinfo += 'Creator Name: ' + this.currentlevelinfo.creator_name + '\n';
        dispinfo += 'Created: ' + this.currentlevelinfo.date_created + '\n\n';
        dispinfo += 'Total plays: ' + this.currentlevelinfo.playcount;
        if (isLocal && this.currentlevelinfo.local_playcount > 0) {
            dispinfo += ' (' + this.currentlevelinfo.local_playcount + ' local)';
        }
        dispinfo += '\nAvg Rating: ' + this.currentlevelinfo.ratingavg + '\n';
        dispinfo += '(from ' + this.currentlevelinfo.ratingcount + ' ratings';
        if (isLocal && this.currentlevelinfo.local_ratingcount > 0) {
            dispinfo += ', ' + this.currentlevelinfo.local_ratingcount + ' local';
        }
        dispinfo += ')\n';
        if (isLocal) {
            dispinfo += '(Stored in this browser only)\n';
        }
        return dispinfo;
    }

    submitrating(r) {
        if (this.currentlevelinfo && this.currentlevelinfo.id !== undefined && this.currentlevelinfo.id !== null) {
            OnlineBackend.submitReview(this.currentlevelinfo.id, r)
                .then((res) => {
                    if (this.destroyed || !res || !res.success) {
                        return;
                    }
                    if (res.playcount !== undefined) {
                        this.currentlevelinfo.playcount = res.playcount;
                    }
                    if (res.ratingavg !== undefined) {
                        this.currentlevelinfo.ratingavg = res.ratingavg;
                    }
                    if (res.ratingcount !== undefined) {
                        this.currentlevelinfo.ratingcount = res.ratingcount;
                    }
                    if (res.local_playcount !== undefined) {
                        this.currentlevelinfo.local_playcount = res.local_playcount;
                    }
                    if (res.local_ratingcount !== undefined) {
                        this.currentlevelinfo.local_ratingcount = res.local_ratingcount;
                    }
                    if (this.loadingmessagedisplay && this.loadingmessagedisplay.active) {
                        this.loadingmessagedisplay.setText(this._formatRatedText());
                    }
                })
                .catch((err) => {
                    console.warn('[ReviewSubmitMenu] submitReview failed:', err);
                });
        }

        if (this.loadingmessagedisplay && this.loadingmessagedisplay.active) {
            this.loadingmessagedisplay.setText(this._formatRatedText());
        }

        if (this.ui) {
            this.ui.destroy();
        }
        this.ui = this.scene.add.container(0, 0);
        const ok = this.scene.add.container(240, 330);
        const okImg = TextWindow.addButtonImage(
            this.scene, ok, TextWindow.OK_BUTTON_KEY);
        if (okImg) {
            // Omit setSize so Container displayOrigin stays (0, 0), matching
            // the origin(0, 0) child image and top-left [0, 0, w, h] hitArea.
            ok.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, okImg.width, okImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        ok.on('pointerdown', () => {
            const caller = this.caller;
            const callback = this.callback;
            this.destroy();
            if (typeof callback === 'function') {
                callback.call(caller);
            }
        });
        this.okbutton = ok;
        this.ui.add(ok);
        this.container.add(this.ui);

        const localdata = this.main.localdata;
        if (localdata && localdata.data) {
            if (r === 1) {
                localdata.data['1star'] = true;
            } else if (r === 5) {
                localdata.data['5star'] = true;
            }
            // AS3 also called mochimanager.update_achievements_rating();
            // Mochi is intentionally not ported.
            try {
                localdata.flush();
            } catch (e) {
                console.warn('write error');
            }
        }
    }

    initratingui() {
        this.ui = this.scene.add.container(0, 0);
        for (let i = 1; i <= 5; i++) {
            const s = new ReviewStar(this.scene);
            s.val = i;
            if (this.scene.textures.exists('starfill')) {
                s.fill = this.scene.add.image(0, 0, 'starfill').setOrigin(0, 0);
                s.add(s.fill);
            }
            if (this.scene.textures.exists('starempty')) {
                s.empty = this.scene.add.image(0, 0, 'starempty').setOrigin(0, 0);
                s.add(s.empty);
            }
            if (s.fill) {
                s.fill.setVisible(false);
            }
            s.x = 90 + i * 32;
            s.y = 250;
            const w = (s.fill && s.fill.width) || (s.empty && s.empty.width) || 24;
            const h = (s.fill && s.fill.height) || (s.empty && s.empty.height) || 24;
            // Omit setSize so Container displayOrigin stays (0, 0), matching
            // the origin(0, 0) star images and top-left [0, 0, w, h] hitArea.
            s.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, w, h),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
            s.on('pointerdown', () => {
                if (this.destroyed) {
                    return;
                }
                if (this.ui) {
                    this.ui.destroy();
                    this.ui = null;
                }
                this.submitrating(s.val);
            });
            s.on('pointerover', () => {
                for (let j = 1; j <= 5; j++) {
                    const star = this.stararray[j];
                    if (!star) {
                        continue;
                    }
                    if (j <= s.val) {
                        if (star.empty) {
                            star.empty.setVisible(false);
                        }
                        if (star.fill) {
                            star.fill.setVisible(true);
                        }
                    } else {
                        if (star.empty) {
                            star.empty.setVisible(true);
                        }
                        if (star.fill) {
                            star.fill.setVisible(false);
                        }
                    }
                }
            });
            this.ui.add(s);
            this.stararray[i] = s;
        }

        const skip = this.scene.add.container(340, 355);
        if (this.scene.textures.exists('btn_skip')) {
            const skipImg = this.scene.add.image(0, 0, 'btn_skip')
                .setOrigin(0, 0);
            skip.add(skipImg);
            skip.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, skipImg.width, skipImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        skip.on('pointerdown', () => {
            const caller = this.caller;
            const callback = this.callback;
            this.destroy();
            if (typeof callback === 'function') {
                callback.call(caller);
            }
        });
        this.skipbutton = skip;
        this.ui.add(skip);
        this.container.add(this.ui);
    }

    initbg() {
        let dispinfo = 'Level Complete!\n\n';
        dispinfo += 'Level Name: ' + this.currentlevelinfo.level_name + '\n';
        dispinfo += 'Creator Name: ' + this.currentlevelinfo.creator_name + '\n';
        dispinfo += 'Created: ' + this.currentlevelinfo.date_created + '\n\n';
        dispinfo += 'Rate it!';

        const bg = this.scene.add.container(0, 0);
        bg.add(this.scene.add.image(0, 0, 'menu_bg').setOrigin(0, 0));
        const spbubble = JumpDieCreateMenu.getTextBubble(this.scene);
        spbubble.setAlpha(0.8);
        bg.add(spbubble);

        this.loadingmessagedisplay = SubmitMenu.maketextdisplay(
            this.scene, 118, 135, dispinfo, 13, 276, 243);
        bg.add(this.loadingmessagedisplay);

        const backbutton = this.scene.add.container(0, 503);
        if (this.scene.textures.exists('btn_back')) {
            const backImg = this.scene.add.image(0, 0, 'btn_back')
                .setOrigin(0, 0);
            backbutton.add(backImg);
            backbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, backImg.width, backImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        backbutton.on('pointerdown', () => {
            const caller = this.caller;
            this.destroy();
            if (caller && typeof caller.destroy === 'function') {
                caller.destroy();
            }
        });
        this.backbutton = backbutton;
        bg.add(backbutton);

        this.container.add(bg);
    }

    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        if (this.fireworks) {
            this.fireworks.destroy();
            this.fireworks = null;
        }
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
        this.ui = null;
        this.stararray = [];
        this.loadingmessagedisplay = null;
        this.skipbutton = null;
        this.okbutton = null;
        this.backbutton = null;
    }
}
