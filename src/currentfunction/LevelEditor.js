// LevelEditor.js - Full level editor port.
// Mirrors currentfunction/LevelEditor.as ("this is a monster").
//
// The editor runs inside the host scene (usually MenuScene's context via
// main.setScene). It draws a 500x520 canvas with a 50px grid + height labels,
// a bottom toolbar (y 500-540) with an 18-type block palette, and supports:
//   - drag to place box blocks (wall/death/boost/goal/track/trackwall/
//     activatetrackwall/bossactivate) with a ghost preview,
//   - click to place point blocks (fruit, trackblade, bosses, launchers, lasers),
//   - text blocks via a TextWindow dialog,
//   - delete and move tools,
//   - vertical scroll (Up/W, Down/S, PageUp, PageDown),
//   - undo (Z / undo button), playtest (P / play button),
//   - XML export (outputXML), quit-to-menu with confirmation.
//
// Differences from the AS3: Mouse/Keyboard stage events become Phaser scene
// input (pointer/keyboard); the 20ms ghost timers become pointermove redraws;
// playtest creates a GameEngine in the SAME scene (instead of a fresh stage
// child), where Back returns to the editor via nextLevel(false) and Menu opens
// quit confirmation via destroy().

import { MUSIC } from '../Constants.js';
import CurrentFunction from './CurrentFunction.js';
import GameEngine from '../GameEngine.js';
import RenderModeManager from '../RenderModeManager.js';
import ButtonMessage from '../misc/ButtonMessage.js';
import TextWindow from '../misc/TextWindow.js';
import ConfirmationWindow from '../misc/ConfirmationWindow.js';
import SubmitMenu from '../misc/SubmitMenu.js';

import Wall from '../blocks/Wall.js';
import FalldownBlock from '../blocks/FalldownBlock.js';
import Boost from '../blocks/Boost.js';
import Goal from '../blocks/Goal.js';
import Textdisplay from '../blocks/Textdisplay.js';
import BoostFruit from '../blocks/BoostFruit.js';
import Track from '../blocks/Track.js';
import TrackWall from '../blocks/TrackWall.js';
import TrackBlade from '../blocks/TrackBlade.js';
import FlowerBoss from '../blocks/FlowerBoss.js';
import CloudBoss from '../blocks/CloudBoss.js';
import RocketLauncher from '../blocks/RocketLauncher.js';
import LaserLauncher from '../blocks/LaserLauncher.js';
import ActivateTrackWall from '../blocks/ActivateTrackWall.js';
import BossActivate from '../blocks/BossActivate.js';

const TOOLBAR_Y = 502;
const CANVAS_H = 500;

export default class LevelEditor extends CurrentFunction {
    constructor(main) {
        super(main);

        this.xmllist = [];
        this.rectList = [];
        this.currenty = 0;
        this.currenttype = LevelEditor.WALL;
        this.currentgame = null;
        this.ingame = false;
        this.bg = 1;
        this.keydown = false;
        this.cboxx = 0;
        this.cboxy = 0;
        this.ststo = 0;
        this.draggingBlock = null;
        this.draggingBlockIndex = -1;
        this.draggingBlockOffsetX = 0;
        this.draggingBlockOffsetY = 0;
        this.numdeath = -1;
        this.textWindow = null;
        this.confirmWindow = null;
        this.submitMenu = null;
        this.moveplaceindicator = null;
        this._suppressDownTime = null;

        RenderModeManager.applySceneMode('MenuScene');

        // Canvas background (500x520) + bottom bar (500x40 at y=500..540).
        this.canvasbg = this.add(
            this.scene.add.rectangle(0, 0, 500, 520, 0x000000).setOrigin(0, 0)
        ).setDepth(0);

        // Grid layer.
        this.gridlayer = this.add(this.scene.add.container(0, 0)).setDepth(1);
        this.gridlines = this.scene.add.graphics();
        this.gridlayer.add(this.gridlines);
        this.drawGrid();

        // Layer for placed blocks (behind the spawn marker, above the grid).
        this.blocklayer = this.add(this.scene.add.container(0, 0)).setDepth(2);

        // Spawn marker (always renders above placed blocks).
        this.playerspawn = this.add(
            this.scene.add.image(250, 250, 'guy_stand').setOrigin(0, 0)
        ).setDepth(3);

        // Ghost preview (solid translucent fill matching LevelEditor.as).
        this.previewgfx = this.add(this.scene.add.graphics()).setDepth(4);

        // Bottom toolbar backing (matches LevelEditor.as drawRect(0,500,500,40)).
        this.bottombar = this.add(
            this.scene.add.rectangle(0, 500, 500, 40, 0x202020).setOrigin(0, 0)
        ).setDepth(10);

        // Dedicated overlay container for modal dialogs (TextWindow / ConfirmationWindow).
        this.overlayContainer = this.add(this.scene.add.container(0, 0)).setDepth(500);

        this.makeui();
        this.editorKeyListeners();
        this.main.stop();
        this.main.playSpecific(MUSIC.LEVELEDITOR_MUSIC);
    }

