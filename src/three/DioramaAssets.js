// DioramaAssets.js — verified manifest loader for Lanternroot Cathedral x Moonpetal
// Hybrid B craft textures & cut-paper 3D kits, Worlds 2/3 backdrops, and sculpted 3D JSON hero models.

const WORLD1_REQUIRED_TEX = [
    'lr_slate_albedo', 'lr_slate_normal',
    'lr_moss_albedo', 'lr_moss_normal',
    'lr_bark_albedo', 'lr_bark_normal',
    'lr_gills_albedo', 'lr_gills_normal',
    'lr_moss_cap_strip',
    'lr_sky_ascent',
    'lr_arch_left', 'lr_arch_right', 'lr_tree_mid_teal', 'lr_branch_arch',
    'lr_fern_single', 'lr_fern_cluster', 'lr_canopy_a', 'lr_canopy_b',
    'lr_root_a', 'lr_root_b',
    'lr_prop_bell_lantern', 'lr_prop_sap_drop', 'lr_prop_post_lantern',
    'lr_prop_toadstools', 'lr_prop_shelf_fungi', 'lr_prop_lotus_bud',
    'lr_goal_back', 'lr_goal_front',
    'lr_floor_hollow_bed', 'lr_fungus_platform_body',
    'coral_albedo', 'coral_normal',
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

    _loadTex(key, url, { repeat = true, srgb = true, repeatY = true, mirror = false } = {}) {
        const THREE = this.THREE;
        const p = new Promise((resolve) => {
            this.loader.load(
                url,
                (tex) => {
                    const wrapMode = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
                    tex.wrapS = repeat ? wrapMode : THREE.ClampToEdgeWrapping;
                    tex.wrapT = (repeat && repeatY) ? wrapMode : THREE.ClampToEdgeWrapping;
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
        // ---- World 1: Lanternroot Cathedral x Moonpetal Hybrid B Craft Kit ----
        const lr = 'assets/diorama/lanternroot';
        this._loadTex('lr_slate_albedo', `${lr}/origami_slate_albedo.png`, { repeat: true, mirror: true, srgb: true });
        this._loadTex('lr_slate_normal', `${lr}/origami_slate_normal.png`, { repeat: true, mirror: true, srgb: false });
        this._loadTex('lr_moss_albedo', `${lr}/velvet_moss_albedo.png`, { repeat: true, srgb: true });
        this._loadTex('lr_moss_normal', `${lr}/velvet_moss_normal.png`, { repeat: true, srgb: false });
        this._loadTex('lr_bark_albedo', `${lr}/walnut_bark_albedo.png`, { repeat: true, srgb: true });
        this._loadTex('lr_bark_normal', `${lr}/walnut_bark_normal.png`, { repeat: true, srgb: false });
        this._loadTex('lr_gills_albedo', `${lr}/fungus_gills_albedo.png`, { repeat: true, repeatY: false, srgb: true });
        this._loadTex('lr_gills_normal', `${lr}/fungus_gills_normal.png`, { repeat: true, repeatY: false, srgb: false });
        this._loadTex('lr_moss_cap_strip', `${lr}/moss_cap_strip.png`, { repeat: true, mirror: true, repeatY: false, srgb: true });

        this._loadTex('lr_sky_ascent', `${lr}/sky_ascent_backdrop.png`, { repeat: false, srgb: true });

        this._loadTex('lr_arch_left', `${lr}/arch_left.png`, { repeat: false, srgb: true });
        this._loadTex('lr_arch_right', `${lr}/arch_right.png`, { repeat: false, srgb: true });
        this._loadTex('lr_tree_mid_teal', `${lr}/tree_mid_teal.png`, { repeat: false, srgb: true });
        this._loadTex('lr_branch_arch', `${lr}/branch_arch.png`, { repeat: false, srgb: true });

        this._loadTex('lr_fern_single', `${lr}/fern_single.png`, { repeat: false, srgb: true });
        this._loadTex('lr_fern_cluster', `${lr}/fern_cluster.png`, { repeat: false, srgb: true });
        this._loadTex('lr_canopy_a', `${lr}/canopy_cluster_a.png`, { repeat: false, srgb: true });
        this._loadTex('lr_canopy_b', `${lr}/canopy_cluster_b.png`, { repeat: false, srgb: true });
        this._loadTex('lr_root_a', `${lr}/root_cluster_a.png`, { repeat: false, srgb: true });
        this._loadTex('lr_root_b', `${lr}/root_cluster_b.png`, { repeat: false, srgb: true });

        this._loadTex('lr_prop_bell_lantern', `${lr}/prop_bell_lantern.png`, { repeat: false, srgb: true });
        this._loadTex('lr_prop_sap_drop', `${lr}/prop_sap_drop.png`, { repeat: false, srgb: true });
        this._loadTex('lr_prop_post_lantern', `${lr}/prop_post_lantern.png`, { repeat: false, srgb: true });
        this._loadTex('lr_prop_toadstools', `${lr}/prop_toadstools.png`, { repeat: false, srgb: true });
        this._loadTex('lr_prop_shelf_fungi', `${lr}/prop_shelf_fungi.png`, { repeat: false, srgb: true });
        this._loadTex('lr_prop_lotus_bud', `${lr}/prop_lotus_bud.png`, { repeat: false, srgb: true });

        this._loadTex('lr_goal_back', `${lr}/goal_blossom_back.png`, { repeat: false, srgb: true });
        this._loadTex('lr_goal_front', `${lr}/goal_blossom_front.png`, { repeat: false, srgb: true });
        this._loadTex('lr_floor_hollow_bed', `${lr}/floor_hollow_bed.png`, { repeat: false, srgb: true });
        this._loadTex('lr_fungus_platform_body', `${lr}/fungus_platform_body.png`, { repeat: false, srgb: true });

        // ---- Worlds 2 & 3 stone/backdrop compatibility ----
        for (const w of [2, 3]) {
            this._loadTex(`stone_w${w}_albedo`, `assets/diorama/tex/stone_w${w}_albedo.png`, { repeat: true, srgb: true });
            this._loadTex(`stone_w${w}_normal`, `assets/diorama/tex/stone_w${w}_normal.png`, { repeat: true, srgb: false });
            this._loadTex(`bg_w${w}_far`, `assets/diorama/bg/w${w}_far.png`, { repeat: false, srgb: true });
            this._loadTex(`bg_w${w}_mid`, `assets/diorama/bg/w${w}_mid.png`, { repeat: false, srgb: true });
            this._loadTex(`bg_w${w}_near`, `assets/diorama/bg/w${w}_near.png`, { repeat: false, srgb: true });
        }
        this._loadTex('coral_albedo', 'assets/diorama/tex/coral_albedo.png', { repeat: true, srgb: true });
        this._loadTex('coral_normal', 'assets/diorama/tex/coral_normal.png', { repeat: true, srgb: false });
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
