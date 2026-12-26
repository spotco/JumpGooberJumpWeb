// DioramaEnvironments.js — 3-plane Cycles shadowbox backdrops (far, mid, near)
// with Codex-spec overscan dimensions (ZERO vertical scrolling seams!), separate
// near/mid/far depth-blur bands, and zero double-ACES grading!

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
    constructor(THREE, textures, assets) {
        this.THREE = THREE;
        this.textures = textures;
        this.assets = assets;
        this.worldIndex = 0;
        this.farRoot = new THREE.Group();
        this.midRoot = new THREE.Group();
        this.nearRoot = new THREE.Group();
        this.clearColor = 0xded3e2;
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
        this._pendingSwap = false;
    }

    build(worldIndex, farScene, midScene, nearScene) {
        this.dispose(farScene, midScene, nearScene);
        this.worldIndex = worldIndex === 2 || worldIndex === 3 ? worldIndex : 1;
        this.farRoot = new THREE.Group();
        this.midRoot = new THREE.Group();
        this.nearRoot = new THREE.Group();
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];

        const clearColors = { 1: 0xded3e2, 2: 0xcfc7e3, 3: 0xbcb0cf };
        this.clearColor = clearColors[this.worldIndex] || 0xded3e2;

        this._buildCyclesPlanes();
        this._buildLiveAccents();

        farScene.add(this.farRoot);
        midScene.add(this.midRoot);
        nearScene.add(this.nearRoot);

        if (this.assets && !this.assets.ready && !this._pendingSwap) {
            this._pendingSwap = true;
            this.assets.whenReady().then(() => {
                this._pendingSwap = false;
                this._refreshPlaneTextures();
            });
        }
    }

    _makeDepthPlane(z, width, height, texKey, transparent, opacity = 1.0) {
        const THREE = this.THREE;
        const tex = this.assets ? this.assets.getTex(texKey) : null;
        const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            map: tex || null,
            transparent,
            opacity: tex ? opacity : 0.0,
            depthWrite: !transparent,
            toneMapped: false,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
        mesh.position.set(250, -260, z);
        mesh.userData.texKey = texKey;
        mesh.userData.targetOpacity = opacity;
        return mesh;
    }

    _refreshPlaneTextures() {
        if (!this.assets) return;
        for (const p of this.parallaxPlanes) {
            const tex = this.assets.getTex(p.mesh.userData.texKey);
            if (tex) {
                p.mesh.material.map = tex;
                p.mesh.material.opacity = p.mesh.userData.targetOpacity;
                p.mesh.material.needsUpdate = true;
            }
        }
    }

    _buildCyclesPlanes() {
        const w = this.worldIndex;
        // Codex Spec 3.3 exact overscan formula:
        //   frustumHeight(z) = 520 * (1 + |z|/1849)
        //   planeHeight >= frustumHeight + 2 * (maxShift + 12)
        // World 1 renders at 1024x1280 (1:1.25 aspect) -> zero stretching AND zero vertical seams!
        const farPlane = this._makeDepthPlane(-230, 620, 775, `bg_w${w}_far`, false, 1.0);
        this.farRoot.add(farPlane);
        this.parallaxPlanes.push({ mesh: farPlane, baseY: -260, factor: 0.055, maxShift: 64 });

        const midPlane = this._makeDepthPlane(-125, 588, 756, `bg_w${w}_mid`, true, 1.0);
        this.midRoot.add(midPlane);
        this.parallaxPlanes.push({ mesh: midPlane, baseY: -260, factor: 0.105, maxShift: 76 });

        const nearPlane = this._makeDepthPlane(-62, 560, 752, `bg_w${w}_near`, true, 1.0);
        this.nearRoot.add(nearPlane);
        // Anchor near meadow floor (pink wool felt hills) so it smoothly scrolls downward out of frame as you climb!
        this.parallaxPlanes.push({
            mesh: nearPlane,
            baseY: -260,
            factor: w === 1 ? 0.55 : 0.155,
            maxShift: w === 1 ? 620 : 88,
            useFullParallax: w === 1,
        });
    }

    _buildLiveAccents() {
        const THREE = this.THREE;
        const rng = mulberry32(8100 + this.worldIndex * 73);

        if (this.worldIndex === 1) {
            // Subtle drifting bioluminescent cyan pollen motes (restrained so silhouettes stay crystal clear)
            this._spawnAmbientMotes(this.nearRoot, this.textures.cyanGlow, 16, 0.52, 8.5, rng, false);
        } else if (this.worldIndex === 2) {
            this._spawnAmbientMotes(this.nearRoot, this.textures.cyanGlow, 16, 0.44, 8, rng, false);
        } else {
            const lampHalos = [[60, -135, -55], [442, -92, -55], [142, -265, -55]];
            for (const [lx, ly, lz] of lampHalos) {
                const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                    map: this.textures.warmLampGlow,
                    transparent: true,
                    opacity: 0.72,
                    depthWrite: false,
                    toneMapped: false,
                }));
                sp.position.set(lx, ly, lz);
                sp.scale.set(82, 82, 1);
                this.nearRoot.add(sp);
                this.animatedItems.push({ kind: 'pulseSprite', obj: sp, baseScale: 82, phase: rng() * 6.28 });
            }
            this._spawnAmbientMotes(this.nearRoot, this.textures.warmLampGlow, 22, 0.52, 6.5, rng, true);
        }
    }

    _spawnAmbientMotes(parent, texture, count, opacity, size, rng, fallDown = false) {
        const THREE = this.THREE;
        for (let i = 0; i < count; i++) {
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                opacity: opacity * (0.45 + rng() * 0.55),
                depthWrite: false,
                toneMapped: false,
            }));
            const s = size * (0.6 + rng() * 0.7);
            sp.scale.set(s, s, 1);
            sp.position.set(rng() * 520 - 10, -rng() * 540 + 10, -48 - rng() * 40);
            parent.add(sp);
            this.ambientParticles.push({
                sprite: sp,
                vx: (rng() - 0.5) * 7,
                vy: fallDown ? -(14 + rng() * 16) : (4 + rng() * 8),
                phase: rng() * Math.PI * 2,
                fallDown,
            });
        }
    }

    update(currentY, dtSec, timeSec) {
        const scroll = currentY || 0;
        for (const p of this.parallaxPlanes) {
            // Bounded vertical shift strictly within overscan margin (near meadow scrolls freely down offscreen as player climbs!)
            const rawShift = p.useFullParallax ? scroll * p.factor : scroll * p.factor * 0.28;
            const shift = Math.max(-p.maxShift, Math.min(p.maxShift, rawShift));
            p.mesh.position.y = p.baseY - shift;
        }
        for (const item of this.animatedItems) {
            if (item.kind === 'pulseSprite') {
                const s = item.baseScale * (0.94 + 0.08 * Math.sin(timeSec * 2.4 + item.phase));
                item.obj.scale.set(s, s, 1);
            }
        }
        for (const p of this.ambientParticles) {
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

    dispose(farScene, midScene, nearScene) {
        if (this.farRoot && farScene) farScene.remove(this.farRoot);
        if (this.midRoot && midScene) midScene.remove(this.midRoot);
        if (this.nearRoot && nearScene) nearScene.remove(this.nearRoot);
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
    }
}
