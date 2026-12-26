// GameplayThreeSurface.js — Three.js 3D Paper Pop-Up Book Diorama surface.
// Implements Codex 6.3 Astra World 1 Visual Parity Spec:
// - Dedicated World 1 miniature studio lighting (key 2.20, hemi 1.10, fill 0.65, rim 0.40, exposure 1.05)
// - 3-band logical-pixel Depth-of-Field blur + foreground platform cast-shadow silhouette pass (#392740)
// - 3 coordinated unlit World 1 stone-paper strata variants (horiz, vert, mass) + fixed UV origins
// - Rendering-only static-wall exposed-edge solver (zero grass inside walls, zero W1-10 z-fighting!)
// - Candidate 1 Matte Polymer Clay 6-pose morph Goober + 5-beat Wall-Slide Super-Jump choreography
// - Handcrafted Goal reunion box, hollow golden Boost chevron column, sculpted amber BoostFruit,
//   thorny ruby coral hazards, animated jaw+teeth FlowerBoss, and handcrafted wire-and-glass Flower Fairy!

import { GAME_WIDTH, GAME_HEIGHT } from '../Constants.js';
import DioramaTextures, { createPaperSpeechTexture } from './DioramaTextures.js';
import DioramaAssets from './DioramaAssets.js';
import DepthBlurPipeline from './DepthBlurPipeline.js';
import DioramaEnvironments from './DioramaEnvironments.js';
import DioramaGoober from './DioramaGoober.js';

const SURFACE_ELEMENT_ID = 'gameplay-three-canvas';
const CAMERA_FOV = 16;

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Codex Spec 3.4: Exact world-space UVs derived from block origin (worldX, worldY) so
// stone-paper strata stay scale-invariant and continuous across arbitrary XML rectangles!
function applyWorldSpaceBoxUVs(geom, w, h, d, worldX, worldY, tileW = 110, tileH = 110) {
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    const uv = geom.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        const worldPX = worldX + w * 0.5 + px;
        const worldPY = worldY + h * 0.5 - py;
        if (nx > 0.5) {
            uv.setXY(i, (pz + d * 0.5) / tileW, -worldPY / tileH);
        } else if (ny > 0.5) {
            uv.setXY(i, worldPX / tileW, (pz + d * 0.5) / tileH);
        } else {
            uv.setXY(i, worldPX / tileW, -worldPY / tileH);
        }
    }
    uv.needsUpdate = true;
}

function makeSawbladeShape(THREE, rOuter = 23, rInner = 16.5, teeth = 12) {
    const shape = new THREE.Shape();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const aTip = a0 + step * 0.25;
        const aBack = a0 + step * 0.72;
        const x0 = Math.cos(a0) * rInner;
        const y0 = Math.sin(a0) * rInner;
        if (i === 0) shape.moveTo(x0, y0);
        else shape.lineTo(x0, y0);
        shape.lineTo(Math.cos(aTip) * rOuter, Math.sin(aTip) * rOuter);
        shape.lineTo(Math.cos(aBack) * rInner, Math.sin(aBack) * rInner);
    }
    shape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, 5.5, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    return shape;
}

// Subtract blocking [a, b] intervals from [start, end] to compute exposed top spans
function subtractIntervals(start, end, blockers) {
    let segs = [[start, end]];
    for (const [b0, b1] of blockers) {
        const next = [];
        for (const [s0, s1] of segs) {
            if (b1 <= s0 || b0 >= s1) {
                next.push([s0, s1]);
            } else {
                if (b0 > s0) next.push([s0, b0]);
                if (b1 < s1) next.push([b1, s1]);
            }
        }
        segs = next;
        if (segs.length === 0) break;
    }
    return segs.filter(([a, b]) => b - a >= 6);
}

let sharedSurfaceInstance = null;

export default class GameplayThreeSurface {
    static getShared(scene) {
        if (!sharedSurfaceInstance) {
            sharedSurfaceInstance = new GameplayThreeSurface(scene);
        } else {
            sharedSurfaceInstance.scene = scene;
        }
        return sharedSurfaceInstance;
    }

    constructor(scene) {
        this.scene = scene;
        this.THREE = null;
        this.renderer = null;
        this.camera = null;
        this.domElement = null;
        this.isBooted = false;

        this.farScene = null;
        this.midScene = null;
        this.nearScene = null;
        this.shadowMaskScene = null;
        this.shadowMaskGroup = null;
        this.fgScene = null;
        this.worldGroup = null;

        this.textures = null;
        this.assets = null;
        this.blurPipeline = null;
        this.environments = null;
        this.goober = null;

        this.activeWorld = 1;
        this.entityMeshes = new Map();
        this.wallLayoutMap = new WeakMap();
        this._wallLayoutBuiltFor = null;
        this.lastCurrentY = 0;
        this.elapsedSec = 0;
        this.freezeCosmeticTime = false;
        this.cloudOverlayMat = null;
        this.cloudOverlayMesh = null;

        this._sharedGeoms = {};
        this._handleResize = this.resize.bind(this);
    }

    boot() {
        if (this.isBooted) {
            this.setVisible(true);
            this.resize();
            return true;
        }

        const THREE = window.THREE;
        if (!THREE) {
            console.warn('GameplayThreeSurface: window.THREE is unavailable; falling back to 2D.');
            return false;
        }
        this.THREE = THREE;

        const gameContainer = document.getElementById('game-container');
        if (!gameContainer) {
            return false;
        }

        const stale = document.getElementById(SURFACE_ELEMENT_ID);
        if (stale && stale.parentNode) {
            stale.parentNode.removeChild(stale);
        }

        this.renderer = new THREE.WebGLRenderer({
            alpha: false,
            antialias: true,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: true,
        });
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        }
        if (THREE.ACESFilmicToneMapping !== undefined) {
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            this.renderer.toneMappingExposure = 1.05;
        }

        this.domElement = this.renderer.domElement;
        this.domElement.id = SURFACE_ELEMENT_ID;
        this.domElement.dataset.renderSurface = 'three';
        this.domElement.style.position = 'absolute';
        this.domElement.style.zIndex = '55';
        this.domElement.style.pointerEvents = 'none';
        gameContainer.appendChild(this.domElement);