    // ---- grid ------------------------------------------------------------
    drawGrid() {
        // Mirrors LevelEditor.as drawGrid(): horizontal lines every 50px with
        // height labels ("Npx"), vertical lines every 50px. Grid scrolls with
        // the editor via container y.
        this.gridlines.clear();
        for (const child of [...this.gridlayer.list]) {
            if (child !== this.gridlines) child.destroy();
        }
        this.gridlines.lineStyle(1, 0xFFFFFF, 0.3);
        const startY = Math.floor(this.currenty / 50) * 50 + 520;
        for (let i = startY; i >= this.currenty; i -= 50) {
            this.gridlines.lineBetween(0, i, 500, i);
            const label = this.scene.add.text(1, i, `${-(i - 520)}px`, {
                fontSize: '10px', color: '#ffffff',
            }).setAlpha(0.3);
            this.gridlayer.add(label);
        }
        for (let i = 0; i <= 500; i += 50) {
            this.gridlines.lineBetween(i, this.currenty, i, this.currenty + 520);
        }
    }

    // ---- input -----------------------------------------------------------
    _isTypingInDomInput(e) {
        const target = e && e.target;
        if (!target) return false;
        const tag = (target.tagName || '').toUpperCase();
        return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(target.isContentEditable);
    }

    editorKeyListeners() {
        this.clearlisteners();
        const si = this.scene.input;
        si.on('pointerdown', this.onPointerDown, this);
        si.on('pointerup', this.onPointerUp, this);
        si.on('pointermove', this.onPointerMove, this);
        // Use native window key listeners directly to avoid Phaser 3's
        // KeyboardPlugin.update() queue replay bug when multiple keys fire
        // within a single animation frame (rapid scroll overscroll).
        this._boundWindowKeyDown = (e) => {
            if (this._isTypingInDomInput(e)) return;
            if (
                e.code === 'ArrowUp' ||
                e.code === 'ArrowDown' ||
                e.code === 'PageUp' ||
                e.code === 'PageDown'
            ) {
                e.preventDefault();
            }
            this.onKeyPress(e);
        };
        this._boundWindowKeyUp = (e) => {
            if (this._isTypingInDomInput(e)) return;
            this.onKeyUp(e);
        };
        window.addEventListener('keydown', this._boundWindowKeyDown);
        window.addEventListener('keyup', this._boundWindowKeyUp);
    }

    clearlisteners() {
        const si = this.scene.input;
        si.off('pointerdown', this.onPointerDown, this);
        si.off('pointerup', this.onPointerUp, this);
        si.off('pointermove', this.onPointerMove, this);
        if (this._boundWindowKeyDown) {
            window.removeEventListener('keydown', this._boundWindowKeyDown);
            this._boundWindowKeyDown = null;
        }
        if (this._boundWindowKeyUp) {
            window.removeEventListener('keyup', this._boundWindowKeyUp);
            this._boundWindowKeyUp = null;
        }
    }

    hasOpenButtonMessage() {
        for (const k of ['selectorbutton', 'infobutton', 'helpbutton', 'bgbutton']) {
            const s = this[k];
            if (s && s.list) {
                const baseCount = k === 'selectorbutton' ? 2 : 1;
                if (s.list.length > baseCount) {
                    return true;
                }
            }
        }
        return false;
    }

    onPointerDown(pointer) {
        if (this.ingame || this.textWindow || this.confirmWindow) return;
        if (this._suppressDownTime !== null && pointer.downTime === this._suppressDownTime) {
            this.keydown = false;
            return;
        }
        this._suppressDownTime = null;
        if (pointer.y > CANVAS_H || this.hitButtonMessage(pointer.x, pointer.y)) {
            this.keydown = false;
            return;
        }
        // Clicking empty canvas while a toolbar popup is open dismisses the
        // popup instead of accidentally placing/deleting/opening TextWindow.
        if (this.hasOpenButtonMessage()) {
            this.clearButtonMessage();
            this.keydown = false;
            return;
        }
        this.cboxx = pointer.x;
        this.cboxy = pointer.y;
        this.ststo = pointer.y + this.currenty;
        this.keydown = true;
        if (this.currenttype === LevelEditor.MOVE) {
            this.draggingBlock = this.getTopMouseOverBlock(pointer.x, pointer.y);
        }
        this.drawPreview(pointer.x, pointer.y);
    }

    onPointerMove(pointer) {
        if (this.ingame || !this.keydown) return;
        this.drawPreview(pointer.x, pointer.y);
    }

    onPointerUp(pointer) {
        if (this.ingame) return;
        if (this._suppressDownTime !== null && pointer.downTime === this._suppressDownTime) {
            this._suppressDownTime = null;
        }
        this.previewgfx.clear();
        const wasDown = this.keydown;
        this.keydown = false;
        if (!wasDown || pointer.y > CANVAS_H || this.hitButtonMessage(pointer.x, pointer.y)) {
            return;
        }
        const modalOpened = this.createAtPointer(pointer.x, pointer.y);
        if (modalOpened || this.textWindow || this.confirmWindow) {
            return;
        }
        // AS3 refreshes the ui after every placement.
        this.unmakeui();
        this.makeui();
    }

