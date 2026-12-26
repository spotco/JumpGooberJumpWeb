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
import DioramaGoober, { createPixarEyeTexture } from './DioramaGoober.js';

const SURFACE_ELEMENT_ID = 'gameplay-three-canvas';
const CAMERA_FOV = 30;
const CAMERA_Z = (GAME_HEIGHT / 2) / Math.tan((CAMERA_FOV * Math.PI) / 360);

// Owner Upgrade: Organic hand-cut 3D origami stone & rolling velvet-moss geometry!
// Keeps the exact straight collision boundary INTERNAL while sculpting natural faceted paper-rock
// bevels, irregular organic cliff contours, tapered rocky column undersides, and chamfered
// floating-island gem prisms so NO terrain edge looks like a rigid CAD straight line!
function buildOrganicOrigamiStoneGeometry(THREE, w, h, depth, worldX, worldY, tileW = 164, tileH = 164, seed = 1, kind = 'cliff') {
    const rng = mulberry32(seed + 77);
    const shape = new THREE.Shape();
    const hw = w * 0.5;
    const hh = h * 0.5;

    if (kind === 'island' && w >= 48 && h >= 32) {
        // Sculpted Hybrid-B floating origami gem-boulder: organic faceted cheeks tapering into
        // an asymmetric hand-folded stone keel (straight gameplay landing box stays internal!)
        const botChamferX = Math.min(24, w * 0.23) + rng() * 5.0;
        const botChamferY = Math.min(20, h * 0.36) + rng() * 4.5;
        const shL = 3.0 + rng() * 3.0;
        const shR = 3.0 + rng() * 3.0;
        const keelX = (rng() - 0.5) * w * 0.26;
        const keelDrop = 6.5 + rng() * 4.5;

        shape.moveTo(-hw + 3.5, hh - 1.5);
        shape.lineTo(0, hh - 0.5);
        shape.lineTo(hw - 3.5, hh - 1.5);
        shape.lineTo(hw + shR, hh - 10);
        shape.lineTo(hw + 1.5 - rng() * 3.5, -hh + botChamferY);
        shape.lineTo(hw - botChamferX, -hh + 1.5);
        shape.lineTo(keelX, -hh - keelDrop);
        shape.lineTo(-hw + botChamferX, -hh + 2.5);
        shape.lineTo(-hw - 1.5 + rng() * 3.5, -hh + botChamferY);
        shape.lineTo(-hw - shL, hh - 10);
        shape.closePath();
    } else if (kind === 'timber' && w >= 60) {
        // Hand-hewn gnarled tree-limb bridge (Astra P0.1): gentle organic camber/bowing, uneven
        // staggered bark undersides, softened shoulders & split natural broken-wood ends!
        const segs = Math.max(5, Math.min(12, Math.round(w / 28)));
        const endJagL = 6.5 + rng() * 3.5;
        const endJagR = 6.0 + rng() * 4.0;
        const camber = (rng() > 0.5 ? 1 : -1) * 2.2;
        shape.moveTo(-hw - 3.0, hh - 3.5);
        shape.lineTo(-hw + 5.0, hh - 0.5);
        for (let i = 1; i < segs; i++) {
            const t = i / segs;
            const tx = -hw + t * w;
            const bow = Math.sin(t * Math.PI) * camber * 0.55;
            const ty = hh + bow + Math.sin(i * 2.3 + seed) * 2.4 - 0.8;
            shape.lineTo(tx, ty);
        }
        shape.lineTo(hw - 4.0, hh - 0.8);
        shape.lineTo(hw + endJagR * 0.85, hh * 0.42);
        shape.lineTo(hw - 2.2, hh * 0.02);
        shape.lineTo(hw + endJagR, -hh * 0.46);
        shape.lineTo(hw - 5.0, -hh + 1.5);
        for (let i = segs - 1; i >= 1; i--) {
            const t = i / segs;
            const tx = -hw + t * w;
            const bow = Math.sin(t * Math.PI) * camber;
            const knot = Math.cos(i * 2.7 + seed) * 3.6 + (i % 3 === 1 ? -2.4 : 1.0);
            shape.lineTo(tx, -hh + bow + knot);
        }
        shape.lineTo(-hw - endJagL * 0.7, -hh + 2.5);
        shape.lineTo(-hw + 3.0, -hh * 0.26);
        shape.lineTo(-hw - endJagL, hh * 0.18);
        shape.closePath();
    } else if (kind === 'column') {
        // Organic fractured origami basalt pillar (Astra P0.1): keep active slide face gently
        // beveled (~3px) while sculpting dramatic stepped rock shoulders & asymmetric fractured
        // crystal bottom point on the non-contact side so NO pillar looks like an extrusion!
        const stepsY = Math.max(5, Math.min(14, Math.round(h / 32)));
        const leftIsContact = worldX > 250;
        const jagL = leftIsContact ? 2.8 : 7.8;
        const jagR = leftIsContact ? 7.8 : 2.8;
        const keelX = (leftIsContact ? 0.18 : -0.18) * w;
        const keelDrop = 11.5 + rng() * 6.0;

        shape.moveTo(-hw + 3.0, hh - 1.5);
        shape.lineTo(hw - 3.0, hh - 1.5);
        for (let i = 1; i < stepsY; i++) {
            const t = i / stepsY;
            const ty = hh - t * (h - 10);
            const shoulder = Math.sin(t * Math.PI * 2.4 + seed) * jagR + (rng() - 0.45) * (jagR * 0.7);
            shape.lineTo(hw + shoulder, ty);
        }
        shape.lineTo(hw - Math.min(12, w * 0.22), -hh + 6);
        shape.lineTo(keelX, -hh - keelDrop);
        shape.lineTo(-hw + Math.min(12, w * 0.22), -hh + 6);
        for (let i = stepsY - 1; i >= 1; i--) {
            const t = i / stepsY;
            const ty = hh - t * (h - 10);
            const shoulder = Math.cos(t * Math.PI * 2.2 + seed) * jagL + (rng() - 0.45) * (jagL * 0.7);
            shape.lineTo(-hw - shoulder, ty);
        }
        shape.closePath();
    } else {
        // Organic hand-cut folded-paper cliff / terrace: bold macro rock shoulders interspersed
        // with smaller fractured origami facets (straight gameplay boundary stays internal!)
        const stepsY = Math.max(4, Math.min(12, Math.round(h / 32)));
        const jagAmp = 8.2;

        shape.moveTo(-hw + 3.0, hh - 1.5);
        shape.lineTo(hw - 3.0, hh - 1.5);
        for (let i = 1; i < stepsY; i++) {
            const t = i / stepsY;
            const ty = hh - t * h;
            const macro = Math.sin(t * Math.PI * 2.1 + seed) * jagAmp;
            const micro = (rng() - 0.45) * 5.2;
            shape.lineTo(hw + macro + micro, ty);
        }
        shape.lineTo(hw - 4.0, -hh);
        const stepsX = Math.max(2, Math.min(8, Math.round(w / 52)));
        for (let i = 1; i < stepsX; i++) {
            const tx = hw - (i / stepsX) * w;
            const jy = Math.sin(i * 2.1 + seed) * 4.5 + (rng() - 0.5) * 4.0;
            shape.lineTo(tx, -hh + jy);
        }
        shape.lineTo(-hw + 4.0, -hh);
        for (let i = stepsY - 1; i >= 1; i--) {
            const t = i / stepsY;
            const ty = hh - t * h;
            const macro = Math.cos(t * Math.PI * 2.0 + seed) * jagAmp;
            const micro = (rng() - 0.45) * 5.2;
            shape.lineTo(-hw - (macro + micro), ty);
        }
        shape.closePath();
    }

    const bevelSz = kind === 'column' ? 2.4 : 3.2;
    const bevelThk = kind === 'column' ? 2.8 : 3.8;
    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(4, depth - bevelThk * 2),
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: bevelSz,
        bevelThickness: bevelThk,
    });
    // Center along Z so front beveled face aligns cleanly at z = +depth/2
    geom.translate(0, 0, -(depth - bevelThk * 2) * 0.5);
    geom.computeVertexNormals();
    applyWorldSpaceBoxUVs(geom, w, h, depth, worldX, worldY, tileW, tileH);
    return geom;
}

