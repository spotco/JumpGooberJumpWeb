// GameplayThreeSurface.js — Three.js 3D Paper Pop-Up Book Diorama surface.
// Renders layered cut-paper shadowbox worlds with 2-band background Depth-of-Field
// blur, bespoke world-space stone-paper ground blocks, matte polymer-clay Goober,
// unmistakable Wall-Slide Super-Jump VFX, and every hazard & boss across Worlds 1-3.
//
// Exact Coordinate Mapping:
//   Phaser logical plane (x: 0..500, y: 0..520) maps 1:1 to Three.js z = 0
//   via worldX = x, worldY = -y. A narrow-FOV telephoto PerspectiveCamera (16 deg)
//   aligned to z = 0 guarantees ZERO pixel distortion at the collision plane while
//   delivering real 3D cardstock depth, physical drop shadows, and parallax!

import { GAME_WIDTH, GAME_HEIGHT } from '../Constants.js';
import DioramaTextures, { createPaperSpeechTexture } from './DioramaTextures.js';
import DioramaAssets from './DioramaAssets.js';
import DepthBlurPipeline from './DepthBlurPipeline.js';
import DioramaEnvironments from './DioramaEnvironments.js';
import DioramaGoober from './DioramaGoober.js';

const SURFACE_ELEMENT_ID = 'gameplay-three-canvas';
const CAMERA_FOV = 16;