    drawPreview(px, py) {
        // Solid translucent ghost rectangle while dragging to create a box
        // block or moving a block (mirrors LevelEditor.as mousePreviewCreate/Move).
        this.previewgfx.clear();
        if (py > CANVAS_H) return;
        if (this.currenttype === LevelEditor.MOVE) {
            if (!this.draggingBlock) return;
            const bounds = this.getBlockEditorBounds(this.draggingBlock);
            const dx = (px - this.draggingBlockOffsetX) - this.draggingBlock.x;
            const dy = (py - this.draggingBlockOffsetY) - this.draggingBlock.y;
            this.previewgfx.fillStyle(
                LevelEditor.colorByType(LevelEditor.convertToType(this.draggingBlock.type())),
                0.55
            );
            this.previewgfx.fillRect(bounds.x + dx, bounds.y + dy, bounds.w, bounds.h);
        } else if (LevelEditor.isBoxType(this.currenttype)) {
            const rx = Math.min(this.cboxx, px);
            const ry = Math.min(this.cboxy, py);
            const rw = Math.abs(px - this.cboxx);
            const rh = Math.abs(py - this.cboxy);
            this.previewgfx.fillStyle(LevelEditor.colorByType(this.currenttype), 0.55);
            this.previewgfx.fillRect(rx, ry, rw, rh);
        }
    }

    // Computes accurate visual bounds in editor coordinates for hit testing
    // and move ghost previews (mirrors Flash DisplayObject.hitTestPoint).
    getBlockEditorBounds(b) {
        if (!b) {
            return { x: 0, y: 0, w: 0, h: 0 };
        }
        const bt = typeof b.type === 'function' ? b.type() : '';
        if (bt === 'boostfruit') {
            const w = (b.fruitimg && b.fruitimg.width) || b.w || 24;
            const h = (b.fruitimg && b.fruitimg.height) || b.h || 28;
            return { x: b.x - w / 2, y: b.y - h / 2, w, h };
        }
        if (bt === 'trackblade') {
            const w = (b.bladeimg && b.bladeimg.width) || b.w || 50;
            const h = (b.bladeimg && b.bladeimg.height) || b.h || 55;
            return { x: b.x - w / 2, y: b.y - h / 2, w, h };
        }
        if (bt === 'rocketlauncher' || bt === 'laserlauncher') {
            const baseW = (b.baseimg && b.baseimg.width) || 75;
            const baseH = (b.baseimg && b.baseimg.height) || 68;
            const rawLW = (b.launcherimg && b.launcherimg.width) || 39;
            const rawLH = (b.launcherimg && b.launcherimg.height) || 88;
            const ang = b.launcherContainer ? Math.abs(b.launcherContainer.angle % 180) : 0;
            const rot90 = Math.abs(ang - 90) < 1;
            const lW = rot90 ? rawLH : rawLW;
            const lH = rot90 ? rawLW : rawLH;
            const w = Math.max(baseW, lW);
            const h = Math.max(baseH, lH);
            return { x: b.x - w / 2, y: b.y - h / 2, w, h };
        }
        if (bt === 'cloudboss') {
            const cw = (b.cloud1 && (b.cloud1.width || b.cloud1.displayWidth)) || 322;
            const ch = (b.cloud1 && (b.cloud1.height || b.cloud1.displayHeight)) || 178;
            const cx = b.x + (b.cloudcontainer ? b.cloudcontainer.x : 0) + (b.cloudbody ? b.cloudbody.x : -144);
            const cy = b.y + (b.cloudcontainer ? b.cloudcontainer.y : 0) + (b.cloudbody ? b.cloudbody.y : -75);
            return { x: cx, y: cy, w: cw, h: ch };
        }
        if (bt === 'flowerboss') {
            return { x: b.x, y: b.y, w: b.w || 500, h: b.h || 300 };
        }
        return { x: b.x, y: b.y, w: b.w || 0, h: b.h || 0 };
    }