// Soft continuous needle-felted wool moss blanket (Astra Blueprint #3A):
// Replaces bumpy broccoli extrusions with a smooth, gently undulating, softly compressed
// wool-felt cushion with rounded tapered endpoints and shallow organic waves!
function buildOrganicMossCapGeometry(THREE, sw, padHeight, depth, worldX, seed = 1) {
    const rng = mulberry32(seed + 511);
    const overhangL = 3.2 + rng() * 2.2;
    const overhangR = 3.2 + rng() * 2.2;
    const xL = -sw * 0.5 - overhangL;
    const xR = sw * 0.5 + overhangR;
    const span = xR - xL;
    const segs = Math.max(8, Math.min(28, Math.round(span / 16)));
    const shape = new THREE.Shape();

    // Softly tucked rounded wool blanket edge on left
    shape.moveTo(xL, -padHeight * 0.58);
    shape.quadraticCurveTo(xL - 1.2, -padHeight * 0.12, xL + 4.5, 0.8);

    // Broad, shallow, gentle rolling wool blanket crown (~1.0-2.4px, NEVER lumpy broccoli!)
    const freq = 1.6 + (seed % 3) * 0.65;
    for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const tx = xL + t * span;
        const endTaper = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 4.5) * Math.PI * 0.5);
        const wave = (1.1 + Math.sin(t * Math.PI * freq + seed) * 0.85 + Math.sin(t * Math.PI * 3.2 + seed) * 0.35) * (0.45 + 0.55 * endTaper);
        shape.lineTo(tx, Math.max(0.3, wave));
    }

    // Softly rounded wool blanket edge on right
    shape.quadraticCurveTo(xR + 1.2, -padHeight * 0.12, xR, -padHeight * 0.60);

    // Shallow, soft continuous felted underside (60% reduced clump depth — ZERO sharp triangles!)
    for (let i = segs - 1; i >= 1; i--) {
        const t = i / segs;
        const tx = xL + t * span;
        const softWave = Math.sin(t * Math.PI * (2.6 + (seed % 3)) + seed * 0.8) * 1.8;
        const droop = -padHeight * 0.78 - Math.abs(softWave) - 0.6;
        shape.lineTo(tx, droop);
    }
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(4, depth - 3.0),
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 1.5,
        bevelThickness: 1.8,
    });
    geom.translate(0, 0, -(depth - 3.0) * 0.5);
    geom.computeVertexNormals();
    applyWorldSpaceBoxUVs(geom, span, padHeight + 6, depth, worldX, 0, 58, 58);
    return geom;
}

