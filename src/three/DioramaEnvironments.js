// DioramaEnvironments.js — True 3D Spatial Lanternroot Cathedral (World 1) + Worlds 2/3.
// Uses genuine Three.js PerspectiveCamera depth placement (FOV 30, camZ ~970.33) so every
// layer across the 1,600+ unit vertical climb exhibits authentic perspective-driven parallax:
//   - Far atmosphere & distant forest (z = -7800..-2200 -> 0.11x..0.30x parallax)
//   - Midground staggered paper trunks, crossing branches & garlands (z = -1500..-680 -> 0.39x..0.59x)
//   - Near walnut hollow-tree arches, roots, swaying lanterns & sap drops (z = -460..-140 -> 0.68x..0.87x)
//   - Extreme foreground peripheral bokeh ferns & golden pollen orbs (z = +105..+145 -> 1.12x..1.18x)
// Progresses continuously from shadowed petrol-teal roots (Act I) -> luminous lantern chambers
// (Act II) -> sunlit turquoise & champagne-gold open canopy around the Goal (Act III)!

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

export default class DioramaEnvironments {
    constructor(THREE, textures, assets, camZ = 970.33) {
        this.THREE = THREE;
        this.textures = textures;
        this.assets = assets;
        this.camZ = camZ;
        this.worldIndex = 0;

        this.farRoot = new THREE.Group();
        this.midRoot = new THREE.Group();
        this.nearRoot = new THREE.Group();
        this.extFgRoot = new THREE.Group();

        this.clearColor = 0x0e333c;
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
        this.cutoutMeshes = [];
        this._disposables = [];
        this._pendingSwap = false;
        this._isSpatialW1 = false;
        this._lastCurY = 0;
    }

    build(worldIndex, farScene, midScene, nearScene, extFgScene = null) {
        this.dispose(farScene, midScene, nearScene, extFgScene);
        this.worldIndex = worldIndex === 2 || worldIndex === 3 ? worldIndex : 1;
        this.farRoot = new THREE.Group();
        this.midRoot = new THREE.Group();
        this.nearRoot = new THREE.Group();
        this.extFgRoot = new THREE.Group();
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
        this.cutoutMeshes = [];
        this._disposables = [];

        const clearColors = { 1: 0x0e333c, 2: 0xcfc7e3, 3: 0xbcb0cf };
        this.clearColor = clearColors[this.worldIndex] || 0x0e333c;

        if (this.worldIndex === 1) {
            this._isSpatialW1 = true;
            this._buildLanternrootSpatialWorld();
        } else {
            this._isSpatialW1 = false;
            this._buildLegacyCyclesPlanes();
            this._buildLegacyLiveAccents();
        }

        farScene.add(this.farRoot);
        midScene.add(this.midRoot);
        nearScene.add(this.nearRoot);
        if (extFgScene) {
            extFgScene.add(this.extFgRoot);
        }

        if (this.assets && !this.assets.ready && !this._pendingSwap) {
            this._pendingSwap = true;
            this.assets.whenReady().then(() => {
                this._pendingSwap = false;
                this._refreshTextures();
            });
        }
    }

