// DioramaGoober.js — Matte Polymer Clay 3D Goober + unmistakable Wall-Slide
// Super-Jump VFX (Wall-Slide Coil -> Die-Cut Paper Starburst Ring -> Lime-Gold
// Scalloped Paper-Streamer Trail), purely view-driven with zero physics impact.

export default class DioramaGoober {
    constructor(THREE, textures, parentGroup) {
        this.THREE = THREE;
        this.textures = textures;
        this.parentGroup = parentGroup;

        // Visual root anchored at Goober's bottom-center hitbox seam (x+13, -(y+24))
        // so landing squash compresses cleanly onto platforms without floating!
        this.root = new THREE.Group();
        this.squashPivot = new THREE.Group();
        this.root.add(this.squashPivot);

        // 1. Matte Polymer Clay body (Candidate 1 — strictly armless & legless!)
        this.clayMat = new THREE.MeshStandardMaterial({
            color: 0x67cc3c,
            roughness: 0.78,
            metalness: 0.02,
            bumpMap: textures.clayBump,
            bumpScale: 0.42,
        });
        this.bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(12.2, 32, 24), this.clayMat);
        this.bodyMesh.scale.set(1.06, 0.96, 0.86);
        this.bodyMesh.position.set(0, 11.4, 0);
        this.bodyMesh.castShadow = true;
        this.bodyMesh.receiveShadow = true;
        this.squashPivot.add(this.bodyMesh);

        // 2. Sculpted dark-olive cyclops eye socket + glossy sky-blue glass-marble eye
        this.faceGroup = new THREE.Group();
        this.faceGroup.position.set(0, 12.2, 9.8);
        this.squashPivot.add(this.faceGroup);

