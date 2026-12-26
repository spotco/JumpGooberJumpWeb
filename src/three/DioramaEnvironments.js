// DioramaEnvironments.js — Blender Cycles 3-plane shadowbox backdrops (far, mid, near)
// layered in true 3D Z-depth for our 2-band Depth-of-Field blur pipeline, enriched
// with live animated 3D motes, swaying dandelion halos, and warm streetlamp glow.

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
        this.clearColor = 0xd9cde8;
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
        this._pendingSwap = false;
    }

    build(worldIndex, farScene, midScene) {
        this.dispose(farScene, midScene);
        this.worldIndex = worldIndex === 2 || worldIndex === 3 ? worldIndex : 1;
        this.farRoot = new THREE.Group();
        this.midRoot = new THREE.Group();
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
        this._farScene = farScene;
        this._midScene = midScene;

        const clearColors = { 1: 0xd9cde8, 2: 0xcfc7e3, 3: 0xbcb0cf };
        this.clearColor = clearColors[this.worldIndex] || 0xd9cde8;

        this._buildCyclesPlanes();
        this._buildLiveAccents();

        farScene.add(this.farRoot);
        midScene.add(this.midRoot);

        // If Blender PNG textures are still loading, re-bind once ready!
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
        // Perspective camera at z=1849 sees wider frustum at deeper Z:
        // At z=-230 -> scale ~1.124 -> width ~590, height ~610
        // At z=-125 -> scale ~1.068 -> width ~560, height ~580
        // At z=-62  -> scale ~1.034 -> width ~540, height ~560
        // Make planes generously tall for smooth vertical parallax scroll!
        const farPlane = this._makeDepthPlane(-230, 620, 645, `bg_w${w}_far`, false, 1.0);
        this.farRoot.add(farPlane);
        this.parallaxPlanes.push({ mesh: farPlane, baseY: -260, factor: 0.05, maxShift: 55 });

        const midPlane = this._makeDepthPlane(-125, 585, 610, `bg_w${w}_mid`, true, 1.0);
        this.midRoot.add(midPlane);
        this.parallaxPlanes.push({ mesh: midPlane, baseY: -260, factor: 0.11, maxShift: 75 });

        const nearPlane = this._makeDepthPlane(-62, 550, 575, `bg_w${w}_near`, true, 1.0);
        this.midRoot.add(nearPlane);
        this.parallaxPlanes.push({ mesh: nearPlane, baseY: -260, factor: 0.16, maxShift: 90 });
    }

    _buildLiveAccents() {
        const THREE = this.THREE;
        const rng = mulberry32(8100 + this.worldIndex * 73);

        if (this.worldIndex === 1) {
            // Drifting glowing cyan bioluminescent forest spores
            this._spawnAmbientMotes(this.midRoot, this.textures.cyanGlow, 28, 0.72, 12, rng, false);
        } else if (this.worldIndex === 2) {
            // Soft misty mountain sparkles drifting gently
            this._spawnAmbientMotes(this.midRoot, this.textures.cyanGlow, 20, 0.50, 9, rng, false);
        } else {
            // Warm glowing halos over the Blender Cycles streetlamps + gentle falling snowflakes
            const lampHalos = [[60, -135, -55], [442, -92, -55], [142, -265, -55]];
            for (const [lx, ly, lz] of lampHalos) {
                const sp = new THREE.Sprite(new THREE.SpriteMaterial({
                    map: this.textures.warmLampGlow,
                    transparent: true,
                    opacity: 0.72,
                    depthWrite: false,
                }));
                sp.position.set(lx, ly, lz);
                sp.scale.set(82, 82, 1);
                this.midRoot.add(sp);
                this.animatedItems.push({ kind: 'pulseSprite', obj: sp, baseScale: 82, phase: rng() * 6.28 });
            }
            this._spawnAmbientMotes(this.midRoot, this.textures.warmLampGlow, 26, 0.58, 7, rng, true);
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
            }));
            const s = size * (0.6 + rng() * 0.75);
            sp.scale.set(s, s, 1);
            sp.position.set(rng() * 520 - 10, -rng() * 540 + 10, -50 - rng() * 60);
            parent.add(sp);
            this.ambientParticles.push({
                sprite: sp,
                vx: (rng() - 0.5) * 9,
                vy: fallDown ? -(16 + rng() * 20) : (5 + rng() * 10),
                phase: rng() * Math.PI * 2,
                fallDown,
            });
        }
    }

    update(currentY, dtSec, timeSec) {
        const scroll = currentY || 0;
        for (const p of this.parallaxPlanes) {
            // Smooth bounded parallax shift so the shadowbox framing stays lush at every altitude!
            const shift = Math.max(-p.maxShift, Math.min(p.maxShift, scroll * p.factor * 0.35));
            p.mesh.position.y = p.baseY - shift;
        }
        for (const item of this.animatedItems) {
            if (item.kind === 'pulseSprite') {
                const s = item.baseScale * (0.94 + 0.08 * Math.sin(timeSec * 2.4 + item.phase));
                item.obj.scale.set(s, s, 1);
            }
        }
        for (const p of this.ambientParticles) {
            p.sprite.position.x += (p.vx + Math.sin(timeSec * 1.4 + p.phase) * 5) * dtSec;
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

    dispose(farScene, midScene) {
        if (this.farRoot && farScene) farScene.remove(this.farRoot);
        if (this.midRoot && midScene) midScene.remove(this.midRoot);
        this.animatedItems = [];
        this.ambientParticles = [];
        this.parallaxPlanes = [];
    }
}
