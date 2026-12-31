// Main.js - Boot, config, and scene management.
// Mirrors the ownership role of JumpDieCreateMain.as.

import BootScene from './scenes/BootScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import { GAME_WIDTH, GAME_HEIGHT } from './Constants.js';
import JumpDieCreateMain from './JumpDieCreateMain.js';
import RenderModeManager from './RenderModeManager.js';
import OnlineBackend from './backend/OnlineBackend.js';
import LocalArchiveBackend from './backend/LocalArchiveBackend.js';

RenderModeManager.install();
window.renderModeManager = RenderModeManager;
OnlineBackend.setImplementation(LocalArchiveBackend);

const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    transparent: true,
    pixelArt: false,
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [
        BootScene,
        MenuScene,
        GameScene,
    ],
};

window.jumpDieCreateMain = new JumpDieCreateMain();
window.jumpGooberJumpGame = new Phaser.Game(config);
