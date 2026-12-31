// GameplayRenderer.js — swappable gameplay-world renderer seam for 2D Classic and 3D Paper Diorama modes.
// Simulation (GameEngine, Guy, blocks/*) runs identically underneath in both modes.

class Gameplay2DModeRenderer {
    constructor(threeSurface) {
        this.threeSurface = threeSurface;
    }

    activate(engine) {
        if (this.threeSurface && typeof this.threeSurface.setVisible === 'function') {
            this.threeSurface.setVisible(false);
        }
        if (engine.background) {
            engine.background.setVisible(true);
        }
        if (engine.worldContainer) {
            engine.worldContainer.setVisible(true);
        }
    }

    deactivate(_engine) {}

    render(_engine, _time, _delta) {}

    shutdown(_engine) {}
}

class Gameplay3DModeRenderer {
    constructor(threeSurface) {
        this.threeSurface = threeSurface;
    }

    activate(engine) {
        const booted = this.threeSurface && this.threeSurface.boot();
        if (!booted) {
            // Graceful fallback to 2D if WebGL / THREE is unavailable.
            if (engine.background) engine.background.setVisible(true);
            if (engine.worldContainer) engine.worldContainer.setVisible(true);
            return;
        }
        if (engine.background) {
            engine.background.setVisible(false);
        }
        if (engine.worldContainer) {
            engine.worldContainer.setVisible(false);
        }
        this.threeSurface.onLevelLoaded(engine);
    }

    deactivate(engine) {
        if (this.threeSurface) {
            this.threeSurface.setVisible(false);
        }
        if (engine.background) {
            engine.background.setVisible(true);
        }
        if (engine.worldContainer) {
            engine.worldContainer.setVisible(true);
        }
    }

    render(engine, time, delta) {
        if (this.threeSurface && this.threeSurface.isBooted) {
            this.threeSurface.syncAndRender(engine, time, delta);
        }
    }

    shutdown(_engine) {
        if (this.threeSurface) {
            this.threeSurface.shutdown();
        }
    }
}

export default class GameplayRenderer {
    constructor(scene, threeSurface) {
        this.scene = scene;
        this.threeSurface = threeSurface;
        this.renderer2d = new Gameplay2DModeRenderer(threeSurface);
        this.renderer3d = new Gameplay3DModeRenderer(threeSurface);
        this.activeMode = null;
        this.activeRenderer = null;
    }

    getMode() {
        return this.activeMode;
    }

    setMode(mode, engine) {
        const nextMode = mode === '3d' ? '3d' : '2d';
        if (this.activeMode === nextMode && this.activeRenderer) {
            return;
        }
        if (this.activeRenderer) {
            this.activeRenderer.deactivate(engine);
        }
        this.activeMode = nextMode;
        this.activeRenderer = nextMode === '3d' ? this.renderer3d : this.renderer2d;
        this.activeRenderer.activate(engine);
    }

    onLevelLoaded(engine) {
        if (this.activeMode === '3d' && this.threeSurface && this.threeSurface.isBooted) {
            this.threeSurface.onLevelLoaded(engine);
        }
    }

    render(engine, time, delta) {
        if (this.activeRenderer) {
            this.activeRenderer.render(engine, time, delta);
        }
    }

    shutdown(engine) {
        if (this.activeRenderer) {
            this.activeRenderer.deactivate(engine);
        }
        if (this.threeSurface) {
            this.threeSurface.shutdown();
        }
        this.activeMode = null;
        this.activeRenderer = null;
    }
}
