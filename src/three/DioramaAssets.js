// DioramaAssets.js — loads Blender Cycles-baked PBR textures, 3-plane shadowbox
// backdrops, and sculpted 3D JSON meshes from assets/diorama/.

export default class DioramaAssets {
    constructor(THREE) {
        this.THREE = THREE;
        this.loader = new THREE.TextureLoader();
        this.textures = {};
        this.models = {};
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
                    }
                    tex.needsUpdate = true;
                    this.textures[key] = tex;
                    resolve(tex);
                },
                undefined,
                () => resolve(null)
            );
        });
        this._promises.push(p);
        return p;
    }

    _loadModel(key, url) {
        const THREE = this.THREE;
        const p = fetch(url)
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (!data || !Array.isArray(data.parts)) return null;
                const built = data.parts.map((part) => {
                    const geom = new THREE.BufferGeometry();
                    geom.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
                    geom.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
                    return { role: part.role, geometry: geom };
                });
                this.models[key] = built;
                return built;
            })
            .catch(() => null);
        this._promises.push(p);
        return p;
    }

    _preloadAll() {
        for (const w of [1, 2, 3]) {
            this._loadTex(`stone_w${w}_albedo`, `assets/diorama/tex/stone_w${w}_albedo.png`, { repeat: true, srgb: true });
            this._loadTex(`stone_w${w}_normal`, `assets/diorama/tex/stone_w${w}_normal.png`, { repeat: true, srgb: false });
            this._loadTex(`bg_w${w}_far`, `assets/diorama/bg/w${w}_far.png`, { repeat: false, srgb: true });
            this._loadTex(`bg_w${w}_mid`, `assets/diorama/bg/w${w}_mid.png`, { repeat: false, srgb: true });
            this._loadTex(`bg_w${w}_near`, `assets/diorama/bg/w${w}_near.png`, { repeat: false, srgb: true });
        }
        this._loadTex('coral_albedo', 'assets/diorama/tex/coral_albedo.png', { repeat: true, srgb: true });
        this._loadTex('coral_normal', 'assets/diorama/tex/coral_normal.png', { repeat: true, srgb: false });
        this._loadTex('grass_w1_strip', 'assets/diorama/tex/grass_w1_strip.png', { repeat: true, repeatY: false, srgb: true });
        this._loadTex('grass_w2_strip', 'assets/diorama/tex/grass_w2_strip.png', { repeat: true, repeatY: false, srgb: true });
        this._loadTex('snow_w3_strip', 'assets/diorama/tex/snow_w3_strip.png', { repeat: true, repeatY: false, srgb: true });

        this._loadModel('flowerboss_head', 'assets/diorama/models/flowerboss_head.json');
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

    getTex(key) {
        return this.textures[key] || null;
    }

    getModel(key) {
        return this.models[key] || null;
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
    }
}
