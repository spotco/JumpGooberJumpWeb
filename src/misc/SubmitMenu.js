// SubmitMenu.js - Level editor submit flow: ask -> info entry -> verify -> upload.
// Mirrors misc/SubmitMenu.as.
//
// PORT NOTE: submitdata() delegates to OnlineBackend.submitLevel(...) (mirroring
// submit.php). Mochi achievement calls are omitted (MochiManager intentionally
// not ported). Text entry fields use DOM <input> overlays managed by TextWindow.

import TextWindow from './TextWindow.js';
import JumpDieCreateMenu from '../currentfunction/JumpDieCreateMenu.js';
import OnlineBackend from '../backend/OnlineBackend.js';
import RenderModeManager from '../RenderModeManager.js';

export default class SubmitMenu {
    constructor(scene, leveleditor, time) {
        this.scene = scene;
        this.leveleditor = leveleditor;
        this.time = time;
        this.destroyed = false;

        RenderModeManager.applySceneMode('MenuScene');

        this.container = scene.add.container(0, 0);
        this.errordisplayarea = null;
        this.levelnameentry = null;
        this.nameentry = null;
        this.yesbutton = null;
        this.nobutton = null;
        this.okbutton = null;
        this.completeOkButton = null;
        this.backbutton = null;
        this.httpstatus = 0;

        // Add background first so displayarea renders on top of it (mirrors SubmitMenu.as).
        this.makebg();
        this.displayarea = scene.add.container(0, 0);
        this.container.add(this.displayarea);

        this.makeasksubmit();
    }

    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.destroyEntry(this.levelnameentry);
        this.levelnameentry = null;
        this.destroyEntry(this.nameentry);
        this.nameentry = null;
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
        this.displayarea = null;
        this.errordisplayarea = null;
        this.yesbutton = null;
        this.nobutton = null;
        this.okbutton = null;
        this.completeOkButton = null;
        this.backbutton = null;
    }

    destroyEntry(entry) {
        if (!entry) {
            return;
        }
        const el = entry.input ? entry.input : entry;
        if (el && this._onEntryKeyDown) {
            el.removeEventListener('keydown', this._onEntryKeyDown);
        }
        TextWindow.destroyEntry(el);
    }

    makeEntryProxy(input) {
        return {
            input,
            get text() {
                return input.value;
            },
            set text(value) {
                input.value = value;
            },
        };
    }

    makeasksubmit() {
        const promptText =
            typeof OnlineBackend.isLocalMode === 'function' && OnlineBackend.isLocalMode()
                ? 'Level Complete! Save to this browser\'s local archive?'
                : 'Level Complete! Submit to online database?';
        this.displayarea.add(
            SubmitMenu.maketextdisplay(this.scene, 140, 150, promptText, 10));

        const yesbutton = this.scene.add.container(188, 300);
        const yesImg = TextWindow.addButtonImage(
            this.scene, yesbutton, TextWindow.YES_BUTTON_KEY);
        if (yesImg) {
            // Omit setSize so Container displayOrigin stays (0, 0), matching
            // the origin(0, 0) child image and top-left [0, 0, w, h] hitArea.
            yesbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, yesImg.width, yesImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        yesbutton.on('pointerdown', () => {
            this.cleardisplayarea();
            this.makeinfoentry();
        });
        this.yesbutton = yesbutton;
        this.displayarea.add(yesbutton);

        const nobutton = this.scene.add.container(288, 300);
        const noImg = TextWindow.addButtonImage(
            this.scene, nobutton, TextWindow.NO_BUTTON_KEY);
        if (noImg) {
            nobutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, noImg.width, noImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        nobutton.on('pointerdown', () => {
            const editor = this.leveleditor;
            this.destroy();
            if (editor) {
                editor.clear();
                editor.remake();
            }
        });
        this.nobutton = nobutton;
        this.displayarea.add(nobutton);
    }

    makeinfoentry() {
        this.displayarea.add(SubmitMenu.maketextdisplay(this.scene, 155, 156,
            'Enter the name of your level.\n(3-16 characters long, A-Z and 0-9 only)',
            10, 195, 43));
        this.displayarea.add(SubmitMenu.maketextdisplay(this.scene, 155, 236,
            'Enter your name(optional, same rules as above)', 10, 195, 28));

        this.errordisplayarea = SubmitMenu.maketextdisplay(
            this.scene, 145, 305, '', 12, 165, 45);
        this.errordisplayarea.setColor('#ff0000');
        this.displayarea.add(this.errordisplayarea);

        const triggerSubmit = () => {
            if (!this.okbutton || !this.okbutton.visible || this.destroyed) {
                return;
            }
            this.okbutton.setVisible(false);
            this.errordisplayarea.setText('Verifying text');
            this.verifydata();
        };
        this._onEntryKeyDown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                triggerSubmit();
            }
        };
        this.levelnameentry = this.makeEntryProxy(
            TextWindow.makeEntryInput(this.scene, 155, 201, 195, 20));
        this.levelnameentry.input.addEventListener('keydown', this._onEntryKeyDown);
        document.body.appendChild(this.levelnameentry.input);
        this.nameentry = this.makeEntryProxy(
            TextWindow.makeEntryInput(this.scene, 155, 268, 195, 20));
        this.nameentry.input.addEventListener('keydown', this._onEntryKeyDown);
        document.body.appendChild(this.nameentry.input);

        this.okbutton = this.scene.add.container(309, 317);
        const okImg = TextWindow.addButtonImage(
            this.scene, this.okbutton, TextWindow.OK_BUTTON_KEY);
        if (okImg) {
            this.okbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, okImg.width, okImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        this.okbutton.on('pointerdown', triggerSubmit);
        this.displayarea.add(this.okbutton);
    }

    verifydata() {
        let levelname = this.levelnameentry ? this.levelnameentry.text : '';
        let creatorname = this.nameentry ? this.nameentry.text : '';
        if (creatorname.length === 0) {
            creatorname = 'Anonymous';
        }
        const verify = /^[a-zA-Z0-9]{3,16}$/;

        const reject = (message) => {
            if (this.okbutton) {
                this.okbutton.setVisible(true);
            }
            if (this.errordisplayarea) {
                this.errordisplayarea.setText(message);
            }
        };

        if (!verify.test(levelname)) {
            reject('Error with your level name.');
            return;
        } else if (!verify.test(creatorname)) {
            reject('Error with your user name.');
            return;
        } else if (this.time < 5000) {
            reject('Level is too short. Make it longer.');
            return;
        } else if (this.leveleditor.rectList.length > 150) {
            reject('Level is too big. Make it shorter.');
            return;
        } else if (this.leveleditor.rectList.length < 3) {
            reject('Level is too short. Make it longer.');
            return;
        }

        this.errordisplayarea.setText('Submitting...');
        this.submitdata(levelname, creatorname,
            this.leveleditor.outputXML(levelname));
    }

    async submitdata(levelname, creatorname, levelcontents) {
        this.httpstatus = 0;
        try {
            const res = await OnlineBackend.submitLevel({
                level_name: levelname,
                creator_name: creatorname,
                level_data: levelcontents,
            });
            if (this.destroyed) {
                return;
            }
            if (res && res.success === true) {
                this.httpstatus = 200;
                const msg = res.message
                    || `Your level, ${levelname}, was successfully uploaded! Now go play some levels!`;
                this.uploadcomplete(msg);
            } else if (res && res.status === 406) {
                this.httpstatus = 406;
                if (this.errordisplayarea) {
                    this.errordisplayarea.setText('DB error: Name already used or duplicate exists.');
                }
                if (this.okbutton) {
                    this.okbutton.setVisible(true);
                }
            } else {
                this.httpstatus = (res && res.status) || 0;
                if (this.errordisplayarea) {
                    this.errordisplayarea.setText(
                        (res && res.error) || 'Online submission is not available.');
                }
                if (this.okbutton) {
                    this.okbutton.setVisible(true);
                }
            }
        } catch (err) {
            if (this.destroyed) {
                return;
            }
            this.errorhandle(err);
        }
    }

    uploadcomplete(data) {
        this.destroyEntry(this.levelnameentry);
        this.levelnameentry = null;
        this.destroyEntry(this.nameentry);
        this.nameentry = null;

        this.cleardisplayarea();
        this.displayarea.add(
            SubmitMenu.maketextdisplay(this.scene, 140, 150, data, 10));
        const okbutton = this.scene.add.container(229, 300);
        const okImg = TextWindow.addButtonImage(
            this.scene, okbutton, TextWindow.OK_BUTTON_KEY);
        if (okImg) {
            okbutton.setInteractive({
                hitArea: new Phaser.Geom.Rectangle(0, 0, okImg.width, okImg.height),
                hitAreaCallback: Phaser.Geom.Rectangle.Contains,
                useHandCursor: true,
            });
        }
        okbutton.on('pointerdown', () => {
            const editor = this.leveleditor;
            const main = editor ? editor.main : null;
            this.destroy();
            if (editor) {
                if (typeof editor._destroyEditorResources === 'function') {
                    editor._destroyEditorResources();
                } else {
                    editor.clear();
                    if (typeof editor.clearObjects === 'function') {
                        editor.clearObjects();
                    }
                }
            }
            if (main) {
                main.stop();
                if (!main.suppressMenuRecreate) {
                    main.curfunction = new JumpDieCreateMenu(main);
                }
            }
        });

        const localdata = this.leveleditor && this.leveleditor.main
            ? this.leveleditor.main.localdata
            : null;
        if (localdata && localdata.data) {
            localdata.data['submitted_level'] = true;
            try {
                localdata.flush();
            } catch (e) {
                console.warn('write error');
            }
        }
        // AS3 also called mochimanager.update_achievements_submit(); Mochi is
        // intentionally not ported.

        this.completeOkButton = okbutton;
        this.displayarea.add(okbutton);
    }

    errorhandle() {
        if (this.httpstatus !== 406 && this.errordisplayarea) {
            this.errordisplayarea.setText('Network error: ' + this.httpstatus);
        }
        if (this.okbutton) {
            this.okbutton.setVisible(true);
        }
    }

    cleardisplayarea() {
        if (this.displayarea) {
            this.displayarea.removeAll(true);
        }
    }

    // Mirrors the static SubmitMenu.maketextdisplay. The AS3 signature has no
    // scene; the port takes it first (browser-safe adaptation).
    static maketextdisplay(scene, x, y, t, fontSize, width = 240, height = 400) {
        const main = window.jumpDieCreateMain;
        const style = main.getTextFormat(fontSize);
        const displaytext = scene.add.text(x, y, t, {
            ...style,
            wordWrap: { width },
        });
        displaytext.setSize(width, height);
        return displaytext;
    }

    makebg() {
        const bg = this.scene.add.container(0, 0);
        bg.add(this.scene.add.image(0, 0, 'menu_bg').setOrigin(0, 0));
        const spbubble = JumpDieCreateMenu.getTextBubble(this.scene);
        spbubble.setAlpha(0.8);
        bg.add(spbubble);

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
            const editor = this.leveleditor;
            this.destroy();
            if (editor) {
                editor.clear();
                editor.remake();
            }
        });
        this.backbutton = backbutton;
        bg.add(backbutton);

        this.container.add(bg);
    }
}