// Organic scalloped wavy brim for bracket-fungus platforms (Astra P0.1: replaces flat rectangular cream fascia!)
function buildOrganicFungusBrimGeometry(THREE, w, depth, worldX, seed = 1) {
    const rng = mulberry32(seed + 809);
    const hw = w * 0.5 + 3.0;
    const segs = 10;
    const shape = new THREE.Shape();

    shape.moveTo(-hw, -4.5);
    shape.quadraticCurveTo(-hw - 1.5, 0.5, -hw + 6, 1.4);
    for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const tx = -hw + t * hw * 2;
        const wave = 0.6 + Math.sin(t * Math.PI * 3.5 + seed) * 1.4 + Math.cos(t * Math.PI * 7.0) * 0.7;
        shape.lineTo(tx, wave);
    }
    shape.quadraticCurveTo(hw + 1.5, 0.5, hw, -4.8);
    for (let i = segs - 1; i >= 1; i--) {
        const t = i / segs;
        const tx = -hw + t * hw * 2;
        const thick = 4.2 + Math.abs(Math.sin(t * Math.PI * 4.0 + seed)) * 3.8 + rng() * 1.2;
        shape.lineTo(tx, -thick);
    }
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(4, depth - 3.2),
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 1.6,
        bevelThickness: 2.0,
    });
    geom.translate(0, 0, -(depth - 3.2) * 0.5);
    geom.computeVertexNormals();
    applyWorldSpaceBoxUVs(geom, w + 6, 12, depth, worldX, 0, 80, 80);
    return geom;
}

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
        this.extremeFgScene = null;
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
        this.hideSpeechCards = false;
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

        // Miniature macro PerspectiveCamera (FOV 30, camZ ~970.33) locked 1:1 to Phaser logical coords at z = 0!
        const aspect = GAME_WIDTH / GAME_HEIGHT;
        this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 40, 14000);
        this.camera.position.set(GAME_WIDTH / 2, -GAME_HEIGHT / 2, CAMERA_Z);
        this.camera.lookAt(GAME_WIDTH / 2, -GAME_HEIGHT / 2, 0);

        this.farScene = new THREE.Scene();
        this.midScene = new THREE.Scene();
        this.nearScene = new THREE.Scene();
        this.extremeFgScene = new THREE.Scene();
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
        this.environments = new DioramaEnvironments(THREE, this.textures, this.assets, CAMERA_Z);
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

    // Unified Pixar Miniature Studio Lighting Rig (Astra Blueprint #1C & #3E):
    // Strong warm soft upper-left studio key + restrained cool atmosphere fill + crisp golden-green
    // backlight rim -> delivers genuine ~150-luma crown-to-belly Pixar modeling on Goober & craft forms!
    _addLighting(targetScene, castShadows) {
        const THREE = this.THREE;
        const isHarness = Boolean(document.getElementById('e2e-results'));

        const hemi = new THREE.HemisphereLight(0xb8ecef, 0x0d222b, 0.62);
        targetScene.add(hemi);

        const key = new THREE.DirectionalLight(0xffebc7, 2.75);
        key.position.set(-125, 195, 380);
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
            key.shadow.radius = 2.6;
        }
        targetScene.add(key);
        targetScene.add(key.target);

        // Restrained cool atmospheric fill from right (keeps belly shadows velvety & rich!)
        const fill = new THREE.DirectionalLight(0x6dd6de, 0.38);
        fill.position.set(520, -120, 290);
        targetScene.add(fill);

        // Gentle warm amber lantern bounce from below
        const bounce = new THREE.DirectionalLight(0xffb858, 0.22);
        bounce.position.set(220, -490, 240);
        targetScene.add(bounce);

        // Warm chartreuse-teal silhouette rim light catching Goober's crown & fuzzy wool moss fibers!
        const rim = new THREE.DirectionalLight(0xd2f5bc, 0.56);
        rim.position.set(360, 80, -180);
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

        // Lanternroot x Moonpetal Hybrid B World 1 Authentic Handcrafted Paper & Wool-Felt Materials!
        // (Astra Blueprint #3: heavy matte cotton cardstock, soft needle-felted wool, matte kraft bark!)
        this.lrSlateMat = new THREE.MeshStandardMaterial({
            color: 0xa2b2c4,
            roughness: 0.96,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.22, 0.22),
            emissive: 0x060c14,
            emissiveIntensity: 0.03,
        });
        this.lrMossMat = new THREE.MeshStandardMaterial({
            color: 0xc2d8c2,
            roughness: 0.97,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.20, 0.20),
            emissive: 0x071a12,
            emissiveIntensity: 0.07,
        });
        this.lrMossWarmLipMat = new THREE.MeshStandardMaterial({
            color: 0x7aa468,
            roughness: 0.95,
            metalness: 0.0,
            emissive: 0x16220c,
            emissiveIntensity: 0.08,
        });
        this.lrBarkMat = new THREE.MeshStandardMaterial({
            color: 0xd4bba4,
            roughness: 0.94,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.36, 0.36),
            emissive: 0x120a05,
            emissiveIntensity: 0.06,
        });
        this.lrGillsMat = new THREE.MeshStandardMaterial({
            color: 0xedd3a4,
            roughness: 0.90,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.48, 0.48),
            emissive: 0x3b220c,
            emissiveIntensity: 0.14,
        });
        this.lrFungusRimMat = new THREE.MeshStandardMaterial({
            color: 0xebd7b2,
            bumpMap: this.textures.paperBump,
            bumpScale: 0.18,
            roughness: 0.90,
            metalness: 0.0,
            emissive: 0x261a0b,
            emissiveIntensity: 0.10,
        });
        // Natural matte hand-wrapped twine / kraft-paper binding around timber bridges
        this.lrCopperWireMat = new THREE.MeshStandardMaterial({
            color: 0xa4805a,
            roughness: 0.84,
            metalness: 0.06,
            emissive: 0x1a0e06,
            emissiveIntensity: 0.05,
        });
        // Subtle cool-slate vertical wall-slide bevel ONLY on exposed standalone climb columns
        this.lrWallBevelMat = new THREE.MeshStandardMaterial({
            color: 0x4d647a,
            roughness: 0.82,
            metalness: 0.0,
            emissive: 0x162834,
            emissiveIntensity: 0.20,
        });

        // Legacy compatibility materials for Worlds 2 & 3
        const makeStoneMat = (fallbackHex) => new THREE.MeshStandardMaterial({
            color: fallbackHex,
            roughness: 0.90,
            metalness: 0.0,
            normalScale: new THREE.Vector2(0.32, 0.32),
            emissive: 0x000000,
        });
        this.stoneOtherMats = {
            2: makeStoneMat(0x6a7896),
            3: makeStoneMat(0x555d73),
        };
        this.wallBackingMat = new THREE.MeshStandardMaterial({
            color: 0x182230,
            roughness: 0.92,
            metalness: 0.0,
        });
        this.wallTopRimMats = {
            1: new THREE.MeshStandardMaterial({ color: 0x4b9376, roughness: 0.88, metalness: 0.0 }),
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
        if (!this.assets) return;
        const THREE = this.THREE;

        const bindPbr = (mat, albKey, nrmKey, nrmScale = 0.80, emissiveBoost = 0.0) => {
            if (!mat) return;
            const alb = this.assets.getTex(albKey);
            const nrm = this.assets.getTex(nrmKey);
            if (alb) {
                mat.map = alb;
                if (emissiveBoost > 0) {
                    mat.emissive.setHex(0xffffff);
                    mat.emissiveMap = alb;
                    mat.emissiveIntensity = emissiveBoost;
                }
                if (nrm) {
                    mat.normalMap = nrm;
                    mat.normalScale = new THREE.Vector2(nrmScale, nrmScale);
                }
                mat.needsUpdate = true;
            }
        };

        // World 1 Hybrid B Lanternroot x Moonpetal craft PBR bindings
        bindPbr(this.lrSlateMat, 'lr_slate_albedo', 'lr_slate_normal', 0.85, 0.15);
        bindPbr(this.lrMossMat, 'lr_moss_albedo', 'lr_moss_normal', 0.68, 0.20);
        bindPbr(this.lrBarkMat, 'lr_bark_albedo', 'lr_bark_normal', 0.78, 0.18);
        bindPbr(this.lrGillsMat, 'lr_gills_albedo', 'lr_gills_normal', 0.90, 0.20);

        for (const w of [2, 3]) {
            const alb = this.assets.getTex(`stone_w${w}_albedo`);
            const nrm = this.assets.getTex(`stone_w${w}_normal`);
            if (alb && this.stoneOtherMats[w]) {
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
            this.environments.build(worldIdx, this.farScene, this.midScene, this.nearScene, this.extremeFgScene);
            if (this.blurPipeline) {
                this.blurPipeline.setShadowColor(worldIdx === 1 ? 0x071a22 : 0x463052);
            }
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

    // Helper: attach a crisp Nano Banana craft prop cutout (e.g. toadstools, post lantern, lotus bud,
    // shelf fungi, dangling roots) onto a terrain block, with automatic texture refresh on async load!
    _addTerrainPropCutout(group, disposables, propBindings, {
        texKey,
        x,
        y,
        z = 2.0,
        w = 28,
        h = 28,
        flipX = false,
        rotZ = 0,
        tint = 0xffffff,
        glowSize = 0,
        glowOpacity = 0.0,
        glowColor = 0xffdd88,
        glowYOff = 0,
    }) {
        const THREE = this.THREE;
        const tex = this.assets ? this.assets.getTex(texKey) : null;
        const mat = new THREE.MeshBasicMaterial({
            color: tint,
            map: tex || null,
            transparent: true,
            opacity: tex ? 1.0 : 0.0,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
        });
        const geom = new THREE.PlaneGeometry(w, h);
        if (flipX) {
            const uv = geom.attributes.uv;
            for (let i = 0; i < uv.count; i++) {
                uv.setX(i, 1.0 - uv.getX(i));
            }
            uv.needsUpdate = true;
        }
        disposables.push(mat, geom);
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(x, y, z);
        mesh.rotation.z = rotZ;
        group.add(mesh);
        propBindings.push({ mat, texKey });

        if (glowSize > 0 && glowOpacity > 0) {
            const gMat = new THREE.SpriteMaterial({
                map: this.textures.warmLampGlow,
                color: glowColor,
                transparent: true,
                opacity: glowOpacity,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                toneMapped: false,
            });
            disposables.push(gMat);
            const sp = new THREE.Sprite(gMat);
            sp.position.set(x, y + glowYOff, z - 0.6);
            sp.scale.set(glowSize, glowSize, 1);
            group.add(sp);

            // Physical lighting consequence (Astra P0-3): warm amber bounce light pool + dark contact
            // shadow painted directly onto the moss/stone ledge beneath every lantern & toadstool!
            if (y > 0 && y < 26) {
                const poolMat = new THREE.SpriteMaterial({
                    map: this.textures.warmLampGlow,
                    color: 0xffba48,
                    transparent: true,
                    opacity: Math.min(0.32, glowOpacity * 0.62),
                    depthWrite: false,
                    blending: THREE.AdditiveBlending,
                    toneMapped: false,
                });
                disposables.push(poolMat);
                const pool = new THREE.Sprite(poolMat);
                pool.position.set(x, -1.5, 2.75);
                pool.scale.set(glowSize * 1.12, glowSize * 0.34, 1);
                group.add(pool);

                const baseShdMat = new THREE.MeshBasicMaterial({
                    map: this.textures.contactShadow,
                    transparent: true,
                    opacity: 0.52,
                    depthWrite: false,
                    toneMapped: false,
                });
                disposables.push(baseShdMat);
                const baseShd = new THREE.Mesh(this._sharedGeoms.unitPlane, baseShdMat);
                baseShd.scale.set(w * 0.82, 4.6, 1);
                baseShd.position.set(x, -0.6, 2.55);
                group.add(baseShd);
            }
        }
        return mesh;
    }

    // Soft needle-felted wool moss blanket + backlit fuzzy stray wool fiber silhouette strip
    // (Astra Blueprint #3A: continuous felted wool cushion + real fuzzy wool hairs along top rim,
    // softly tapered at both ends so ZERO rectangular carpet cutoffs ever appear!)
    _addVelvetMossTopCaps(group, disposables, propBindings, block, layout, depth, zOff, {
        padHeight = 6.2,
        capMat = null,
        patchy = false,
        seed = 1,
    } = {}) {
        const THREE = this.THREE;
        const mossStripTex = this.assets ? this.assets.getTex('lr_moss_cap_strip') : null;
        const rng = mulberry32(seed + 409);

        const addWoolBlanket = (p0, p1, hScale, cSeed) => {
            const pw = p1 - p0;
            if (pw < 8) return;
            const pcx = (p0 + p1) * 0.5;
            const padGeom = buildOrganicMossCapGeometry(THREE, pw, padHeight * hScale, depth + 2.8, block.x + p0, cSeed);
            disposables.push(padGeom);
            const padMesh = new THREE.Mesh(padGeom, capMat || this.lrMossMat);
            padMesh.position.set(pcx, 0.25, -depth * 0.5 + 0.85 + zOff);
            padMesh.castShadow = true;
            padMesh.receiveShadow = true;
            group.add(padMesh);

            // Backlit fuzzy needle-felted wool silhouette ribbon hugging the rolling blanket top!
            // Built with gentle horizontal wave & tapered rounded endpoints so fuzzy hairs shine naturally!
            if (pw >= 14) {
                const segs = Math.max(8, Math.min(24, Math.round(pw / 14)));
                const fuzzH = Math.max(13, padHeight * hScale * 2.45);
                const fuzzW = pw + 7.0;
                const fuzzGeom = new THREE.PlaneGeometry(fuzzW, fuzzH, segs, 1);
                const pos = fuzzGeom.attributes.position;
                const uv = fuzzGeom.attributes.uv;
                const cols = new Float32Array(pos.count * 3);
                const uOff = rng() * 0.65;
                const uSpan = Math.min(1.0, fuzzW / 138);
                for (let i = 0; i < pos.count; i++) {
                    const lx = pos.getX(i);
                    const ly = pos.getY(i);
                    const t = (lx + fuzzW * 0.5) / fuzzW; // 0..1 left->right
                    const endCurve = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 4.5) * Math.PI * 0.5);
                    // Taper thickness gently down at both ends -> soft rounded felted wool pillow ends!
                    const waveY = Math.sin(t * Math.PI * (1.8 + (cSeed % 3) * 0.6) + cSeed) * 1.1;
                    pos.setY(i, ly * (0.45 + 0.55 * endCurve) + waveY);
                    uv.setX(i, uOff + t * uSpan);
                    // Subtle warm backlit sheen on upper edge fibers
                    const bright = ly > 0 ? (0.98 + 0.08 * endCurve) : 0.84;
                    cols[i * 3] = bright;
                    cols[i * 3 + 1] = bright;
                    cols[i * 3 + 2] = bright * 0.96;
                }
                fuzzGeom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
                pos.needsUpdate = true;
                uv.needsUpdate = true;

                const fuzzMat = new THREE.MeshBasicMaterial({
                    color: 0xf4f8ec,
                    vertexColors: true,
                    map: mossStripTex || null,
                    transparent: true,
                    opacity: mossStripTex ? 0.96 : 0.0,
                    depthWrite: false,
                    toneMapped: false,
                });
                disposables.push(fuzzGeom, fuzzMat);
                propBindings.push({ mat: fuzzMat, texKey: 'lr_moss_cap_strip' });
                const fuzzMesh = new THREE.Mesh(fuzzGeom, fuzzMat);
                fuzzMesh.position.set(pcx, -padHeight * hScale * 0.16 + 1.6, 2.55 + zOff);
                group.add(fuzzMesh);
            }

            // Narrow dark occlusion seam beneath the wool felt blanket anchoring it into cardstock rock!
            const skMat = new THREE.MeshBasicMaterial({
                map: this.textures.contactShadow,
                transparent: true,
                opacity: 0.48,
                depthWrite: false,
                toneMapped: false,
            });
            disposables.push(skMat);
            const skirt = new THREE.Mesh(this._sharedGeoms.unitPlane, skMat);
            skirt.scale.set(pw + 6, 7.5, 1);
            skirt.position.set(pcx, -padHeight * hScale - 0.8, 2.25 + zOff);
            group.add(skirt);
        };

        for (const [s0, s1] of layout.exposedTopSpans) {
            const sw = s1 - s0;
            if (sw < 6) continue;

            if (patchy && sw >= 68) {
                // Asymmetric soft wool moss blankets on handmade bark-paper bridges
                const patches = sw >= 175
                    ? [[s0 + 8, s0 + sw * 0.44, 0.92], [s0 + sw * 0.60, s0 + sw - 10, 0.80]]
                    : [[s0 + 10, s0 + sw * 0.68, 0.86]];
                patches.forEach(([p0, p1, hs], idx) => {
                    addWoolBlanket(p0, p1, hs, seed + idx * 71 + Math.round(p0));
                });
                continue;
            }

            // Continuous, soft needle-felted wool blanket (NO segmented pillow breaks!)
            addWoolBlanket(s0 + 1.5, s1 - 1.5, 1.0, seed + Math.round(s0));
        }
    }

    // Astra-approved World 1 Hybrid B 4-type terrain classifier (presentation-only, zero physics change!)
    _classifyWorld1WallType(block, worldY) {
        const w = Math.max(2, block.w);
        const h = Math.max(2, block.h);
        const x = block.x;

        const near = (a, b, tol = 3) => Math.abs(a - b) <= tol;
        if (
            (near(x, 108) && near(worldY, 91) && near(w, 90) && near(h, 57)) ||
            (near(x, 118) && near(worldY, -110) && near(w, 91) && near(h, 52))
        ) {
            return 'fungus';
        }
        if (h <= 38 && w >= 85) {
            return 'timber';
        }
        if (h >= 160 && w <= 78) {
            return 'column';
        }
        if (w >= 62 && w <= 116 && h >= 40 && h <= 72 && x > 42 && x + w < 458) {
            const hash = Math.abs(Math.round(x * 13 + worldY * 7)) % 3;
            if (hash === 1 && !(near(x, 252) && near(worldY, 176)) && !(near(x, 262) && near(worldY, -214))) {
                return 'fungus';
            }
        }
        return 'origami';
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
        const depth = 24;
        const zOff = layout.microZ;
        const worldY = block.y - (engine.currenty || 0);
        const group = new THREE.Group();
        const disposables = [];
        const propBindings = [];

        if (this.activeWorld === 1) {
            const variant = this._classifyWorld1WallType(block, worldY);
            const seed = Math.abs(Math.round(block.x * 19 + worldY * 31 + w * 7 + h * 11)) + 7;
            const rng = mulberry32(seed);

            if (variant === 'fungus') {
                // =============================================================
                // TYPE 2: SCULPTED MULTI-LOBE HANDCRAFTED BRACKET-FUNGUS PLATFORM!
                // Uses organic scalloped wavy fungus-cap brim (ZERO flat rectangular pale fascia!)
                // + rolling velvet moss cap + sculpted Nano Banana pleated bracket-fungus lobes!
                // =============================================================
                const topDeckGeom = buildOrganicFungusBrimGeometry(THREE, w, depth, block.x, seed);
                disposables.push(topDeckGeom);
                const topDeck = new THREE.Mesh(topDeckGeom, this.lrFungusRimMat);
                topDeck.position.set(w * 0.5, -1.2, -depth * 0.5 + zOff);
                topDeck.castShadow = true;
                topDeck.receiveShadow = true;
                group.add(topDeck);

                // Plush organic mossy cushion nestled softly atop the wavy bracket-fungus cap!
                this._addVelvetMossTopCaps(group, disposables, propBindings, block, layout, depth * 0.92, zOff + 0.4, {
                    padHeight: 4.8,
                    seed: seed + 31,
                });

                // Sculpted handcrafted multi-lobe bracket-fungus front artwork filling the full w x h footprint!
                this._addTerrainPropCutout(group, disposables, propBindings, {
                    texKey: 'lr_fungus_platform_body',
                    x: w * 0.5,
                    y: -h * 0.55,
                    z: 1.6 + zOff,
                    w: w * 1.14,
                    h: h * 1.16,
                    flipX: worldY < 0,
                    tint: 0xf7efe0,
                });

                // Subtle warm amber bounce glow radiating gently beneath the organic pleated lobes
                const gillGlowMat = new THREE.SpriteMaterial({
                    map: this.textures.warmLampGlow,
                    color: 0xffc864,
                    transparent: true,
                    opacity: 0.22,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending,
                    toneMapped: false,
                });
                disposables.push(gillGlowMat);
                const gillGlow = new THREE.Sprite(gillGlowMat);
                gillGlow.position.set(w * 0.5, -h * 0.56, -4.0 + zOff);
                gillGlow.scale.set(w * 1.02, h * 1.0, 1);
                group.add(gillGlow);

                if (w >= 72) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_post_lantern',
                        x: w * 0.22,
                        y: 13.5,
                        z: -3.0 + zOff,
                        w: 19,
                        h: 34,
                        glowSize: 42,
                        glowOpacity: 0.42,
                        glowYOff: 4,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: w * 0.34,
                        y: 6.5,
                        z: -2.0 + zOff,
                        w: 16,
                        h: 18,
                        glowSize: 22,
                        glowOpacity: 0.25,
                    });
                }
            } else if (variant === 'timber') {
                const logGeom = buildOrganicOrigamiStoneGeometry(THREE, w, h, depth, block.x, worldY, 132, 68, seed, 'timber');
                disposables.push(logGeom);
                const logMesh = new THREE.Mesh(logGeom, this.lrBarkMat);
                logMesh.position.set(w * 0.5, -h * 0.5, -depth * 0.5 + zOff);
                logMesh.castShadow = true;
                logMesh.receiveShadow = true;
                group.add(logMesh);

                for (const side of [-1, 1]) {
                    const capGeom = new THREE.BoxGeometry(3.2, h * 0.72, depth * 0.78);
                    disposables.push(capGeom);
                    const cap = new THREE.Mesh(capGeom, this.lrBarkMat);
                    cap.position.set(side < 0 ? -0.8 : w + 0.8, -h * 0.54, -depth * 0.52 + zOff);
                    group.add(cap);
                }

                const wrapPositions = w >= 220 ? [0.16, 0.48, 0.84] : [0.22, 0.78];
                for (const wf of wrapPositions) {
                    const wx = w * wf;
                    for (const dx of [-2.4, 2.4]) {
                        const wireGeom = new THREE.BoxGeometry(1.7, h + 1.6, depth + 2.6);
                        disposables.push(wireGeom);
                        const wire = new THREE.Mesh(wireGeom, this.lrCopperWireMat);
                        wire.position.set(wx + dx, -h * 0.5, -depth * 0.5 + 0.2 + zOff);
                        wire.rotation.z = (dx > 0 ? 0.045 : -0.055);
                        wire.castShadow = true;
                        group.add(wire);
                    }
                }

                // Patchy velvet moss tufts on walnut timber (so bark & copper wire show through!)
                this._addVelvetMossTopCaps(group, disposables, propBindings, block, layout, depth, zOff, {
                    padHeight: 5.2,
                    stripH: 14,
                    warmGraze: true,
                    patchy: true,
                    seed,
                });

                const fernSlots = w >= 220 ? [0.24, 0.56, 0.80] : [0.30, 0.72];
                fernSlots.forEach((ff, idx) => {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_fern_single',
                        x: w * ff,
                        y: -h - 4.5,
                        z: -5.0 + zOff,
                        w: 28,
                        h: 28,
                        flipX: idx % 2 === 1,
                        rotZ: idx % 2 === 0 ? 2.55 : -2.55,
                        tint: 0x7cb6b5,
                    });
                });

                const isSummit = worldY < -1200;
                if (isSummit) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_post_lantern',
                        x: 24,
                        y: 16,
                        z: -3.5 + zOff,
                        w: 22,
                        h: 38,
                        glowSize: 54,
                        glowOpacity: 0.52,
                        glowYOff: 5,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_post_lantern',
                        x: w - 24,
                        y: 16,
                        z: -3.5 + zOff,
                        w: 22,
                        h: 38,
                        flipX: true,
                        glowSize: 54,
                        glowOpacity: 0.52,
                        glowYOff: 5,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: 48,
                        y: 8,
                        z: -2.2 + zOff,
                        w: 20,
                        h: 22,
                        glowSize: 28,
                        glowOpacity: 0.30,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: w - 48,
                        y: 8,
                        z: -2.2 + zOff,
                        w: 18,
                        h: 20,
                        flipX: true,
                        glowSize: 26,
                        glowOpacity: 0.28,
                    });
                } else {
                    const mushSlots = w >= 220 ? [0.20, 0.78] : [0.35];
                    mushSlots.forEach((mf, idx) => {
                        this._addTerrainPropCutout(group, disposables, propBindings, {
                            texKey: 'lr_prop_toadstools',
                            x: w * mf,
                            y: 8.5,
                            z: -2.4 + zOff,
                            w: 20,
                            h: 22,
                            flipX: idx % 2 === 1,
                            glowSize: 28,
                            glowOpacity: 0.28,
                        });
                    });
                }
            } else if (variant === 'column') {
                const colGeom = buildOrganicOrigamiStoneGeometry(THREE, w, h, depth, block.x, worldY, 148, 168, seed, 'column');
                disposables.push(colGeom);
                const colMesh = new THREE.Mesh(colGeom, this.lrSlateMat);
                colMesh.position.set(w * 0.5, -h * 0.5, -depth * 0.5 + zOff);
                colMesh.castShadow = true;
                colMesh.receiveShadow = true;
                group.add(colMesh);

                this._addVelvetMossTopCaps(group, disposables, propBindings, block, layout, depth, zOff, {
                    padHeight: 6.0,
                    stripH: 15,
                    warmGraze: true,
                    seed,
                });

                if (w >= 34) {
                    // Tuck curling roots & shelf-fungi naturally across pillar edges (not pasted dead-center!)
                    const sideFlip = rng() > 0.5;
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_root_a',
                        x: sideFlip ? w * 0.72 : w * 0.28,
                        y: -Math.min(72, h * 0.24),
                        z: 3.6 + zOff,
                        w: Math.min(28, w * 0.72),
                        h: 34,
                        tint: 0xb89c84,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_shelf_fungi',
                        x: sideFlip ? 4.0 : w - 4.0,
                        y: -h * 0.54,
                        z: 3.7 + zOff,
                        w: Math.min(26, w * 0.68),
                        h: 24,
                        flipX: !sideFlip,
                    });
                }
            } else {
                const isFloatingShape = (w >= 48 && w <= 130 && h >= 34 && h <= 82 && block.x > 25 && block.x + w < 475);
                const tileW = h >= 140 ? 176 : 158;
                const tileH = h >= 140 ? 188 : 158;
                const rockGeom = buildOrganicOrigamiStoneGeometry(
                    THREE, w, h, depth, block.x, worldY, tileW, tileH, seed,
                    isFloatingShape ? 'island' : 'cliff'
                );
                disposables.push(rockGeom);
                const rockMesh = new THREE.Mesh(rockGeom, this.lrSlateMat);
                rockMesh.position.set(w * 0.5, -h * 0.5, -depth * 0.5 + zOff);
                rockMesh.castShadow = true;
                rockMesh.receiveShadow = true;
                group.add(rockMesh);

                this._addVelvetMossTopCaps(group, disposables, propBindings, block, layout, depth, zOff, {
                    padHeight: 6.4,
                    stripH: h <= 65 ? 16.5 : 19.5,
                    warmGraze: true,
                    seed,
                });

                const isGroundFloor = (w >= 400 && worldY >= 400);
                const isRightStep1 = (Math.abs(block.x - 329) <= 4 && Math.abs(worldY - 353) <= 4);
                const isRightStep2 = (Math.abs(block.x - 406) <= 4 && Math.abs(worldY - 257) <= 4);
                const isLeftStub = (block.x < 10 && Math.abs(worldY - 369) <= 4);
                const isFloatingIsland = (w >= 62 && w <= 115 && h >= 42 && h <= 72 && block.x > 40 && block.x + w < 460);

                if (isGroundFloor) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_post_lantern',
                        x: 68,
                        y: 17,
                        z: -3.2 + zOff,
                        w: 22,
                        h: 38,
                        glowSize: 52,
                        glowOpacity: 0.48,
                        glowYOff: 4,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: 118,
                        y: 9,
                        z: -2.5 + zOff,
                        w: 24,
                        h: 26,
                        glowSize: 32,
                        glowOpacity: 0.32,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_post_lantern',
                        x: 306,
                        y: 16.5,
                        z: -3.2 + zOff,
                        w: 22,
                        h: 38,
                        flipX: true,
                        glowSize: 54,
                        glowOpacity: 0.52,
                        glowYOff: 4,
                    });
                } else if (isRightStep1) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_lotus_bud',
                        x: 36,
                        y: 9.5,
                        z: -2.4 + zOff,
                        w: 26,
                        h: 18,
                        glowSize: 34,
                        glowOpacity: 0.36,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_post_lantern',
                        x: 56,
                        y: 16.5,
                        z: -3.2 + zOff,
                        w: 20,
                        h: 35,
                        glowSize: 48,
                        glowOpacity: 0.48,
                        glowYOff: 4,
                    });
                    // Organic tucked woodland fern softening the vertical cliff-step corner!
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_fern_single',
                        x: -3.5,
                        y: -24,
                        z: 2.8 + zOff,
                        w: 28,
                        h: 28,
                        rotZ: 0.52,
                        tint: 0x6ea69e,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_shelf_fungi',
                        x: 2.0,
                        y: -64,
                        z: 3.8 + zOff,
                        w: 26,
                        h: 24,
                        flipX: true,
                    });
                } else if (isRightStep2) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_lotus_bud',
                        x: 26,
                        y: 9.5,
                        z: -2.4 + zOff,
                        w: 28,
                        h: 19,
                        glowSize: 38,
                        glowOpacity: 0.40,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: 56,
                        y: 9.0,
                        z: -2.4 + zOff,
                        w: 19,
                        h: 21,
                        flipX: true,
                        glowSize: 28,
                        glowOpacity: 0.30,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_root_b',
                        x: 3.0,
                        y: -36,
                        z: 3.6 + zOff,
                        w: 24,
                        h: 32,
                        tint: 0xb29a86,
                    });
                } else if (isLeftStub) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: w - 16,
                        y: 8.5,
                        z: -2.4 + zOff,
                        w: 20,
                        h: 22,
                        glowSize: 28,
                        glowOpacity: 0.30,
                    });
                } else if (isFloatingIsland) {
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_toadstools',
                        x: w * 0.72,
                        y: 9.0,
                        z: -2.4 + zOff,
                        w: 22,
                        h: 24,
                        glowSize: 30,
                        glowOpacity: 0.32,
                    });
                    if (worldY < 0) {
                        this._addTerrainPropCutout(group, disposables, propBindings, {
                            texKey: 'lr_prop_post_lantern',
                            x: w * 0.24,
                            y: 15.0,
                            z: -3.2 + zOff,
                            w: 19,
                            h: 33,
                            glowSize: 44,
                            glowOpacity: 0.44,
                            glowYOff: 4,
                        });
                    }
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: rng() > 0.5 ? 'lr_root_a' : 'lr_root_b',
                        x: w * 0.28,
                        y: -h - 6.5,
                        z: -5.5 + zOff,
                        w: 24,
                        h: 26,
                        tint: 0xc2a890,
                    });
                    this._addTerrainPropCutout(group, disposables, propBindings, {
                        texKey: 'lr_prop_shelf_fungi',
                        x: w * 0.72,
                        y: -h - 2.0,
                        z: -4.5 + zOff,
                        w: 24,
                        h: 20,
                        flipX: true,
                    });
                }
            }
        } else {
            const stoneMat = this.stoneOtherMats[this.activeWorld] || this.stoneOtherMats[2];
            const boxGeom = new THREE.BoxGeometry(w, h, depth);
            applyWorldSpaceBoxUVs(boxGeom, w, h, depth, block.x, worldY, 110, 110);
            disposables.push(boxGeom);
            const box = new THREE.Mesh(boxGeom, stoneMat);
            box.position.set(w * 0.5, -h * 0.5, -depth * 0.5 + zOff);
            box.castShadow = true;
            box.receiveShadow = true;
            group.add(box);

            const backGeom = new THREE.BoxGeometry(w + 0.8, h + 0.8, 2.2);
            disposables.push(backGeom);
            const backSheet = new THREE.Mesh(backGeom, this.wallBackingMat);
            backSheet.position.set(w * 0.5, -h * 0.5, -2.4 + zOff);
            group.add(backSheet);

            const stripKey = this.activeWorld === 3 ? 'snow_w3_strip' : 'grass_w2_strip';
            const baseTex = this.assets ? this.assets.getTex(stripKey) : null;
            const stripH = this.activeWorld === 3 ? 28 : 44;
            const stripTileW = this.activeWorld === 3 ? 115 : 148;
            const rimMat = this.wallTopRimMats[this.activeWorld] || this.wallTopRimMats[2];

            for (const [s0, s1] of layout.exposedTopSpans) {
                const sw = s1 - s0;
                if (sw < 6) continue;
                const cx = (s0 + s1) * 0.5;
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
                    propBindings.push({ mat: stripMat, texKey: stripKey });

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
                    const yOffset = this.activeWorld === 3 ? 2 : 5.5;
                    stripMesh.position.set(cx, yOffset, 1.45 + zOff);
                    group.add(stripMesh);
                }
            }
        }

        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(w, h, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            shadowMesh,
            onAssetsReady() {
                if (!self.assets) return;
                for (const pb of propBindings) {
                    if (typeof pb.onReady === 'function') {
                        pb.onReady();
                        continue;
                    }
                    const loaded = self.assets.getTex(pb.texKey);
                    if (loaded) {
                        pb.mat.map = loaded;
                        pb.mat.opacity = 1.0;
                        pb.mat.needsUpdate = true;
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

    // World 1: Opened Translucent Vellum & Emerald-Petal Lantern-Blossom Reunion Shrine!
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
        const group = new THREE.Group();
        const disposables = [];
        const propBindings = [];
        const rng = mulberry32(Math.floor(Math.abs(block.x * 31 + w * 17)) + 901);

        const buddies = [];
        const pollenMotes = [];
        let haloSprite = null;
        const baseHaloW = w * 1.48;
        const baseHaloH = h * 1.40;

        if (this.activeWorld === 1) {
            // Soft, irregular warm honey-gold & subtle emerald-mint ambient glow (ZERO geometric white ring,
            // preserving crisp translucent honey-vellum petal veins!)
            const auraMat = new THREE.SpriteMaterial({
                map: this.textures.warmLampGlow,
                color: 0xffd97d,
                transparent: true,
                opacity: 0.34,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                toneMapped: false,
            });
            disposables.push(auraMat);
            haloSprite = new THREE.Sprite(auraMat);
            haloSprite.position.set(cx, cy - 2, -15);
            haloSprite.scale.set(baseHaloW, baseHaloH, 1);
            group.add(haloSprite);

            const backW = w * 1.26;
            const backH = h * 0.90;
            this._addTerrainPropCutout(group, disposables, propBindings, {
                texKey: 'lr_goal_back',
                x: cx,
                y: cy - h * 0.04,
                z: -11.0,
                w: backW,
                h: backH,
                tint: 0xfff4da,
            });

            // 7 Pixar-grade sculpted miniature clay Goober family buddies nestled inside the golden
            // Lantern-Blossom! Every buddy uses our silky Blender Pixar sculpt + glossy optical 3D
            // eyeball with individualized scales, head tilts, yaw & loving downward gaze at Goober!
            const familySpecs = [
                { fx: -0.24, fy: 0.20, z: -3.2, sc: 0.84, tilt: -0.20, yaw: 0.36, pitch: 0.14, eyeYaw: 0.16, eyePitch: 0.14 },
                { fx: 0.01, fy: 0.25, z: -2.8, sc: 0.98, tilt: 0.04, yaw: -0.08, pitch: 0.16, eyeYaw: -0.04, eyePitch: 0.18 },
                { fx: 0.25, fy: 0.19, z: -3.0, sc: 0.82, tilt: 0.22, yaw: -0.38, pitch: 0.14, eyeYaw: -0.18, eyePitch: 0.14 },
                { fx: -0.29, fy: 0.08, z: 2.2, sc: 0.78, tilt: -0.24, yaw: 0.44, pitch: 0.15, eyeYaw: 0.20, eyePitch: 0.12 },
                { fx: -0.10, fy: 0.11, z: 2.8, sc: 0.92, tilt: -0.09, yaw: 0.16, pitch: 0.18, eyeYaw: 0.08, eyePitch: 0.20 },
                { fx: 0.11, fy: 0.10, z: 2.6, sc: 0.88, tilt: 0.11, yaw: -0.20, pitch: 0.18, eyeYaw: -0.10, eyePitch: 0.20 },
                { fx: 0.29, fy: 0.07, z: 2.2, sc: 0.76, tilt: 0.22, yaw: -0.42, pitch: 0.15, eyeYaw: -0.20, eyePitch: 0.12 },
            ];

            const buddyEyeTex = createPixarEyeTexture(THREE);
            const buddyEyeMat = new THREE.MeshStandardMaterial({
                map: buddyEyeTex,
                color: 0xffffff,
                roughness: 0.05,
                metalness: 0.04,
                emissive: 0x161c1e,
                emissiveIntensity: 0.12,
            });
            const buddyClayMat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.78,
                metalness: 0.0,
                bumpMap: this.textures.clayBump,
                bumpScale: 0.12,
                emissive: 0x081403,
                emissiveIntensity: 0.03,
            });
            const buddyEyeGeom = new THREE.SphereGeometry(4.82, 24, 18);
            buddyEyeGeom.rotateY(-Math.PI / 2);
            disposables.push(buddyEyeTex, buddyEyeMat, buddyClayMat, buddyEyeGeom);

            const makeSculptedGeom = () => {
                const raw = this.assets ? this.assets.getRawModel('goober_poses') : null;
                if (!raw || !raw.poses || !raw.poses.rest) return null;
                const pose = raw.poses.rest;
                const colArr = raw.colors;
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pose.positions), 3));
                g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pose.normals), 3));
                if (colArr) {
                    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colArr), 3));
                }
                g.setIndex(raw.indices);
                g.translate(0, -11.4, 0); // Center around buddy pivot!
                disposables.push(g);
                return g;
            };

            let restSculptGeom = makeSculptedGeom();
            const buddyNodes = [];

            const populateBuddyMesh = (bn) => {
                while (bn.holder.children.length > 0) {
                    bn.holder.remove(bn.holder.children[0]);
                }
                if (restSculptGeom) {
                    const m = new THREE.Mesh(restSculptGeom, buddyClayMat);
                    m.castShadow = true;
                    bn.holder.add(m);
                    const raw = this.assets ? this.assets.getRawModel('goober_poses') : null;
                    const sock = (raw && raw.eyeSocket) ? raw.eyeSocket : { x: 0, y: 14.9, z: 7.8 };
                    const em = new THREE.Mesh(buddyEyeGeom, buddyEyeMat);
                    em.position.set(sock.x, sock.y - 11.4, sock.z + 0.35);
                    em.rotation.set(bn.sp.eyePitch || 0.14, bn.sp.eyeYaw || 0, 0);
                    bn.holder.add(em);
                } else {
                    const fallback = new THREE.Mesh(this._sharedGeoms.buddyBody, this.goalBuddyMats[bn.idx % this.goalBuddyMats.length]);
                    fallback.scale.setScalar(11.5);
                    bn.holder.add(fallback);
                }
            };

            familySpecs.forEach((sp, buddyIdx) => {
                const bx = cx + sp.fx * w;
                const by = cy + sp.fy * h;
                const bg = new THREE.Group();
                const holder = new THREE.Group();
                bg.add(holder);
                bg.position.set(bx, by, sp.z);
                bg.scale.setScalar(sp.sc);
                bg.rotation.set(sp.pitch, sp.yaw, sp.tilt);
                group.add(bg);
                const bn = { sp, idx: buddyIdx, holder };
                buddyNodes.push(bn);
                populateBuddyMesh(bn);
                buddies.push({
                    obj: bg,
                    eyeGrp: null,
                    baseY: by,
                    baseTilt: sp.tilt,
                    amp: 1.2 + rng() * 1.6,
                    speed: 2.3 + rng() * 2.1,
                    phase: rng() * Math.PI * 2,
                    blinkOffset: rng() * 5.0,
                });
            });
            // Hook async model load if goober_poses.json wasn't ready yet when Goal spawned
            propBindings.push({
                onReady: () => {
                    if (!restSculptGeom) {
                        restSculptGeom = makeSculptedGeom();
                        if (restSculptGeom) {
                            for (const bn of buddyNodes) populateBuddyMesh(bn);
                        }
                    }
                },
            });

            const frontW = w * 1.26;
            const frontH = h * 0.56;
            const frontCup = this._addTerrainPropCutout(group, disposables, propBindings, {
                texKey: 'lr_goal_front',
                x: cx,
                y: cy - h * 0.23,
                z: 9.5,
                w: frontW,
                h: frontH,
                tint: 0xfff2d4,
            });
            frontCup.renderOrder = 3;

            const heartMat = new THREE.SpriteMaterial({
                map: this.textures.warmLampGlow,
                color: 0xffd272,
                transparent: true,
                opacity: 0.28,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                toneMapped: false,
            });
            disposables.push(heartMat);
            const heart = new THREE.Sprite(heartMat);
            heart.position.set(cx, cy - h * 0.18, 10.2);
            heart.scale.set(w * 0.82, w * 0.64, 1);
            group.add(heart);

            for (let i = 0; i < 16; i++) {
                const pmMat = new THREE.SpriteMaterial({
                    map: this.textures.goldGlow,
                    transparent: true,
                    opacity: 0.68,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending,
                    toneMapped: false,
                });
                disposables.push(pmMat);
                const pm = new THREE.Sprite(pmMat);
                const ps = 4.2 + rng() * 4.8;
                pm.scale.set(ps, ps, 1);
                const px = cx + (rng() - 0.5) * w * 1.25;
                const py = cy + (rng() - 0.5) * h * 1.10;
                pm.position.set(px, py, 10.5);
                group.add(pm);
                pollenMotes.push({
                    sprite: pm,
                    baseX: px,
                    minY: cy - h * 0.45,
                    maxY: cy + h * 0.62,
                    speed: 12 + rng() * 14,
                    phase: rng() * Math.PI * 2,
                });
            }
        } else {
            const frameT = 5.5;
            const liningGeom = new THREE.BoxGeometry(w - frameT * 1.4, h - frameT * 1.4, 8);
            disposables.push(liningGeom);
            const lining = new THREE.Mesh(liningGeom, this.goalLiningMat);
            lining.position.set(cx, cy, -16);
            lining.receiveShadow = true;
            group.add(lining);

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

            const innerW = Math.max(14, w - frameT * 2 - 4);
            const innerH = Math.max(14, h - frameT * 2 - 4);
            const tierCount = Math.min(7, Math.max(3, Math.round(innerH / 16)));
            const perTier = Math.min(8, Math.max(3, Math.round(innerW / 16)));
            for (let row = 0; row < tierCount; row++) {
                const rowFrac = row / Math.max(1, tierCount - 1);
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
                    body.scale.set(rad * 1.0, rad * 0.9, rad * 0.78);
                    bg.add(body);
                    bg.position.set(bx, by, zRow);
                    group.add(bg);
                    buddies.push({ obj: bg, baseY: by, amp: 1.0, speed: 4.0, phase: rng() * 6.28 });
                }
            }
        }

        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(w * 0.9, h * 0.82, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            shadowMesh,
            onAssetsReady() {
                if (!self.assets) return;
                for (const pb of propBindings) {
                    if (typeof pb.onReady === 'function') {
                        pb.onReady();
                        continue;
                    }
                    const loaded = self.assets.getTex(pb.texKey);
                    if (loaded) {
                        pb.mat.map = loaded;
                        pb.mat.opacity = 1.0;
                        pb.mat.needsUpdate = true;
                    }
                }
            },
            update(b, timeSec, dtSec) {
                group.position.set(b.x, -b.y, 0);
                shadowMesh.position.set(b.x + cx, -(b.y - cy), 0);
                for (const bd of buddies) {
                    bd.obj.position.y = bd.baseY + Math.abs(Math.sin(timeSec * bd.speed + bd.phase)) * bd.amp;
                    if (bd.baseTilt !== undefined) {
                        bd.obj.rotation.z = bd.baseTilt + Math.sin(timeSec * 1.9 + bd.phase) * 0.06;
                    }
                    if (bd.eyeGrp) {
                        const cycle = (timeSec + bd.blinkOffset) % 3.8;
                        const blinkScale = (cycle < 0.14) ? Math.max(0.15, Math.abs(Math.cos((cycle / 0.14) * Math.PI))) : 1.0;
                        bd.eyeGrp.scale.y = blinkScale;
                    }
                }
                if (haloSprite) {
                    const pulse = 0.96 + 0.06 * Math.sin(timeSec * 2.1);
                    haloSprite.scale.set(baseHaloW * pulse, baseHaloH * pulse, 1);
                }
                for (const pm of pollenMotes) {
                    pm.sprite.position.y += pm.speed * (dtSec || 0.016);
                    pm.sprite.position.x = pm.baseX + Math.sin(timeSec * 1.8 + pm.phase) * 5.0;
                    if (pm.sprite.position.y > pm.maxY) {
                        pm.sprite.position.y = pm.minY;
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
        // Keep cards cleanly BEHIND Goober (z=14.5) so player NEVER passes behind tutorial text!
        card.position.set(78, -36, 8.2);
        group.add(card);

        // Lanternroot Seed-Spirit Fairy (fluttering translucent vellum wings + warm amber seed body!)
        const fairy = new THREE.Group();
        const seedGeom = new THREE.SphereGeometry(5.2, 16, 12);
        const seedMat = new THREE.MeshStandardMaterial({
            color: 0xffe9aa,
            emissive: 0xffb84d,
            emissiveIntensity: 0.85,
            roughness: 0.25,
        });
        disposables.push(seedGeom, seedMat);
        const seedBody = new THREE.Mesh(seedGeom, seedMat);
        seedBody.scale.set(0.95, 1.15, 0.85);
        fairy.add(seedBody);

        const eyeGeom = new THREE.CircleGeometry(0.9, 8);
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261a10, toneMapped: false });
        disposables.push(eyeGeom, eyeMat);
        for (const ex of [-1.8, 1.8]) {
            const eye = new THREE.Mesh(eyeGeom, eyeMat);
            eye.position.set(ex, 0.8, 4.6);
            fairy.add(eye);
        }

        const wingShape = new THREE.Shape();
        wingShape.moveTo(0, 0);
        wingShape.quadraticCurveTo(6.5, 6.2, 12.0, 2.2);
        wingShape.quadraticCurveTo(9.0, -3.6, 0, -1.8);
        wingShape.closePath();
        const wingGeom = new THREE.ShapeGeometry(wingShape, 12);
        const wingMat = new THREE.MeshBasicMaterial({
            color: 0xfff3cf,
            transparent: true,
            opacity: 0.84,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false,
        });
        disposables.push(wingGeom, wingMat);

        const wingR = new THREE.Mesh(wingGeom, wingMat);
        wingR.position.set(2.8, 1.2, -1.2);
        const wingL = new THREE.Mesh(wingGeom, wingMat);
        wingL.position.set(-2.8, 1.2, -1.2);
        wingL.scale.x = -1;
        fairy.add(wingL, wingR);

        const glowMat = new THREE.SpriteMaterial({
            map: this.textures.warmLampGlow,
            color: 0xffdc7a,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
        });
        disposables.push(glowMat);
        const glow = new THREE.Sprite(glowMat);
        glow.position.set(0, 0.5, -2.0);
        glow.scale.set(34, 34, 1);
        fairy.add(glow);

        const fx = flipped ? 154 : -6;
        const fy = flipped ? -66 : -54;
        fairy.position.set(fx, fy, 8.8);
        group.add(fairy);

        const shadowMesh = new THREE.Mesh(this._sharedGeoms.unitPlane, this.shadowMaskMat);
        shadowMesh.scale.set(logW - 14, logH - 26, 1);
        this.shadowMaskGroup.add(shadowMesh);

        this.worldGroup.add(group);
        const self = this;
        return {
            mesh: group,
            shadowMesh,
            update(b, timeSec, _dtSec, eng) {
                if (self.hideSpeechCards) {
                    group.visible = false;
                    shadowMesh.visible = false;
                    return;
                }
                group.visible = true;
                group.position.set(b.x, -b.y, 0);
                let cardAlpha = (b.textcontainer ? b.textcontainer.alpha : 1) * 0.86;
                // Astra P1-5: smoothly fade cards when Goober approaches their bounds OR climbs past them,
                // so never 3 cards competing mid-climb and the final Goal message clears during the reunion leap!
                const guy = eng ? eng.testguy : null;
                if (guy && !guy.exploded) {
                    const cardCx = b.x + 78;
                    const cardCy = b.y + 34;
                    const dist = Math.hypot((guy.x + 13) - cardCx, (guy.y + 12) - cardCy);
                    if (dist < 115) {
                        const proxFade = Math.max(0.0, (dist - 54) / 61);
                        cardAlpha *= proxFade;
                    }
                    // Fade out previously-passed cards cleanly near bottom of screen (ZERO ghostly text smear!)
                    if (b.y > 345) {
                        const oldFade = Math.max(0.0, 1.0 - (b.y - 345) / 110);
                        cardAlpha *= oldFade;
                    }
                }
                card.visible = cardAlpha > 0.04;
                cardMat.opacity = cardAlpha;
                shadowMesh.visible = cardAlpha > 0.30;
                shadowMesh.position.set(b.x + 78, -(b.y + 30), 0);
                fairy.position.y = fy + Math.sin(timeSec * 3.8 + b.x) * 2.4;
                const flap = 0.22 + 0.48 * Math.sin(timeSec * 14.0 + b.x);
                wingR.rotation.y = flap;
                wingL.rotation.y = -flap;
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
                entry.update(block, timeSec, dtSec, engine);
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

        // Strict macro optical DoF hierarchy (Astra Blueprint #2A: 1.35px near blur cleanly separates
        // background foliage from razor-crisp playable terrain & Pixar Goober!)
        const dofProfile = this.activeWorld === 1
            ? { far: 3.4, mid: 2.1, near: 1.35, extFg: 4.4 }
            : { far: 0.25, mid: 0.0, near: 0.0, extFg: 0.0 };

        this.blurPipeline.render(
            this.farScene,
            this.midScene,
            this.nearScene,
            this.shadowMaskScene,
            this.fgScene,
            this.camera,
            this.environments.clearColor,
            this.activeWorld === 1 ? this.extremeFgScene : null,
            dofProfile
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
            this.environments.dispose(this.farScene, this.midScene, this.nearScene, this.extremeFgScene);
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