        // Telephoto PerspectiveCamera locked 1:1 to Phaser logical coordinates at z = 0!
        const aspect = GAME_WIDTH / GAME_HEIGHT;
        const camZ = (GAME_HEIGHT / 2) / Math.tan((CAMERA_FOV * Math.PI) / 360);
        this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 100, 4000);
        this.camera.position.set(GAME_WIDTH / 2, -GAME_HEIGHT / 2, camZ);
        this.camera.lookAt(GAME_WIDTH / 2, -GAME_HEIGHT / 2, 0);

        this.farScene = new THREE.Scene();
        this.midScene = new THREE.Scene();
        this.nearScene = new THREE.Scene();
        this.shadowMaskScene = new THREE.Scene();
        this.shadowMaskGroup = new THREE.Group();
        this.shadowMaskScene.add(this.shadowMaskGroup);

        this.fgScene = new THREE.Scene();
        this.worldGroup = new THREE.Group();
        this.fgScene.add(this.worldGroup);

        this._addLighting(this.fgScene, true);

        this.textures = new DioramaTextures(THREE);
        this.assets = new DioramaAssets(THREE);
        this.blurPipeline = new DepthBlurPipeline(THREE, this.renderer);
        this.environments = new DioramaEnvironments(THREE, this.textures, this.assets);
        this.goober = new DioramaGoober(THREE, this.textures, this.assets, this.worldGroup);

        this._buildSharedGeometryAndMaterials();
        this.assets.whenReady().then(() => {
            this._upgradeMaterialsWithBlenderBakes();
        });

        this.cloudOverlayMat = new THREE.MeshBasicMaterial({
            color: 0x120d1f,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        this.cloudOverlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(560, 580), this.cloudOverlayMat);
        this.cloudOverlayMesh.position.set(250, -260, -24);
        this.cloudOverlayMesh.visible = false;
        this.fgScene.add(this.cloudOverlayMesh);

        window.addEventListener('resize', this._handleResize);
        this.isBooted = true;
        this.resize();
        return true;
    }

    // Codex Section 3.1 Dedicated World 1 Studio Lighting Rig (~3.4:1 key-to-fill!)
    _addLighting(targetScene, castShadows) {
        const THREE = this.THREE;
        const isHarness = Boolean(document.getElementById('e2e-results'));

        const hemi = new THREE.HemisphereLight(0xfff7fa, 0xc7abc8, 1.10);
        targetScene.add(hemi);

        const key = new THREE.DirectionalLight(0xfff1e0, 2.20);
        key.position.set(20, 85, 420);
        key.target.position.set(250, -260, 0);
        if (castShadows) {
            key.castShadow = true;
            const smSize = isHarness ? 1024 : 2048;
            key.shadow.mapSize.width = smSize;
            key.shadow.mapSize.height = smSize;
            key.shadow.camera.left = -360;
            key.shadow.camera.right = 360;
            key.shadow.camera.top = 380;
            key.shadow.camera.bottom = -380;
            key.shadow.camera.near = 100;
            key.shadow.camera.far = 900;
            key.shadow.bias = -0.00025;
            key.shadow.normalBias = 0.18;
            key.shadow.radius = 2.4;
        }
        targetScene.add(key);
        targetScene.add(key.target);

        const fill = new THREE.DirectionalLight(0xdce9ff, 0.65);
        fill.position.set(510, -180, 340);
        targetScene.add(fill);

        const rim = new THREE.DirectionalLight(0xe0d8ff, 0.40);
        rim.position.set(430, -40, -160);
        targetScene.add(rim);
    }

    _buildSharedGeometryAndMaterials() {
        const THREE = this.THREE;

        // Shared reusable unit geometries (prevents draw-call & GPU memory leaks!)
        this._sharedGeoms = {
            unitPlane: new THREE.PlaneGeometry(1, 1),
            buddyBody: new THREE.SphereGeometry(1, 14, 10),
            buddyEye: new THREE.CircleGeometry(1, 12),
            bulletSphere: new THREE.SphereGeometry(6.0, 14, 10),
            bulletSpec: new THREE.CircleGeometry(1.6, 8),
            pollenDot: new THREE.CircleGeometry(2.1, 8),
            thornCone: new THREE.ConeGeometry(3.2, 6.2, 5),
            orbSphere: new THREE.SphereGeometry(1, 10, 8),
            confettiDiamond: new THREE.PlaneGeometry(4.2, 4.2),
        };

        this.shadowMaskMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            toneMapped: false,
        });

        // Photographic macro-lit layered slate-blue cardstock platform materials
        const makeStoneMat = (fallbackHex) => new THREE.MeshStandardMaterial({
            color: fallbackHex,
            roughness: 0.90,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.32, 0.32),
            emissive: 0x000000,
        });
        this.stoneW1Mats = {
            horiz: makeStoneMat(0x647d96),
            vert: makeStoneMat(0x5a728c),
            mass: makeStoneMat(0x607891),
        };
        // Tactile slate-blue outer cardstock framing border + subtle tile join shadow groove
        this.wallFrameMat = new THREE.MeshStandardMaterial({
            color: 0x6f87a0,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.18,
            roughness: 0.88,
            metalness: 0.0,
        });
        this.wallSeamMat = new THREE.MeshStandardMaterial({
            color: 0x2b3c50,
            roughness: 0.95,
            metalness: 0.0,
        });
        this.stoneOtherMats = {
            2: makeStoneMat(0x6a7896),
            3: makeStoneMat(0x555d73),
        };

        // Dark recessed backing sheet behind each stone block (soft laminated paper depth)
        this.wallBackingMat = new THREE.MeshStandardMaterial({
            color: 0x3b5068,
            roughness: 0.90,
            metalness: 0.0,
        });
        // Exposed pale cut-paper top rim ridge (#91A8BB)
        this.wallTopRimMats = {
            1: new THREE.MeshStandardMaterial({ color: 0x99b3c7, roughness: 0.85, metalness: 0.0 }),
            2: new THREE.MeshStandardMaterial({ color: 0xcfe2f5, roughness: 0.85, metalness: 0.0 }),
            3: new THREE.MeshStandardMaterial({ color: 0xf4f6fb, roughness: 0.92, metalness: 0.0 }),
        };

        // Codex Spec 3.9: Thorny glossy ruby-red coral resin (unlit base color + normal map!)
        this.coralResinMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.25,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.85, 0.85),
            emissive: 0x26070a,
            emissiveIntensity: 0.16,
        });
        this.coralThornMat = new THREE.MeshStandardMaterial({
            color: 0xd94245,
            roughness: 0.24,
            metalness: 0.0,
            emissive: 0x29070a,
            emissiveIntensity: 0.14,
        });

        this.paintedTinMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: this.textures.paintedTin,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.65,
            roughness: 0.48,
            metalness: 0.38,
        });
        this.brassMat = new THREE.MeshStandardMaterial({
            color: 0xd9aa4c,
            roughness: 0.30,
            metalness: 0.72,
        });
        this.crimsonTinMat = new THREE.MeshStandardMaterial({
            color: 0xc92f26,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.55,
            roughness: 0.36,
            metalness: 0.26,
        });
        this.crimsonFlashMat = new THREE.MeshStandardMaterial({
            color: 0xffd2c4,
            emissive: 0xff6e4a,
            emissiveIntensity: 0.85,
            roughness: 0.28,
        });

        // Shared Goal reunion materials
        this.goalFrameMat = new THREE.MeshStandardMaterial({
            color: 0x76cd4a,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.4,
            roughness: 0.74,
            metalness: 0.0,
            emissive: 0x183c0c,
            emissiveIntensity: 0.16,
        });
        this.goalLiningMat = new THREE.MeshStandardMaterial({
            color: 0x2e5824,
            roughness: 0.90,
            metalness: 0.0,
        });
        this.goalBuddyMats = [
            new THREE.MeshStandardMaterial({ color: 0x87d14d, roughness: 0.66, metalness: 0.0, bumpMap: this.textures.clayBump, bumpScale: 0.06 }),
            new THREE.MeshStandardMaterial({ color: 0x7ac744, roughness: 0.68, metalness: 0.0, bumpMap: this.textures.clayBump, bumpScale: 0.06 }),
            new THREE.MeshStandardMaterial({ color: 0x94db59, roughness: 0.64, metalness: 0.0, bumpMap: this.textures.clayBump, bumpScale: 0.06 }),
        ];
        this.goalScleraMat = new THREE.MeshBasicMaterial({ color: 0xf6f3dc, toneMapped: false });
        this.goalIrisMat = new THREE.MeshBasicMaterial({ color: 0x349fd1, toneMapped: false });
        this.goalMouthMat = new THREE.MeshBasicMaterial({ color: 0x24441b, toneMapped: false });

        // Shared Bullet & FlowerBoss materials (Codex Spec 3.10 exact hexes!)
        this.bulletCoreMat = new THREE.MeshStandardMaterial({
            color: 0xe6353a,
            roughness: 0.16,
            metalness: 0.0,
            emissive: 0x5c0c12,
            emissiveIntensity: 0.42,
        });
        this.bulletSpecMat = new THREE.MeshBasicMaterial({ color: 0xfff5f4, toneMapped: false });
        this.bulletTailMat = new THREE.MeshBasicMaterial({ color: 0xc92c34, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
        this.pollenMat = new THREE.MeshBasicMaterial({ color: 0xbb3d47, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });

        this.bossPetalMat = new THREE.MeshStandardMaterial({ color: 0xd94446, roughness: 0.40, metalness: 0.0, bumpMap: this.textures.paperBump, bumpScale: 0.12 });
        this.bossCalyxMat = new THREE.MeshStandardMaterial({ color: 0xa32733, roughness: 0.46, metalness: 0.0, bumpMap: this.textures.paperBump, bumpScale: 0.14 });
        this.bossMawMat = new THREE.MeshStandardMaterial({ color: 0x651c29, roughness: 0.65, metalness: 0.0 });
        this.bossToothMat = new THREE.MeshStandardMaterial({ color: 0xf0a19a, roughness: 0.40, metalness: 0.0 });
        this.bossStemMat = new THREE.MeshStandardMaterial({ color: 0xb82e35, roughness: 0.36, metalness: 0.0, bumpMap: this.textures.paperBump, bumpScale: 0.16 });

        // Shared BoostFruit & Wire Fairy materials
        this.fruitBerryMat = new THREE.MeshStandardMaterial({
            color: 0xf8bd32,
            roughness: 0.24,
            metalness: 0.0,
            emissive: 0x663604,
            emissiveIntensity: 0.24,
        });
        this.fruitLeafMat = new THREE.MeshStandardMaterial({
            color: 0x66b83e,
            roughness: 0.70,
            metalness: 0.0,
            side: THREE.DoubleSide,
        });
        this.wireMat = new THREE.MeshStandardMaterial({
            color: 0x6b9496,
            roughness: 0.40,
            metalness: 0.38,
        });
        this.fairyBeadMat = new THREE.MeshStandardMaterial({
            color: 0xccf8ff,
            emissive: 0x72ebff,
            emissiveIntensity: 0.95,
            roughness: 0.14,
            metalness: 0.0,
        });
    }

    _upgradeMaterialsWithBlenderBakes() {
        if (!this.assets || !this.stoneW1Mats) return;
        const THREE = this.THREE;

        for (const variant of ['horiz', 'vert', 'mass']) {
            const alb = this.assets.getTex(`stone_w1_${variant}_albedo`);
            const nrm = this.assets.getTex(`stone_w1_${variant}_normal`);
            if (alb) {
                const m = this.stoneW1Mats[variant];
                // Preserve photographic layered cardstock micro-relief without crushing dark crevices!
                m.color.setHex(0xb8c0cc);
                m.map = alb;
                m.emissive.setHex(0xffffff);
                m.emissiveMap = alb;
                m.emissiveIntensity = 0.26;
                if (nrm) {
                    m.normalMap = nrm;
                    m.normalScale = new THREE.Vector2(0.32, 0.32);
                }
                m.needsUpdate = true;
            }
        }
        for (const w of [2, 3]) {
            const alb = this.assets.getTex(`stone_w${w}_albedo`);
            const nrm = this.assets.getTex(`stone_w${w}_normal`);
            if (alb) {
                const m = this.stoneOtherMats[w];
                m.color.setHex(0xffffff);
                m.map = alb;
                if (nrm) {
                    m.normalMap = nrm;
                    m.normalScale = new THREE.Vector2(0.85, 0.85);
                }
                m.needsUpdate = true;
            }
        }
        const coralAlb = this.assets.getTex('coral_albedo');
        const coralNrm = this.assets.getTex('coral_normal');
        if (coralAlb) {
            this.coralResinMat.map = coralAlb;
            if (coralNrm) {
                this.coralResinMat.normalMap = coralNrm;
                this.coralResinMat.normalScale = new THREE.Vector2(0.85, 0.85);
            }
            this.coralResinMat.needsUpdate = true;
        }
        // Upgrade any already-created FlowerBoss or BoostFruit fallback meshes once models arrive!
        for (const entry of this.entityMeshes.values()) {
            if (typeof entry.onAssetsReady === 'function') {
                entry.onAssetsReady();
            }
        }
    }

    setVisible(visible) {
        if (this.domElement) {
            this.domElement.style.display = visible ? 'block' : 'none';
        }
    }

    resize() {
        if (!this.renderer || !this.domElement) {
            return;
        }
        const phaserCanvas = this.scene && this.scene.game ? this.scene.game.canvas : null;
        let left = 0, top = 0, cssW = GAME_WIDTH, cssH = GAME_HEIGHT;
        if (phaserCanvas) {
            const rect = phaserCanvas.getBoundingClientRect();
            const parentRect = this.domElement.parentNode.getBoundingClientRect();
            if (rect.width > 10 && rect.height > 10) {
                left = rect.left - parentRect.left;
                top = rect.top - parentRect.top;
                cssW = rect.width;
                cssH = rect.height;
            }
        }
        this.domElement.style.left = `${left}px`;
        this.domElement.style.top = `${top}px`;
        this.domElement.style.width = `${cssW}px`;
        this.domElement.style.height = `${cssH}px`;

        const isHarness = Boolean(document.getElementById('e2e-results'));
        const dpr = isHarness
            ? 1
            : Math.min(2, Math.max(window.devicePixelRatio || 1, 1000 / Math.max(1, cssW)));
        this.renderer.setPixelRatio(dpr);
        this.renderer.setSize(cssW, cssH, false);

        const pxW = Math.round(cssW * dpr);
        const pxH = Math.round(cssH * dpr);
        if (this.blurPipeline) {
            this.blurPipeline.resize(pxW, pxH);
        }
    }

    onLevelLoaded(engine) {
        if (!this.isBooted || !engine) {
            return;
        }
        this._clearEntities();
        this._wallLayoutBuiltFor = null;
        this._computeStaticWallLayout(engine);

        const worldIdx = this._resolveWorld(engine);
        if (this.activeWorld !== worldIdx || !this.environments.worldIndex) {
            this.activeWorld = worldIdx;
            this.environments.build(worldIdx, this.farScene, this.midScene, this.nearScene);
        }
        if (this.goober) {
            this.goober.resetForLevel();
        }
        this.lastCurrentY = engine.currenty || 0;
        this.resize();
    }

    _resolveWorld(engine) {
        if (engine.useBg === 2 || engine.levelData?.bg === 2) return 2;
        if (engine.useBg === 3 || engine.levelData?.bg === 3) return 3;
        return 1;
    }

    // Codex Spec 3.4: Rendering-only exposed-edge & overlap Z-ordering solver for static XML walls.
    // Eliminates grass protruding through vertical walls and coplanar W1-10 z-fighting without touching physics!
    _computeStaticWallLayout(engine) {
        if (!engine || !Array.isArray(engine.walls)) return;
        this._wallLayoutBuiltFor = engine;
        const staticWalls = [];
        for (const w of engine.walls) {
            if (!w) continue;
            const t = typeof w.type === 'function' ? w.type() : 'wall';
            if (t === 'wall') {
                staticWalls.push(w);
            }
        }
        const curY = engine.currenty || 0;
        const rects = staticWalls.map((w, idx) => ({
            block: w,
            idx,
            x0: w.x,
            x1: w.x + Math.max(2, w.w),
            y0: w.y - curY,
            y1: w.y - curY + Math.max(2, w.h),
        }));

        for (let i = 0; i < rects.length; i++) {
            const a = rects[i];
            const topBlockers = [];
            let overlapRank = 0;
            for (let j = 0; j < rects.length; j++) {
                if (i === j) continue;
                const b = rects[j];
                // Another wall covers part of A's top edge if it extends above A.y0 and down to/below A.y0
                if (b.y0 < a.y0 - 0.5 && b.y1 >= a.y0 - 1.5 && b.x1 > a.x0 + 0.5 && b.x0 < a.x1 - 0.5) {
                    topBlockers.push([Math.max(a.x0, b.x0) - a.x0, Math.min(a.x1, b.x1) - a.x0]);
                }
                // Coplanar overlap detection for deterministic micro-Z offset (fixes W1-10 z-fighting
                // and lets taller rising cliff columns stand cleanly in front of lower overlapping floor slabs!)
                if (b.x1 > a.x0 + 0.5 && b.x0 < a.x1 - 0.5 && b.y1 > a.y0 + 0.5 && b.y0 < a.y1 - 0.5) {
                    const bInFront = (b.y0 < a.y0 - 0.5) || (Math.abs(b.y0 - a.y0) <= 0.5 && j < i);
                    if (bInFront) {
                        overlapRank++;
                    }
                }
            }
            const exposedTopSpans = subtractIntervals(0, a.x1 - a.x0, topBlockers);
            const microZ = -overlapRank * 0.08;
            this.wallLayoutMap.set(a.block, { exposedTopSpans, microZ });
        }
    }

    _clearEntities() {
        for (const entry of this.entityMeshes.values()) {
            if (entry.mesh && entry.mesh.parent) {
                entry.mesh.parent.remove(entry.mesh);
            }
            if (entry.shadowMesh && entry.shadowMesh.parent) {
                entry.shadowMesh.parent.remove(entry.shadowMesh);
            }
            if (typeof entry.dispose === 'function') {
                entry.dispose();
            }
        }
        this.entityMeshes.clear();
        if (this.cloudOverlayMesh) {
            this.cloudOverlayMesh.visible = false;
        }
    }

    // ---- 3D Diorama Builders for Every Entity Type ----

    _createWallEntry(block, engine) {
        const THREE = this.THREE;
        if (this._wallLayoutBuiltFor !== engine) {
            this._computeStaticWallLayout(engine);
        }
        const layout = this.wallLayoutMap.get(block) || {
            exposedTopSpans: [[0, Math.max(2, block.w)]],
            microZ: 0,
        };
        const w = Math.max(2, block.w);
        const h = Math.max(2, block.h);
        const depth = 22;
        const zOff = layout.microZ;
        const group = new THREE.Group();
        const disposables = [];

        // Select coordinated World 1 photographic layered slate-paper strata variant + scale!
        let stoneMat = this.stoneOtherMats[this.activeWorld] || this.stoneW1Mats.horiz;
        let tileW = 110;
        let tileH = 110;
        if (this.activeWorld === 1) {
            if (h >= 96 && h >= w * 0.95) {
                // Tall risers & cliff columns (including right-side 203x229, 198x368, 94x379, left 46x102!)
                stoneMat = this.stoneW1Mats.vert;
                tileW = 132;
                tileH = 175;
            } else if (w >= h * 1.25) {
                stoneMat = this.stoneW1Mats.horiz;
                tileW = 115;
                tileH = 115;
            } else {
                stoneMat = this.stoneW1Mats.mass;
                tileW = 148;
                tileH = 148;
            }
        }

        // Main stone-paper block (front face flush at z = zOff for razor-exact collision alignment!)
        const boxGeom = new THREE.BoxGeometry(w, h, depth);
        const worldY = block.y - (engine.currenty || 0);
        applyWorldSpaceBoxUVs(boxGeom, w, h, depth, block.x, worldY, tileW, tileH);
        disposables.push(boxGeom);
        const box = new THREE.Mesh(boxGeom, stoneMat);
        box.position.set(w * 0.5, -h * 0.5, -depth * 0.5 + zOff);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);

        // World 1 Handcrafted Cardstock Architectural Framing Casing (gives each platform physical folded-box craft!)
        if (this.activeWorld === 1 && w >= 24 && h >= 20) {
            const ft = 2.0;
            const fd = 1.4;
            const addTrim = (tw, th, tx, ty) => {
                const tg = new THREE.BoxGeometry(tw, th, fd);
                disposables.push(tg);
                const tm = new THREE.Mesh(tg, this.wallFrameMat);
                tm.position.set(tx, ty, 0.25 + zOff);
                tm.castShadow = true;
                tm.receiveShadow = true;
                group.add(tm);
            };
            // Left, right, and bottom raised slate cardstock casing strips (top covered by lush snipped fringe)
            addTrim(ft, h, ft * 0.5, -h * 0.5);
            addTrim(ft, h, w - ft * 0.5, -h * 0.5);
            addTrim(w, ft, w * 0.5, -h + ft * 0.5);

            // Subtle vertical modular cardstock tile joints ONLY along exposed (unoccluded) wide ground spans!
            if (w >= 170 && h <= 115) {
                const segW = 74;
                for (const [s0, s1] of layout.exposedTopSpans) {
                    const firstK = Math.ceil((s0 + 18) / segW);
                    const lastK = Math.floor((s1 - 18) / segW);
                    for (let k = firstK; k <= lastK; k++) {
                        const sx = k * segW;
                        const sg = new THREE.BoxGeometry(1.0, h - 2, 1.2);
                        disposables.push(sg);
                        const sm = new THREE.Mesh(sg, this.wallSeamMat);
                        sm.position.set(sx, -h * 0.5, 0.22 + zOff);
                        group.add(sm);
                    }
                }
            }
        }

        // Soft laminated backing cardstock sheet (depth thickness behind the block)
        const backGeom = new THREE.BoxGeometry(w + 0.8, h + 0.8, 2.2);
        disposables.push(backGeom);
        const backSheet = new THREE.Mesh(backGeom, this.wallBackingMat);
        backSheet.position.set(w * 0.5, -h * 0.5, -2.4 + zOff);
        group.add(backSheet);

        // Exposed top cut-paper ridge + photographic hand-snipped pale ice-blue fringe & glowing dandelions!
        const stripKey = this.activeWorld === 3 ? 'snow_w3_strip' : (this.activeWorld === 2 ? 'grass_w2_strip' : 'grass_w1_strip');
        const baseTex = this.assets ? this.assets.getTex(stripKey) : null;
        const stripH = this.activeWorld === 3 ? 28 : (this.activeWorld === 1 ? 56 : 44);
        const stripTileW = this.activeWorld === 3 ? 115 : (this.activeWorld === 1 ? 172 : 148);
        const rimMat = this.wallTopRimMats[this.activeWorld] || this.wallTopRimMats[1];
        const stripMats = [];

        for (const [s0, s1] of layout.exposedTopSpans) {
            const sw = s1 - s0;
            if (sw < 6) continue;
            const cx = (s0 + s1) * 0.5;

            // Crisp pale exposed paper top ridge (exact standable collision edge!)
            const rimH = this.activeWorld === 3 ? 3.2 : 1.8;
            const rimGeom = new THREE.BoxGeometry(sw + 0.4, rimH, depth + 0.6);
            disposables.push(rimGeom);
            const rimMesh = new THREE.Mesh(rimGeom, rimMat);
            rimMesh.position.set(cx, -rimH * 0.45, -depth * 0.5 + 0.25 + zOff);
            rimMesh.receiveShadow = true;
            group.add(rimMesh);

            if (sw >= 10) {
                const stripMat = new THREE.MeshBasicMaterial({
                    color: 0xffffff,
                    map: baseTex || null,
                    transparent: true,
                    opacity: baseTex ? 1.0 : 0.0,
                    depthWrite: false,
                    toneMapped: false,
                });
                disposables.push(stripMat);
                stripMats.push(stripMat);

                const stripGeom = new THREE.PlaneGeometry(sw + 2, stripH);
                disposables.push(stripGeom);
                const worldSpanX = block.x + s0;
                const uOff = (((worldSpanX % stripTileW) + stripTileW) % stripTileW) / stripTileW;
                const uSpan = (sw + 2) / stripTileW;
                const uv = stripGeom.attributes.uv;
                uv.setXY(0, uOff, 1);
                uv.setXY(1, uOff + uSpan, 1);
                uv.setXY(2, uOff, 0);
                uv.setXY(3, uOff + uSpan, 0);
                uv.needsUpdate = true;

                const stripMesh = new THREE.Mesh(stripGeom, stripMat);
                // Position baseline cleanly on y = 0 so lush snipped fringe overhangs ~18u down
                // (leaving ~70% of 57u platform slate strata proudly visible!) and glowing shoots rise ~34u!
                const yOffset = this.activeWorld === 3 ? 2 : (this.activeWorld === 1 ? 8.5 : 5.5);
                stripMesh.position.set(cx, yOffset, 1.45 + zOff);
                group.add(stripMesh);
            }
        }

        // Physical silhouette proxy in shadowMaskGroup so every platform casts a soft (+5,+9) #392740 shadow on the forest!
        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(w, h, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            shadowMesh,
            onAssetsReady() {
                const loaded = self.assets ? self.assets.getTex(stripKey) : null;
                if (loaded) {
                    for (const sm of stripMats) {
                        sm.map = loaded;
                        sm.opacity = 1.0;
                        sm.needsUpdate = true;
                    }
                }
            },
            update(b) {
                group.position.set(b.x, -b.y, 0);
                shadowMesh.position.set(b.x + w * 0.5, -(b.y + h * 0.5), 0);
            },
            dispose() {
                for (const d of disposables) {
                    if (d && typeof d.dispose === 'function') d.dispose();
                }
            },
        };
    }

    _createFalldownEntry(block, engine) {
        const THREE = this.THREE;
        // Exact visual footprint matches FalldownBlock.overlapsInnerHitbox (left -11, top -9, right +8, bottom +10)
        const padL = block.noedge ? 0 : 11;
        const padT = block.noedge ? 0 : 9;
        const padR = block.noedge ? 0 : 8;
        const padB = block.noedge ? 0 : 10;
        const w = Math.max(4, block.w + padL + padR);
        const h = Math.max(4, block.h + padT + padB);
        const depth = 20;

        const group = new THREE.Group();
        const disposables = [];
        const geom = new THREE.BoxGeometry(w, h, depth);
        disposables.push(geom);
        const worldY = block.y - (engine.currenty || 0);
        applyWorldSpaceBoxUVs(geom, w, h, depth, block.x - padL, worldY - padT, 96, 96);
        const mesh = new THREE.Mesh(geom, this.coralResinMat);
        mesh.position.set(-padL + w * 0.5, padT - h * 0.5, -depth * 0.5 + 0.5);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Codex Spec 3.9: Keep dangerous-looking thorns STRICTLY INSIDE the lethal rectangle (recessed bases!)
        if (!block.noedge && w >= 24) {
            const rng = mulberry32(Math.floor(Math.abs(block.x * 13 + block.y * 7)) + 19);
            const countTop = Math.min(18, Math.max(3, Math.floor(w / 22)));
            for (let i = 0; i < countTop; i++) {
                const sx = -padL + ((i + 0.5) / countTop) * w + (rng() - 0.5) * 4;
                const thorn = new THREE.Mesh(this._sharedGeoms.thornCone, this.coralThornMat);
                const thScale = 0.78 + rng() * 0.34;
                thorn.scale.set(thScale, thScale, thScale);
                // Cone height = 6.2 -> half-height ~3.1*thScale -> center at padT - 3.2*thScale so tip sits AT padT!
                thorn.position.set(sx, padT - 3.1 * thScale, -2.5);
                thorn.rotation.z = (rng() - 0.5) * 0.38;
                group.add(thorn);
            }
        }

        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(w, h, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        return {
            mesh: group,
            shadowMesh,
            update(b) {
                group.position.set(b.x, -b.y, 0);
                shadowMesh.position.set(b.x - padL + w * 0.5, -(b.y - padT + h * 0.5), 0);
            },
            dispose() {
                for (const d of disposables) {
                    if (d && typeof d.dispose === 'function') d.dispose();
                }
            },
        };
    }

    // Codex Spec 3.9: Recessed lime cardstock shadowbox containing a joyful, staggered
    // 3-depth-row reunion crowd of varied tiny matte-clay Goobers (NO grid!)
    _createGoalEntry(block) {
        const THREE = this.THREE;
        const padL = block.noEdge ? 0 : 16;
        const padT = block.noEdge ? 0 : 16;
        const padR = block.noEdge ? 0 : 17;
        const padB = block.noEdge ? 0 : 14;
        const w = Math.max(24, block.w + padL + padR);
        const h = Math.max(24, block.h + padT + padB);
        const cx = -padL + w * 0.5;
        const cy = padT - h * 0.5;
        const frameT = 5.5;
        const group = new THREE.Group();
        const disposables = [];
        const rng = mulberry32(Math.floor(Math.abs(block.x * 31 + w * 17)) + 901);

        // Recessed dark shadowed moss-green lining backing
        const liningGeom = new THREE.BoxGeometry(w - frameT * 1.4, h - frameT * 1.4, 8);
        disposables.push(liningGeom);
        const lining = new THREE.Mesh(liningGeom, this.goalLiningMat);
        lining.position.set(cx, cy, -16);
        lining.receiveShadow = true;
        group.add(lining);

        // 4-sided raised lime cardstock perimeter frame delineating exact Goal touch rectangle!
        const addBar = (bw, bh, bx, by) => {
            const g = new THREE.BoxGeometry(bw, bh, 18);
            disposables.push(g);
            const m = new THREE.Mesh(g, this.goalFrameMat);
            m.position.set(bx, by, -9);
            m.castShadow = true;
            m.receiveShadow = true;
            group.add(m);
        };
        addBar(w, frameT, cx, padT - frameT * 0.5);
        addBar(w, frameT, cx, padT - h + frameT * 0.5);
        addBar(frameT, h - frameT * 2, -padL + frameT * 0.5, cy);
        addBar(frameT, h - frameT * 2, -padL + w - frameT * 0.5, cy);

        // Joyful densely packed overlapping Goober reunion crowd filling the recessed shadowbox!
        const buddies = [];
        const innerW = Math.max(14, w - frameT * 2 - 4);
        const innerH = Math.max(14, h - frameT * 2 - 4);
        const tierCount = Math.min(7, Math.max(3, Math.round(innerH / 16)));
        const perTier = Math.min(8, Math.max(3, Math.round(innerW / 16)));

        for (let row = 0; row < tierCount; row++) {
            const rowFrac = row / Math.max(1, tierCount - 1);
            // Stagger back-to-front depth while packing continuously from bottom to top (ZERO empty bands!)
            const zRow = -11.5 + (row % 3) * 3.8 + rowFrac * 2.0;
            const baseRowY = padT - h + frameT + 9 + (1.0 - rowFrac) * Math.max(6, innerH - 18);
            const rowCount = (row % 2 === 1) ? perTier + 1 : perTier;

            for (let c = 0; c < rowCount; c++) {
                const u = (c + 0.5 + (rng() - 0.5) * 0.65) / rowCount;
                const bx = -padL + frameT + 5 + Math.max(0.05, Math.min(0.95, u)) * (innerW - 6);
                const by = baseRowY + (rng() - 0.5) * 7.5;
                const rad = (5.8 + rng() * 2.3) * (0.88 + (row % 3) * 0.09);

                const bg = new THREE.Group();
                const mat = this.goalBuddyMats[(row * 2 + c) % this.goalBuddyMats.length];
                const body = new THREE.Mesh(this._sharedGeoms.buddyBody, mat);
                body.scale.set(rad * (0.96 + rng() * 0.14), rad * (0.86 + rng() * 0.14), rad * 0.78);
                body.castShadow = true;
                bg.add(body);

                // Simple Candidate 1 eye & cheerful smile variation
                const sclera = new THREE.Mesh(this._sharedGeoms.buddyEye, this.goalScleraMat);
                const eyeR = rad * 0.34;
                sclera.scale.set(eyeR, eyeR, 1);
                sclera.position.set((rng() - 0.5) * 1.5, rad * 0.16, rad * 0.77);
                bg.add(sclera);

                const iris = new THREE.Mesh(this._sharedGeoms.buddyEye, this.goalIrisMat);
                iris.scale.set(eyeR * 0.55, eyeR * 0.55, 1);
                iris.position.set(sclera.position.x + (rng() - 0.5) * 0.8, sclera.position.y + 0.2, rad * 0.80);
                bg.add(iris);

                const smile = new THREE.Mesh(this._sharedGeoms.buddyEye, this.goalMouthMat);
                smile.scale.set(rad * 0.32, rad * (0.14 + (c % 3) * 0.05), 1);
                smile.position.set(0, -rad * 0.26, rad * 0.76);
                bg.add(smile);

                bg.position.set(bx, by, zRow);
                bg.rotation.z = (rng() - 0.5) * 0.32;
                group.add(bg);
                buddies.push({
                    obj: bg,
                    baseY: by,
                    amp: 0.7 + rng() * 1.3,
                    speed: 3.4 + rng() * 2.6,
                    phase: rng() * Math.PI * 2,
                });
            }
        }

        // Cream & gold festive cut-paper confetti bunting accents along top rim
        const accentMat = new THREE.MeshBasicMaterial({ color: 0xfff0b2, toneMapped: false });
        disposables.push(accentMat);
        const confettiCount = Math.min(10, Math.max(3, Math.floor(w / 18)));
        for (let i = 0; i < confettiCount; i++) {
            const flag = new THREE.Mesh(this._sharedGeoms.confettiDiamond, accentMat);
            flag.position.set(-padL + frameT + ((i + 0.5) / confettiCount) * (w - frameT * 2), padT - frameT - 1.5, -1.2);
            flag.rotation.z = Math.PI * 0.25 + (rng() - 0.5) * 0.25;
            flag.scale.setScalar(0.85 + rng() * 0.35);
            group.add(flag);
        }

        // Restrained warm celebratory glow
        const auraMat = new THREE.SpriteMaterial({
            map: this.textures.goldGlow,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(auraMat);
        const aura = new THREE.Sprite(auraMat);
        aura.position.set(cx, cy, 4);
        aura.scale.set(w * 1.18, h * 1.18, 1);
        group.add(aura);

        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(w, h, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        return {
            mesh: group,
            shadowMesh,
            update(b, timeSec) {
                group.position.set(b.x, -b.y, 0);
                shadowMesh.position.set(b.x + cx, -(b.y - cy), 0);
                for (const bd of buddies) {
                    bd.obj.position.y = bd.baseY + Math.abs(Math.sin(timeSec * bd.speed + bd.phase)) * bd.amp;
                }
            },
            dispose() {
                for (const d of disposables) {
                    if (d && typeof d.dispose === 'function') d.dispose();
                }
            },
        };
    }

    // Codex Spec 3.9: Hollow luminous golden folded-paper updraft column with rising
    // cardstock chevrons, thin #EBA83C perimeter, and gentle rising gold paper confetti!
    _createBoostEntry(block) {
        const THREE = this.THREE;
        const w = Math.max(6, block.w);
        const h = Math.max(6, block.h);
        const group = new THREE.Group();
        const disposables = [];
        const rng = mulberry32(Math.floor(Math.abs(block.x * 19 + block.y * 29 + w * 7)) + 303);

        // Translucent warm golden interior (Codex target: 0.12-0.23 opacity!)
        const fillGeom = new THREE.PlaneGeometry(w, h);
        const fillMat = new THREE.MeshBasicMaterial({
            color: 0xf8d769,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(fillGeom, fillMat);
        const fillMesh = new THREE.Mesh(fillGeom, fillMat);
        fillMesh.position.set(w * 0.5, -h * 0.5, -6);
        group.add(fillMesh);

        // Crisp #EBA83C amber perimeter bars marking exact Boost rectangle (opacity 0.84!)
        const borderMat = new THREE.MeshBasicMaterial({
            color: 0xeba83c,
            transparent: true,
            opacity: 0.84,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(borderMat);
        const bt = 1.6;
        const addEdge = (ew, eh, ex, ey) => {
            const m = new THREE.Mesh(this._sharedGeoms.unitPlane, borderMat);
            m.scale.set(ew, eh, 1);
            m.position.set(ex, ey, 0.4);
            group.add(m);
        };
        addEdge(w, bt, w * 0.5, -bt * 0.5);
        addEdge(w, bt, w * 0.5, -h + bt * 0.5);
        addEdge(bt, h, bt * 0.5, -h * 0.5);
        addEdge(bt, h, w - bt * 0.5, -h * 0.5);

        // Scrolling pale-gold folded cardstock upward chevron ribbons (3-5 strands across width!)
        const strandCount = Math.min(5, Math.max(1, Math.round(w / 28)));
        const chevronTex = this.textures.boostChevron.clone();
        chevronTex.needsUpdate = true;
        chevronTex.wrapS = THREE.RepeatWrapping;
        chevronTex.wrapT = THREE.RepeatWrapping;
        chevronTex.repeat.set(strandCount, Math.max(1, h / 32));
        disposables.push(chevronTex);

        const chevronMat = new THREE.MeshBasicMaterial({
            map: chevronTex,
            transparent: true,
            opacity: 0.86,
            depthWrite: false,
            toneMapped: false,
        });
        const chevronGeom = new THREE.PlaneGeometry(Math.max(4, w - 4), Math.max(4, h - 4));
        disposables.push(chevronMat, chevronGeom);
        const chevronMesh = new THREE.Mesh(chevronGeom, chevronMat);
        chevronMesh.position.set(w * 0.5, -h * 0.5, -2.5);
        group.add(chevronMesh);

        // Gentle rising cut-paper gold/cream confetti diamonds
        const confettiMat = new THREE.MeshBasicMaterial({
            color: 0xfff0ac,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(confettiMat);
        const pieces = [];
        const pCount = Math.min(14, Math.max(3, Math.floor((w * h) / 1400)));
        for (let i = 0; i < pCount; i++) {
            const pm = new THREE.Mesh(this._sharedGeoms.confettiDiamond, confettiMat);
            const sc = 0.65 + rng() * 0.6;
            pm.scale.set(sc, sc, 1);
            const px = 4 + rng() * Math.max(2, w - 8);
            const py = -rng() * h;
            pm.position.set(px, py, -1.0);
            pm.rotation.z = rng() * Math.PI;
            group.add(pm);
            pieces.push({ mesh: pm, speed: 38 + rng() * 26, swayPhase: rng() * Math.PI * 2, baseX: px });
        }

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b, timeSec, dtSec) {
                group.position.set(b.x, -b.y, 0);
                // Smooth upward scrolling chevron ribbon (48 logical units / sec!)
                chevronTex.offset.y = -(timeSec * 1.45) % 1;
                fillMat.opacity = 0.14 + 0.04 * Math.sin(timeSec * 4.2);
                for (const p of pieces) {
                    p.mesh.position.y += p.speed * dtSec;
                    if (p.mesh.position.y > -2) {
                        p.mesh.position.y = -h + 2;
                    }
                    p.mesh.position.x = Math.max(3, Math.min(w - 3, p.baseX + Math.sin(timeSec * 3.0 + p.swayPhase) * 2.5));
                    p.mesh.rotation.z += dtSec * 2.2;
                }
            },
            dispose() {
                for (const d of disposables) {
                    if (d && typeof d.dispose === 'function') d.dispose();
                }
            },
        };
    }

    // Codex Spec 3.9: Sculpted amber resin berry + creased folded leaves + graduated resin droplet trail!
    _createBoostFruitEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const disposables = [];

        const fruitPivot = new THREE.Group();
        const modelGroup = new THREE.Group();
        fruitPivot.add(modelGroup);

        const attachFruitMesh = () => {
            while (modelGroup.children.length > 0) {
                modelGroup.remove(modelGroup.children[0]);
            }
            const sculpted = this.assets ? this.assets.getModel('boostfruit') : null;
            if (sculpted) {
                for (const part of sculpted) {
                    const mat = part.role === 'leaf' ? this.fruitLeafMat : this.fruitBerryMat;
                    const m = new THREE.Mesh(part.geometry, mat);
                    m.castShadow = true;
                    modelGroup.add(m);
                }
            } else {
                const berry = new THREE.Mesh(this._sharedGeoms.buddyBody, this.fruitBerryMat);
                berry.scale.set(10.5, 11.8, 9.2);
                berry.castShadow = true;
                modelGroup.add(berry);
            }
        };
        attachFruitMesh();

        // Subtle soft halo at 35% opacity (Codex target: 30-40%!)
        const haloMat = new THREE.SpriteMaterial({
            map: this.textures.goldGlow,
            transparent: true,
            opacity: 0.35,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(haloMat);
        const halo = new THREE.Sprite(haloMat);
        halo.scale.set(36, 36, 1);
        fruitPivot.add(halo);
        group.add(fruitPivot);

        // Graduated luminous amber resin droplet trail strictly BEHIND Goober's body!
        const trailGroup = new THREE.Group();
        trailGroup.position.z = -2.4;
        group.add(trailGroup);
        const trailPool = [];

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            onAssetsReady: attachFruitMesh,
            update(b) {
                group.position.set(b.x, -b.y, 2);
                const initS = b.initgrowth > 0 ? (20 - b.initgrowth) / 20 : 1;
                const sc = Math.max(0.001, (b.simScale !== undefined ? b.simScale : 1) * initS);
                fruitPivot.visible = Boolean(b.ready && b.activated !== false);
                fruitPivot.scale.set(sc, sc, sc);
                fruitPivot.rotation.z = -(b.swayAngle || 0) * (Math.PI / 180);

                const pts = b.trailPoints || [];
                while (trailPool.length < pts.length) {
                    const om = new THREE.MeshBasicMaterial({
                        color: 0xffdf72,
                        transparent: true,
                        opacity: 0.85,
                        depthWrite: false,
                        toneMapped: false,
                    });
                    disposables.push(om);
                    const m = new THREE.Mesh(self._sharedGeoms.orbSphere, om);
                    trailGroup.add(m);
                    trailPool.push(m);
                }
                for (let i = 0; i < trailPool.length; i++) {
                    const m = trailPool[i];
                    if (i < pts.length && b.trailAlpha > 0.02) {
                        const pt = pts[i];
                        const frac = (i + 1) / Math.max(1, pts.length);
                        m.visible = true;
                        m.position.set(pt.lx, -pt.ly, -0.5);
                        m.scale.setScalar(Math.max(1.6, pt.r * (0.65 + frac * 0.45)));
                        m.material.opacity = b.trailAlpha * (0.35 + frac * 0.55);
                    } else {
                        m.visible = false;
                    }
                }
            },
            dispose() {
                for (const d of disposables) {
                    if (d && typeof d.dispose === 'function') d.dispose();
                }
            },
        };
    }

    _createTrackEntry(block) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const disposables = [];
        const isHoriz = block.w > block.h;
        const len = isHoriz ? block.w : block.h;

        const twineMat = new THREE.MeshStandardMaterial({
            color: 0x5c8eb0,
            roughness: 0.85,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.6,
        });
        const dashGeom = new THREE.CylinderGeometry(1.5, 1.5, 6.2, 6);
        const marbleGeom = new THREE.SphereGeometry(5.5, 14, 12);
        const marbleMat = new THREE.MeshStandardMaterial({
            color: 0x62b8e8,
            emissive: 0x194b73,
            emissiveIntensity: 0.35,
            roughness: 0.12,
            metalness: 0.15,
        });
        disposables.push(twineMat, dashGeom, marbleGeom, marbleMat);

        const count = Math.max(1, Math.floor((len - 11) / 10));
        for (let i = 0; i < count; i++) {
            const dash = new THREE.Mesh(dashGeom, twineMat);
            if (isHoriz) {
                dash.rotation.z = Math.PI / 2;
                dash.position.set(i * 10 + 14, -6, -12);
            } else {
                dash.position.set(5, -(i * 10 + 14), -12);
            }
            group.add(dash);
        }

        const b1 = new THREE.Mesh(marbleGeom, marbleMat);
        b1.position.set(5.5, -5.5, -10);
        const b2 = new THREE.Mesh(marbleGeom, marbleMat);
        b2.position.set(isHoriz ? block.w + 5.5 : 5.5, isHoriz ? -5.5 : -(block.h + 5.5), -10);
        group.add(b1, b2);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 0);
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _createTrackWallEntry(block, isActivate = false) {
        const THREE = this.THREE;
        const w = Math.max(8, block.w);
        const h = Math.max(8, block.h);
        const depth = 22;
        const group = new THREE.Group();
        const disposables = [];

        const boxGeom = new THREE.BoxGeometry(w, h, depth);
        disposables.push(boxGeom);
        const box = new THREE.Mesh(boxGeom, this.paintedTinMat);
        box.position.set(w / 2, -h / 2, -depth / 2);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);

        const boltMat = new THREE.MeshStandardMaterial({ color: 0xdbe6f2, roughness: 0.35, metalness: 0.7 });
        const boltGeom = new THREE.CylinderGeometry(2.6, 2.8, 2.2, 10);
        disposables.push(boltMat, boltGeom);
        const corners = [[4.5, -4.5], [w - 4.5, -4.5], [4.5, -(h - 4.5)], [w - 4.5, -(h - 4.5)]];
        for (const [bx, by] of corners) {
            const rivet = new THREE.Mesh(boltGeom, boltMat);
            rivet.rotation.x = Math.PI / 2;
            rivet.position.set(bx, by, 1.0);
            group.add(rivet);
        }

        let gearMesh = null;
        if (isActivate) {
            const gR = Math.min(w, h) * 0.32;
            const gGeom = new THREE.CylinderGeometry(gR, gR, 2.5, 10);
            disposables.push(gGeom);
            gearMesh = new THREE.Mesh(gGeom, this.brassMat);
            gearMesh.rotation.x = Math.PI / 2;
            gearMesh.position.set(w / 2, -h / 2, 1.2);
            group.add(gearMesh);
        }

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b, _timeSec, dtSec) {
                group.position.set(b.x, -b.y, 0);
                if (gearMesh && b.isactive) {
                    gearMesh.rotation.y += dtSec * 4.5;
                }
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _createTrackBladeEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const spinGroup = new THREE.Group();
        const disposables = [];

        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0xd62b22,
            roughness: 0.24,
            metalness: 0.32,
            emissive: 0x3a0704,
            emissiveIntensity: 0.25,
        });
        disposables.push(bladeMat);
        const sculpted = this.assets ? this.assets.getModel('sawblade') : null;
        if (sculpted) {
            for (const part of sculpted) {
                const m = new THREE.Mesh(part.geometry, part.role === 'brass' ? this.brassMat : bladeMat);
                m.castShadow = true;
                spinGroup.add(m);
            }
        } else {
            const bladeShape = makeSawbladeShape(THREE, 23, 16.5, 12);
            const bGeom = new THREE.ExtrudeGeometry(bladeShape, { depth: 5, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 1 });
            const hGeom = new THREE.CylinderGeometry(6.2, 6.2, 8, 14);
            disposables.push(bGeom, hGeom);
            const blade = new THREE.Mesh(bGeom, bladeMat);
            blade.position.z = -2.5;
            blade.castShadow = true;
            spinGroup.add(blade);
            const hub = new THREE.Mesh(hGeom, this.brassMat);
            hub.rotation.x = Math.PI / 2;
            spinGroup.add(hub);
        }

        group.add(spinGroup);
        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 2);
                const ang = b.wrapper ? b.wrapper.angle : 0;
                spinGroup.rotation.z = -ang * (Math.PI / 180);
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    // Codex Spec 3.8: Clipped 4x chamfered speech card (ZERO text truncation!) + handcrafted
    // curved metallic wire-and-glass Flower Fairy (stem, 2 looping leaves, twisted joint, 11u bead)!
    _createTextdisplayEntry(block) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const disposables = [];
        const flipped = block.x > 250;

        const { tex: cardTex, logW, logH } = createPaperSpeechTexture(THREE, block.message || '', flipped);
        const cardMat = new THREE.MeshBasicMaterial({
            map: cardTex,
            transparent: true,
            opacity: 1,
            depthWrite: false,
            toneMapped: false,
        });
        const cardGeom = new THREE.PlaneGeometry(logW, logH);
        disposables.push(cardTex, cardMat, cardGeom);
        const card = new THREE.Mesh(cardGeom, cardMat);
        card.position.set(78, -36, 12);
        group.add(card);

        // Handcrafted wire-and-glass Flower Fairy guide (reads as a handmade flower even without glow!)
        const fairy = new THREE.Group();

        // S-curved metallic wire stem (length 28u)
        const stemCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, -26, 0),
            new THREE.Vector3(-2.6, -17, 0.5),
            new THREE.Vector3(2.2, -8, 0.8),
            new THREE.Vector3(0, 0, 1.0),
        ]);
        const stemGeom = new THREE.TubeGeometry(stemCurve, 16, 0.85, 6, false);
        disposables.push(stemGeom);
        fairy.add(new THREE.Mesh(stemGeom, this.wireMat));

        // Two closed looping wire leaves meeting at a small twisted wire joint!
        for (const side of [-1, 1]) {
            const leafCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, -14, 0.4),
                new THREE.Vector3(side * 6.8, -10.5, 0.8),
                new THREE.Vector3(side * 9.5, -13.5, 0.6),
                new THREE.Vector3(side * 5.2, -16.2, 0.4),
                new THREE.Vector3(0, -14.8, 0.4),
            ], true);
            const leafGeom = new THREE.TubeGeometry(leafCurve, 16, 0.65, 6, true);
            disposables.push(leafGeom);
            fairy.add(new THREE.Mesh(leafGeom, this.wireMat));
        }
        const jointGeom = new THREE.TorusGeometry(1.5, 0.65, 6, 10);
        disposables.push(jointGeom);
        const joint = new THREE.Mesh(jointGeom, this.wireMat);
        joint.position.set(0, -14.4, 0.5);
        fairy.add(joint);

        // Luminous cyan glass bead (diameter 11u) + restrained soft cyan glow (diameter 26u)
        const beadGeom = new THREE.SphereGeometry(5.5, 16, 12);
        disposables.push(beadGeom);
        const bead = new THREE.Mesh(beadGeom, this.fairyBeadMat);
        bead.position.set(0, 2.2, 1.2);
        fairy.add(bead);

        const glowMat = new THREE.SpriteMaterial({
            map: this.textures.cyanGlow,
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(glowMat);
        const glow = new THREE.Sprite(glowMat);
        glow.position.set(0, 2.2, 0.4);
        glow.scale.set(26, 26, 1);
        fairy.add(glow);

        const fx = flipped ? 154 : -6;
        const fy = flipped ? -66 : -54;
        fairy.position.set(fx, fy, 11);
        group.add(fairy);

        // Physical cast shadow proxy for the ivory folded-paper speech card onto the forest!
        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(logW - 14, logH - 26, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        return {
            mesh: group,
            shadowMesh,
            update(b, timeSec) {
                group.position.set(b.x, -b.y, 0);
                const cardAlpha = b.textcontainer ? b.textcontainer.alpha : 1;
                cardMat.opacity = cardAlpha;
                shadowMesh.visible = cardAlpha > 0.25;
                shadowMesh.position.set(b.x + 78, -(b.y + 30), 0);
                fairy.position.y = fy + Math.sin(timeSec * 3.8 + b.x) * 2.1;
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _createLauncherEntry(isLaser = false) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const disposables = [];

        const baseGeom = new THREE.CylinderGeometry(18, 20, 14, 16);
        const barrelGeom = new THREE.CylinderGeometry(8.5, 10.5, 34, 12);
        const muzzleGeom = new THREE.TorusGeometry(8.6, 1.6, 8, 16);
        const chargeGeom = new THREE.SphereGeometry(4.5, 10, 8);
        const chargeMat = new THREE.MeshStandardMaterial({
            color: 0xff4030,
            emissive: 0xff2211,
            emissiveIntensity: 0,
            roughness: 0.2,
        });
        disposables.push(baseGeom, barrelGeom, muzzleGeom, chargeGeom, chargeMat);

        const base = new THREE.Mesh(baseGeom, this.crimsonTinMat);
        base.rotation.x = Math.PI / 2;
        base.position.z = -5;
        base.castShadow = true;
        group.add(base);

        const barrelGroup = new THREE.Group();
        const barrel = new THREE.Mesh(barrelGeom, this.crimsonTinMat);
        barrel.position.set(0, -14, 2);
        barrel.castShadow = true;
        barrelGroup.add(barrel);

        const muzzleRing = new THREE.Mesh(muzzleGeom, this.brassMat);
        muzzleRing.rotation.x = Math.PI / 2;
        muzzleRing.position.set(0, -30, 2);
        barrelGroup.add(muzzleRing);

        const chargeDot = new THREE.Mesh(chargeGeom, chargeMat);
        chargeDot.position.set(0, 4, 7);
        barrelGroup.add(chargeDot);

        let laserCore = null;
        let laserHalo = null;
        if (isLaser) {
            const cGeom = new THREE.CylinderGeometry(1.6, 1.6, 1, 8);
            const cMat = new THREE.MeshBasicMaterial({ color: 0xffe4e0 });
            const hGeom = new THREE.CylinderGeometry(4.5, 4.5, 1, 8);
            const hMat = new THREE.MeshBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.55, depthWrite: false });
            disposables.push(cGeom, cMat, hGeom, hMat);
            laserCore = new THREE.Mesh(cGeom, cMat);
            laserHalo = new THREE.Mesh(hGeom, hMat);
            barrelGroup.add(laserCore, laserHalo);
        }

        group.add(barrelGroup);
        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 1);
                const ang = b.launcherContainer ? b.launcherContainer.angle : 0;
                barrelGroup.rotation.z = -ang * (Math.PI / 180);
                const ch = b.chargeDot ? b.chargeDot.alpha : 0;
                chargeMat.emissiveIntensity = ch * 2.2;
                if (isLaser && laserCore && laserHalo) {
                    const dist = b.laserDist || 0;
                    const show = dist > 45;
                    laserCore.visible = show;
                    laserHalo.visible = show;
                    if (show) {
                        laserCore.scale.set(1, dist, 1);
                        laserCore.position.set(0, -dist * 0.5, 2);
                        laserHalo.scale.set(1, dist, 1);
                        laserHalo.position.set(0, -dist * 0.5, 1.8);
                    }
                }
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _createRocketEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const body = new THREE.Group();
        const disposables = [];

        const hullGeom = new THREE.CylinderGeometry(6.5, 7.5, 22, 12);
        const noseGeom = new THREE.ConeGeometry(6.5, 11, 12);
        const exMat = new THREE.SpriteMaterial({
            map: this.textures.goldGlow,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
        });
        disposables.push(hullGeom, noseGeom, exMat);

        const hull = new THREE.Mesh(hullGeom, this.crimsonTinMat);
        hull.castShadow = true;
        body.add(hull);
        const nose = new THREE.Mesh(noseGeom, this.brassMat);
        nose.position.y = -16;
        nose.rotation.z = Math.PI;
        body.add(nose);

        const exhaust = new THREE.Sprite(exMat);
        exhaust.position.y = 14;
        exhaust.scale.set(22, 22, 1);
        body.add(exhaust);

        group.add(body);
        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 4);
                const ang = b.rocketBody ? b.rocketBody.angle : 0;
                body.rotation.z = -ang * (Math.PI / 180);
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    // Codex Spec 3.10: Polished ruby glass bead spore bullet + crisp specular dot + restrained directional thread!
    _createBulletEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();

        const core = new THREE.Mesh(this._sharedGeoms.bulletSphere, this.bulletCoreMat);
        core.castShadow = true;
        group.add(core);

        const spec = new THREE.Mesh(this._sharedGeoms.bulletSpec, this.bulletSpecMat);
        spec.position.set(-1.9, 2.0, 5.7);
        group.add(spec);

        const tail = new THREE.Mesh(this._sharedGeoms.unitPlane, this.bulletTailMat);
        tail.scale.set(2.4, 14, 1);
        tail.position.set(0, -8, -1.5);
        group.add(tail);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 6);
                const vx = b.vx || 0;
                const vy = b.vy || 0;
                if (vx * vx + vy * vy > 0.01) {
                    const ang = Math.atan2(-vy, vx);
                    tail.rotation.z = ang - Math.PI * 0.5;
                    tail.position.set(-Math.cos(ang) * 7.5, -Math.sin(ang) * 7.5, -1.5);
                }
            },
        };
    }

    // Codex Spec 3.10: Exact (0,0,500,300) coral floor, sculpted thorny curved stem,
    // articulated jawL+teeth_l & jawR+teeth_r head, 3-phase bite animation, and subdued background pollen!
    _createFlowerBossEntry(block, engine) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const disposables = [];

        // Exact (0, 0, 500, 300) glossy red sculpted coral-resin floor!
        const floorGeom = new THREE.BoxGeometry(500, 300, 26);
        disposables.push(floorGeom);
        applyWorldSpaceBoxUVs(floorGeom, 500, 300, 26, 0, block.y - (engine.currenty || 0), 96, 96);
        const floorMesh = new THREE.Mesh(floorGeom, this.coralResinMat);
        floorMesh.position.set(250, -150, -13);
        floorMesh.castShadow = true;
        floorMesh.receiveShadow = true;
        group.add(floorMesh);

        // Recessed rim thorns along exact top y = 0 of the 500x300 coral floor
        const rng = mulberry32(1111);
        for (let i = 0; i < 20; i++) {
            const tx = 14 + (i / 19) * 472 + (rng() - 0.5) * 8;
            if (Math.abs(tx - 250) < 26) continue;
            const thorn = new THREE.Mesh(this._sharedGeoms.thornCone, this.coralThornMat);
            const sc = 0.85 + rng() * 0.4;
            thorn.scale.set(sc, sc, sc);
            thorn.position.set(tx, -3.1 * sc, -2.5);
            thorn.rotation.z = (rng() - 0.5) * 0.35;
            group.add(thorn);
        }

        // Sculpted curved thorny stem container (exact collision region: x=232..264, y=-40..0)
        const stemGroup = new THREE.Group();
        stemGroup.position.set(250, 0, -2);
        group.add(stemGroup);

        // Articulated carnivorous FlowerBoss head container (exact collision region: x=218..278, y=-80..-20)
        const headGroup = new THREE.Group();
        headGroup.position.set(250, 48, 6);
        const jawL = new THREE.Group();
        const jawR = new THREE.Group();
        headGroup.add(jawL, jawR);
        group.add(headGroup);

        const attachBossModels = () => {
            while (stemGroup.children.length > 0) stemGroup.remove(stemGroup.children[0]);
            while (jawL.children.length > 0) jawL.remove(jawL.children[0]);
            while (jawR.children.length > 0) jawR.remove(jawR.children[0]);
            for (let i = headGroup.children.length - 1; i >= 0; i--) {
                const ch = headGroup.children[i];
                if (ch !== jawL && ch !== jawR) headGroup.remove(ch);
            }

            const sculptedStem = this.assets ? this.assets.getModel('flowerboss_stem') : null;
            if (sculptedStem) {
                for (const part of sculptedStem) {
                    const m = new THREE.Mesh(part.geometry, part.role === 'thorn' ? this.coralThornMat : this.bossStemMat);
                    m.castShadow = true;
                    stemGroup.add(m);
                }
            } else {
                const s = new THREE.Mesh(new THREE.CylinderGeometry(12, 16, 44, 12), this.bossStemMat);
                s.position.y = 20;
                stemGroup.add(s);
            }

            const sculptedHead = this.assets ? this.assets.getModel('flowerboss_head') : null;
            if (sculptedHead) {
                for (const part of sculptedHead) {
                    let mat = this.bossPetalMat;
                    if (part.role === 'maw') mat = this.bossMawMat;
                    else if (part.role === 'calyx') mat = this.bossCalyxMat;
                    else if (part.role === 'teeth_l' || part.role === 'teeth_r' || part.role === 'teeth') mat = this.bossToothMat;

                    const mesh = new THREE.Mesh(part.geometry, mat);
                    mesh.castShadow = true;

                    // Parent teeth_l to jawL and teeth_r to jawR so teeth track the bite animation!
                    if (part.role === 'petal_l' || part.role === 'teeth_l') {
                        jawL.add(mesh);
                    } else if (part.role === 'petal_r' || part.role === 'teeth_r') {
                        jawR.add(mesh);
                    } else {
                        headGroup.add(mesh);
                    }
                }
            } else {
                headGroup.add(new THREE.Mesh(this._sharedGeoms.buddyBody, this.bossMawMat));
            }
        };
        attachBossModels();

        // Subdued background red pollen specks synced from b.particlesarray (clearly NOT lethal bullets!)
        const pollenGroup = new THREE.Group();
        group.add(pollenGroup);
        const pollenPool = [];

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            onAssetsReady: attachBossModels,
            update(b, timeSec) {
                group.position.set(b.x, -b.y, 0);
                const ang = b.headwrapper ? b.headwrapper.angle : 0;
                headGroup.rotation.z = -ang * (Math.PI / 180);

                // Distinct 3-phase bite animation from FlowerBoss.headanimatetimer!
                let jawAngle = 0.09 + 0.045 * Math.sin(timeSec * 4.5);
                if (b.headanimatetimer >= 3) {
                    jawAngle = 0.42; // Wide open before launch!
                } else if (b.headanimatetimer === 2) {
                    jawAngle = -0.05; // Crisp snap!
                } else if (b.headanimatetimer === 1) {
                    jawAngle = 0.16; // Recovery!
                }
                jawL.rotation.z = jawAngle;
                jawR.rotation.z = -jawAngle;

                // Sync subdued decorative background pollen specks from b.particlesarray
                const parr = b.particlesarray || [];
                while (pollenPool.length < Math.min(36, parr.length)) {
                    const pm = new THREE.Mesh(self._sharedGeoms.pollenDot, self.pollenMat);
                    pollenGroup.add(pm);
                    pollenPool.push(pm);
                }
                for (let i = 0; i < pollenPool.length; i++) {
                    const pm = pollenPool[i];
                    const p = parr[i];
                    if (p && p.visible !== false && p.alpha > 0.05) {
                        pm.visible = true;
                        pm.position.set(p.x, -p.y, -10);
                        pm.scale.setScalar(0.65 + (i % 3) * 0.25);
                    } else {
                        pm.visible = false;
                    }
                }
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _createCloudBossEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const disposables = [];

        const cloudGroup = new THREE.Group();
        const cloudMat = new THREE.MeshStandardMaterial({
            color: 0xb089a8,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.45,
            roughness: 0.92,
            emissive: 0x000000,
            emissiveIntensity: 0,
        });
        disposables.push(cloudMat);
        const puffs = [
            [-68, 8, 34], [-28, 18, 44], [22, 16, 42], [66, 6, 32], [0, -6, 36],
        ];
        for (const [px, py, pr] of puffs) {
            const sph = new THREE.Mesh(this._sharedGeoms.buddyBody, cloudMat);
            sph.scale.set(pr * 1.15, pr * 0.78, pr * 0.55);
            sph.position.set(px, py, 0);
            sph.castShadow = true;
            cloudGroup.add(sph);
        }
        group.add(cloudGroup);

        const boltMat = new THREE.MeshBasicMaterial({
            color: 0xfff8b0,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        const boltGlowMat = new THREE.MeshBasicMaterial({
            color: 0xffd24d,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        const coreGeom = new THREE.BoxGeometry(16, 520, 6);
        const glowGeom = new THREE.BoxGeometry(34, 520, 4);
        disposables.push(boltMat, boltGlowMat, coreGeom, glowGeom);

        const boltGroup = new THREE.Group();
        const boltCore = new THREE.Mesh(coreGeom, boltMat);
        boltCore.position.set(14, -260, 4);
        const boltGlow = new THREE.Mesh(glowGeom, boltGlowMat);
        boltGlow.position.set(14, -260, 3);
        boltGroup.add(boltCore, boltGlow);
        group.add(boltGroup);

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            update(b) {
                const cx = b.cloudcontainer ? b.cloudcontainer.x : 250;
                const cy = b.cloudcontainer ? b.cloudcontainer.y : 0;
                group.position.set(b.x + cx, -(b.y + cy), 6);

                const isFlashing = !b.tracking && b.trackingtimer > 10;
                if (isFlashing) {
                    const flash = (b.trackingtimer % 6) < 3 ? 0.65 : 0.15;
                    cloudMat.emissive.setHex(0xffe6a0);
                    cloudMat.emissiveIntensity = flash;
                } else {
                    cloudMat.emissiveIntensity = 0;
                }

                const tAlpha = b.thunderbody && b.thunderbody.visible ? b.thunderbody.alpha : 0;
                boltGroup.visible = tAlpha > 0.01;
                boltMat.opacity = tAlpha;
                boltGlowMat.opacity = tAlpha * 0.45;

                if (self.cloudOverlayMesh && self.cloudOverlayMat) {
                    const dark = b.backgroundfill ? b.backgroundfill.alpha : 0;
                    self.cloudOverlayMesh.visible = dark > 0.01;
                    self.cloudOverlayMat.opacity = Math.min(0.55, dark * 0.85);
                }
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _createRocketBossEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const bodyGroup = new THREE.Group();
        const hullMeshes = [];
        const disposables = [];

        const eyeMat = new THREE.MeshStandardMaterial({
            color: 0xffa878,
            emissive: 0xff3b1f,
            emissiveIntensity: 1.6,
        });
        const grilleMat = new THREE.MeshStandardMaterial({ color: 0x3b110d, roughness: 0.72 });
        disposables.push(eyeMat, grilleMat);

        const sculptedBody = this.assets ? this.assets.getModel('rocketboss_body') : null;
        if (sculptedBody) {
            for (const part of sculptedBody) {
                let mat = this.crimsonTinMat;
                if (part.role === 'brass') mat = this.brassMat;
                else if (part.role === 'eye') mat = eyeMat;
                else if (part.role === 'grille') mat = grilleMat;
                const m = new THREE.Mesh(part.geometry, mat);
                m.castShadow = true;
                bodyGroup.add(m);
                if (part.role === 'hull') hullMeshes.push(m);
            }
        } else {
            const g = new THREE.BoxGeometry(74, 76, 36);
            disposables.push(g);
            const box = new THREE.Mesh(g, this.crimsonTinMat);
            box.castShadow = true;
            bodyGroup.add(box);
            hullMeshes.push(box);
        }

        const propGroup = new THREE.Group();
        propGroup.position.set(0, -48, 0);
        const sculptedProp = this.assets ? this.assets.getModel('rocketboss_prop') : null;
        if (sculptedProp) {
            for (const part of sculptedProp) {
                const m = new THREE.Mesh(part.geometry, this.brassMat);
                m.castShadow = true;
                propGroup.add(m);
            }
        } else {
            const pg = new THREE.BoxGeometry(48, 7, 3);
            disposables.push(pg);
            propGroup.add(new THREE.Mesh(pg, this.brassMat));
        }
        bodyGroup.add(propGroup);

        group.add(bodyGroup);
        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            update(b, _timeSec, dtSec) {
                group.position.set(b.x, -b.y, 6);
                const ang = b.bossbody ? b.bossbody.angle : 0;
                bodyGroup.rotation.z = -ang * (Math.PI / 180);
                propGroup.rotation.y += dtSec * 22;
                const mat = (b.flashtimer > 0 && b.flashstatus) ? self.crimsonFlashMat : self.crimsonTinMat;
                for (const hm of hullMeshes) hm.material = mat;
            },
            dispose() {
                for (const d of disposables) d.dispose();
            },
        };
    }

    _syncEntities(engine, timeSec, dtSec) {
        const seen = new Set();

        const syncBlock = (block, creator) => {
            if (!block || block.memRemoved || block.activated === false) {
                return;
            }
            seen.add(block);
            let entry = this.entityMeshes.get(block);
            if (!entry) {
                entry = creator(block, engine);
                if (!entry) return;
                this.entityMeshes.set(block, entry);
            }
            entry.mesh.visible = true;
            if (entry.shadowMesh) entry.shadowMesh.visible = true;
            if (typeof entry.update === 'function') {
                entry.update(block, timeSec, dtSec);
            }
        };

        for (const w of engine.walls || []) {
            const t = typeof w.type === 'function' ? w.type() : 'wall';
            if (t === 'activatetrackwall') {
                syncBlock(w, (b) => this._createTrackWallEntry(b, true));
            } else if (t === 'trackwall') {
                syncBlock(w, (b) => this._createTrackWallEntry(b, false));
            } else {
                syncBlock(w, (b, e) => this._createWallEntry(b, e));
            }
        }
        for (const tr of engine.tracks || []) {
            syncBlock(tr, (b) => this._createTrackEntry(b));
        }
        for (const g of engine.goals || []) {
            syncBlock(g, (b) => this._createGoalEntry(b));
        }
        for (const bs of engine.boostlist || []) {
            syncBlock(bs, (b) => this._createBoostEntry(b));
        }
        for (const bf of engine.boostfruits || []) {
            syncBlock(bf, () => this._createBoostFruitEntry());
        }
        for (const td of engine.textdisplays || []) {
            syncBlock(td, (b) => this._createTextdisplayEntry(b));
        }
        for (const d of engine.deathwall || []) {
            const t = typeof d.type === 'function' ? d.type() : 'deathwall';
            if (t === 'trackblade') {
                syncBlock(d, () => this._createTrackBladeEntry());
            } else if (t === 'laserlauncher') {
                syncBlock(d, () => this._createLauncherEntry(true));
            } else if (t === 'rocketlauncher') {
                syncBlock(d, () => this._createLauncherEntry(false));
            } else if (t === 'rocket') {
                syncBlock(d, () => this._createRocketEntry());
            } else if (t === 'bullet') {
                syncBlock(d, () => this._createBulletEntry());
            } else if (t === 'flowerboss') {
                syncBlock(d, (b, e) => this._createFlowerBossEntry(b, e));
            } else if (t === 'cloudboss') {
                syncBlock(d, () => this._createCloudBossEntry());
            } else if (t === 'rocketboss') {
                syncBlock(d, () => this._createRocketBossEntry());
            } else {
                syncBlock(d, (b, e) => this._createFalldownEntry(b, e));
            }
        }

        for (const [block, entry] of this.entityMeshes.entries()) {
            if (!seen.has(block)) {
                if (entry.mesh && entry.mesh.parent) {
                    entry.mesh.parent.remove(entry.mesh);
                }
                if (entry.shadowMesh && entry.shadowMesh.parent) {
                    entry.shadowMesh.parent.remove(entry.shadowMesh);
                }
                if (typeof entry.dispose === 'function') {
                    entry.dispose();
                }
                this.entityMeshes.delete(block);
            }
        }
    }

    syncAndRender(engine, _time, delta) {
        if (!this.isBooted || !engine || engine.cleared) {
            return;
        }
        this.resize();
        const rawDt = Math.min(0.05, Math.max(0.0, (delta || 0) / 1000));
        const dtSec = this.freezeCosmeticTime ? 0 : (rawDt > 0 ? rawDt : 0.01667);
        this.elapsedSec += dtSec;

        const worldIdx = this._resolveWorld(engine);
        if (worldIdx !== this.activeWorld) {
            this.onLevelLoaded(engine);
        }

        const curY = engine.currenty || 0;
        const scrollDelta = curY - this.lastCurrentY;
        if (scrollDelta !== 0 && this.goober) {
            this.goober.onScroll(scrollDelta);
        }
        this.lastCurrentY = curY;

        if (engine.simEvents && engine.simEvents.length > 0) {
            if (this.goober) {
                this.goober.handleEvents(engine.simEvents);
            }
            engine.simEvents.length = 0;
        }

        this.environments.update(curY, dtSec, this.elapsedSec);
        this._syncEntities(engine, this.elapsedSec, dtSec);
        if (this.goober) {
            this.goober.update(engine, dtSec, this.elapsedSec);
        }

        this.blurPipeline.render(
            this.farScene,
            this.midScene,
            this.nearScene,
            this.shadowMaskScene,
            this.fgScene,
            this.camera,
            this.environments.clearColor
        );
    }

    shutdown() {
        this._clearEntities();
        this._wallLayoutBuiltFor = null;
        if (this.goober) {
            this.goober.resetForLevel();
        }
        this.setVisible(false);
    }

    disposeAll() {
        window.removeEventListener('resize', this._handleResize);
        this._clearEntities();
        for (const g of Object.values(this._sharedGeoms)) {
            if (g && typeof g.dispose === 'function') g.dispose();
        }
        this._sharedGeoms = {};
        if (this.goober) {
            this.goober.dispose();
            this.goober = null;
        }
        if (this.environments) {
            this.environments.dispose(this.farScene, this.midScene, this.nearScene);
            this.environments = null;
        }
        if (this.blurPipeline) {
            this.blurPipeline.dispose();
            this.blurPipeline = null;
        }
        if (this.textures) {
            this.textures.dispose();
            this.textures = null;
        }
        if (this.assets) {
            this.assets.dispose();
            this.assets = null;
        }
        if (this.renderer) {
            this.renderer.dispose();
            this.renderer = null;
        }
        if (this.domElement && this.domElement.parentNode) {
            this.domElement.parentNode.removeChild(this.domElement);
        }
        this.domElement = null;
        this.isBooted = false;
        if (sharedSurfaceInstance === this) {
            sharedSurfaceInstance = null;
        }
    }
}