        const socketMat = new THREE.MeshStandardMaterial({
            color: 0x3b7a24,
            roughness: 0.72,
            metalness: 0.02,
        });
        const socket = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.92, 12, 24), socketMat);
        socket.position.set(0, 2.3, 0.1);
        this.faceGroup.add(socket);

        this.eyeGroup = new THREE.Group();
        this.eyeGroup.position.set(0, 2.3, 0.15);
        this.faceGroup.add(this.eyeGroup);

        const scleraMat = new THREE.MeshStandardMaterial({
            color: 0xf9fcff,
            roughness: 0.14,
            metalness: 0.05,
        });
        this.sclera = new THREE.Mesh(new THREE.SphereGeometry(4.15, 20, 16), scleraMat);
        this.sclera.scale.set(1, 1, 0.52);
        this.eyeGroup.add(this.sclera);

        // Movable iris + pupil + specular catchlight
        this.irisPivot = new THREE.Group();
        this.irisPivot.position.set(0, 0, 1.95);
        this.eyeGroup.add(this.irisPivot);

        const irisMat = new THREE.MeshStandardMaterial({
            color: 0x3dc4f5,
            emissive: 0x166d96,
            emissiveIntensity: 0.22,
            roughness: 0.12,
            metalness: 0.08,
        });
        const iris = new THREE.Mesh(new THREE.CircleGeometry(2.55, 20), irisMat);
        this.irisPivot.add(iris);

        const pupil = new THREE.Mesh(
            new THREE.CircleGeometry(1.18, 16),
            new THREE.MeshBasicMaterial({ color: 0x101c26 })
        );
        pupil.position.z = 0.15;
        this.irisPivot.add(pupil);

        const gleam = new THREE.Mesh(
            new THREE.CircleGeometry(0.65, 12),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        gleam.position.set(-0.9, 0.95, 0.25);
        this.irisPivot.add(gleam);

        // 3. Sculpted expressive matte clay mouth cavity + cheerful smile
        this.mouthGroup = new THREE.Group();
        this.mouthGroup.position.set(0, -3.4, 0.4);
        this.faceGroup.add(this.mouthGroup);

        const mouthShape = new THREE.Shape();
        mouthShape.moveTo(-4.4, 1.0);
        mouthShape.quadraticCurveTo(0, 0.2, 4.4, 1.0);
        mouthShape.quadraticCurveTo(3.8, -3.2, 0, -3.4);
        mouthShape.quadraticCurveTo(-3.8, -3.2, -4.4, 1.0);
        const mouthCavity = new THREE.Mesh(
            new THREE.ExtrudeGeometry(mouthShape, { depth: 0.8, bevelEnabled: false }),
            new THREE.MeshStandardMaterial({ color: 0x1d4014, roughness: 0.88 })
        );
        mouthCavity.position.z = -0.35;
        this.mouthGroup.add(mouthCavity);

        const tongue = new THREE.Mesh(
            new THREE.SphereGeometry(1.9, 12, 10),
            new THREE.MeshStandardMaterial({ color: 0x4ca62e, roughness: 0.65 })
        );
        tongue.scale.set(1.25, 0.6, 0.45);
        tongue.position.set(0, -1.8, 0.4);
        this.mouthGroup.add(tongue);

        // Subtle golden boost aura (when carrying BoostFruit / Boost charge)
        this.boostAura = new THREE.Sprite(new THREE.SpriteMaterial({
            map: textures.goldGlow,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        }));
        this.boostAura.position.set(0, 12, -3);
        this.boostAura.scale.set(46, 46, 1);
        this.root.add(this.boostAura);

        // Wall-slide coil tension rim highlight
        this.wallCoilHalo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: textures.goldGlow,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        }));
        this.wallCoilHalo.position.set(0, 12, -2);
        this.wallCoilHalo.scale.set(34, 38, 1);
        this.root.add(this.wallCoilHalo);

        this.parentGroup.add(this.root);

        // 4. VFX Group (world-space, lives in parentGroup)
        this.vfxGroup = new THREE.Group();
        this.parentGroup.add(this.vfxGroup);

        // Dynamic scalloped lime-gold paper-streamer ribbon for Super-Jump flight!
        this.streamerPoints = [];
        this.maxStreamerPts = 22;
        this.streamerFade = 0;
        const vertCount = this.maxStreamerPts * 2;
        this.streamerPositions = new Float32Array(vertCount * 3);
        this.streamerUvs = new Float32Array(vertCount * 2);
        const indices = [];
        for (let i = 0; i < this.maxStreamerPts - 1; i++) {
            const a = i * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            indices.push(a, b, c, b, d, c);
        }
        this.streamerGeom = new THREE.BufferGeometry();
        this.streamerGeom.setAttribute('position', new THREE.BufferAttribute(this.streamerPositions, 3));
        this.streamerGeom.setAttribute('uv', new THREE.BufferAttribute(this.streamerUvs, 2));
        this.streamerGeom.setIndex(indices);
        this.streamerMat = new THREE.MeshBasicMaterial({
            map: textures.streamer,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        this.streamerMesh = new THREE.Mesh(this.streamerGeom, this.streamerMat);
        this.streamerMesh.frustumCulled = false;
        this.vfxGroup.add(this.streamerMesh);

        // Transient particles (starburst rings, paper confetti, wall-slide chalk puffs, death clay pop)
        this.starbursts = [];
        this.particles = [];

        // Spring animation state (purely view-side!)
        this.scaleX = 1;
        this.scaleY = 1;
        this.velScaleX = 0;
        this.velScaleY = 0;
        this.tiltZ = 0;
        this.blinkTimer = 2.4;
        this.blinkPhase = 0;
        this.prevVy = 0;
        this.prevCanJump = false;
        this.prevExploded = false;
        this.wallPuffTimer = 0;
        this.confettiTimer = 0;
    }

    _impulseSquash(sx, sy) {
        this.scaleX = sx;
        this.scaleY = sy;
        this.velScaleX = 0;
        this.velScaleY = 0;
    }

    spawnStarburst(wx, wy, dir) {
        const THREE = this.THREE;
        const mat = new THREE.MeshBasicMaterial({
            map: this.textures.starburst,
            transparent: true,
            opacity: 1,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), mat);
        mesh.position.set(wx, wy, 5);
        mesh.rotation.z = Math.random() * 0.6;
        mesh.scale.set(0.38, 0.38, 1);
        this.vfxGroup.add(mesh);
        this.starbursts.push({ mesh, age: 0, maxAge: 0.42 });

        // Burst 12 crisp tumbling cut-paper confetti squares (lime, gold, cream)
        const colors = [0x9af059, 0xffe46b, 0xfff8dc, 0x67cc3c];
        for (let i = 0; i < 12; i++) {
            const ang = (dir >= 0 ? -0.9 : Math.PI - 0.9) + (Math.random() - 0.5) * 1.9;
            const spd = 75 + Math.random() * 145;
            this._spawnPaperBit(
                wx, wy, 6 + Math.random() * 4,
                Math.cos(ang) * spd,
                Math.sin(ang) * spd + 55,
                colors[i % colors.length],
                4.2 + Math.random() * 3.0,
                0.48 + Math.random() * 0.28,
                true
            );
        }
    }

    _spawnPaperBit(x, y, z, vx, vy, colorHex, size, maxAge, isSquare = true) {
        const THREE = this.THREE;
        const geom = isSquare
            ? new THREE.PlaneGeometry(size, size * 0.85)
            : new THREE.SphereGeometry(size * 0.5, 8, 6);
        const mat = new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness: 0.75,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 1,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(x, y, z);
        this.vfxGroup.add(mesh);
        this.particles.push({
            mesh,
            vx,
            vy,
            vz: (Math.random() - 0.5) * 28,
            spinX: (Math.random() - 0.5) * 12,
            spinY: (Math.random() - 0.5) * 12,
            spinZ: (Math.random() - 0.5) * 12,
            gravity: isSquare ? -210 : -320,
            age: 0,
            maxAge,
        });
    }

    spawnExplosion(wx, wy) {
        // 24 bouncy matte-lime clay droplets + bright gold paper sparks
        const colors = [0x67cc3c, 0x7de04c, 0x4ca62e, 0xffe36e];
        for (let i = 0; i < 24; i++) {
            const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
            const spd = 65 + Math.random() * 165;
            this._spawnPaperBit(
                wx, wy, 4 + Math.random() * 6,
                Math.cos(ang) * spd,
                Math.sin(ang) * spd + 45,
                colors[i % colors.length],
                4.5 + Math.random() * 4.5,
                0.75 + Math.random() * 0.35,
                i % 4 === 3
            );
        }
    }

    handleEvents(events) {
        if (!Array.isArray(events)) return;
        for (const ev of events) {
            if (!ev) continue;
            if (ev.type === 'jump') {
                this._impulseSquash(0.76, 1.28);
            } else if (ev.type === 'super_jump_start') {
                this._impulseSquash(1.36, 0.72);
                const wx = ev.wallX !== undefined ? ev.wallX : ev.x;
                const wy = -ev.y;
                this.spawnStarburst(wx, wy, ev.dir || 1);
                this.streamerPoints = [];
                this.streamerFade = 1.0;
            } else if (ev.type === 'wall_jump') {
                this._impulseSquash(0.74, 1.30);
                // Small chalk burst even on a regular wall-jump
                const wx = ev.x;
                const wy = -ev.y;
                for (let i = 0; i < 5; i++) {
                    this._spawnPaperBit(
                        wx, wy, 4,
                        (ev.dir || 1) * (35 + Math.random() * 65),
                        25 + Math.random() * 55,
                        0xf7f5ee, 3.8, 0.32, true
                    );
                }
            }
        }
    }

    update(engine, dtSec, timeSec) {
        const guy = engine ? engine.testguy : null;
        if (!guy) {
            this.root.visible = false;
            return;
        }

        // Handle death explosion transition cleanly
        if (guy.exploded) {
            if (!this.prevExploded) {
                this.prevExploded = true;
                this.spawnExplosion(guy.x + 13, -(guy.y + 12));
            }
            this.root.visible = false;
            this._updateVfx(dtSec, false, guy);
            return;
        }
        this.prevExploded = false;
        this.root.visible = true;

        // Detect landing impact purely from simulation velocity/ground transition
        if (!this.prevCanJump && guy.canJump && !guy.isslide && this.prevVy > 2.5) {
            const impact = Math.min(1, this.prevVy / 14);
            this._impulseSquash(1 + 0.30 * impact, 1 - 0.26 * impact);
            // Cute miniature chalk dust puffs on landing
            for (const side of [-1, 1]) {
                this._spawnPaperBit(
                    guy.x + 13 + side * 8, -(guy.y + 23), 2,
                    side * (28 + Math.random() * 30), 22 + Math.random() * 20,
                    0xf2efe8, 3.2, 0.28, true
                );
            }
        }
        this.prevVy = guy.vy;
        this.prevCanJump = guy.canJump;

        // Position visual root cleanly at bottom-center of Guy.hitbox (x+13, y+24)
        const baseX = guy.x + 13;
        const baseY = -(guy.y + 24);
        let wallOffsetX = 0;

        // Target spring squash/stretch based on simulation state
        let targetSX = 1.0;
        let targetSY = 1.0;
        let targetTilt = 0;

        const isSuper = Boolean(engine.superJumpActive);
        if (guy.isslide) {
            // PHASE 1: Unmistakable Wall-Slide Coil Telegraph!
            targetSX = 0.74;
            targetSY = 1.22;
            const wallSide = guy.vx >= 0 ? 1 : -1;
            wallOffsetX = wallSide * 2.2;
            targetTilt = -wallSide * 0.08;
            this.wallCoilHalo.material.opacity = 0.35 + 0.18 * Math.sin(timeSec * 14);
            this.wallCoilHalo.position.x = wallSide * 6;

            // Emit rising white paper-chalk friction puffs
            this.wallPuffTimer -= dtSec;
            if (this.wallPuffTimer <= 0) {
                this.wallPuffTimer = 0.065;
                this._spawnPaperBit(
                    baseX + wallSide * 11, baseY + 12 + (Math.random() - 0.5) * 8, 4,
                    -wallSide * (12 + Math.random() * 18), 35 + Math.random() * 28,
                    0xfbf9f3, 3.6 + Math.random() * 2.0, 0.34, true
                );
            }
        } else {
            this.wallCoilHalo.material.opacity = Math.max(0, this.wallCoilHalo.material.opacity - dtSec * 4);
            if (isSuper) {
                // PHASE 3: Super-Jump aerodynamic diagonal stretch!
                targetSX = 1.26;
                targetSY = 0.80;
                const ang = Math.atan2(-guy.vy, guy.vx);
                targetTilt = Math.max(-0.55, Math.min(0.55, Math.sin(ang) * 0.45 * Math.sign(guy.vx || 1)));
            } else if (!guy.canJump) {
                // Normal air jump/fall stretch
                const stretch = Math.min(0.18, Math.abs(guy.vy) * 0.014);
                targetSX = 1 - stretch * 0.65;
                targetSY = 1 + stretch;
                targetTilt = -guy.vx * 0.028;
            } else if (Math.abs(guy.vx) > 0.6) {
                // Cheerful bouncy clay hop-waddle while moving on ground
                const bob = Math.abs(Math.sin(timeSec * 16));
                targetSX = 1.04 - bob * 0.08;
                targetSY = 0.96 + bob * 0.10;
                targetTilt = -guy.vx * 0.025;
            } else {
                // Gentle breathing clay idle
                const breath = Math.sin(timeSec * 3.2) * 0.03;
                targetSX = 1 + breath;
                targetSY = 1 - breath;
            }
        }

        // Critically-damped spring integration for buttery squash/stretch
        const stiffness = 210;
        const damping = 18;
        this.velScaleX += ((targetSX - this.scaleX) * stiffness - this.velScaleX * damping) * dtSec;
        this.velScaleY += ((targetSY - this.scaleY) * stiffness - this.velScaleY * damping) * dtSec;
        this.scaleX = Math.max(0.55, Math.min(1.55, this.scaleX + this.velScaleX * dtSec));
        this.scaleY = Math.max(0.55, Math.min(1.55, this.scaleY + this.velScaleY * dtSec));
        this.tiltZ += (targetTilt - this.tiltZ) * Math.min(1, dtSec * 14);

        this.root.position.set(baseX + wallOffsetX, baseY, 1.5);
        this.squashPivot.scale.set(this.scaleX, this.scaleY, 1);
        this.squashPivot.rotation.z = this.tiltZ;

        // Eye velocity look-ahead + periodic blink
        const lookX = Math.max(-1.3, Math.min(1.3, guy.vx * 0.22));
        const lookY = Math.max(-1.1, Math.min(1.1, -guy.vy * 0.09));
        this.irisPivot.position.x += (lookX - this.irisPivot.position.x) * Math.min(1, dtSec * 16);
        this.irisPivot.position.y += (lookY - this.irisPivot.position.y) * Math.min(1, dtSec * 16);

        this.blinkTimer -= dtSec;
        if (this.blinkTimer <= 0) {
            this.blinkPhase = 0.13;
            this.blinkTimer = 2.2 + Math.random() * 2.8;
        }
        if (this.blinkPhase > 0) {
            this.blinkPhase = Math.max(0, this.blinkPhase - dtSec);
            const closeAmt = Math.sin((this.blinkPhase / 0.13) * Math.PI);
            this.eyeGroup.scale.y = Math.max(0.12, 1 - closeAmt * 0.88);
        } else if (guy.isslide) {
            // Determined wall-slide squint
            this.eyeGroup.scale.set(1.06, 0.68, 1);
        } else if (isSuper) {
            // Wide thrilled eye during super jump!
            this.eyeGroup.scale.set(1.18, 1.18, 1);
        } else {
            this.eyeGroup.scale.set(1, 1, 1);
        }

        // Expressive mouth scaling by state
        if (isSuper) {
            this.mouthGroup.scale.set(1.28, 1.32, 1);
        } else if (guy.isslide) {
            this.mouthGroup.scale.set(0.85, 0.55, 1);
        } else if (guy.vy > 7) {
            this.mouthGroup.scale.set(0.82, 1.28, 1);
        } else {
            this.mouthGroup.scale.set(1.0, 1.0, 1);
        }

        // Boost aura glow (golden paper lantern sheen when boosted)
        const boostTarget = guy.boost > 0 ? 0.85 : 0;
        this.boostAura.material.opacity += (boostTarget - this.boostAura.material.opacity) * Math.min(1, dtSec * 10);
        if (this.boostAura.material.opacity > 0.02) {
            const s = 44 + 6 * Math.sin(timeSec * 10);
            this.boostAura.scale.set(s, s, 1);
        }

        this._updateVfx(dtSec, isSuper, guy);
    }

    _updateVfx(dtSec, isSuper, guy) {
        // 1. Update paper starburst rings
        for (let i = this.starbursts.length - 1; i >= 0; i--) {
            const sb = this.starbursts[i];
            sb.age += dtSec;
            const t = sb.age / sb.maxAge;
            if (t >= 1) {
                this.vfxGroup.remove(sb.mesh);
                sb.mesh.geometry.dispose();
                sb.mesh.material.dispose();
                this.starbursts.splice(i, 1);
            } else {
                const ease = 1 - Math.pow(1 - t, 3);
                const s = 0.38 + ease * 1.55;
                sb.mesh.scale.set(s, s, 1);
                sb.mesh.rotation.z += dtSec * 1.6;
                sb.mesh.material.opacity = 1 - t * t;
            }
        }

        // 2. Update tumbling cut-paper bits & clay droplets
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.age += dtSec;
            if (p.age >= p.maxAge) {
                this.vfxGroup.remove(p.mesh);
                p.mesh.geometry.dispose();
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
                continue;
            }
            p.vy += p.gravity * dtSec;
            p.mesh.position.x += p.vx * dtSec;
            p.mesh.position.y += p.vy * dtSec;
            p.mesh.position.z += p.vz * dtSec;
            p.mesh.rotation.x += p.spinX * dtSec;
            p.mesh.rotation.y += p.spinY * dtSec;
            p.mesh.rotation.z += p.spinZ * dtSec;
            const rem = 1 - p.age / p.maxAge;
            p.mesh.material.opacity = Math.min(1, rem * 1.4);
        }

        // 3. Update Super-Jump scalloped lime-gold paper-streamer ribbon!
        if (isSuper && guy && !guy.exploded) {
            this.streamerFade = 1.0;
            this.streamerPoints.push({ x: guy.x + 13, y: -(guy.y + 12) });
            if (this.streamerPoints.length > this.maxStreamerPts) {
                this.streamerPoints.shift();
            }
            // Sprinkle trailing gold confetti flecks while soaring!
            this.confettiTimer -= dtSec;
            if (this.confettiTimer <= 0) {
                this.confettiTimer = 0.04;
                this._spawnPaperBit(
                    guy.x + 13, -(guy.y + 12), 2.5,
                    -guy.vx * 8 + (Math.random() - 0.5) * 35,
                    (Math.random() - 0.5) * 35,
                    Math.random() > 0.45 ? 0xffe46b : 0x9cf05a,
                    3.6 + Math.random() * 2.4,
                    0.38,
                    true
                );
            }
        } else {
            // Smooth linger fade (~0.35s) so the ribbon reads cleanly even on short super-jumps!
            this.streamerFade = Math.max(0, this.streamerFade - dtSec * 2.6);
            if (this.streamerFade <= 0.01) {
                this.streamerPoints.length = 0;
            }
        }

        if (this.streamerPoints.length >= 2 && this.streamerFade > 0.01) {
            this.streamerMesh.visible = true;
            this.streamerMat.opacity = this.streamerFade * 0.98;
            const n = this.streamerPoints.length;
            const posAttr = this.streamerGeom.attributes.position;
            const uvAttr = this.streamerGeom.attributes.uv;

            for (let i = 0; i < this.maxStreamerPts; i++) {
                const idx = Math.min(i, n - 1);
                const pt = this.streamerPoints[idx];
                const prev = this.streamerPoints[Math.max(0, idx - 1)];
                const next = this.streamerPoints[Math.min(n - 1, idx + 1)];
                let tx = next.x - prev.x;
                let ty = next.y - prev.y;
                const len = Math.hypot(tx, ty) || 1;
                tx /= len;
                ty /= len;
                const nx = -ty;
                const ny = tx;
                const u = n > 1 ? idx / (n - 1) : 1;
                const halfW = (3.5 + u * 10.5);

                const v0 = i * 2;
                const v1 = v0 + 1;
                posAttr.setXYZ(v0, pt.x + nx * halfW, pt.y + ny * halfW, 2.0);
                posAttr.setXYZ(v1, pt.x - nx * halfW, pt.y - ny * halfW, 2.0);
                uvAttr.setXY(v0, u, 0);
                uvAttr.setXY(v1, u, 1);
            }
            posAttr.needsUpdate = true;
            uvAttr.needsUpdate = true;
            this.streamerGeom.setDrawRange(0, (n - 1) * 6);
        } else {
            this.streamerMesh.visible = false;
        }
    }

    onScroll(scrollDelta) {
        // Shift world-space trail points & VFX cleanly when camera scrolls vertically
        for (const pt of this.streamerPoints) {
            pt.y -= scrollDelta;
        }
        for (const sb of this.starbursts) {
            sb.mesh.position.y -= scrollDelta;
        }
        for (const p of this.particles) {
            p.mesh.position.y -= scrollDelta;
        }
    }

    resetForLevel() {
        this.streamerPoints.length = 0;
        this.streamerFade = 0;
        this.streamerMesh.visible = false;
        this.scaleX = 1;
        this.scaleY = 1;
        this.velScaleX = 0;
        this.velScaleY = 0;
        this.tiltZ = 0;
        this.prevVy = 0;
        this.prevCanJump = false;
        this.prevExploded = false;
        this.root.visible = true;
        for (const sb of this.starbursts) {
            this.vfxGroup.remove(sb.mesh);
            sb.mesh.geometry.dispose();
            sb.mesh.material.dispose();
        }
        this.starbursts.length = 0;
        for (const p of this.particles) {
            this.vfxGroup.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mesh.material.dispose();
        }
        this.particles.length = 0;
    }

    dispose() {
        this.parentGroup.remove(this.root);
        this.parentGroup.remove(this.vfxGroup);
        this.streamerGeom.dispose();
        this.streamerMat.dispose();
    }
}
