// RenderModeManager.js — shared 2D/3D render mode preference and scene rules.
// Mirrors the swappable 2D/3D seam from Save-the-Princess-Web.

const LEGACY_LOCAL_STORAGE_KEY = 'jgj-render-mode';
const LOCAL_STORAGE_KEY = 'jgj-render-mode-v2';
const DEFAULT_MODE = '2d';

export default new class RenderModeManager {
    constructor() {
        this.currentMode = DEFAULT_MODE;
        this.activeSceneKey = '';
        this.modeButtons = {};
        this.sceneNoteElement = null;
        this.listeners = [];
        this._installed = false;
    }

    install() {
        if (this._installed) {
            return;
        }
        this._installed = true;
        this.currentMode = this._readInitialMode();
        this._bindDomElements();
        this._bindHotkeys();
        this._updateDomState(this.activeSceneKey);
    }

    getMode() {
        return this.currentMode;
    }

    getGameplayMode() {
        return this.currentMode;
    }

    getSceneMode(sceneKey) {
        if (sceneKey === 'GameScene') {
            return this.getGameplayMode();
        }
        return '2d';
    }

    applySceneMode(sceneKey) {
        this.activeSceneKey = sceneKey || '';
        const sceneMode = this.getSceneMode(this.activeSceneKey);
        this._updateDomState(this.activeSceneKey);
        return sceneMode;
    }

    setMode(mode, { persist = true } = {}) {
        const normalized = this._normalizeMode(mode);
        if (normalized === this.currentMode) {
            this._updateDomState(this.activeSceneKey);
            return this.currentMode;
        }
        this.currentMode = normalized;
        if (persist) {
            try {
                localStorage.setItem(LOCAL_STORAGE_KEY, this.currentMode);
            } catch (e) {
                /* ignore storage errors */
            }
        }
        this._updateDomState(this.activeSceneKey);
        this._emitChange();
        return this.currentMode;
    }

    toggleMode() {
        return this.setMode(this.currentMode === '3d' ? '2d' : '3d');
    }

    subscribe(listener) {
        this.listeners.push(listener);
        return () => {
            const idx = this.listeners.indexOf(listener);
            if (idx >= 0) {
                this.listeners.splice(idx, 1);
            }
        };
    }

    _readInitialMode() {
        try {
            const params = new URLSearchParams(window.location.search);
            const urlMode = params.get('render');
            if (urlMode === '2d' || urlMode === '3d') {
                return urlMode;
            }
        } catch (e) {
            /* ignore URL parsing errors */
        }
        // Keep headless e2e harness defaulting cleanly unless ?render=3d is passed,
        // and default normal play to 2D Classic (respecting ?render=3d and saved choice).
        if (document.getElementById('e2e-results')) {
            return '2d';
        }
        try {
            // Clear stale pre-2D-default preference so returning players default to 2D Classic.
            localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
            const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
            return this._normalizeMode(stored, DEFAULT_MODE);
        } catch (e) {
            return DEFAULT_MODE;
        }
    }

    _normalizeMode(mode, fallback = this.currentMode || DEFAULT_MODE) {
        if (mode === '2d' || mode === '3d') {
            return mode;
        }
        return fallback;
    }

    _bindDomElements() {
        const button2d = document.getElementById('render-mode-2d');
        const button3d = document.getElementById('render-mode-3d');
        this.modeButtons = { '2d': button2d, '3d': button3d };
        this.sceneNoteElement = document.getElementById('render-mode-scene-note');

        for (const mode of Object.keys(this.modeButtons)) {
            const btn = this.modeButtons[mode];
            if (!btn || btn.dataset.renderModeBound === 'true') {
                continue;
            }
            btn.dataset.renderModeBound = 'true';
            btn.addEventListener('click', () => {
                this.setMode(mode);
                btn.blur();
                const canvas = document.querySelector('#game-container canvas');
                if (canvas) {
                    canvas.focus();
                }
            });
            btn.addEventListener('keydown', (e) => {
                if (e.code === 'Space' || e.code === 'Enter') {
                    e.preventDefault();
                }
            });
        }
    }

    _bindHotkeys() {
        window.addEventListener('keydown', (e) => {
            if (e.code === 'F7' && !e.repeat) {
                e.preventDefault();
                this.toggleMode();
            }
        });
    }

    _updateDomState(activeSceneKey) {
        const sceneMode = this.getSceneMode(activeSceneKey);
        const gameContainer = document.getElementById('game-container');

        if (document.body) {
            document.body.dataset.jgjRenderPreference = this.currentMode;
            document.body.dataset.jgjRenderSceneMode = sceneMode;
            document.body.dataset.jgjActiveScene = activeSceneKey;
        }
        if (gameContainer) {
            gameContainer.dataset.jgjRenderPreference = this.currentMode;
            gameContainer.dataset.jgjRenderSceneMode = sceneMode;
        }

        for (const mode of Object.keys(this.modeButtons)) {
            const btn = this.modeButtons[mode];
            if (!btn) continue;
            const active = mode === this.currentMode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }

        if (this.sceneNoteElement) {
            if (activeSceneKey === 'GameScene') {
                this.sceneNoteElement.textContent = sceneMode === '3d'
                    ? 'scene: 3d diorama (F7)'
                    : 'scene: 2d classic (F7)';
            } else {
                this.sceneNoteElement.textContent = 'scene: 2d menu (F7)';
            }
        }
    }

    _emitChange() {
        for (const listener of [...this.listeners]) {
            try {
                listener(this.currentMode);
            } catch (e) {
                console.error('RenderModeManager listener error:', e);
            }
        }
    }
}();
