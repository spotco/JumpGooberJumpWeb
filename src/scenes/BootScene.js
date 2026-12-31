// BootScene.js - Initial asset preload.
// Mirrors the loader role of Preloader.as without Flash ad/SWF shell behavior.

export default class BootScene extends Phaser.Scene {
    constructor() {
        super({ key: 'BootScene' });
    }

    preload() {
        this._createLoadBar();

        this.load.image('menu_bg', 'img/misc/menubg0.png');
        this.load.image('menububble', 'img/misc/menububble.png');
        this.load.image('transparentmenu', 'img/misc/transparentmenu.png');
        this.load.image('title_logo', 'img/misc/titlelogo.png');
        this.load.image('adventure', 'img/misc/adventure.png');
        this.load.image('online_menu_img', 'img/misc/online.png');
        this.load.image('leveleditor', 'img/misc/leveleditor.png');
        this.load.image('world1', 'img/misc/world1.png');
        this.load.image('world2', 'img/misc/world2.png');
        this.load.image('world3', 'img/misc/world3.png');
        this.load.image('special', 'img/misc/special.png');
        this.load.image('challenge', 'img/misc/challenge.png');
        this.load.image('playrandom', 'img/misc/playrandom.png');
        this.load.image('mostplayed', 'img/misc/mostplayed.png');
        this.load.image('newestsubmitted', 'img/misc/newestsubmitted.png');
        this.load.image('entername', 'img/misc/entername.png');
        this.load.image('back_menu', 'img/misc/back.png');
        this.load.image('complete1', 'img/misc/complete1.png');
        this.load.image('complete2', 'img/misc/complete2.png');
        this.load.image('complete3', 'img/misc/complete3.png');
        this.load.image('creditslist', 'img/misc/creditslist.png');
        this.load.image('sitelogo', 'img/sitelogo.png');
        this.load.image('soundon', 'img/soundon.png');
        this.load.image('soundoff', 'img/soundoff.png');
        this.load.image('btn_back', 'img/button/back.png');
        this.load.image('btn_play', 'img/button/play.png');
        this.load.image('btn_undo', 'img/button/undo.png');
        this.load.image('btn_blank', 'img/button/blank.png');
        this.load.image('btn_info', 'img/button/info.png');
        this.load.image('btn_help', 'img/button/help.png');
        this.load.image('btn_bg', 'img/button/bg.png');
        this.load.image('btn_yes', 'img/button/yes.png');
        this.load.image('btn_no', 'img/button/no.png');
        this.load.image('btn_ok', 'img/button/ok.png');
        this.load.image('btn_next', 'img/button/next.png');
        this.load.image('btn_prev', 'img/button/prev.png');
        this.load.image('starfill', 'img/misc/starfill.png');
        this.load.image('starempty', 'img/misc/starempty.png');
        this.load.image('moveplacesign', 'img/misc/moveplacesign.png');
        // Level editor icons (misc/ButtonMessage.as editoricon/*).
        this.load.image('editor_window_l', 'img/editoricon/editorwindowL.png');
        this.load.image('editor_window_m', 'img/editoricon/editorwindowM.png');
        this.load.image('editor_window_r', 'img/editoricon/editorwindowR.png');
        this.load.image('editor_nexthelp', 'img/editoricon/nexthelp.png');
        this.load.image('editor_blue', 'img/editoricon/blue.png');
        this.load.image('editor_red', 'img/editoricon/red.png');
        this.load.image('editor_yellow', 'img/editoricon/yellow.png');
        this.load.image('editor_green', 'img/editoricon/green.png');
        this.load.image('editor_delete', 'img/editoricon/delete.png');
        this.load.image('editor_move', 'img/editoricon/move.png');
        this.load.image('editor_text', 'img/editoricon/text.png');
        this.load.image('editor_boostfruit', 'img/editoricon/boostfruit.png');
        this.load.image('editor_track', 'img/editoricon/track.png');
        this.load.image('editor_trackwall', 'img/editoricon/trackwall.png');
        this.load.image('editor_trackblade', 'img/editoricon/trackblade.png');
        this.load.image('editor_bossplant', 'img/editoricon/bossplant.png');
        this.load.image('editor_bosscloud', 'img/editoricon/bosscloud.png');
        this.load.image('editor_rocketlauncher', 'img/editoricon/rocketlauncher.png');
        this.load.image('editor_lasercw', 'img/editoricon/lasercw.png');
        this.load.image('editor_laserccw', 'img/editoricon/laserccw.png');
        this.load.image('editor_activatetrackwall', 'img/editoricon/activatetrackwall.png');
        this.load.image('editor_rocketboss', 'img/editoricon/rocketboss.png');
        this.load.image('editor_bg1sel', 'img/editoricon/bg1sel.png');
        this.load.image('editor_bg2sel', 'img/editoricon/bg2sel.png');
        this.load.image('editor_bg3sel', 'img/editoricon/bg3sel.png');
        this.load.image('btn_leveldisplay', 'img/button/leveldisplay.png');
        this.load.image('btn_menu', 'img/button/menu.png');
        this.load.image('btn_mute', 'img/button/mute.png');
        this.load.image('btn_pause', 'img/button/pause.png');
        this.load.image('btn_skip', 'img/button/skip.png');
        this.load.image('btn_soundoff', 'img/button/soundoff.png');
        this.load.image('btn_soundon', 'img/button/soundon.png');
        this.load.image('btn_unpause', 'img/button/unpause.png');

        this.load.image('bg1', 'img/block/bg1.png');
        this.load.image('bg2', 'img/block/bg2.png');
        this.load.image('bg3', 'img/block/bg3.png');

        this.load.image('guy_stand', 'img/guystand.png');
        this.load.image('guy_left', 'img/guyleft.png');
        this.load.image('guy_left2', 'img/guyleft2.png');
        this.load.image('guy_right', 'img/guyright.png');
        this.load.image('guy_right2', 'img/guyright2.png');
        this.load.image('guy_slide_left', 'img/guyslideleft.png');
        this.load.image('guy_slide_right', 'img/guyslideright.png');
        this.load.image('guy_up', 'img/guyup.png');
        this.load.image('guy_up_left', 'img/guyupleft.png');
        this.load.image('guy_up_right', 'img/guyupright.png');
        this.load.image('guy_down', 'img/guydown.png');
        this.load.image('guy_down_left', 'img/guydownleft.png');
        this.load.image('guy_down_right', 'img/guydownright.png');
        this.load.image('guy_explode_0', 'img/guyexplode/0.png');
        this.load.image('guy_explode_1', 'img/guyexplode/1.png');
        this.load.image('guy_explode_2', 'img/guyexplode/2.png');
        this.load.image('guy_explode_3', 'img/guyexplode/3.png');

        this.load.image('wall_blue', 'img/block/blueblock.png');
        this.load.image('wall_blue_tall', 'img/block/blueblocktall.png');
        this.load.image('wall_blue_top', 'img/block/blue/top.png');
        this.load.image('mech1_img', 'img/block/blue/mech1.png');
        this.load.image('mech2_img', 'img/block/blue/mech2.png');
        this.load.image('trackbolt_img', 'img/block/blue/trackbolt.png');
        this.load.image('trackball_img', 'img/block/track/trackball.png');
        this.load.image('goal_green_1', 'img/block/greenblock.png');
        this.load.image('goal_green_2', 'img/block/greenblock2.png');
        this.load.image('goal_green_top', 'img/block/green/top.png');
        this.load.image('goal_green_left', 'img/block/green/left.png');
        this.load.image('goal_green_bottom', 'img/block/green/bottom.png');
        this.load.image('goal_green_right', 'img/block/green/right.png');
        this.load.image('text_bug_1', 'img/block/textbug/textbug1.png');
        this.load.image('text_bug_2', 'img/block/textbug/textbug2.png');
        this.load.image('text_speechbubble', 'img/block/textbug/speechbubble.png');
        this.load.image('yellowblock', 'img/block/yellowblock.png');
        for (let i = 0; i <= 4; i += 1) {
            this.load.image('yellowblock' + i, 'img/block/yellowblock' + i + '.png');
        }
        this.load.image('redblock', 'img/block/redblock.png');
        this.load.image('red_top', 'img/block/red/top.png');
        this.load.image('red_left', 'img/block/red/left.png');
        this.load.image('red_bottom', 'img/block/red/bottom.png');
        this.load.image('red_right', 'img/block/red/right.png');
        this.load.image('launcher1_img', 'img/block/red/launcher1.png');
        this.load.image('launcherbase_img', 'img/block/red/launcherbase.png');
        this.load.image('rocket_img', 'img/block/red/rocket.png');
        this.load.image('trackblade_img', 'img/block/red/trackblade.png');
        this.load.image('flowershot_img', 'img/boss/flowershot.png');
        this.load.image('flowerhead', 'img/boss/flowerhead.png');
        this.load.image('flowerhead2', 'img/boss/flowerhead2.png');
        this.load.image('flowerhead3', 'img/boss/flowerhead3.png');
        this.load.image('flowerstem', 'img/boss/flowerstem.png');
        this.load.image('cloud1_img', 'img/boss/cloud1.png');
        this.load.image('cloud2_img', 'img/boss/cloud2.png');
        this.load.image('cloud3_img', 'img/boss/cloud3.png');
        this.load.image('cloudthunder_img', 'img/boss/cloudthunder.png');
        this.load.image('rocketboss_img', 'img/boss/rocketboss.png');
        this.load.image('rocketboss2_img', 'img/boss/rocketboss2.png');
        this.load.image('rocketpropeller1_img', 'img/boss/rocketpropeller1.png');
        this.load.image('rocketpropeller2_img', 'img/boss/rocketpropeller2.png');
        this.load.image('rocketpropeller3_img', 'img/boss/rocketpropeller3.png');
        // WinAnimation frames (misc/WinAnimation.as)
        for (let i = 1; i <= 9; i += 1) {
            this.load.image('guywin_' + i, 'img/guywin/' + i + '.png');
        }
        this.load.image('guywin_blink1', 'img/guywin/blink1.png');
        this.load.image('guywin_blink2', 'img/guywin/blink2.png');
        // BoostFruit.as embeds img/block/fruit/fruit.png (24x28, RGBA).
        // The previous key pointed at the 12x12 opaque editor icon, which
        // lost the fruit's alpha and rendered at the wrong size.
        this.load.image('boostfruit', 'img/block/fruit/fruit.png');

        this.load.image('playbutton_preloader', 'img/playbutton.png');

        this.load.audio('menu_music', 'snd/menu.mp3');
        this.load.audio('song1', 'snd/song1.mp3');
        this.load.audio('song1end', 'snd/song1end.mp3');
        this.load.audio('song2', 'snd/song2.mp3');
        this.load.audio('song2end', 'snd/song2end.mp3');
        this.load.audio('song3', 'snd/song3.mp3');
        this.load.audio('song3end', 'snd/song3end.mp3');
        this.load.audio('boss', 'snd/boss.mp3');
        this.load.audio('bossend', 'snd/bossend.mp3');
        this.load.audio('online', 'snd/online.mp3');
        this.load.audio('onlineend', 'snd/onlineend.mp3');
        this.load.audio('leveleditor_music', 'snd/leveleditor.mp3');
        this.load.audio('explode', 'snd/explode.mp3');
        this.load.audio('cheer', 'snd/cheer.mp3');
        this.load.audio('wow', 'snd/wow.mp3');
        this.load.audio('fruit', 'snd/fruit.mp3');
        this.load.audio('thunder', 'snd/thunder.mp3');
        this.load.audio('jump1', 'snd/jump/jump1.mp3');
        this.load.audio('jump2', 'snd/jump/jump2.mp3');
        this.load.audio('jump3', 'snd/jump/jump3.mp3');
        this.load.audio('jump4', 'snd/jump/jump4.mp3');
        this.load.audio('fall', 'snd/fall.mp3');
        this.load.audio('rocketexplode', 'snd/rocketexplode.mp3');
        this.load.audio('shoot', 'snd/shoot.mp3');
        this.load.audio('boost', 'snd/boost.mp3');
        this.load.audio('rocketboss', 'snd/rocketboss.mp3');
        this.load.audio('rocketbossdie', 'snd/rocketbossdie.mp3');
        this.load.audio('pause', 'snd/pause.mp3');
        this.load.audio('unpause', 'snd/unpause.mp3');
        this.load.audio('beep', 'snd/beep.mp3');

        for (let world = 1; world <= 3; world += 1) {
            for (let level = 1; level <= 11; level += 1) {
                this.load.text(`world${world}_level${level}`, `data/world_${world}/level${level}.xml`);
            }
        }
        this.load.text('challenge_level1', 'data/challenge/Challenge1.xml');
        this.load.text('challenge_level2', 'data/challenge/Challenge2.xml');
        this.load.text('challenge_level3', 'data/challenge/Challenge3.xml');
        this.load.text('blank_level', 'data/blank.xml');
    }