    hitTestEditorBlock(b, px, py) {
        if (!b) return false;
        const rectContains = (r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
        if (rectContains(this.getBlockEditorBounds(b))) {
            return true;
        }
        const bt = typeof b.type === 'function' ? b.type() : '';
        if (bt === 'flowerboss') {
            // Also hit-test the protruding stem + flower head above the body.
            if (rectContains({ x: b.x + 218, y: b.y - 80, w: 70, h: 80 })) {
                return true;
            }
        } else if (bt === 'track' && typeof b.getDisplayBounds === 'function') {
            if (rectContains(b.getDisplayBounds())) {
                return true;
            }
        }
        return false;
    }

    getTopMouseOverBlock(px, py) {
        for (let i = this.rectList.length - 1; i >= 0; i -= 1) {
            const b = this.rectList[i];
            if (this.hitTestEditorBlock(b, px, py)) {
                this.draggingBlockOffsetX = px - b.x;
                this.draggingBlockOffsetY = py - b.y;
                this.draggingBlockIndex = i;
                return b;
            }
        }
        return null;
    }

    createAtPointer(px, py) {
        const t = this.currenttype;
        const xmlY = py + this.currenty;
        if (py <= CANVAS_H) {
            if (t === LevelEditor.TEXT) {
                this.promptForText(px, py);
                return true;
            }
            if (t === LevelEditor.BOOSTFRUIT) {
                this.addBlock(new BoostFruit(this.scene, this.blocklayer, this.cboxx, this.cboxy),
                    `<boostfruit x="${this.cboxx}" y="${this.ststo}"></boostfruit>`);
            } else if (t === LevelEditor.TRACKBLADE) {
                this.addBlock(new TrackBlade(this.scene, this.blocklayer, this.cboxx, this.cboxy),
                    `<trackblade x="${this.cboxx}" y="${this.ststo}"></trackblade>`);
            } else if (t === LevelEditor.FLOWERBOSS) {
                this.addBlock(new FlowerBoss(this.scene, this.blocklayer, 0, this.cboxy),
                    `<flowerboss y="${this.ststo}"></flowerboss>`);
            } else if (t === LevelEditor.CLOUDBOSS) {
                this.addBlock(new CloudBoss(this.scene, this.blocklayer, 0, 0, false),
                    `<cloudboss></cloudboss>`);
            } else if (t === LevelEditor.ROCKETLAUNCHER) {
                this.addBlock(new RocketLauncher(this.scene, this.blocklayer, this.cboxx, this.cboxy),
                    `<rocketlauncher x="${this.cboxx}" y="${this.ststo}"></rocketlauncher>`);
            } else if (t === LevelEditor.LASERCW) {
                const l = new LaserLauncher(this.scene, this.blocklayer, this.cboxx, this.cboxy, 0);
                l.setDirection(3);
                this.addBlock(l, `<laserlauncher x="${this.cboxx}" y="${this.ststo}" dir="3"></laserlauncher>`);
            } else if (t === LevelEditor.LASERCCW) {
                const l = new LaserLauncher(this.scene, this.blocklayer, this.cboxx, this.cboxy, 0);
                l.setDirection(-3);
                this.addBlock(l, `<laserlauncher x="${this.cboxx}" y="${this.ststo}" dir="-3"></laserlauncher>`);
            } else if (t === LevelEditor.DELETE) {
                for (let i = this.rectList.length - 1; i >= 0; i -= 1) {
                    const b = this.rectList[i];
                    if (this.hitTestEditorBlock(b, px, py)) {
                        this.removeBlock(i);
                    }
                }
            } else if (t === LevelEditor.MOVE) {
                if (this.draggingBlock) {
                    this.draggingBlock.x = px - this.draggingBlockOffsetX;
                    this.draggingBlock.y = py - this.draggingBlockOffsetY;
                    if (this.draggingBlock.syncPosition) {
                        this.draggingBlock.syncPosition();
                    }
                    const idx = this.draggingBlockIndex;
                    const bt = this.draggingBlock.type();
                    if (bt === 'laserlauncher') {
                        const isCCW = (this.draggingBlock.launcherContainer && this.draggingBlock.launcherContainer.angle === 90)
                            || this.draggingBlock.rotspd < 0;
                        const dir = isCCW ? -3 : 3;
                        this.xmllist[idx] = `<${bt} x="${this.draggingBlock.x}" y="${this.draggingBlock.y + this.currenty}" dir="${dir}"></${bt}>`;
                    } else if (bt === 'bossactivate') {
                        this.xmllist[idx] = `<${bt} x="${this.draggingBlock.x}" y="${this.draggingBlock.y + this.currenty}" width="${this.draggingBlock.w}" height="${this.draggingBlock.h}" hp="6" explode="no"></${bt}>`;
                    } else if (bt === 'textfield') {
                        const rawText = typeof this.draggingBlock.internaltext === 'function'
                            ? this.draggingBlock.internaltext()
                            : (this.draggingBlock.text || '');
                        const escaped = LevelEditor.escapeXmlAttr(rawText);
                        this.xmllist[idx] = `<${bt} x="${this.draggingBlock.x}" y="${this.draggingBlock.y + this.currenty}" text="${escaped}"></${bt}>`;
                    } else if (bt === 'cloudboss') {
                        this.xmllist[idx] = '<cloudboss></cloudboss>';
                    } else {
                        this.xmllist[idx] = `<${bt} x="${this.draggingBlock.x}" y="${this.draggingBlock.y + this.currenty}" width="${this.draggingBlock.w}" height="${this.draggingBlock.h}"></${bt}>`;
                    }
                    this.draggingBlock = null;
                }
            } else if (Math.abs(px - this.cboxx) < 10 || Math.abs(xmlY - this.ststo) < 10) {
                // "too thin" — AS3 ignores the drag.
            } else if (t === LevelEditor.ROCKETBOSS) {
                const dx = px - this.cboxx;
                const dy = py - this.cboxy;
                const xmlH = (py + this.currenty) - this.ststo;
                this.addBlock(
                    this.makeBoxBlock(t, this.cboxx, this.cboxy, dx, dy),
                    `<bossactivate x="${this.cboxx}" y="${this.ststo}" width="${dx}" height="${xmlH}" hp="6" explode="no"></bossactivate>`
                );
            } else if (LevelEditor.isBoxType(t)) {
                const dx = px - this.cboxx;
                const dy = py - this.cboxy;
                const xmlH = (py + this.currenty) - this.ststo;
                this.addBlock(this.makeBoxBlock(t, this.cboxx, this.cboxy, dx, dy),
                    `<${LevelEditor.typeTag(t)} x="${this.cboxx}" y="${this.ststo}" width="${dx}" height="${xmlH}"></${LevelEditor.typeTag(t)}>`);
            }
        }
        // Keep spawn marker above placed blocks (AS3 re-adds playerspawn to front).
        if (this.playerspawn) {
            this.playerspawn.setDepth(3);
            if (this.playerspawn.parentContainer) {
                this.playerspawn.parentContainer.bringToTop(this.playerspawn);
            }
        }
        return false;
    }

    makeBoxBlock(t, x, y, w, h) {
        const s = this.scene, l = this.blocklayer;
        switch (t) {
            case LevelEditor.WALL: return new Wall(s, l, x, y, w, h);
            case LevelEditor.DEATHBLOCK: return new FalldownBlock(s, l, x, y, w, h);
            case LevelEditor.BOOST: return new Boost(s, l, x, y, w, h);
            case LevelEditor.GOAL: return new Goal(s, l, x, y, w, h);
            case LevelEditor.TRACK: return new Track(s, l, x, y, w, h);
            case LevelEditor.TRACKWALL: return new TrackWall(s, l, x, y, w, h);
            case LevelEditor.ACTIVATETRACKWALL: return new ActivateTrackWall(s, l, x, y, w, h);
            case LevelEditor.ROCKETBOSS: return new BossActivate(s, l, x, y, w, h, 6, 'no');
            default: return new Wall(s, l, x, y, w, h);
        }
    }

    addBlock(block, xml) {
        this.rectList.push(block);
        this.xmllist.push(xml);
    }

    removeBlock(i) {
        const b = this.rectList[i];
        if (b && typeof b.destroy === 'function') {
            b.destroy();
        } else if (b && b.container) {
            b.container.destroy();
        }
        this.rectList.splice(i, 1);
        this.xmllist.splice(i, 1);
    }

    promptForText() {
        // Mirrors LevelEditor.as:245-261: a TextWindow asks for the text, then a
        // Textdisplay is placed at (cboxx, cboxy) with XML y = ststo.
        if (this.textWindow) {
            this.textWindow.destroy();
            this.textWindow = null;
        }
        this.clearlisteners();
        this.clearButtonMessage();
        this.unmakeui();
        if (this.overlayContainer) {
            this.overlayContainer.setVisible(true);
        }
        const win = new TextWindow(
            this.scene,
            this.overlayContainer,
            'What text would you like to be displayed?',
            this,
            () => {
                const rawText = win.entryfield ? win.entryfield.text : '';
                win.destroy();
                if (this.textWindow === win) {
                    this.textWindow = null;
                }
                if (rawText && rawText.length > 0) {
                    const sanitized = String(rawText).replace(/[<>"\/]/g, '?');
                    const xmlText = LevelEditor.escapeXmlAttr(sanitized);
                    this.xmllist.push(`<textfield x="${this.cboxx}" y="${this.ststo}" text="${xmlText}"></textfield>`);
                    const td = new Textdisplay(this.scene, this.blocklayer, this.cboxx, this.cboxy, sanitized);
                    this.rectList.push(td);
                }
                this.suppressActivePointerClick();
                this.makeui();
                this.editorKeyListeners();
            },
            false
        );
        this.textWindow = win;
    }

    // ---- keyboard --------------------------------------------------------
    onKeyPress(e) {
        // Up/W +5, Down/S -5, PageUp +25, PageDown -25 (AS3 levelEditorScroll).
        if (this.ingame) return;
        this.clearButtonMessage();
        if (this.keydown) return;
        const c = e.code;
        if (c === 'ArrowUp' || c === 'KeyW') this.levelEditorScroll(5);
        else if (c === 'ArrowDown' || c === 'KeyS') this.levelEditorScroll(-5);
        else if (c === 'PageUp') this.levelEditorScroll(25);
        else if (c === 'PageDown') this.levelEditorScroll(-25);
    }

    onKeyUp(e) {
        if (this.ingame) return;
        if (e.code === 'KeyZ') this.undo();
        else if (e.code === 'KeyP') this.startLevel();
    }

    levelEditorScroll(n) {
        this.currenty -= n;
        for (const b of this.rectList) {
            if (b) {
                b.y += n;
                if (b.syncPosition) b.syncPosition();
            }
        }
        this.playerspawn.y += n;
        this.gridlayer.y += n;
        this.drawGrid();
    }

    undo() {
        if (this.rectList.length <= 0) return;
        this.removeBlock(this.rectList.length - 1);
    }

    // ---- XML -------------------------------------------------------------
    static escapeXmlAttr(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    outputXML(name) {
        // Mirrors LevelEditor.as outputXML(): <level name bg> + xmllist.
        const safeName = LevelEditor.escapeXmlAttr(name);
        let textout = `<level name="${safeName}" bg="${this.bg}">`;
        for (const s of this.xmllist) {
            textout += s;
        }
        textout += '</level>';
        return textout;
    }

    // ---- playtest --------------------------------------------------------
    startLevel() {
        // Mirrors LevelEditor.as startLevel(): builds the XML and runs a
        // GameEngine in the SAME scene. Back returns to the editor via
        // nextLevel(false), Menu opens quit confirmation via destroy(), and
        // reload() restarts playtest in place while keeping ONLINE music
        // playing continuously.
        this.clearButtonMessage();
        this.clearEditorDisplay();
        this.numdeath += 1;
        this.starttime = Date.now();
        if (!this.ingame) {
            this.ingame = true;
            this.main.stop();
            this.main.playSpecific(MUSIC.ONLINE);
        }
        try {
            this.currentgame = new GameEngine(this.scene, {
                clvlxml: this.outputXML('new_level'),
                name: 'new level',
                usebackbutton: true,
                useBg: -1,
                hasskip: true,
                deathcount: Math.max(0, this.numdeath),
                curfunction: this,
                sceneData: null,
            });
        } catch (err) {
            console.error('[LevelEditor] Playtest XML load failed:', err);
            if (this.currentgame && typeof this.currentgame.clear === 'function') {
                this.currentgame.clear();
            }
            this.currentgame = null;
            this.numdeath = -1;
            this.remake();
        }
    }

    clearEditorDisplay() {
        // Hide the editor layers for the playtest (AS3 clears the display).
        for (const o of this.objects) {
            if (o && typeof o.setVisible === 'function') o.setVisible(false);
        }
        this.clearlisteners();
    }

    remake() {
        // Mirrors LevelEditor.as remake(): called after playtest ends; shows
        // the editor again.
        this.ingame = false;
        this.starttime = null;
        RenderModeManager.applySceneMode('MenuScene');
        for (const o of this.objects) {
            if (o && typeof o.setVisible === 'function') o.setVisible(true);
        }
        this.drawGrid();
        this.unmakeui();
        this.makeui();
        this.suppressActivePointerClick();
        this.editorKeyListeners();
        this.main.stop();
        this.main.playSpecific(MUSIC.LEVELEDITOR_MUSIC);
    }

    suppressActivePointerClick() {
        const ptr = this.scene && this.scene.input ? this.scene.input.activePointer : null;
        if (ptr && ptr.isDown) {
            this._suppressDownTime = ptr.downTime;
        }
    }

    nextLevel(hitgoal) {
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        this.numdeath = -1;
        this.destroySubmitMenu();
        if (!hitgoal) {
            this.remake();
        } else {
            this.ingame = false;
            RenderModeManager.applySceneMode('MenuScene');
            const time = Date.now() - (this.starttime || Date.now());
            this.submitMenu = new SubmitMenu(this.scene, this, time);
        }
    }

    destroySubmitMenu() {
        if (!this.submitMenu) return;
        if (this.submitMenu.levelnameentry && this.submitMenu.levelnameentry.input) {
            TextWindow.destroyEntry(this.submitMenu.levelnameentry.input);
        }
        if (this.submitMenu.nameentry && this.submitMenu.nameentry.input) {
            TextWindow.destroyEntry(this.submitMenu.nameentry.input);
        }
        this.submitMenu.destroy();
        this.submitMenu = null;
    }

    // ---- toolbar ---------------------------------------------------------
    makeui() {
        // Mirrors LevelEditor.as makeui(): menu/play/undo, type selector,
        // info, help, bg buttons (all top-left origin at y=502), and the
        // move-place indicator at (400, 0).
        const btn = (key, x, onclick) => {
            const b = this.add(
                this.scene.add.image(x, TOOLBAR_Y, key)
                    .setOrigin(0, 0)
                    .setInteractive({ useHandCursor: true })
            ).setDepth(20);
            b.on('pointerdown', onclick);
            return b;
        };
        const popupBtn = (key, x, onclick) => {
            const holder = this.add(this.scene.add.container(x, TOOLBAR_Y)).setDepth(20);
            const img = this.scene.add.image(0, 0, key)
                .setOrigin(0, 0)
                .setInteractive({ useHandCursor: true });
            holder.add(img);
            img.on('pointerdown', onclick);
            return holder;
        };
        this.menubutton = btn('btn_menu', 458, () => this.destroy());
        this.playbutton = btn('btn_play', 410, () => this.startLevel());
        this.undobutton = btn('btn_undo', 362, () => this.undo());

        this.selectorbutton = this.add(this.scene.add.container(0, TOOLBAR_Y)).setDepth(20);
        const selbg = this.scene.add.image(0, 0, 'btn_blank')
            .setOrigin(0, 0)
            .setInteractive({ useHandCursor: true });
        const selicon = this.scene.add.image(16, 4, LevelEditor.iconKey(this.currenttype))
            .setOrigin(0, 0);
        this.selectorbutton.add([selbg, selicon]);
        this.selectorIcon = selicon;
        selbg.on('pointerdown', () => {
            this.clearButtonMessage();
            const msg = new ButtonMessage(this.scene, 'selector', this);
            this.selectorbutton.add(msg.container);
            this.selectorMessage = msg;
        });

        this.infobutton = popupBtn('btn_info', 48, () => {
            this.clearButtonMessage();
            const msg = new ButtonMessage(this.scene, 'info', this);
            this.infobutton.add(msg.container);
        });
        this.helpbutton = popupBtn('btn_help', 96, () => {
            this.clearButtonMessage();
            const msg = new ButtonMessage(this.scene, 'help', this, 0);
            this.helpbutton.add(msg.container);
        });
        // Mirrors LevelEditor.as:563: attach 'bg' ButtonMessage (x = -48) to
        // helpbutton (x = 96) so popup sits at global x = 48 with its right
        // speech tail aligned to bgbutton (x = 144).
        this.bgbutton = popupBtn('btn_bg', 144, () => {
            this.clearButtonMessage();
            const msg = new ButtonMessage(this.scene, 'bg', this);
            this.helpbutton.add(msg.container);
        });

        if (this.scene.textures.exists('moveplacesign')) {
            this.moveplaceindicator = this.add(
                this.scene.add.image(400, 0, 'moveplacesign').setOrigin(0, 0)
            ).setDepth(20);
        }
    }

    unmakeui() {
        // Mirrors LevelEditor.as unmakeui(): removes the toolbar buttons and
        // move-place legend.
        for (const k of [
            'menubutton', 'playbutton', 'undobutton',
            'selectorbutton', 'infobutton', 'helpbutton', 'bgbutton',
            'moveplaceindicator',
        ]) {
            const b = this[k];
            if (b) {
                const i = this.objects.indexOf(b);
                if (i >= 0) this.objects.splice(i, 1);
                b.destroy();
                this[k] = null;
            }
        }
        this.selectorIcon = null;
        this.selectorMessage = null;
    }

    clearButtonMessage() {
        for (const k of ['selectorbutton', 'infobutton', 'helpbutton', 'bgbutton']) {
            const s = this[k];
            if (s && s.list) {
                const baseCount = k === 'selectorbutton' ? 2 : 1;
                while (s.list.length > baseCount) {
                    const msg = s.list[s.list.length - 1];
                    s.remove(msg);
                    msg.destroy();
                }
            }
        }
        if (this.selectorMessage) {
            this.selectorMessage = null;
        }
    }

    hitButtonMessage(px, py) {
        // True if the pointer is over an open ButtonMessage popup.
        for (const k of ['selectorbutton', 'infobutton', 'helpbutton', 'bgbutton']) {
            const s = this[k];
            if (s && s.list) {
                const baseCount = k === 'selectorbutton' ? 2 : 1;
                for (let i = baseCount; i < s.list.length; i += 1) {
                    const child = s.list[i];
                    if (child.getBounds && child.getBounds().contains(px, py)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    makeBitmapWrapper(key) {
        // Mirrors LevelEditor.as makeBitmapWrapper(): returns an image (or a
        // colored box if the texture is missing) for ButtonMessage icons.
        if (this.scene.textures.exists(key)) {
            return this.scene.add.image(0, 0, key).setOrigin(0, 0);
        }
        return this.scene.add.rectangle(0, 0, 24, 24, 0xff00ff).setOrigin(0, 0);
    }

    setType(t) {
        this.currenttype = t;
        if (this.selectorIcon && this.scene.textures.exists(LevelEditor.iconKey(t))) {
            this.selectorIcon.setTexture(LevelEditor.iconKey(t));
        }
    }

    setBg(n) {
        this.bg = n;
    }

    static iconKey(t) {
        const keys = ['editor_blue', 'editor_red', 'editor_yellow', 'editor_green',
            'editor_text', 'editor_delete', 'editor_move', 'editor_boostfruit',
            'editor_track', 'editor_trackwall', 'editor_trackblade',
            'editor_bossplant', 'editor_bosscloud', 'editor_rocketlauncher',
            'editor_lasercw', 'editor_laserccw', 'editor_activatetrackwall',
            'editor_rocketboss'];
        return keys[t] || 'editor_blue';
    }

    static typeTag(t) {
        const tags = ['wall', 'deathwall', 'boost', 'goal', 'textfield', 'deathwall',
            'deathwall', 'boostfruit', 'track', 'trackwall', 'trackblade',
            'flowerboss', 'cloudboss', 'rocketlauncher', 'laserlauncher',
            'laserlauncher', 'activatetrackwall', 'bossactivate'];
        return tags[t] || 'wall';
    }

    static isBoxType(t) {
        return t === LevelEditor.WALL || t === LevelEditor.DEATHBLOCK ||
            t === LevelEditor.BOOST || t === LevelEditor.GOAL ||
            t === LevelEditor.TRACK || t === LevelEditor.TRACKWALL ||
            t === LevelEditor.ACTIVATETRACKWALL || t === LevelEditor.ROCKETBOSS;
    }

    static colorByType(t) {
        if (t === LevelEditor.WALL || t === LevelEditor.TRACK ||
            t === LevelEditor.TRACKWALL || t === LevelEditor.ACTIVATETRACKWALL) {
            return 0x0000ff;
        }
        if (t === LevelEditor.DEATHBLOCK || t === LevelEditor.TRACKBLADE ||
            t === LevelEditor.FLOWERBOSS || t === LevelEditor.CLOUDBOSS ||
            t === LevelEditor.ROCKETBOSS || t === LevelEditor.ROCKETLAUNCHER ||
            t === LevelEditor.LASERCCW || t === LevelEditor.LASERCW) {
            return 0xff0000;
        }
        if (t === LevelEditor.BOOST || t === LevelEditor.BOOSTFRUIT) {
            return 0xffff00;
        }
        if (t === LevelEditor.GOAL) {
            return 0x008000;
        }
        return 0xffffff;
    }

    static convertToType(tag) {
        const map = {
            wall: LevelEditor.WALL, boost: LevelEditor.BOOST,
            deathwall: LevelEditor.DEATHBLOCK, goal: LevelEditor.GOAL,
            textfield: LevelEditor.TEXT, boostfruit: LevelEditor.BOOSTFRUIT,
            track: LevelEditor.TRACK, trackwall: LevelEditor.TRACKWALL,
            trackblade: LevelEditor.TRACKBLADE, flowerboss: LevelEditor.FLOWERBOSS,
            cloudboss: LevelEditor.CLOUDBOSS, bossactivate: LevelEditor.ROCKETBOSS,
            activatetrackwall: LevelEditor.ACTIVATETRACKWALL,
            rocketlauncher: LevelEditor.ROCKETLAUNCHER, laserlauncher: LevelEditor.LASERCW,
        };
        return map[tag] !== undefined ? map[tag] : -999;
    }

    // ---- lifecycle -------------------------------------------------------
    clear() {
        // Mirrors LevelEditor.as clear(): clears listeners, popups, modals,
        // SubmitMenu, toolbar, and hides editor display layers.
        this.clearlisteners();
        this.clearButtonMessage();
        this.destroySubmitMenu();
        if (this.textWindow) {
            this.textWindow.destroy();
            this.textWindow = null;
        }
        if (this.confirmWindow) {
            this.confirmWindow.destroy();
            this.confirmWindow = null;
        }
        this.unmakeui();
        for (const o of this.objects) {
            if (o && o !== this.overlayContainer && typeof o.setVisible === 'function') {
                o.setVisible(false);
            }
        }
    }

    _destroyEditorResources() {
        this.clear();
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        for (const b of this.rectList) {
            if (b && typeof b.destroy === 'function') {
                b.destroy();
            }
        }
        this.rectList = [];
        this.xmllist = [];
        this.clearObjects();
        this.overlayContainer = null;
        if (this.main) {
            this.main.stop();
        }
    }

    destroy() {
        // Mirrors LevelEditor.as destroy(): confirm quit, then back to menu.
        // External shutdown (main.showMenu setting suppressMenuRecreate) cleans
        // up immediately without opening a ConfirmationWindow.
        if (this.currentgame && !this.currentgame.cleared) {
            this.currentgame.clear();
        }
        this.currentgame = null;
        this.ingame = false;
        RenderModeManager.applySceneMode('MenuScene');

        if (this.main && this.main.suppressMenuRecreate) {
            this._destroyEditorResources();
            return;
        }

        this.clear();
        if (this.overlayContainer) {
            this.overlayContainer.setVisible(true);
        }
        const win = new ConfirmationWindow(
            this.scene,
            this.overlayContainer,
            'Are you sure you want to quit and erase all your work?',
            this,
            () => {
                win.destroy();
                if (this.confirmWindow === win) {
                    this.confirmWindow = null;
                }
                this._destroyEditorResources();
                this.main.curfunction = null;
                this.main.showMenu();
            },
            () => {
                win.destroy();
                if (this.confirmWindow === win) {
                    this.confirmWindow = null;
                }
                this.remake();
            }
        );
        this.confirmWindow = win;
    }
}

LevelEditor.WALL = 0;
LevelEditor.DEATHBLOCK = 1;
LevelEditor.BOOST = 2;
LevelEditor.GOAL = 3;
LevelEditor.TEXT = 4;
LevelEditor.DELETE = 5;
LevelEditor.MOVE = 6;
LevelEditor.BOOSTFRUIT = 7;
LevelEditor.TRACK = 8;
LevelEditor.TRACKWALL = 9;
LevelEditor.TRACKBLADE = 10;
LevelEditor.FLOWERBOSS = 11;
LevelEditor.CLOUDBOSS = 12;
LevelEditor.ROCKETLAUNCHER = 13;
LevelEditor.LASERCW = 14;
LevelEditor.LASERCCW = 15;
LevelEditor.ACTIVATETRACKWALL = 16;
LevelEditor.ROCKETBOSS = 17;
