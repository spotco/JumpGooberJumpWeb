// DioramaAssets.js — verified manifest loader for Blender Cycles PBR textures,
// multi-plane shadowbox backdrops, and sculpted 3D JSON hero models.

const WORLD1_REQUIRED_TEX = [
    'stone_w1_horiz_albedo', 'stone_w1_horiz_normal',
    'stone_w1_vert_albedo', 'stone_w1_vert_normal',
    'stone_w1_mass_albedo', 'stone_w1_mass_normal',
    'coral_albedo', 'coral_normal',
    'grass_w1_strip',
    'bg_w1_far', 'bg_w1_mid', 'bg_w1_near',
];

const WORLD1_REQUIRED_MODELS = [
    'goober_poses',
    'flowerboss_head',
    'flowerboss_stem',
    'boostfruit',
];

export default class DioramaAssets {
    constructor(THREE) {
        this.THREE = THREE;
        this.loader = new THREE.TextureLoader();
        this.textures = {};
        this.models = {};
        this.rawModels = {};
        this.failedKeys = new Set();
        this._promises = [];
        this.ready = false;

        this._preloadAll();
    }

    _loadTex(key, url, { repeat = true, srgb = true, repeatY = true } = {}) {
        const THREE = this.THREE;
        const p = new Promise((resolve) => {
            this.loader.load(
                url,
                (tex) => {
                    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
                    tex.wrapT = (repeat && repeatY) ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
                    tex.anisotropy = 4;
                    if (srgb && THREE.SRGBColorSpace && 'colorSpace' in tex) {
                        tex.colorSpace = THREE.SRGBColorSpace;
                    } else if (!srgb && THREE.NoColorSpace && 'colorSpace' in tex) {
                        tex.colorSpace = THREE.NoColorSpace;
                    }
                    tex.needsUpdate = true;
                    this.textures[key] = tex;
                    resolve(tex);
                },
                undefined,
                () => {
                    this.failedKeys.add(key);
                    resolve(null);
                }
            );
        });
        this._promises.push(p);
        return p;
    }

    _loadModel(key, url, isRawPoseModel = false) {
        const THREE = this.THREE;
        const p = fetch(url)
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (!data) {
                    this.failedKeys.add(key);
                    return null;
                }
                if (isRawPoseModel) {
                    this.rawModels[key] = data;
                    return data;
                }
                if (!Array.isArray(data.parts)) {
                    this.failedKeys.add(key);
                    return null;
                }
                const built = data.parts.map((part) => {
                    const geom = new THREE.BufferGeometry();
                    geom.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
                    geom.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
                    return { role: part.role, geometry: geom };
                });
                this.models[key] = built;
                return built;
            })
            .catch(() => {
                this.failedKeys.add(key);
                return null;
            });
        this._promises.push(p);
        return p;
    }

    _preloadAll() {
        // World 1 coordinated unlit slate-paper strata variants
        for (const variant of ['horiz', 'vert', 'mass']) {
            this._loadTex(`stone_w1_${variant}_albedo`, `assets/diorama/tex/stone_w1_${variant}_albedo.png`, { repeat: true, srgb: true });
            this._loadTex(`stone_w1_${variant}_normal`, `assets/diorama/tex/stone_w1_${variant}_normal.png`, { repeat: true, srgb: false });
        }
        // Worlds 2 & 3 stone textures (fallback compatibility)
        for (const w of [2, 3]) {
            this._loadTex(`stone_w${w}_albedo`, `assets/diorama/tex/stone_w${w}_albedo.png`, { repeat: true, srgb: true });
            this._loadTex(`stone_w${w}_normal`, `assets/diorama/tex/stone_w${w}_normal.png`, { repeat: true, srgb: false });
        }
        for (const w of [1, 2, 3]) {
            this._loadTex(`bg_w${w}_far`, `assets/diorama/bg/w${w}_far.png`, { repeat: false, srgb: true });
            this._loadTex(`bg_w${w}_mid`, `assets/diorama/bg/w${w}_mid.png`, { repeat: false, srgb: true });
            this._loadTex(`bg_w${w}_near`, `assets/diorama/bg/w${w}_near.png`, { repeat: false, srgb: true });
        }
        this._loadTex('coral_albedo', 'assets/diorama/tex/coral_albedo.png', { repeat: true, srgb: true });
        this._loadTex('coral_normal', 'assets/diorama/tex/coral_normal.png', { repeat: true, srgb: false });
        this._loadTex('grass_w1_strip', 'assets/diorama/tex/grass_w1_strip.png', { repeat: true, repeatY: false, srgb: true });
        this._loadTex('grass_w2_strip', 'assets/diorama/tex/grass_w2_strip.png', { repeat: true, repeatY: false, srgb: true });
        this._loadTex('snow_w3_strip', 'assets/diorama/tex/snow_w3_strip.png', { repeat: true, repeatY: false, srgb: true });

        this._loadModel('goober_poses', 'assets/diorama/models/goober_poses.json', true);
        this._loadModel('flowerboss_head', 'assets/diorama/models/flowerboss_head.json');
        this._loadModel('flowerboss_stem', 'assets/diorama/models/flowerboss_stem.json');
        this._loadModel('boostfruit', 'assets/diorama/models/boostfruit.json');
        this._loadModel('rocketboss_body', 'assets/diorama/models/rocketboss_body.json');
        this._loadModel('rocketboss_prop', 'assets/diorama/models/rocketboss_prop.json');
        this._loadModel('sawblade', 'assets/diorama/models/sawblade.json');

        this._readyPromise = Promise.all(this._promises).then(() => {
            this.ready = true;
            return this;
        });
    }

    whenReady() {
        return this._readyPromise;
    }

    isWorld1Complete() {
        for (const k of WORLD1_REQUIRED_TEX) {
            if (!this.textures[k]) return false;
        }
        for (const k of WORLD1_REQUIRED_MODELS) {
            if (!this.models[k] && !this.rawModels[k]) return false;
        }
        return true;
    }

    getMissingWorld1Keys() {
        const missing = [];
        for (const k of WORLD1_REQUIRED_TEX) {
            if (!this.textures[k]) missing.push(k);
        }
        for (const k of WORLD1_REQUIRED_MODELS) {
            if (!this.models[k] && !this.rawModels[k]) missing.push(k);
        }
        return missing;
    }

    getTex(key) {
        return this.textures[key] || null;
    }

    getModel(key) {
        return this.models[key] || null;
    }

    getRawModel(key) {
        return this.rawModels[key] || null;
    }

    dispose() {
        for (const t of Object.values(this.textures)) {
            if (t && typeof t.dispose === 'function') t.dispose();
        }
        for (const parts of Object.values(this.models)) {
            if (Array.isArray(parts)) {
                for (const p of parts) {
                    if (p.geometry) p.geometry.dispose();
                }
            }
        }
        this.textures = {};
        this.models = {};
        this.rawModels = {};
    }
}