    create() {
        if (window.jumpDieCreateMain) {
            window.jumpDieCreateMain.setScene(this);
        }
        this._menuStarted = false;
        const startMenu = () => {
            if (this._menuStarted) {
                return;
            }
            this._menuStarted = true;
            this.scene.start('MenuScene');
        };
        if (typeof document !== 'undefined' && document.fonts) {
            const loads = [
                document.fonts.load('16px Bienvenu').catch(() => {}),
                document.fonts.load('16px Game').catch(() => {}),
                document.fonts.load('16px Menu').catch(() => {}),
                document.fonts.ready.catch(() => {}),
            ];
            let timerId = null;
            const timeout = new Promise((resolve) => {
                timerId = setTimeout(resolve, 500);
            });
            Promise.race([Promise.all(loads), timeout]).then(() => {
                if (timerId !== null) {
                    clearTimeout(timerId);
                }
                startMenu();
            });
        } else {
            startMenu();
        }
    }

    _createLoadBar() {
        const barWidth = 320;
        const barHeight = 16;
        const x = (this.scale.width - barWidth) / 2;
        const y = this.scale.height - 42;
        const outline = this.add.rectangle(x, y, barWidth, barHeight, 0x111111).setOrigin(0, 0);
        const fill = this.add.rectangle(x + 2, y + 2, 1, barHeight - 4, 0xffdd33).setOrigin(0, 0);

        this.load.on('progress', function(progress) {
            fill.width = Math.max(1, (barWidth - 4) * progress);
        });

        this.load.on('complete', function() {
            outline.destroy();
            fill.destroy();
        });
    }
}