function hash2d(x, y) {
    let n = Math.imul(Math.floor(x) | 0, 374761393) + Math.imul(Math.floor(y) | 0, 668265263);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Compute exact world-space UVs on a BoxGeometry so stone-paper strata flow
// organically across arbitrary block sizes without awkward texture stretching.
function applyWorldSpaceBoxUVs(geom, w, h, d, worldX, worldY, tileScale = 190) {
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    const uv = geom.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        if (nx > 0.5) {
            uv.setXY(i, (pz + d * 0.5) / tileScale, (worldY - py) / tileScale);
        } else if (ny > 0.5) {
            uv.setXY(i, (worldX + px) / tileScale, (pz + d * 0.5) / tileScale);
        } else {
            uv.setXY(i, (worldX + px) / tileScale, (worldY - py) / tileScale);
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
        this.fgScene = null;
        this.worldGroup = null;

        this.textures = null;
        this.assets = null;
        this.blurPipeline = null;
        this.environments = null;
        this.goober = null;

        this.activeWorld = 1;
        this.entityMeshes = new Map();
        this.lastCurrentY = 0;
        this.elapsedSec = 0;
        this.cloudOverlayMat = null;
        this.cloudOverlayMesh = null;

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

        // Remove any stale canvas left over from a prior scene restart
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
            this.renderer.toneMappingExposure = 1.16;
        }

        this.domElement = this.renderer.domElement;
        this.domElement.id = SURFACE_ELEMENT_ID;
        this.domElement.dataset.renderSurface = 'three';
        this.domElement.style.position = 'absolute';
        this.domElement.style.zIndex = '55';
        this.domElement.style.pointerEvents = 'none';
        gameContainer.appendChild(this.domElement);

        // Telephoto PerspectiveCamera locked pixel-for-pixel at z = 0!
        const aspect = GAME_WIDTH / GAME_HEIGHT;
        const camZ = (GAME_HEIGHT / 2) / Math.tan((CAMERA_FOV * Math.PI) / 360);
        this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 100, 4000);
        this.camera.position.set(GAME_WIDTH / 2, -GAME_HEIGHT / 2, camZ);
        this.camera.lookAt(GAME_WIDTH / 2, -GAME_HEIGHT / 2, 0);

        this.farScene = new THREE.Scene();
        this.midScene = new THREE.Scene();
        this.fgScene = new THREE.Scene();
        this.worldGroup = new THREE.Group();
        this.fgScene.add(this.worldGroup);

        // Miniature studio shadowbox lighting across all 3 depth scenes
        this._addLighting(this.farScene, false);
        this._addLighting(this.midScene, false);
        this._addLighting(this.fgScene, true);

        this.textures = new DioramaTextures(THREE);
        this.assets = new DioramaAssets(THREE);
        this.blurPipeline = new DepthBlurPipeline(THREE, this.renderer);
        this.environments = new DioramaEnvironments(THREE, this.textures, this.assets);
        this.goober = new DioramaGoober(THREE, this.textures, this.worldGroup);

        // Shared materials (upgrade automatically with Blender Cycles PBR maps once ready!)
        this._buildSharedMaterials();
        this.assets.whenReady().then(() => {
            this._upgradeMaterialsWithBlenderBakes();
        });

        // Storm darkness overlay for CloudBoss (World 2-11)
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

    _addLighting(targetScene, castShadows) {
        const THREE = this.THREE;
        // Soft overhead lavender-sky / dusty-rose ground bounce (signature North Star lighting!)
        const hemi = new THREE.HemisphereLight(0xf6eeff, 0x7e648f, 0.92);
        targetScene.add(hemi);

        // Warm miniature overhead-left studio spotlight casting crisp physical shadowbox shadows!
        const key = new THREE.DirectionalLight(0xfff4e2, 1.05);
        key.position.set(110, 210, 420);
        key.target.position.set(250, -260, -30);
        if (castShadows) {
            key.castShadow = true;
            key.shadow.mapSize.width = 1024;
            key.shadow.mapSize.height = 1024;
            key.shadow.camera.left = -360;
            key.shadow.camera.right = 360;
            key.shadow.camera.top = 380;
            key.shadow.camera.bottom = -380;
            key.shadow.camera.near = 100;
            key.shadow.camera.far = 900;
            key.shadow.bias = -0.0005;
            key.shadow.radius = 2.6;
        }
        targetScene.add(key);
        targetScene.add(key.target);

        // Subtle cool bottom-right rim fill so silhouettes stay ultra-readable
        const rim = new THREE.DirectionalLight(0xc8e4ff, 0.35);
        rim.position.set(520, -480, 220);
        targetScene.add(rim);
    }

    _buildSharedMaterials() {
        const THREE = this.THREE;
        this.stoneMats = {
            1: new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: this.textures.stone[1].map,
                bumpMap: this.textures.stone[1].bumpMap,
                bumpScale: 1.6,
                roughness: 0.82,
                metalness: 0.02,
                emissive: 0x1d3145,
                emissiveIntensity: 0.42,
            }),
            2: new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: this.textures.stone[2].map,
                bumpMap: this.textures.stone[2].bumpMap,
                bumpScale: 1.5,
                roughness: 0.80,
                metalness: 0.03,
                emissive: 0x24314a,
                emissiveIntensity: 0.42,
            }),
            3: new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: this.textures.stone[3].map,
                bumpMap: this.textures.stone[3].bumpMap,
                bumpScale: 1.7,
                roughness: 0.82,
                metalness: 0.05,
                emissive: 0x22293b,
                emissiveIntensity: 0.40,
            }),
        };
        // Glossy sculpted red coral-resin hazard material (Direction B3!)
        this.coralResinMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: this.textures.coralResin.map,
            bumpMap: this.textures.coralResin.bumpMap,
            bumpScale: 2.8,
            roughness: 0.22,
            metalness: 0.06,
            emissive: 0x3b0805,
            emissiveIntensity: 0.28,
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
        this.grassMatW1 = new THREE.MeshStandardMaterial({
            color: 0xb6dbe8,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.5,
            roughness: 0.86,
            side: THREE.DoubleSide,
        });
        this.grassMatW2 = new THREE.MeshStandardMaterial({
            color: 0xd4e4f7,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.45,
            roughness: 0.84,
            side: THREE.DoubleSide,
        });
        this.snowCapMat = new THREE.MeshStandardMaterial({
            color: 0xf6f7fc,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.9,
            roughness: 0.94,
        });
        this.rimPaperMat = new THREE.MeshStandardMaterial({
            color: 0xc6dfee,
            roughness: 0.8,
        });
        this.foliageStripMats = {
            1: new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false }),
            2: new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false }),
            3: new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false }),
        };
    }

    _upgradeMaterialsWithBlenderBakes() {
        if (!this.assets || !this.stoneMats) return;
        const THREE = this.THREE;
        for (const w of [1, 2, 3]) {
            const alb = this.assets.getTex(`stone_w${w}_albedo`);
            const nrm = this.assets.getTex(`stone_w${w}_normal`);
            if (alb) {
                this.stoneMats[w].map = alb;
                this.stoneMats[w].bumpMap = null;
                if (nrm) {
                    this.stoneMats[w].normalMap = nrm;
                    this.stoneMats[w].normalScale = new THREE.Vector2(1.15, 1.15);
                }
                this.stoneMats[w].needsUpdate = true;
            }
        }
        const coralAlb = this.assets.getTex('coral_albedo');
        const coralNrm = this.assets.getTex('coral_normal');
        if (coralAlb) {
            this.coralResinMat.map = coralAlb;
            this.coralResinMat.bumpMap = null;
            if (coralNrm) {
                this.coralResinMat.normalMap = coralNrm;
                this.coralResinMat.normalScale = new THREE.Vector2(1.25, 1.25);
            }
            this.coralResinMat.needsUpdate = true;
        }
        const g1 = this.assets.getTex('grass_w1_strip');
        const g2 = this.assets.getTex('grass_w2_strip');
        const s3 = this.assets.getTex('snow_w3_strip');
        if (g1) { this.foliageStripMats[1].map = g1; this.foliageStripMats[1].needsUpdate = true; }
        if (g2) { this.foliageStripMats[2].map = g2; this.foliageStripMats[2].needsUpdate = true; }
        if (s3) { this.foliageStripMats[3].map = s3; this.foliageStripMats[3].needsUpdate = true; }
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

        // Render internally at crisp 2x (min 1000x1040, capped at 2x DPR for smooth 60fps!)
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
        const worldIdx = this._resolveWorld(engine);
        if (this.activeWorld !== worldIdx || !this.environments.worldIndex) {
            this.activeWorld = worldIdx;
            this.environments.build(worldIdx, this.farScene, this.midScene);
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

    _clearEntities() {
        for (const entry of this.entityMeshes.values()) {
            if (entry.mesh && entry.mesh.parent) {
                entry.mesh.parent.remove(entry.mesh);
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
        const w = Math.max(2, block.w);
        const h = Math.max(2, block.h);
        const depth = 24;
        const group = new THREE.Group();

        // Main extruded stone-paper block (front face flush at z = 0 for exact collision alignment!)
        const boxGeom = new THREE.BoxGeometry(w, h, depth);
        const worldY = block.y - (engine.currenty || 0);
        applyWorldSpaceBoxUVs(boxGeom, w, h, depth, block.x, worldY, 175);
        const stoneMat = this.stoneMats[this.activeWorld] || this.stoneMats[1];
        const box = new THREE.Mesh(boxGeom, stoneMat);
        box.position.set(w / 2, -h / 2, -depth / 2);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);

        // Crisp die-cut bright cardstock rim along top edge (exact standable pixel row!)
        const topRimColor = this.activeWorld === 3 ? 0xf6f7fc : (this.activeWorld === 2 ? 0xd9e8fa : 0xb9dde9);
        const topRimH = this.activeWorld === 3 ? 4.2 : 2.6;
        const topRim = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.6, topRimH, depth + 1.2),
            new THREE.MeshStandardMaterial({ color: topRimColor, roughness: 0.88 })
        );
        topRim.position.set(w / 2, -topRimH * 0.4, -depth / 2 + 0.4);
        topRim.receiveShadow = true;
        group.add(topRim);

        // Subtle side die-cut paper bevel border (keeps rectangular collision razor-clear!)
        const edgeMat = new THREE.MeshBasicMaterial({ color: 0x223042, transparent: true, opacity: 0.48 });
        const edgeGeom = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.2, h + 0.2, 0.5));
        const edgeLines = new THREE.LineSegments(edgeGeom, edgeMat);
        edgeLines.position.set(w / 2, -h / 2, 0.25);
        group.add(edgeLines);

        // Decorative world-specific top details using Blender Cycles-baked transparent
        // cut-paper grass/dandelion & sculpted snow cornice strips!
        if (w >= 10) {
            const stripKey = this.activeWorld === 3 ? 'snow_w3_strip' : (this.activeWorld === 2 ? 'grass_w2_strip' : 'grass_w1_strip');
            const baseTex = this.assets ? this.assets.getTex(stripKey) : null;
            const stripH = this.activeWorld === 3 ? 28 : 44;
            const tileW = this.activeWorld === 3 ? 115 : 155;
            const stripMat = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                map: baseTex || null,
                transparent: true,
                opacity: baseTex ? 1.0 : 0.0,
                depthWrite: false,
            });
            // Clone UV repeat cleanly per block width with world-space X phase offset
            const stripGeom = new THREE.PlaneGeometry(w + 2, stripH);
            const uOff = (block.x % tileW) / tileW;
            const uSpan = (w + 2) / tileW;
            const uv = stripGeom.attributes.uv;
            uv.setXY(0, uOff, 1);
            uv.setXY(1, uOff + uSpan, 1);
            uv.setXY(2, uOff, 0);
            uv.setXY(3, uOff + uSpan, 0);
            uv.needsUpdate = true;

            const stripMesh = new THREE.Mesh(stripGeom, stripMat);
            // Align grass/snow seam cleanly along exact collision top y = 0!
            const yOffset = this.activeWorld === 3 ? 2 : 7;
            stripMesh.position.set(w / 2, yOffset, 1.2);
            group.add(stripMesh);

            if (!baseTex && this.assets) {
                this.assets.whenReady().then(() => {
                    const loaded = this.assets.getTex(stripKey);
                    if (loaded) {
                        stripMat.map = loaded;
                        stripMat.opacity = 1.0;
                        stripMat.needsUpdate = true;
                    }
                });
            }
        }

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 0);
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
        const depth = 22;

        const group = new THREE.Group();
        const geom = new THREE.BoxGeometry(w, h, depth);
        const worldY = block.y - (engine.currenty || 0);
        applyWorldSpaceBoxUVs(geom, w, h, depth, block.x - padL, worldY - padT, 110);
        const mesh = new THREE.Mesh(geom, this.coralResinMat);
        mesh.position.set(-padL + w / 2, padT - h / 2, -depth / 2 + 1);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Sculpted glossy red coral spikes/bumps framing the lethal rim!
        if (!block.noedge && w >= 24) {
            const spikeMat = new THREE.MeshStandardMaterial({
                color: 0xe63a2a,
                roughness: 0.18,
                metalness: 0.08,
                emissive: 0x4a0804,
                emissiveIntensity: 0.3,
            });
            const countTop = Math.min(20, Math.max(2, Math.floor(w / 24)));
            for (let i = 0; i < countTop; i++) {
                const sx = -padL + ((i + 0.5) / countTop) * w;
                const thorn = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7, 6), spikeMat);
                thorn.position.set(sx, padT + 1.5, -3);
                group.add(thorn);
            }
        }

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 0);
            },
        };
    }

    _createGoalEntry(block) {
        const THREE = this.THREE;
        const padL = block.noEdge ? 0 : 16;
        const padT = block.noEdge ? 0 : 16;
        const padR = block.noEdge ? 0 : 17;
        const padB = block.noEdge ? 0 : 14;
        const w = Math.max(16, block.w + padL + padR);
        const h = Math.max(16, block.h + padT + padB);
        const group = new THREE.Group();

        // Lush vibrant lime-paper celebratory goal frame matching exact Goal touch bounds!
        const podiumMat = new THREE.MeshStandardMaterial({
            color: 0x62cc3b,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.8,
            roughness: 0.72,
            emissive: 0x1b4f0c,
            emissiveIntensity: 0.25,
        });
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, 18), podiumMat);
        base.position.set(-padL + w / 2, padT - h / 2, -9);
        base.castShadow = true;
        base.receiveShadow = true;
        group.add(base);

        // Cheerful crowd of tiny matte-clay Goober buddies packed inside the Goal!
        const buddyMat = new THREE.MeshStandardMaterial({
            color: 0x7be04e,
            bumpMap: this.textures.clayBump,
            bumpScale: 0.4,
            roughness: 0.76,
        });
        const eyeMat = new THREE.MeshStandardMaterial({ color: 0x56d4ff, roughness: 0.15 });
        const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const buddies = [];
        const cols = Math.min(7, Math.max(2, Math.floor(w / 24)));
        const rows = Math.min(5, Math.max(1, Math.floor(h / 24)));
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const bg = new THREE.Group();
                const sph = new THREE.Mesh(new THREE.SphereGeometry(8.5, 14, 12), buddyMat);
                bg.add(sph);
                const wEye = new THREE.Mesh(new THREE.CircleGeometry(3.0, 12), whiteMat);
                wEye.position.set(0, 1.5, 8.2);
                bg.add(wEye);
                const iris = new THREE.Mesh(new THREE.CircleGeometry(1.8, 12), eyeMat);
                iris.position.set(0, 1.5, 8.5);
                bg.add(iris);
                const bx = -padL + ((c + 0.5) / cols) * w;
                const by = padT - ((r + 0.5) / rows) * h;
                bg.position.set(bx, by, 1.5);
                group.add(bg);
                buddies.push({ obj: bg, baseY: by, phase: (r * 3 + c) * 0.9 });
            }
        }

        // Soft glowing goal aura
        const aura = new THREE.Sprite(new THREE.SpriteMaterial({
            map: this.textures.goldGlow,
            transparent: true,
            opacity: 0.32,
            depthWrite: false,
        }));
        aura.position.set(-padL + w / 2, padT - h / 2, 6);
        aura.scale.set(w * 1.35, h * 1.35, 1);
        group.add(aura);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b, timeSec) {
                group.position.set(b.x, -b.y, 0);
                for (const bd of buddies) {
                    bd.obj.position.y = bd.baseY + Math.abs(Math.sin(timeSec * 4.5 + bd.phase)) * 3.5;
                }
            },
        };
    }

    _createBoostEntry(block) {
        const THREE = this.THREE;
        const w = Math.max(6, block.w);
        const h = Math.max(6, block.h);
        const group = new THREE.Group();

        // Translucent warm golden paper-lantern updraft column
        const mat = new THREE.MeshStandardMaterial({
            color: 0xffd24d,
            emissive: 0xffa824,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.42,
            roughness: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const vol = new THREE.Mesh(new THREE.BoxGeometry(w, h, 14), mat);
        vol.position.set(w / 2, -h / 2, -7);
        group.add(vol);

        // Crisp glowing amber border marking exact boost collision rectangle
        const border = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, 1)),
            new THREE.LineBasicMaterial({ color: 0xffc640, transparent: true, opacity: 0.92 })
        );
        border.position.set(w / 2, -h / 2, 0.5);
        group.add(border);

        // Rising golden paper-sparkle motes inside the updraft
        const sparks = [];
        const count = Math.min(14, Math.max(3, Math.floor((w * h) / 1400)));
        for (let i = 0; i < count; i++) {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                map: this.textures.goldGlow,
                transparent: true,
                opacity: 0.85,
                depthWrite: false,
            }));
            const s = 12 + (i % 3) * 4;
            sp.scale.set(s, s, 1);
            sp.position.set((i + 0.5) / count * w, -Math.random() * h, -2);
            group.add(sp);
            sparks.push({ sp, speed: 48 + (i % 4) * 18 });
        }

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b, timeSec, dtSec) {
                group.position.set(b.x, -b.y, 0);
                mat.opacity = 0.36 + 0.08 * Math.sin(timeSec * 6);
                for (const s of sparks) {
                    s.sp.position.y += s.speed * dtSec;
                    if (s.sp.position.y > 0) {
                        s.sp.position.y = -h;
                    }
                }
            },
        };
    }

    _createBoostFruitEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();

        const fruitPivot = new THREE.Group();
        const berryMat = new THREE.MeshStandardMaterial({
            color: 0xffcf36,
            emissive: 0xd67c10,
            emissiveIntensity: 0.45,
            roughness: 0.22,
            metalness: 0.08,
        });
        const berry = new THREE.Mesh(new THREE.SphereGeometry(11, 18, 14), berryMat);
        berry.scale.set(1.0, 1.15, 0.88);
        berry.castShadow = true;
        fruitPivot.add(berry);

        // Cute green folded-paper leaf cap
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x62c43a, roughness: 0.78 });
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(4.5, 9, 5), leafMat);
        leaf.position.set(2, 13, 0);
        leaf.rotation.z = -0.5;
        fruitPivot.add(leaf);

        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: this.textures.goldGlow,
            transparent: true,
            opacity: 0.82,
            depthWrite: false,
        }));
        halo.scale.set(42, 42, 1);
        fruitPivot.add(halo);
        group.add(fruitPivot);

        // Pool of glowing golden trail orbs following BoostFruit.trailPoints
        const trailGroup = new THREE.Group();
        group.add(trailGroup);
        const trailPool = [];
        const orbMat = new THREE.MeshBasicMaterial({ color: 0xffe45e, transparent: true, opacity: 0.9 });
        const orbGeom = new THREE.SphereGeometry(1, 8, 6);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 1);
                const initS = b.initgrowth > 0 ? (20 - b.initgrowth) / 20 : 1;
                const sc = Math.max(0.001, (b.simScale !== undefined ? b.simScale : 1) * initS);
                fruitPivot.visible = Boolean(b.ready && b.activated !== false);
                fruitPivot.scale.set(sc, sc, sc);
                fruitPivot.rotation.z = -(b.swayAngle || 0) * (Math.PI / 180);

                // Sync golden trail orbs
                const pts = b.trailPoints || [];
                while (trailPool.length < pts.length) {
                    const m = new THREE.Mesh(orbGeom, orbMat.clone());
                    trailGroup.add(m);
                    trailPool.push(m);
                }
                for (let i = 0; i < trailPool.length; i++) {
                    const m = trailPool[i];
                    if (i < pts.length && b.trailAlpha > 0.02) {
                        const pt = pts[i];
                        m.visible = true;
                        m.position.set(pt.lx, -pt.ly, -1);
                        m.scale.setScalar(Math.max(1.5, pt.r));
                        m.material.opacity = b.trailAlpha * 0.82;
                    } else {
                        m.visible = false;
                    }
                }
            },
        };
    }

    _createTrackEntry(block) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const isHoriz = block.w > block.h;
        const len = isHoriz ? block.w : block.h;

        // Stitched braided twine dashed track (matching North Star center panel!)
        const twineMat = new THREE.MeshStandardMaterial({
            color: 0x5c8eb0,
            roughness: 0.85,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.6,
        });
        const count = Math.max(1, Math.floor((len - 11) / 10));
        for (let i = 0; i < count; i++) {
            const dash = isHoriz
                ? new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 6.2, 6), twineMat)
                : new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 6.2, 6), twineMat);
            if (isHoriz) {
                dash.rotation.z = Math.PI / 2;
                dash.position.set(i * 10 + 14, -6, -12);
            } else {
                dash.position.set(5, -(i * 10 + 14), -12);
            }
            group.add(dash);
        }

        // Glossy sky-blue glass-marble trackball endpoints!
        const marbleMat = new THREE.MeshStandardMaterial({
            color: 0x62b8e8,
            emissive: 0x194b73,
            emissiveIntensity: 0.35,
            roughness: 0.12,
            metalness: 0.15,
        });
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 12), marbleMat);
        b1.position.set(5.5, -5.5, -10);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 12), marbleMat);
        b2.position.set(isHoriz ? block.w + 5.5 : 5.5, isHoriz ? -5.5 : -(block.h + 5.5), -10);
        group.add(b1, b2);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b) {
                group.position.set(b.x, -b.y, 0);
            },
        };
    }

    _createTrackWallEntry(block, isActivate = false) {
        const THREE = this.THREE;
        const w = Math.max(8, block.w);
        const h = Math.max(8, block.h);
        const depth = 22;
        const group = new THREE.Group();

        // Riveted weathered blue-tin moving block (exact North Star center panel!)
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), this.paintedTinMat);
        box.position.set(w / 2, -h / 2, -depth / 2);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);

        // Metallic bevel frame
        const rim = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.4, h + 0.4, 0.5)),
            new THREE.LineBasicMaterial({ color: 0xaac4de })
        );
        rim.position.set(w / 2, -h / 2, 0.3);
        group.add(rim);

        // 4 real 3D metallic corner rivets
        const boltMat = new THREE.MeshStandardMaterial({ color: 0xdbe6f2, roughness: 0.35, metalness: 0.7 });
        const corners = [[4.5, -4.5], [w - 4.5, -4.5], [4.5, -(h - 4.5)], [w - 4.5, -(h - 4.5)]];
        for (const [bx, by] of corners) {
            const rivet = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.2, 10), boltMat);
            rivet.rotation.x = Math.PI / 2;
            rivet.position.set(bx, by, 1.0);
            group.add(rivet);
        }

        // ActivateTrackWall: spinning brass clockwork gear badge on face when active!
        let gearMesh = null;
        if (isActivate) {
            const gR = Math.min(w, h) * 0.32;
            gearMesh = new THREE.Mesh(
                new THREE.CylinderGeometry(gR, gR, 2.5, 10),
                this.brassMat
            );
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
        };
    }

    _createTrackBladeEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const spinGroup = new THREE.Group();

        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0xd62b22,
            roughness: 0.24,
            metalness: 0.32,
            emissive: 0x3a0704,
            emissiveIntensity: 0.25,
        });
        const sculpted = this.assets ? this.assets.getModel('sawblade') : null;
        if (sculpted) {
            for (const part of sculpted) {
                const m = new THREE.Mesh(part.geometry, part.role === 'brass' ? this.brassMat : bladeMat);
                m.castShadow = true;
                spinGroup.add(m);
            }
        } else {
            const bladeShape = makeSawbladeShape(THREE, 23, 16.5, 12);
            const blade = new THREE.Mesh(
                new THREE.ExtrudeGeometry(bladeShape, { depth: 5, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 1 }),
                bladeMat
            );
            blade.position.z = -2.5;
            blade.castShadow = true;
            spinGroup.add(blade);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 8, 14), this.brassMat);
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
        };
    }

    _createTextdisplayEntry(block) {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const flipped = block.x > 250;

        // Crisp folded-paper speech card
        const cardTex = createPaperSpeechTexture(THREE, block.message || '', flipped);
        const cardMat = new THREE.MeshBasicMaterial({
            map: cardTex,
            transparent: true,
            opacity: 1,
            depthWrite: false,
        });
        const card = new THREE.Mesh(new THREE.PlaneGeometry(164, 76), cardMat);
        card.position.set(78, -36, 12);
        group.add(card);

        // Glowing wire-and-bead cyan flower fairy guide
        const fairy = new THREE.Group();
        const bead = new THREE.Mesh(
            new THREE.SphereGeometry(5.2, 12, 10),
            new THREE.MeshStandardMaterial({
                color: 0xc2fbff,
                emissive: 0x62ebff,
                emissiveIntensity: 1.2,
                roughness: 0.12,
            })
        );
        fairy.add(bead);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: this.textures.cyanGlow,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
        }));
        glow.scale.set(28, 28, 1);
        fairy.add(glow);

        const fx = flipped ? 154 : -6;
        const fy = flipped ? -66 : -54;
        fairy.position.set(fx, fy, 11);
        group.add(fairy);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b, timeSec) {
                group.position.set(b.x, -b.y, 0);
                cardMat.opacity = b.textcontainer ? b.textcontainer.alpha : 1;
                fairy.position.y = fy + Math.sin(timeSec * 4.5 + b.x) * 3.5;
            },
            dispose() {
                cardTex.dispose();
                cardMat.dispose();
            },
        };
    }

    _createLauncherEntry(isLaser = false) {
        const THREE = this.THREE;
        const group = new THREE.Group();

        // Mounted riveted crimson-tin turret base
        const base = new THREE.Mesh(new THREE.CylinderGeometry(18, 20, 14, 16), this.crimsonTinMat);
        base.rotation.x = Math.PI / 2;
        base.position.z = -5;
        base.castShadow = true;
        group.add(base);

        const barrelGroup = new THREE.Group();
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10.5, 34, 12), this.crimsonTinMat);
        barrel.position.set(0, -14, 2);
        barrel.castShadow = true;
        barrelGroup.add(barrel);

        const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(8.6, 1.6, 8, 16), this.brassMat);
        muzzleRing.rotation.x = Math.PI / 2;
        muzzleRing.position.set(0, -30, 2);
        barrelGroup.add(muzzleRing);

        // Glowing red charge crystal bead
        const chargeMat = new THREE.MeshStandardMaterial({
            color: 0xff4030,
            emissive: 0xff2211,
            emissiveIntensity: 0,
            roughness: 0.2,
        });
        const chargeDot = new THREE.Mesh(new THREE.SphereGeometry(4.5, 10, 8), chargeMat);
        chargeDot.position.set(0, 4, 7);
        barrelGroup.add(chargeDot);

        // Glowing red fiber-optic laser thread (LaserLauncher)
        let laserCore = null;
        let laserHalo = null;
        if (isLaser) {
            laserCore = new THREE.Mesh(
                new THREE.CylinderGeometry(1.6, 1.6, 1, 8),
                new THREE.MeshBasicMaterial({ color: 0xffe4e0 })
            );
            laserHalo = new THREE.Mesh(
                new THREE.CylinderGeometry(4.5, 4.5, 1, 8),
                new THREE.MeshBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.55, depthWrite: false })
            );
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
        };
    }

    _createRocketEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const body = new THREE.Group();

        // Cute-but-deadly red painted-tin rocket warhead
        const hull = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.5, 22, 12), this.crimsonTinMat);
        hull.castShadow = true;
        body.add(hull);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(6.5, 11, 12), this.brassMat);
        nose.position.y = -16;
        nose.rotation.z = Math.PI;
        body.add(nose);

        const exhaust = new THREE.Sprite(new THREE.SpriteMaterial({
            map: this.textures.goldGlow,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
        }));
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
        };
    }

    _createBulletEntry() {
        const THREE = this.THREE;
        // Glossy red glass-bead spore bullet (exact W1-11 mockup look!)
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(5.5, 12, 10),
            new THREE.MeshStandardMaterial({
                color: 0xeb2f24,
                emissive: 0x700c08,
                emissiveIntensity: 0.5,
                roughness: 0.14,
                metalness: 0.1,
            })
        );
        this.worldGroup.add(mesh);
        return {
            mesh,
            update(b) {
                mesh.position.set(b.x, -b.y, 5);
            },
        };
    }

    _createFlowerBossEntry(block, engine) {
        const THREE = this.THREE;
        const group = new THREE.Group();

        // Massive wall-to-wall glossy red sculpted coral-resin floor (500x300)
        const floorGeom = new THREE.BoxGeometry(518, 318, 28);
        applyWorldSpaceBoxUVs(floorGeom, 518, 318, 28, -9, block.y - (engine.currenty || 0), 110);
        const floorMesh = new THREE.Mesh(floorGeom, this.coralResinMat);
        floorMesh.position.set(250, -150, -12);
        floorMesh.castShadow = true;
        floorMesh.receiveShadow = true;
        group.add(floorMesh);

        // Sculpted crimson stem rising from the coral sea
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(13, 18, 48, 12), this.crimsonTinMat);
        stem.position.set(250, 20, -2);
        stem.castShadow = true;
        group.add(stem);

        // Blender-sculpted layered folded-cardstock carnivorous FlowerBoss head!
        const headGroup = new THREE.Group();
        headGroup.position.set(253, 48, 6);

        const petalMat = new THREE.MeshStandardMaterial({
            color: 0xe63a2e,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.85,
            roughness: 0.48,
        });
        const calyxMat = new THREE.MeshStandardMaterial({
            color: 0xb32018,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.9,
            roughness: 0.58,
        });
        const mawMat = new THREE.MeshStandardMaterial({ color: 0x4d0907, roughness: 0.88 });
        const toothMat = new THREE.MeshStandardMaterial({ color: 0xfdf5ec, roughness: 0.62 });

        const jawL = new THREE.Group();
        const jawR = new THREE.Group();
        const sculptedHead = this.assets ? this.assets.getModel('flowerboss_head') : null;
        if (sculptedHead) {
            for (const part of sculptedHead) {
                let mat = petalMat;
                if (part.role === 'maw') mat = mawMat;
                else if (part.role === 'calyx') mat = calyxMat;
                else if (part.role === 'teeth') mat = toothMat;
                const mesh = new THREE.Mesh(part.geometry, mat);
                mesh.castShadow = true;
                if (part.role === 'petal_l') jawL.add(mesh);
                else if (part.role === 'petal_r') jawR.add(mesh);
                else headGroup.add(mesh);
            }
            headGroup.add(jawL, jawR);
        } else {
            const maw = new THREE.Mesh(new THREE.SphereGeometry(21, 16, 12), mawMat);
            headGroup.add(maw);
        }
        group.add(headGroup);

        this.worldGroup.add(group);
        return {
            mesh: group,
            update(b, timeSec) {
                group.position.set(b.x, -b.y, 0);
                const ang = b.headwrapper ? b.headwrapper.angle : 0;
                headGroup.rotation.z = -ang * (Math.PI / 180);
                const chomp = b.headanimatetimer > 0 ? 0.24 : 0.06 * Math.sin(timeSec * 5);
                jawL.rotation.z = chomp;
                jawR.rotation.z = -chomp;
            },
        };
    }

    _createCloudBossEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();

        // Plush layered violet-rose felt/cardstock storm cloud
        const cloudGroup = new THREE.Group();
        const cloudMat = new THREE.MeshStandardMaterial({
            color: 0xb089a8,
            map: this.textures.pinkFelt,
            roughness: 0.92,
            emissive: 0x000000,
            emissiveIntensity: 0,
        });
        const puffs = [
            [-68, 8, 34], [-28, 18, 44], [22, 16, 42], [66, 6, 32], [0, -6, 36],
        ];
        for (const [px, py, pr] of puffs) {
            const sph = new THREE.Mesh(new THREE.SphereGeometry(pr, 16, 12), cloudMat);
            sph.scale.set(1.15, 0.78, 0.55);
            sph.position.set(px, py, 0);
            sph.castShadow = true;
            cloudGroup.add(sph);
        }
        group.add(cloudGroup);

        // Dramatic jagged 3D lightning bolt matching exact CloudBoss thunder hitbox (x..x+28, y..y+520)
        const boltMat = new THREE.MeshBasicMaterial({
            color: 0xfff8b0,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        const boltGroup = new THREE.Group();
        const boltCore = new THREE.Mesh(new THREE.BoxGeometry(16, 520, 6), boltMat);
        boltCore.position.set(14, -260, 4);
        const boltGlow = new THREE.Mesh(
            new THREE.BoxGeometry(34, 520, 4),
            new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0, depthWrite: false })
        );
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

                // Flash telegraph before strike
                const isFlashing = !b.tracking && b.trackingtimer > 10;
                if (isFlashing) {
                    const flash = (b.trackingtimer % 6) < 3 ? 0.65 : 0.15;
                    cloudMat.emissive.setHex(0xffe6a0);
                    cloudMat.emissiveIntensity = flash;
                } else {
                    cloudMat.emissiveIntensity = 0;
                }

                // Lightning strike visibility & alpha
                const tAlpha = b.thunderbody && b.thunderbody.visible ? b.thunderbody.alpha : 0;
                boltGroup.visible = tAlpha > 0.01;
                boltMat.opacity = tAlpha;
                boltGlow.material.opacity = tAlpha * 0.45;

                // Storm sky darkening
                if (self.cloudOverlayMesh && self.cloudOverlayMat) {
                    const dark = b.backgroundfill ? b.backgroundfill.alpha : 0;
                    self.cloudOverlayMesh.visible = dark > 0.01;
                    self.cloudOverlayMat.opacity = Math.min(0.55, dark * 0.85);
                }
            },
        };
    }

    _createRocketBossEntry() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        const bodyGroup = new THREE.Group();
        const hullMeshes = [];

        const eyeMat = new THREE.MeshStandardMaterial({
            color: 0xffa878,
            emissive: 0xff3b1f,
            emissiveIntensity: 1.6,
        });
        const grilleMat = new THREE.MeshStandardMaterial({ color: 0x3b110d, roughness: 0.72 });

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
            const box = new THREE.Mesh(new THREE.BoxGeometry(74, 76, 36), this.crimsonTinMat);
            box.castShadow = true;
            bodyGroup.add(box);
            hullMeshes.push(box);
        }

        // Blender-sculpted twisted brushed-brass propeller at rear!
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
            propGroup.add(new THREE.Mesh(new THREE.BoxGeometry(48, 7, 3), this.brassMat));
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

        // Remove meshes for blocks that scrolled away or were destroyed
        for (const [block, entry] of this.entityMeshes.entries()) {
            if (!seen.has(block)) {
                if (entry.mesh && entry.mesh.parent) {
                    entry.mesh.parent.remove(entry.mesh);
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
        const dtSec = Math.min(0.05, Math.max(0.001, (delta || 16.67) / 1000));
        this.elapsedSec += dtSec;

        // Detect world change
        const worldIdx = this._resolveWorld(engine);
        if (worldIdx !== this.activeWorld) {
            this.onLevelLoaded(engine);
        }

        // Sync vertical scroll delta to Goober's world-space VFX trails
        const curY = engine.currenty || 0;
        const scrollDelta = curY - this.lastCurrentY;
        if (scrollDelta !== 0 && this.goober) {
            this.goober.onScroll(scrollDelta);
        }
        this.lastCurrentY = curY;

        // Consume read-only cosmetic simulation events (jump, wall-slide super-jump, etc.)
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

        // Render with 2-band background Depth-of-Field blur + razor-sharp foreground plane!
        this.blurPipeline.render(
            this.farScene,
            this.midScene,
            this.fgScene,
            this.camera,
            this.environments.clearColor
        );
    }

    // Soft detach on level reload/scene transition: keeps the WebGL context &
    // procedural textures alive (zero death-reload stutter & never hits browser
    // WebGL context limits), just clears per-level meshes and hides the canvas.
    shutdown() {
        this._clearEntities();
        if (this.goober) {
            this.goober.resetForLevel();
        }
        this.setVisible(false);
    }

    disposeAll() {
        window.removeEventListener('resize', this._handleResize);
        this._clearEntities();
        if (this.goober) {
            this.goober.dispose();
            this.goober = null;
        }
        if (this.environments) {
            this.environments.dispose(this.farScene, this.midScene);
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