    // Perspective projection helper: places a 2D cut-paper plane in TRUE 3D space (wx, wy, z)
    // so that when player scroll altitude == altY (root.position.y = -altY), the plane projects
    // to logical screen center (sx, sy) with exact logical screen size (sw, sh), and naturally
    // glides at true optical parallax rate camZ / (camZ - z) as the camera climbs!
    _addSpatialCutout(parent, {
        texKey,
        sx,
        sy = -260,
        altY = 0,
        z = -300,
        sw = 200,
        sh = 200,
        tint = 0xffffff,
        opacity = 1.0,
        flipX = false,
        rotZ = 0,
        rotY = 0,
        additive = false,
        swayAmp = 0,
        swaySpeed = 1.2,
        swayPhase = 0,
        pivotTop = false,
    }) {
        const THREE = this.THREE;
        const scaleZ = (this.camZ - z) / this.camZ;
        const wx = 250 + (sx - 250) * scaleZ;
        const wy = altY - 260 + (sy + 260) * scaleZ;
        const W = sw * scaleZ;
        const H = sh * scaleZ;

        const tex = this.assets ? this.assets.getTex(texKey) : null;
        const mat = new THREE.MeshBasicMaterial({
            color: tint,
            map: tex || null,
            transparent: true,
            opacity: tex ? opacity : 0.0,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
        const geom = new THREE.PlaneGeometry(W, H);
        if (flipX) {
            const uv = geom.attributes.uv;
            for (let i = 0; i < uv.count; i++) {
                uv.setX(i, 1.0 - uv.getX(i));
            }
            uv.needsUpdate = true;
        }
        if (pivotTop) {
            geom.translate(0, -H * 0.5, 0);
        }
        this._disposables.push(geom, mat);

        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(wx, pivotTop ? wy + H * 0.5 : wy, z);
        mesh.rotation.z = rotZ;
        mesh.rotation.y = rotY;
        mesh.userData.texKey = texKey;
        mesh.userData.targetOpacity = opacity;
        parent.add(mesh);
        this.cutoutMeshes.push(mesh);

        if (swayAmp > 0) {
            this.animatedItems.push({
                kind: 'swayZ',
                obj: mesh,
                baseRotZ: rotZ,
                amp: swayAmp,
                speed: swaySpeed,
                phase: swayPhase,
            });
        }
        return { mesh, wx, wy, W, H, scaleZ };
    }

    // Add a warm glowing lantern (vellum bell blossom or amber glass sap teardrop) with thin copper
    // suspension wire anchored squarely into its overhead branch (anchorY at matching depth z so ZERO
    // cords ever float or drift away from wood during camera scrolling — Astra P0.3!)
    _addHangingLantern(parent, {
        sx,
        sy,
        anchorY = null,
        altY,
        z,
        size = 56,
        wireLen = 95,
        isSap = false,
        glowScale = 2.6,
        glowOpacity = 0.42,
        phase = 0,
        tint = 0xffffff,
    }) {
        const THREE = this.THREE;
        const scaleZ = (this.camZ - z) / this.camZ;
        const wx = 250 + (sx - 250) * scaleZ;
        const effAnchorY = (anchorY !== null) ? anchorY : (sy + wireLen + size * 0.45);
        const pivotY = altY - 260 + (effAnchorY + 260) * scaleZ;
        const lanternCenterY = altY - 260 + (sy + 260) * scaleZ;
        const dropDist = Math.max(20 * scaleZ, pivotY - lanternCenterY);
        const W = (isSap ? size * 0.48 : size * 0.64) * scaleZ;
        const H = size * scaleZ;
        const fullWireLen = Math.max(10 * scaleZ, dropDist - H * 0.36);

        const pivot = new THREE.Group();
        pivot.position.set(wx, pivotY, z);
        parent.add(pivot);

        // Full-length warm antique-copper suspension wire riveted straight into the branch at y=0!
        const wireGeom = new THREE.PlaneGeometry(Math.max(1.8, 1.8 * scaleZ), fullWireLen + H * 0.14);
        const wireMat = new THREE.MeshBasicMaterial({
            color: 0x7c5336,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
            toneMapped: false,
        });
        this._disposables.push(wireGeom, wireMat);
        const wire = new THREE.Mesh(wireGeom, wireMat);
        wire.position.set(0, -fullWireLen * 0.5, -0.5);
        pivot.add(wire);

        // Soft glowing amber light pool behind the lantern
        const haloMat = new THREE.SpriteMaterial({
            map: this.textures.warmLampGlow,
            color: isSap ? 0xffc65a : 0xffe49c,
            transparent: true,
            opacity: glowOpacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
        });
        this._disposables.push(haloMat);
        const halo = new THREE.Sprite(haloMat);
        const hs = size * glowScale * scaleZ;
        halo.scale.set(hs, hs, 1);
        halo.position.set(0, -dropDist, -1.2);
        pivot.add(halo);

        // Crisp Nano Banana craft cutout (bell lantern or amber sap teardrop)
        const texKey = isSap ? 'lr_prop_sap_drop' : 'lr_prop_bell_lantern';
        const tex = this.assets ? this.assets.getTex(texKey) : null;
        const propGeom = new THREE.PlaneGeometry(W, H);
        const propMat = new THREE.MeshBasicMaterial({
            color: tint,
            map: tex || null,
            transparent: true,
            opacity: tex ? 1.0 : 0.0,
            depthWrite: false,
            toneMapped: false,
        });
        this._disposables.push(propGeom, propMat);
        const propMesh = new THREE.Mesh(propGeom, propMat);
        propMesh.position.set(0, -dropDist, 0.2);
        propMesh.userData.texKey = texKey;
        propMesh.userData.targetOpacity = 1.0;
        pivot.add(propMesh);
        this.cutoutMeshes.push(propMesh);

        this.animatedItems.push({
            kind: 'lanternSway',
            obj: pivot,
            halo,
            baseHalo: hs,
            amp: isSap ? 0.036 : 0.026,
            speed: isSap ? 1.35 : 0.95,
            phase,
        });
    }

    // Soft diagonal volumetric god-ray light shaft (additive feathered beam!)
    _addGodRayBeam(parent, { sx, sy, altY, z, sw = 180, sh = 520, rotZ = -0.52, color = 0x9ef0eb, opacity = 0.14 }) {
        const THREE = this.THREE;
        const scaleZ = (this.camZ - z) / this.camZ;
        const wx = 250 + (sx - 250) * scaleZ;
        const wy = altY - 260 + (sy + 260) * scaleZ;

        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 256;
        const ctx = c.getContext('2d');
        const gx = ctx.createLinearGradient(0, 0, 128, 0);
        gx.addColorStop(0.0, 'rgba(255,255,255,0)');
        gx.addColorStop(0.32, 'rgba(255,255,255,0.55)');
        gx.addColorStop(0.5, 'rgba(255,255,255,1.0)');
        gx.addColorStop(0.68, 'rgba(255,255,255,0.55)');
        gx.addColorStop(1.0, 'rgba(255,255,255,0)');
        ctx.fillStyle = gx;
        ctx.fillRect(0, 0, 128, 256);

        // Vertical soft fade top & bottom
        ctx.globalCompositeOperation = 'destination-in';
        const gy = ctx.createLinearGradient(0, 0, 0, 256);
        gy.addColorStop(0.0, 'rgba(255,255,255,0.95)');
        gy.addColorStop(0.45, 'rgba(255,255,255,0.65)');
        gy.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = gy;
        ctx.fillRect(0, 0, 128, 256);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        const mat = new THREE.MeshBasicMaterial({
            color,
            map: tex,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
        });
        const geom = new THREE.PlaneGeometry(sw * scaleZ, sh * scaleZ);
        this._disposables.push(tex, mat, geom);
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(wx, wy, z);
        mesh.rotation.z = rotZ;
        parent.add(mesh);
        return mesh;
    }

    _buildLanternrootSpatialWorld() {
        const rng = mulberry32(20261225);

        // =====================================================================
        // BAND 1: FAR ATMOSPHERE & DISTANT MISTY WOODLAND (z = -7800..-2200)
        // Parallax: ~0.11x (sky backdrop) to ~0.29x (distant misty trees)
        // =====================================================================
        // Tall continuous 9:16 sky ascent backdrop:
        // Positioned at altY = 1040 (sh = 860) so Spawn (curY=0) stays deeply sheltered inside
        // dark petrol-teal woodland twilight, and radiant champagne-gold daylight ONLY opens in Act III!
        this._addSpatialCutout(this.farRoot, {
            texKey: 'lr_sky_ascent',
            sx: 250,
            sy: -260,
            altY: 1040,
            z: -7400,
            sw: 620,
            sh: 860,
            tint: 0xd0ecee,
            opacity: 1.0,
        });

        // Staggered distant misty petrol-teal forest trees receding across z = -3900..-2200
        // (Astra P1.1: richer layered woodland silhouettes & atmospheric depth in the opening!)
        const distantTrees = [
            { sx: 92, sy: -295, altY: -40, z: -2850, sw: 255, sh: 415, tint: 0x266970, op: 0.84, flip: false },
            { sx: 192, sy: -290, altY: -25, z: -3850, sw: 215, sh: 390, tint: 0x3b8b90, op: 0.62, flip: true },
            { sx: 318, sy: -285, altY: -10, z: -3400, sw: 220, sh: 400, tint: 0x348288, op: 0.68, flip: false },
            { sx: 402, sy: -295, altY: 10, z: -2680, sw: 260, sh: 420, tint: 0x24626a, op: 0.80, flip: true },
            { sx: 225, sy: -325, altY: 180, z: -3150, sw: 235, sh: 385, tint: 0x377e85, op: 0.66, flip: false },
            { sx: 70, sy: -270, altY: 560, z: -2600, sw: 265, sh: 420, tint: 0x3b8489, op: 0.74, flip: true },
            { sx: 425, sy: -255, altY: 660, z: -2500, sw: 260, sh: 410, tint: 0x418b90, op: 0.72, flip: false },
            { sx: 145, sy: -280, altY: 1050, z: -2850, sw: 245, sh: 380, tint: 0x56a3a6, op: 0.60, flip: false },
            { sx: 375, sy: -265, altY: 1120, z: -2700, sw: 245, sh: 385, tint: 0x5ea9aa, op: 0.58, flip: true },
        ];
        for (const t of distantTrees) {
            this._addSpatialCutout(this.farRoot, {
                texKey: 'lr_tree_mid_teal',
                sx: t.sx,
                sy: t.sy,
                altY: t.altY,
                z: t.z,
                sw: t.sw,
                sh: t.sh,
                tint: t.tint,
                opacity: t.op,
                flipX: t.flip,
            });
        }

        // Layered diagonal directional turquoise & warm-gold cathedral light shafts (Hybrid B North Star!)
        this._addGodRayBeam(this.farRoot, { sx: 205, sy: -190, altY: 0, z: -2250, sw: 175, sh: 520, rotZ: -0.52, color: 0x8ef2f0, opacity: 0.28 });
        this._addGodRayBeam(this.farRoot, { sx: 315, sy: -230, altY: 0, z: -2450, sw: 135, sh: 490, rotZ: -0.56, color: 0xffe8a8, opacity: 0.16 });
        this._addGodRayBeam(this.farRoot, { sx: 265, sy: -210, altY: 640, z: -2250, sw: 210, sh: 500, rotZ: -0.44, color: 0xaef4e8, opacity: 0.22 });
        this._addGodRayBeam(this.farRoot, { sx: 240, sy: -195, altY: 1380, z: -2200, sw: 270, sh: 560, rotZ: -0.32, color: 0xffe9aa, opacity: 0.24 });
        this._addGodRayBeam(this.farRoot, { sx: 310, sy: -185, altY: 1520, z: -2150, sw: 220, sh: 520, rotZ: -0.42, color: 0xffdf94, opacity: 0.20 });

        // =====================================================================
        // BAND 2: MIDGROUND STAGGERED TRUNKS, BRANCHES & LANTERN GARLANDS (z = -1480..-720)
        // Parallax: ~0.40x..0.57x — visibly glides behind near arches & reveals hidden depth!
        // =====================================================================
        const midTrunks = [
            // Act I: Deep sheltering teal cathedral canopy & enclosing trunks + subtle distant mid-trunk depth
            { key: 'lr_canopy_a', sx: 95, sy: -35, altY: 0, z: -880, sw: 290, sh: 235, tint: 0x225a60, op: 0.96, flip: false, rotZ: 0 },
            { key: 'lr_canopy_b', sx: 260, sy: -15, altY: 0, z: -960, sw: 310, sh: 225, tint: 0x1e5259, op: 0.96, flip: false, rotZ: 0 },
            { key: 'lr_canopy_a', sx: 415, sy: -35, altY: 0, z: -860, sw: 290, sh: 235, tint: 0x225a60, op: 0.96, flip: true, rotZ: 0 },
            { key: 'lr_tree_mid_teal', sx: 98, sy: -305, altY: -20, z: -1250, sw: 265, sh: 430, tint: 0x3b767c, op: 0.94, flip: false, rotZ: 0 },
            { key: 'lr_tree_mid_teal', sx: 262, sy: -315, altY: -15, z: -1520, sw: 195, sh: 390, tint: 0x4b9498, op: 0.56, flip: true, rotZ: 0 },
            { key: 'lr_tree_mid_teal', sx: 404, sy: -305, altY: 20, z: -1150, sw: 270, sh: 440, tint: 0x366f76, op: 0.94, flip: true, rotZ: 0 },
            // Act II: Mid-climb lifted teal-emerald foliage & varied asymmetric diagonal cathedral branches
            // (Astra P1.2 & P1.3: NO near-black leaves, NO repeated parallel horizontal branch bars!)
            { key: 'lr_arch_left', sx: 65, sy: -260, altY: 420, z: -1100, sw: 300, sh: 420, tint: 0x567f84, op: 0.94, flip: false, rotZ: 0 },
            { key: 'lr_arch_right', sx: 435, sy: -240, altY: 560, z: -980, sw: 305, sh: 425, tint: 0x5c8588, op: 0.94, flip: false, rotZ: 0 },
            { key: 'lr_canopy_b', sx: 85, sy: -95, altY: 460, z: -940, sw: 230, sh: 205, tint: 0x528f8d, op: 0.95, flip: false, rotZ: 0 },
            { key: 'lr_canopy_a', sx: 418, sy: -105, altY: 580, z: -920, sw: 235, sh: 210, tint: 0x5a9894, op: 0.95, flip: true, rotZ: 0 },
            { key: 'lr_branch_arch', sx: 235, sy: -110, altY: 540, z: -1320, sw: 455, sh: 185, tint: 0x5e888a, op: 0.86, flip: false, rotZ: 0.14 },
            { key: 'lr_tree_mid_teal', sx: 130, sy: -290, altY: 860, z: -1280, sw: 255, sh: 410, tint: 0x6ba6a8, op: 0.88, flip: true, rotZ: 0 },
            { key: 'lr_canopy_a', sx: 92, sy: -115, altY: 820, z: -960, sw: 225, sh: 200, tint: 0x6fa69e, op: 0.94, flip: false, rotZ: 0 },
            { key: 'lr_canopy_b', sx: 410, sy: -110, altY: 900, z: -980, sw: 235, sh: 210, tint: 0x7ab0a6, op: 0.94, flip: true, rotZ: 0 },
            // Varied diagonal asymmetric upper boughs (breaks repeated horizontal scenic panel look!)
            { key: 'lr_branch_arch', sx: 195, sy: -95, altY: 940, z: -1060, sw: 415, sh: 175, tint: 0x678f90, op: 0.86, flip: true, rotZ: -0.22 },
            { key: 'lr_arch_right', sx: 448, sy: -275, altY: 980, z: -1180, sw: 295, sh: 415, tint: 0x638a8c, op: 0.90, flip: false, rotZ: 0 },
            { key: 'lr_branch_arch', sx: 298, sy: -112, altY: 1275, z: -935, sw: 430, sh: 175, tint: 0x6e8c84, op: 0.88, flip: false, rotZ: 0.19 },
            // Act III: Opening sunlit canopy branches & emerald-gold leaf clusters!
            { key: 'lr_arch_left', sx: 48, sy: -245, altY: 1380, z: -1020, sw: 310, sh: 430, tint: 0x799690, op: 0.90, flip: false, rotZ: 0 },
            { key: 'lr_arch_right', sx: 452, sy: -245, altY: 1410, z: -980, sw: 310, sh: 430, tint: 0x799690, op: 0.90, flip: false, rotZ: 0 },
            { key: 'lr_canopy_a', sx: 92, sy: -75, altY: 1280, z: -920, sw: 245, sh: 225, tint: 0xd9ece5, op: 0.94, flip: false, rotZ: 0 },
            { key: 'lr_canopy_b', sx: 412, sy: -80, altY: 1310, z: -960, sw: 245, sh: 225, tint: 0xd9ece5, op: 0.94, flip: true, rotZ: 0 },
            { key: 'lr_canopy_b', sx: 110, sy: -55, altY: 1580, z: -860, sw: 260, sh: 235, tint: 0xf4f7e6, op: 0.96, flip: false, rotZ: 0 },
            { key: 'lr_canopy_a', sx: 395, sy: -55, altY: 1590, z: -880, sw: 260, sh: 235, tint: 0xf4f7e6, op: 0.96, flip: true, rotZ: 0 },
        ];
        for (const t of midTrunks) {
            this._addSpatialCutout(this.midRoot, {
                texKey: t.key,
                sx: t.sx,
                sy: t.sy,
                altY: t.altY,
                z: t.z,
                sw: t.sw,
                sh: t.sh,
                tint: t.tint,
                opacity: t.op,
                flipX: t.flip,
                rotZ: t.rotZ || 0,
            });
        }

        // Mid-distance swaying glowing bell lanterns RIVETED to exact branch z & anchorY (zero drift!)
        const midLanterns = [
            { sx: 168, anchorY: -98, sy: -190, altY: 540, z: -1315, size: 42, isSap: false },
            { sx: 318, anchorY: -78, sy: -172, altY: 540, z: -1315, size: 32, isSap: true },
            { sx: 175, anchorY: -88, sy: -178, altY: 940, z: -1055, size: 44, isSap: false },
            { sx: 332, anchorY: -125, sy: -210, altY: 940, z: -1055, size: 44, isSap: false },
            { sx: 196, anchorY: -124, sy: -214, altY: 1275, z: -930, size: 44, isSap: false },
            { sx: 358, anchorY: -86, sy: -182, altY: 1275, z: -930, size: 44, isSap: false },
        ];
        midLanterns.forEach((l, i) => {
            this._addHangingLantern(this.midRoot, {
                sx: l.sx,
                anchorY: l.anchorY,
                sy: l.sy,
                altY: l.altY,
                z: l.z,
                size: l.size,
                isSap: l.isSap,
                glowScale: 2.8,
                glowOpacity: 0.36,
                phase: i * 1.17,
                tint: 0xffe9c2,
            });
        });

        // =====================================================================
        // BAND 3: NEAR WALNUT HOLLOW-TREE ARCHES, ROOTS, FERNS & HANGING LANTERNS (z = -460..-150)
        // Parallax: ~0.68x..0.86x — authentic theatrical paper-theatre hollow tree architecture!
        // =====================================================================
        // Act I — Exact Hybrid B North Star Opening Hollow Tree Cathedral Framing!
        // Dark sheltering upper canopy mass + thick enclosing walnut arches + grounded mossy grotto floor!
        this._addSpatialCutout(this.nearRoot, {
            texKey: 'lr_canopy_b',
            sx: 105,
            sy: -12,
            altY: 0,
            z: -295,
            sw: 280,
            sh: 195,
            tint: 0x16444a,
            opacity: 0.98,
        });
        this._addSpatialCutout(this.nearRoot, {
            texKey: 'lr_canopy_a',
            sx: 395,
            sy: -10,
            altY: 0,
            z: -290,
            sw: 285,
            sh: 195,
            tint: 0x16444a,
            opacity: 0.98,
            flipX: true,
        });
        this._addSpatialCutout(this.nearRoot, {
            texKey: 'lr_arch_left',
            sx: 96,
            sy: -242,
            altY: 0,
            z: -235,
            sw: 360,
            sh: 525,
            tint: 0xb9a08a,
            opacity: 1.0,
        });
        this._addSpatialCutout(this.nearRoot, {
            texKey: 'lr_arch_right',
            sx: 414,
            sy: -232,
            altY: 0,
            z: -255,
            sw: 390,
            sh: 540,
            tint: 0xb9a08a,
            opacity: 1.0,
        });
        this._addSpatialCutout(this.nearRoot, {
            texKey: 'lr_branch_arch',
            sx: 250,
            sy: -18,
            altY: 0,
            z: -210,
            sw: 520,
            sh: 185,
            tint: 0xa9907a,
            opacity: 1.0,
        });
        // Grounded dark plush emerald-teal mossy forest floor & curling walnut roots behind Goober!
        this._addSpatialCutout(this.nearRoot, {
            texKey: 'lr_floor_hollow_bed',
            sx: 250,
            sy: -420,
            altY: 0,
            z: -265,
            sw: 540,
            sh: 215,
            tint: 0xbfd8d2,
            opacity: 1.0,
        });
        // Ferns & properly perspective-scaled distant mini toadstools physically seated ON the mossy floor hills!
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_fern_cluster', sx: 92, sy: -362, altY: 0, z: -278, sw: 88, sh: 86, tint: 0x7cb8b6, opacity: 0.92 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_fern_single', sx: 158, sy: -368, altY: 0, z: -305, sw: 70, sh: 70, tint: 0x6ca8aa, opacity: 0.86, rotZ: 0.14 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_fern_cluster', sx: 325, sy: -368, altY: 0, z: -295, sw: 82, sh: 80, tint: 0x73adb0, opacity: 0.88, flipX: true });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_toadstools', sx: 132, sy: -404, altY: 0, z: -252, sw: 22, sh: 24, tint: 0xdce4ce, opacity: 0.94 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_toadstools', sx: 180, sy: -424, altY: 0, z: -258, sw: 18, sh: 20, tint: 0xd6e0c8, opacity: 0.92, flipX: true });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_toadstools', sx: 286, sy: -420, altY: 0, z: -256, sw: 20, sh: 22, tint: 0xd8e2ca, opacity: 0.92 });
        // Shelf bracket fungi tucked FIRMLY into the walnut trunks (ZERO floating side props!)
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_shelf_fungi', sx: 24, sy: -265, altY: 0, z: -222, sw: 46, sh: 42, tint: 0xe6d2ae, opacity: 0.98 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_shelf_fungi', sx: 472, sy: -195, altY: 0, z: -242, sw: 42, sh: 38, tint: 0xe6d2ae, opacity: 0.98, flipX: true });

        // Act I Near Hanging Vellum Bell-Lanterns & Glowing Honey-Sap Teardrops
        // (Astra P0.3: EVERY cord riveted directly into its supporting walnut branch at matching depth z!)
        this._addHangingLantern(this.nearRoot, { sx: 92, anchorY: -44, sy: -218, altY: 0, z: -231, size: 52, isSap: false, glowScale: 2.8, glowOpacity: 0.46, phase: 0.4 });
        this._addHangingLantern(this.nearRoot, { sx: 126, anchorY: -48, sy: -178, altY: 0, z: -206, size: 28, isSap: true, glowScale: 2.3, glowOpacity: 0.36, phase: 1.7 });
        this._addHangingLantern(this.nearRoot, { sx: 314, anchorY: -48, sy: -108, altY: 0, z: -206, size: 28, isSap: true, glowScale: 2.4, glowOpacity: 0.38, phase: 2.2 });
        this._addHangingLantern(this.nearRoot, { sx: 362, anchorY: -44, sy: -122, altY: 0, z: -206, size: 54, isSap: false, glowScale: 2.9, glowOpacity: 0.48, phase: 3.1 });
        this._addHangingLantern(this.nearRoot, { sx: 404, anchorY: -62, sy: -158, altY: 0, z: -206, size: 50, isSap: false, glowScale: 2.7, glowOpacity: 0.44, phase: 4.5 });

        // Act II — Cathedral Trunk Chambers (altY = 420..1080): Rich 3D walnut arches, lifted foliage, anchored garlands!
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_arch_left', sx: 78, sy: -260, altY: 480, z: -280, sw: 315, sh: 480, tint: 0xc8b49d, opacity: 0.98 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_arch_right', sx: 422, sy: -250, altY: 540, z: -250, sw: 320, sh: 485, tint: 0xc8b49d, opacity: 0.98 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_a', sx: 70, sy: -78, altY: 500, z: -235, sw: 215, sh: 190, tint: 0xb2d8ce, opacity: 0.96 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_b', sx: 432, sy: -82, altY: 550, z: -230, sw: 215, sh: 190, tint: 0xb5dad0, opacity: 0.96, flipX: true });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_branch_arch', sx: 245, sy: -65, altY: 520, z: -320, sw: 495, sh: 170, tint: 0xc1ad98, opacity: 0.96, rotZ: -0.06 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_shelf_fungi', sx: 22, sy: -260, altY: 500, z: -265, sw: 46, sh: 42, tint: 0xe6d2ae, opacity: 0.96 });

        this._addHangingLantern(this.nearRoot, { sx: 145, anchorY: -78, sy: -165, altY: 520, z: -316, size: 52, isSap: false, glowScale: 2.7, glowOpacity: 0.44, phase: 0.9 });
        this._addHangingLantern(this.nearRoot, { sx: 248, anchorY: -72, sy: -146, altY: 520, z: -316, size: 28, isSap: true, glowScale: 2.3, glowOpacity: 0.36, phase: 2.0 });
        this._addHangingLantern(this.nearRoot, { sx: 365, anchorY: -92, sy: -178, altY: 520, z: -316, size: 54, isSap: false, glowScale: 2.8, glowOpacity: 0.46, phase: 3.8 });

        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_arch_left', sx: 68, sy: -260, altY: 940, z: -250, sw: 315, sh: 480, tint: 0xd0bca6, opacity: 0.98 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_arch_right', sx: 432, sy: -260, altY: 980, z: -270, sw: 315, sh: 485, tint: 0xd0bca6, opacity: 0.98 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_b', sx: 75, sy: -86, altY: 960, z: -225, sw: 225, sh: 195, tint: 0xd6e8df, opacity: 0.96 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_a', sx: 430, sy: -94, altY: 1020, z: -240, sw: 225, sh: 195, tint: 0xd6e8df, opacity: 0.96, flipX: true });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_shelf_fungi', sx: 476, sy: -285, altY: 960, z: -255, sw: 44, sh: 40, tint: 0xe8d6b4, opacity: 0.96, flipX: true });

        this._addHangingLantern(this.nearRoot, { sx: 112, anchorY: -102, sy: -206, altY: 960, z: -221, size: 52, isSap: false, glowScale: 2.7, glowOpacity: 0.44, phase: 1.3 });
        this._addHangingLantern(this.nearRoot, { sx: 385, anchorY: -105, sy: -198, altY: 1020, z: -236, size: 52, isSap: false, glowScale: 2.7, glowOpacity: 0.44, phase: 4.1 });

        // Act III — Sunlit Open Canopy & Reunion Summit (altY = 1320..1680)!
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_arch_left', sx: 62, sy: -260, altY: 1450, z: -235, sw: 320, sh: 500, tint: 0xdccbb4, opacity: 1.0 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_arch_right', sx: 438, sy: -260, altY: 1450, z: -235, sw: 320, sh: 500, tint: 0xdccbb4, opacity: 1.0 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_a', sx: 68, sy: -58, altY: 1450, z: -200, sw: 245, sh: 225, tint: 0xeef3e2, opacity: 1.0 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_b', sx: 432, sy: -55, altY: 1450, z: -205, sw: 250, sh: 225, tint: 0xeef3e2, opacity: 1.0, flipX: true });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_b', sx: 148, sy: -20, altY: 1510, z: -250, sw: 195, sh: 175, tint: 0xf7f2d8, opacity: 0.96 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_canopy_a', sx: 360, sy: -20, altY: 1510, z: -250, sw: 195, sh: 175, tint: 0xf7f2d8, opacity: 0.96, flipX: true });
        // Firmly rooted asymmetric summit shelf fungi (zero mirror symmetry!)
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_shelf_fungi', sx: 14, sy: -292, altY: 1450, z: -220, sw: 48, sh: 44, tint: 0xf0e0c2, opacity: 0.98 });
        this._addSpatialCutout(this.nearRoot, { texKey: 'lr_prop_shelf_fungi', sx: 486, sy: -212, altY: 1450, z: -220, sw: 38, sh: 34, tint: 0xe6d4b2, opacity: 0.96, flipX: true });

        // Summit hanging lanterns riveted cleanly into left/right golden canopy boughs!
        this._addHangingLantern(this.nearRoot, { sx: 92, anchorY: -120, sy: -245, altY: 1450, z: -196, size: 54, isSap: false, glowScale: 2.9, glowOpacity: 0.48, phase: 0.6 });
        this._addHangingLantern(this.nearRoot, { sx: 382, anchorY: -102, sy: -196, altY: 1450, z: -201, size: 54, isSap: false, glowScale: 2.9, glowOpacity: 0.48, phase: 2.3 });
        this._addHangingLantern(this.nearRoot, { sx: 422, anchorY: -116, sy: -232, altY: 1450, z: -201, size: 52, isSap: false, glowScale: 2.7, glowOpacity: 0.44, phase: 3.7 });
        this._addHangingLantern(this.nearRoot, { sx: 112, anchorY: -115, sy: -182, altY: 1450, z: -196, size: 28, isSap: true, glowScale: 2.3, glowOpacity: 0.36, phase: 4.8 });

        // Drifting warm golden pollen & soft turquoise firefly motes distributed throughout the 1,600-unit climb!
        this._spawnSpatialPollen(this.nearRoot, rng, 46);

        // =====================================================================
        // BAND 5: EXTREME FOREGROUND PERIPHERAL BOKEH FRAMING (z = +110..+145)
        // Parallax: ~1.13x..1.18x — sweeps past corners faster than gameplay with 3.2px bokeh!
        // Strictly peripheral (never covers Goober or playable jump lanes!)
        // =====================================================================
        const fgFrames = [
            // Strictly outer-corner peripheral bokeh leaves (paired with DepthBlurPipeline gameplay protection mask!)
            { key: 'lr_fern_cluster', sx: 4, sy: -468, altY: 0, z: 122, sw: 98, sh: 96, tint: 0x2c6468, rotZ: -0.22, flip: false },
            { key: 'lr_fern_cluster', sx: 496, sy: -468, altY: 0, z: 128, sw: 102, sh: 100, tint: 0x285c60, rotZ: 0.24, flip: true },
            { key: 'lr_fern_single', sx: 496, sy: -36, altY: 0, z: 118, sw: 82, sh: 82, tint: 0x2a5f64, rotZ: 2.35, flip: true },
            { key: 'lr_fern_single', sx: 2, sy: -105, altY: 360, z: 118, sw: 84, sh: 84, tint: 0x2e6368, rotZ: -0.35, flip: false },
            { key: 'lr_fern_single', sx: 498, sy: -455, altY: 460, z: 128, sw: 88, sh: 88, tint: 0x2c6066, rotZ: 0.30, flip: true },
            { key: 'lr_fern_cluster', sx: 2, sy: -465, altY: 820, z: 122, sw: 92, sh: 90, tint: 0x326a6e, rotZ: -0.15, flip: false },
            { key: 'lr_fern_single', sx: 498, sy: -105, altY: 920, z: 130, sw: 84, sh: 84, tint: 0x356e70, rotZ: 0.42, flip: true },
            { key: 'lr_canopy_b', sx: 8, sy: -26, altY: 1480, z: 120, sw: 112, sh: 102, tint: 0x739c94, rotZ: -0.12, flip: false },
            { key: 'lr_canopy_a', sx: 492, sy: -26, altY: 1500, z: 124, sw: 112, sh: 102, tint: 0x739c94, rotZ: 0.14, flip: true },
            { key: 'lr_fern_cluster', sx: 4, sy: -468, altY: 1540, z: 130, sw: 96, sh: 94, tint: 0x356e70, rotZ: -0.16, flip: false },
            { key: 'lr_fern_cluster', sx: 496, sy: -468, altY: 1560, z: 134, sw: 98, sh: 96, tint: 0x356e70, rotZ: 0.20, flip: true },
        ];
        for (const f of fgFrames) {
            this._addSpatialCutout(this.extFgRoot, {
                texKey: f.key,
                sx: f.sx,
                sy: f.sy,
                altY: f.altY,
                z: f.z,
                sw: f.sw,
                sh: f.sh,
                tint: f.tint,
                opacity: 0.94,
                flipX: f.flip,
                rotZ: f.rotZ,
                swayAmp: 0.025,
                swaySpeed: 0.85,
                swayPhase: rng() * 6.28,
            });
        }
    }

    _spawnSpatialPollen(parent, rng, count) {
        const THREE = this.THREE;
        for (let i = 0; i < count; i++) {
            const isGold = rng() > 0.28;
            const z = -180 - rng() * 260;
            const scaleZ = (this.camZ - z) / this.camZ;
            const altY = -120 + (i / count) * 1850;
            const sx = 35 + rng() * 430;
            const sy = -490 + rng() * 460;
            const wx = 250 + (sx - 250) * scaleZ;
            const wy = altY - 260 + (sy + 260) * scaleZ;

            const mat = new THREE.SpriteMaterial({
                map: isGold ? this.textures.goldGlow : this.textures.cyanGlow,
                transparent: true,
                opacity: (isGold ? 0.56 : 0.38) * (0.55 + rng() * 0.45),
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                toneMapped: false,
            });
            this._disposables.push(mat);
            const sp = new THREE.Sprite(mat);
            const s = (isGold ? 7.5 : 6.0) * (0.65 + rng() * 0.75) * scaleZ;
            sp.scale.set(s, s, 1);
            sp.position.set(wx, wy, z);
            parent.add(sp);
            this.ambientParticles.push({
                sprite: sp,
                baseX: wx,
                baseY: wy,
                vx: (rng() - 0.5) * 9 * scaleZ,
                vy: (6 + rng() * 10) * scaleZ,
                driftAmp: (8 + rng() * 14) * scaleZ,
                phase: rng() * Math.PI * 2,
                isSpatial: true,
                minY: wy - 90 * scaleZ,
                maxY: wy + 130 * scaleZ,
            });
        }
    }

    // ---- Legacy Worlds 2 & 3 fallback plane builder ----
    _makeLegacyDepthPlane(z, width, height, texKey, transparent, opacity = 1.0) {
        const THREE = this.THREE;
        const scaleZ = (this.camZ - z) / this.camZ;
        const tex = this.assets ? this.assets.getTex(texKey) : null;
        const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            map: tex || null,
            transparent,
            opacity: tex ? opacity : 0.0,
            depthWrite: !transparent,
            toneMapped: false,
        });
        const geom = new THREE.PlaneGeometry(width * scaleZ, height * scaleZ);
        this._disposables.push(geom, mat);
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(250, -260, z);
        mesh.userData.texKey = texKey;
        mesh.userData.targetOpacity = opacity;
        return mesh;
    }

    _buildLegacyCyclesPlanes() {
        const w = this.worldIndex;
        const farPlane = this._makeLegacyDepthPlane(-230, 560, 700, `bg_w${w}_far`, false, 1.0);
        this.farRoot.add(farPlane);
        this.parallaxPlanes.push({ mesh: farPlane, baseY: -260, factor: 0.055, maxShift: 64 });

        const midPlane = this._makeLegacyDepthPlane(-125, 540, 690, `bg_w${w}_mid`, true, 1.0);
        this.midRoot.add(midPlane);
        this.parallaxPlanes.push({ mesh: midPlane, baseY: -260, factor: 0.105, maxShift: 76 });

        const nearPlane = this._makeLegacyDepthPlane(-62, 525, 680, `bg_w${w}_near`, true, 1.0);
        this.nearRoot.add(nearPlane);
        this.parallaxPlanes.push({ mesh: nearPlane, baseY: -260, factor: 0.155, maxShift: 88 });
    }

    _buildLegacyLiveAccents() {
        const THREE = this.THREE;
        const rng = mulberry32(8100 + this.worldIndex * 73);
        const tex = this.worldIndex === 3 ? this.textures.warmLampGlow : this.textures.cyanGlow;
        const count = this.worldIndex === 3 ? 22 : 16;
        const fallDown = this.worldIndex === 3;
        for (let i = 0; i < count; i++) {
            const mat = new THREE.SpriteMaterial({
                map: tex,
                transparent: true,
                opacity: 0.45 * (0.5 + rng() * 0.5),
                depthWrite: false,
                toneMapped: false,
            });
            this._disposables.push(mat);
            const sp = new THREE.Sprite(mat);
            const s = 7.5 * (0.6 + rng() * 0.7);
            sp.scale.set(s, s, 1);
            sp.position.set(rng() * 520 - 10, -rng() * 540 + 10, -48 - rng() * 40);
            this.nearRoot.add(sp);
            this.ambientParticles.push({
                sprite: sp,
                vx: (rng() - 0.5) * 7,
                vy: fallDown ? -(14 + rng() * 16) : (4 + rng() * 8),
                phase: rng() * Math.PI * 2,
                fallDown,
                isSpatial: false,
            });
        }
    }

    _refreshTextures() {
        if (!this.assets) return;
        for (const m of this.cutoutMeshes) {
            const tex = this.assets.getTex(m.userData.texKey);
            if (tex) {
                m.material.map = tex;
                m.material.opacity = m.userData.targetOpacity;
                m.material.needsUpdate = true;
            }
        }
        for (const p of this.parallaxPlanes) {
            const tex = this.assets.getTex(p.mesh.userData.texKey);
            if (tex) {
                p.mesh.material.map = tex;
                p.mesh.material.opacity = p.mesh.userData.targetOpacity;
                p.mesh.material.needsUpdate = true;
            }
        }
    }

    update(currentY, dtSec, timeSec) {
        const scroll = currentY || 0;
        this._lastCurY = scroll;

        if (this._isSpatialW1) {
            // TRUE 3D WORLD MOVEMENT: shifting all 3D environment roots by -scroll moves the entire
            // multi-depth 3D cathedral identically to moving the camera UP by +scroll! Every object
            // at depth z automatically projects at exact optical parallax rate camZ / (camZ - z)!
            this.farRoot.position.y = -scroll;
            this.midRoot.position.y = -scroll;
            this.nearRoot.position.y = -scroll;
            this.extFgRoot.position.y = -scroll;

            // Smoothly warm clearColor as player climbs from petrol-teal floor into sunlit turquoise canopy
            const climbT = Math.max(0, Math.min(1, scroll / 1500));
            const r = Math.round(14 + climbT * 28);
            const g = Math.round(51 + climbT * 78);
            const b = Math.round(60 + climbT * 74);
            this.clearColor = (r << 16) | (g << 8) | b;
        } else {
            for (const p of this.parallaxPlanes) {
                const rawShift = scroll * p.factor * 0.28;
                const shift = Math.max(-p.maxShift, Math.min(p.maxShift, rawShift));
                p.mesh.position.y = p.baseY - shift;
            }
        }

        for (const item of this.animatedItems) {
            if (item.kind === 'lanternSway') {
                item.obj.rotation.z = Math.sin(timeSec * item.speed + item.phase) * item.amp;
                const pulse = 0.93 + 0.09 * Math.sin(timeSec * 2.2 + item.phase * 1.3);
                item.halo.scale.set(item.baseHalo * pulse, item.baseHalo * pulse, 1);
            } else if (item.kind === 'swayZ') {
                item.obj.rotation.z = item.baseRotZ + Math.sin(timeSec * item.speed + item.phase) * item.amp;
            }
        }

        for (const p of this.ambientParticles) {
            if (p.isSpatial) {
                p.sprite.position.x = p.baseX + Math.sin(timeSec * 0.9 + p.phase) * p.driftAmp;
                p.sprite.position.y += p.vy * dtSec;
                if (p.sprite.position.y > p.maxY) {
                    p.sprite.position.y = p.minY;
                }
            } else {
                p.sprite.position.x += (p.vx + Math.sin(timeSec * 1.4 + p.phase) * 4) * dtSec;
                p.sprite.position.y += p.vy * dtSec;
                if (p.sprite.position.x < -25) p.sprite.position.x = 525;
                if (p.sprite.position.x > 525) p.sprite.position.x = -25;
                if (p.fallDown) {
                    if (p.sprite.position.y < -545) p.sprite.position.y = 20;
                } else if (p.sprite.position.y > 20) {
                    p.sprite.position.y = -545;
                }
            }
        }
    }

    dispose(farScene, midScene, nearScene, extFgScene = null) {
        if (this.farRoot && farScene) farScene.remove(this.farRoot);
        if (this.midRoot && midScene) midScene.remove(this.midRoot);
        if (this.nearRoot && nearScene) nearScene.remove(this.nearRoot);
        if (this.extFgRoot && extFgScene) extFgScene.remove(this.extFgRoot);
        for (const d of this._disposables) {
            if (d && typeof d.dispose === 'function') d.dispose();
        }
        this._disposables = [];
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
        this.cutoutMeshes = [];
    }
}
