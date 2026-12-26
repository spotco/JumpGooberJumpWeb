// DioramaGoober.js — Candidate 1 Matte Polymer Clay 3D Goober with 6 Blender-sculpted
// shared-topology morph poses (rest, coil, pushoff, launch, soar, landing), separate
// un-squashed facial mount, grounded contact shadow ellipse, asymmetric torn metallic-paper
// starburst anchored to wall seam, and FPS-independent distance-sampled gold-lime ribbon!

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

export default class DioramaGoober {
    constructor(THREE, textures, assets, parentGroup) {
        this.THREE = THREE;
        this.textures = textures;
        this.assets = assets;
        this.parentGroup = parentGroup;
        this.rng = mulberry32(424242);

        this.root = new THREE.Group();
        this.bodyPivot = new THREE.Group();
        this.root.add(this.bodyPivot);

        // Codex Spec 3.6: Bright Candidate 1 Matte Polymer Clay (#83C74B, roughness 0.64 -> Gate B Y' 135-155!)
        this.clayMat = new THREE.MeshStandardMaterial({
            color: 0x76bc3f,
            roughness: 0.64,
            metalness: 0.0,
            bumpMap: textures.clayBump,
            bumpScale: 0.08,
            emissive: 0x0f1f06,
            emissiveIntensity: 0.08,
        });

        // Placeholder sphere upgraded seamlessly to 6-pose Blender morph mesh once goober_poses.json loads!
        this.morphData = null;
        this.morphPosBuf = null;
        this.morphNrmBuf = null;
        this.bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(12.2, 28, 20), this.clayMat);
        this.bodyMesh.position.set(0, 11.5, 0);
        this.bodyMesh.castShadow = true;
        this.bodyMesh.receiveShadow = true;
        this.bodyPivot.add(this.bodyMesh);

        this._tryAttachSculptedPoses();
        if (this.assets && !this.assets.ready) {
            this.assets.whenReady().then(() => this._tryAttachSculptedPoses());
        }

        // Separate UN-SQUASHED facial mount so Goober's eye stays circular & readable during all 5 Super-Jump poses!
        this.faceGroup = new THREE.Group();
        this.faceGroup.position.set(0, 12.6, 10.1);
        this.root.add(this.faceGroup);

        // Subtle recessed olive rim (Codex Spec: 0.55u width, never mechanical!)
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x4b7d2b, roughness: 0.72, metalness: 0.0 });
        const rim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.52, 10, 24), rimMat);
        rim.position.set(0, 1.8, -0.2);
        this.faceGroup.add(rim);

        this.eyeGroup = new THREE.Group();
        this.eyeGroup.position.set(0, 1.8, 0.0);
        this.faceGroup.add(this.eyeGroup);

        // Warm ivory sclera (#F6F3DC), diameter 8.4u
        const scleraMat = new THREE.MeshStandardMaterial({
            color: 0xf6f3dc,
            roughness: 0.24,
            metalness: 0.0,
            emissive: 0x26241d,
            emissiveIntensity: 0.18,
        });
        this.sclera = new THREE.Mesh(new THREE.SphereGeometry(4.15, 22, 16), scleraMat);
        this.sclera.scale.set(1, 1, 0.48);
        this.eyeGroup.add(this.sclera);

        // Simple Candidate 1 sky-blue iris (#349FD1, diameter 4.0u) + crisp catchlight (0.95u)
        this.irisPivot = new THREE.Group();
        this.irisPivot.position.set(0, 0, 1.98);
        this.eyeGroup.add(this.irisPivot);

        const iris = new THREE.Mesh(
            new THREE.CircleGeometry(2.15, 20),
            new THREE.MeshBasicMaterial({ color: 0x349fd1, toneMapped: false })
        );
        this.irisPivot.add(iris);

        const pupil = new THREE.Mesh(
            new THREE.CircleGeometry(0.95, 16),
            new THREE.MeshBasicMaterial({ color: 0x173245, toneMapped: false })
        );
        pupil.position.z = 0.08;
        this.irisPivot.add(pupil);

        const gleam = new THREE.Mesh(
            new THREE.CircleGeometry(0.55, 12),
            new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
        );
        gleam.position.set(-0.72, 0.78, 0.16);
        this.irisPivot.add(gleam);

        // Happy Candidate 1 smile (width 9.6u, height 4.5u, #24441B cavity, #83B54E tongue!)
        this.mouthGroup = new THREE.Group();
        this.mouthGroup.position.set(0, -4.2, 0.35);
        this.faceGroup.add(this.mouthGroup);

        const mouthShape = new THREE.Shape();
        mouthShape.moveTo(-4.8, 1.2);
        mouthShape.quadraticCurveTo(0, 0.4, 4.8, 1.2);
        mouthShape.quadraticCurveTo(4.1, -3.4, 0, -3.6);
        mouthShape.quadraticCurveTo(-4.1, -3.4, -4.8, 1.2);
        const mouthCavity = new THREE.Mesh(
            new THREE.ShapeGeometry(mouthShape, 14),
            new THREE.MeshBasicMaterial({ color: 0x24441b, toneMapped: false })
        );
        this.mouthGroup.add(mouthCavity);

        const tongueShape = new THREE.Shape();
        tongueShape.absellipse(0, -2.0, 2.7, 1.25, 0, Math.PI * 2, false, 0);
        const tongue = new THREE.Mesh(
            new THREE.ShapeGeometry(tongueShape, 12),
            new THREE.MeshBasicMaterial({ color: 0x83b54e, toneMapped: false })
        );
        tongue.position.z = 0.10;
        this.mouthGroup.add(tongue);

        // Soft grounded contact shadow ellipse (21x4u, #392740, fades with height above supporting wall!)
        this.contactShadow = new THREE.Mesh(
            new THREE.PlaneGeometry(22, 5.2),
            new THREE.MeshBasicMaterial({
                map: textures.contactShadow,
                transparent: true,
                opacity: 0.42,
                depthWrite: false,
                toneMapped: false,
            })
        );
        this.contactShadow.position.set(0, 0.6, 0.6);
        this.parentGroup.add(this.contactShadow);

        // Boost charge glow halo
        this.boostAura = new THREE.Sprite(new THREE.SpriteMaterial({
            map: textures.goldGlow,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            toneMapped: false,
        }));
        this.boostAura.position.set(0, 12, -3);
        this.boostAura.scale.set(42, 42, 1);
        this.root.add(this.boostAura);

        this.parentGroup.add(this.root);

        // World-space VFX group
        this.vfxGroup = new THREE.Group();
        this.parentGroup.add(this.vfxGroup);

        // FPS-independent distance-sampled tapered gold-lime metallic paper streamer (Codex Spec 3.7!)
        this.streamerPoints = [];
        this.maxStreamerPts = 28;
        this.streamerFade = 0;
        this.streamerTotalLen = 0;
        const vertCount = this.maxStreamerPts * 2;
        this.streamerPositions = new Float32Array(vertCount * 3);
        this.streamerUvs = new Float32Array(vertCount * 2);
        const indices = [];
        for (let i = 0; i < this.maxStreamerPts - 1; i++) {
            const a = i * 2;
            indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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
            toneMapped: false,
        });
        this.streamerMesh = new THREE.Mesh(this.streamerGeom, this.streamerMat);
        this.streamerMesh.frustumCulled = false;
        this.vfxGroup.add(this.streamerMesh);

        this.starbursts = [];
        this.particles = [];

        // Pose & choreography state
        this.poseWeights = { rest: 1, coil: 0, pushoff: 0, launch: 0, soar: 0, landing: 0 };
        this.superJumpElapsed = 0;
        this.landingTimer = 0;
        this.lastWallContactX = null;
        this.lastWallContactY = null;
        this.lastWallSide = 1;
        this.blinkTimer = 2.6;
        this.blinkPhase = 0;
        this.prevVy = 0;
        this.prevCanJump = false;
        this.prevExploded = false;
        this.wallPuffTimer = 0;
        this.confettiTimer = 0;
    }

    _tryAttachSculptedPoses() {
        if (this.morphData || !this.assets) return;
        const data = this.assets.getRawModel('goober_poses');
        if (!data || !data.poses || !data.poses.rest) return;
        const THREE = this.THREE;
        this.morphData = data;
        const nFloats = data.poses.rest.positions.length;
        this.morphPosBuf = new Float32Array(nFloats);
        this.morphNrmBuf = new Float32Array(nFloats);
        this.morphPosBuf.set(data.poses.rest.positions);
        this.morphNrmBuf.set(data.poses.rest.normals);

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(this.morphPosBuf, 3));
        geom.setAttribute('normal', new THREE.BufferAttribute(this.morphNrmBuf, 3));
        geom.setIndex(data.indices);

        this.bodyPivot.remove(this.bodyMesh);
        this.bodyMesh.geometry.dispose();
        this.bodyMesh = new THREE.Mesh(geom, this.clayMat);
        this.bodyMesh.castShadow = true;
        this.bodyMesh.receiveShadow = true;
        this.bodyPivot.add(this.bodyMesh);
    }

    _applyBlendedMorph(weights, flipX = 1) {
        if (!this.morphData || !this.morphPosBuf) return;
        const poses = this.morphData.poses;
        const posOut = this.morphPosBuf;
        const nrmOut = this.morphNrmBuf;
        const len = posOut.length;

        const active = [];
        let sumW = 0;
        for (const name of Object.keys(weights)) {
            const w = weights[name];
            if (w > 0.002 && poses[name]) {
                active.push([poses[name], w]);
                sumW += w;
            }
        }
        if (sumW <= 0) return;
        const inv = 1 / sumW;

        for (let i = 0; i < len; i += 3) {
            let px = 0, py = 0, pz = 0;
            let nx = 0, ny = 0, nz = 0;
            for (let k = 0; k < active.length; k++) {
                const p = active[k][0];
                const w = active[k][1] * inv;
                px += p.positions[i] * w;
                py += p.positions[i + 1] * w;
                pz += p.positions[i + 2] * w;
                nx += p.normals[i] * w;
                ny += p.normals[i + 1] * w;
                nz += p.normals[i + 2] * w;
            }
            posOut[i] = px * flipX;
            posOut[i + 1] = py;
            posOut[i + 2] = pz;
            const nlen = Math.hypot(nx * flipX, ny, nz) || 1;
            nrmOut[i] = (nx * flipX) / nlen;
            nrmOut[i + 1] = ny / nlen;
            nrmOut[i + 2] = nz / nlen;
        }
        this.bodyMesh.geometry.attributes.position.needsUpdate = true;
        this.bodyMesh.geometry.attributes.normal.needsUpdate = true;
    }

    spawnStarburst(wx, wy, dir) {
        const THREE = this.THREE;
        const mat = new THREE.MeshBasicMaterial({
            map: this.textures.starburst,
            transparent: true,
            opacity: 1,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false,
        });
        // Codex Spec: 30-43u asymmetric torn metallic-paper burst anchored directly on the contacted wall!
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), mat);
        mesh.position.set(wx, wy, 5.5);
        mesh.rotation.z = (this.rng() - 0.5) * 0.8;
        mesh.scale.set(0.42, 0.42, 1);
        this.vfxGroup.add(mesh);
        this.starbursts.push({ mesh, age: 0, maxAge: 0.36 });

        // 6 triangular gold & lime paper shards + 2 white folded-paper friction puffs
        const colors = [0xf2cf61, 0xfff0a5, 0xb9db58, 0xf2cf61];
        for (let i = 0; i < 6; i++) {
            const ang = (dir >= 0 ? -0.5 : Math.PI + 0.5) + (this.rng() - 0.5) * 1.6;
            const spd = 75 + this.rng() * 120;
            this._spawnShard(
                wx, wy, 6.2,
                Math.cos(ang) * spd, Math.sin(ang) * spd + 45,
                colors[i % colors.length],
                4.8 + this.rng() * 3.0,
                0.38 + this.rng() * 0.22,
                true
            );
        }
        for (let i = 0; i < 2; i++) {
            this._spawnShard(
                wx, wy + (i === 0 ? 5 : -5), 5.0,
                dir * (22 + this.rng() * 28), 20 + this.rng() * 35,
                0xf6f3ee, 5.5, 0.30, false
            );
        }
    }

    _spawnShard(x, y, z, vx, vy, colorHex, size, maxAge, isTriangle = true) {
        const THREE = this.THREE;
        let geom;
        if (isTriangle) {
            const s = new THREE.Shape();
            s.moveTo(0, size * 0.65);
            s.lineTo(-size * 0.5, -size * 0.45);
            s.lineTo(size * 0.55, -size * 0.35);
            s.closePath();
            geom = new THREE.ShapeGeometry(s);
        } else {
            geom = new THREE.CircleGeometry(size * 0.5, 6);
        }
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 1,
            toneMapped: false,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(x, y, z);
        this.vfxGroup.add(mesh);
        this.particles.push({
            mesh,
            vx,
            vy,
            vz: (this.rng() - 0.5) * 20,
            spinZ: (this.rng() - 0.5) * 10,
            gravity: isTriangle ? -210 : -80,
            age: 0,
            maxAge,
        });
    }

    spawnExplosion(wx, wy) {
        const colors = [0x83c74b, 0xa3d875, 0x537f2f, 0xf2cf61];
        for (let i = 0; i < 22; i++) {
            const ang = (i / 22) * Math.PI * 2 + this.rng() * 0.2;
            const spd = 60 + this.rng() * 155;
            this._spawnShard(
                wx, wy, 5,
                Math.cos(ang) * spd, Math.sin(ang) * spd + 45,
                colors[i % colors.length],
                4.5 + this.rng() * 4.0,
                0.70 + this.rng() * 0.32,
                i % 3 === 0
            );
        }
    }

    handleEvents(events) {
        if (!Array.isArray(events)) return;
        for (const ev of events) {
            if (!ev) continue;
            if (ev.type === 'super_jump_start') {
                // Anchor starburst strictly to last observed wall contact seam!
                const wx = this.lastWallContactX !== null ? this.lastWallContactX : (ev.wallX !== undefined ? ev.wallX : ev.x);
                const wy = this.lastWallContactY !== null ? this.lastWallContactY : -ev.y;
                this.spawnStarburst(wx, wy, ev.dir || 1);
                this.superJumpElapsed = 0;
                this.streamerPoints = [{ x: wx, y: wy }];
                this.streamerFade = 1.0;
            } else if (ev.type === 'wall_jump') {
                const wx = this.lastWallContactX !== null ? this.lastWallContactX : ev.x;
                const wy = this.lastWallContactY !== null ? this.lastWallContactY : -ev.y;
                for (let i = 0; i < 3; i++) {
                    this._spawnShard(wx, wy, 4.5, (ev.dir || 1) * (25 + this.rng() * 45), 25 + this.rng() * 40, 0xf6f3ee, 4.2, 0.28, false);
                }
            }
        }
    }

    _updateContactShadow(guy, walls) {
        if (!guy || guy.exploded || !walls) {
            this.contactShadow.visible = false;
            return;
        }
        const gx = guy.x + 13;
        const footY = guy.y + 24;
        let bestDist = 34;
        let supportY = null;
        for (const w of walls) {
            if (!w || w.memRemoved || w.activated === false) continue;
            if (gx >= w.x - 4 && gx <= w.x + w.w + 4 && w.y >= footY - 4) {
                const dist = w.y - footY;
                if (dist >= -4 && dist < bestDist) {
                    bestDist = Math.max(0, dist);
                    supportY = w.y;
                }
            }
        }
        if (supportY !== null) {
            const fade = Math.max(0, 1 - bestDist / 34);
            this.contactShadow.visible = fade > 0.03;
            this.contactShadow.position.set(gx + 0.5, -(supportY + 0.4), 0.7);
            const sc = 0.65 + fade * 0.40;
            this.contactShadow.scale.set(sc, 0.75 + fade * 0.25, 1);
            this.contactShadow.material.opacity = fade * 0.46;
        } else {
            this.contactShadow.visible = false;
        }
    }

    update(engine, dtSec, timeSec) {
        const guy = engine ? engine.testguy : null;
        if (!guy) {
            this.root.visible = false;
            this.contactShadow.visible = false;
            return;
        }

        if (guy.exploded) {
            if (!this.prevExploded) {
                this.prevExploded = true;
                this.spawnExplosion(guy.x + 13, -(guy.y + 12));
            }
            this.root.visible = false;
            this.contactShadow.visible = false;
            this._updateVfx(dtSec, false, guy);
            return;
        }
        this.prevExploded = false;
        this.root.visible = true;

        // Detect actual floor landing for 75ms broad clay pancake squash!
        const isGroundedNow = Boolean(guy.canJump && !guy.isslide && guy.vy === 0);
        if (!this.prevCanJump && isGroundedNow && this.prevVy > 2.2) {
            this.landingTimer = 0.16;
            for (const side of [-1, 1]) {
                this._spawnShard(
                    guy.x + 13 + side * 9, -(guy.y + 23), 3.0,
                    side * (24 + this.rng() * 26), 18 + this.rng() * 18,
                    0xf6f3ee, 3.6, 0.26, false
                );
            }
        }
        this.prevVy = guy.vy;
        this.prevCanJump = isGroundedNow;

        const baseX = guy.x + 13;
        const baseY = -(guy.y + 24);
        const isSuper = Boolean(engine.superJumpActive);
        if (isSuper) {
            this.superJumpElapsed += dtSec;
        }
        if (this.landingTimer > 0) {
            this.landingTimer = Math.max(0, this.landingTimer - dtSec);
        }

        // Track exact wall-contact seam whenever wall-sliding!
        let wallOffsetX = 0;
        let flipX = 1;
        let bodyAngle = 0;

        // Target weights for the 6 Blender-sculpted poses (Codex Spec 3.7 choreography!)
        const targetW = { rest: 0, coil: 0, pushoff: 0, launch: 0, soar: 0, landing: 0 };

        if (guy.isslide) {
            targetW.coil = 1.0;
            // Find exact touched wall side cleanly
            const wallSide = this._detectWallSide(guy, engine.walls);
            this.lastWallSide = wallSide;
            this.lastWallContactX = wallSide > 0 ? guy.x + 26 : guy.x;
            this.lastWallContactY = -(guy.y + 12);
            flipX = wallSide; // coil mesh flattens +X face; flipX=-1 flattens -X face!
            wallOffsetX = wallSide * 2.2;

            this.wallPuffTimer -= dtSec;
            if (this.wallPuffTimer <= 0) {
                this.wallPuffTimer = 0.075;
                this._spawnShard(
                    this.lastWallContactX, this.lastWallContactY + (this.rng() - 0.5) * 8, 4.5,
                    -wallSide * (12 + this.rng() * 16), 30 + this.rng() * 24,
                    0xf7f5ef, 4.0, 0.30, false
                );
            }
        } else if (isSuper) {
            flipX = (guy.vx >= 0 ? 1 : -1);
            // Rotate teardrop body along flight velocity vector!
            const rawAng = Math.atan2(-guy.vy, Math.abs(guy.vx) + 0.001);
            bodyAngle = flipX * Math.max(-0.68, Math.min(0.68, rawAng));
            if (this.superJumpElapsed < 0.055) {
                targetW.pushoff = 1.0;
            } else if (this.superJumpElapsed < 0.14) {
                targetW.launch = 1.0;
            } else {
                targetW.soar = 1.0;
            }
        } else if (this.landingTimer > 0.06) {
            targetW.landing = 1.0;
        } else if (this.landingTimer > 0) {
            const t = this.landingTimer / 0.06;
            targetW.landing = t;
            targetW.rest = 1 - t;
        } else {
            targetW.rest = 1.0;
            if (!isGroundedNow && Math.abs(guy.vy) > 3) {
                // Gentle vertical launch elongation on regular jump
                targetW.coil = Math.min(0.32, Math.abs(guy.vy) * 0.02);
                targetW.rest = 1 - targetW.coil;
            }
        }

        // Smooth fast pose blending (snappy responsiveness, zero anticipation delay!)
        const blendRate = Math.min(1, dtSec * 28);
        for (const k of Object.keys(this.poseWeights)) {
            this.poseWeights[k] += (targetW[k] - this.poseWeights[k]) * blendRate;
        }
        this._applyBlendedMorph(this.poseWeights, flipX);

        // Rotate body around its center (y=11.5) during diagonal flight!
        this.root.position.set(baseX + wallOffsetX, baseY, 1.8);
        if (Math.abs(bodyAngle) > 0.01) {
            this.bodyPivot.position.set(0, 11.5, 0);
            this.bodyMesh.position.set(0, -11.5, 0);
            this.bodyPivot.rotation.z = bodyAngle;
        } else {
            this.bodyPivot.position.set(0, 0, 0);
            this.bodyMesh.position.set(0, 0, 0);
            this.bodyPivot.rotation.z = 0;
        }

        // Position un-squashed facial mount smoothly inside the leading front of Goober!
        let faceX = 0;
        let faceY = 12.6;
        if (this.poseWeights.landing > 0.3) {
            faceY = 9.0;
        } else if (isSuper) {
            faceX = flipX * 5.0;
            faceY = 12.4 + Math.sin(Math.abs(bodyAngle)) * 2.5 * Math.sign(-guy.vy || 1);
        } else if (guy.isslide) {
            faceX = -this.lastWallSide * 2.0;
            faceY = 13.8;
        }
        this.faceGroup.position.set(faceX, faceY, 10.2);

        // Keep eye circular & expressive (never stretched by body deformation!)
        const lookX = Math.max(-1.2, Math.min(1.2, guy.vx * 0.20));
        const lookY = Math.max(-1.0, Math.min(1.0, -guy.vy * 0.08));
        this.irisPivot.position.x += (lookX - this.irisPivot.position.x) * Math.min(1, dtSec * 16);
        this.irisPivot.position.y += (lookY - this.irisPivot.position.y) * Math.min(1, dtSec * 16);

        this.blinkTimer -= dtSec;
        if (this.blinkTimer <= 0) {
            this.blinkPhase = 0.12;
            this.blinkTimer = 2.4 + this.rng() * 2.6;
        }
        if (this.blinkPhase > 0) {
            this.blinkPhase = Math.max(0, this.blinkPhase - dtSec);
            const close = Math.sin((this.blinkPhase / 0.12) * Math.PI);
            this.eyeGroup.scale.set(1, Math.max(0.15, 1 - close * 0.85), 1);
        } else if (guy.isslide) {
            this.eyeGroup.scale.set(1.02, 0.72, 1);
        } else if (isSuper) {
            this.eyeGroup.scale.set(1.12, 1.12, 1);
        } else {
            this.eyeGroup.scale.set(1, 1, 1);
        }

        if (isSuper) {
            this.mouthGroup.scale.set(1.22, 1.24, 1);
        } else if (guy.isslide) {
            this.mouthGroup.scale.set(0.84, 0.62, 1);
        } else {
            this.mouthGroup.scale.set(1, 1, 1);
        }

        const boostTarget = guy.boost > 0 ? 0.75 : 0;
        this.boostAura.material.opacity += (boostTarget - this.boostAura.material.opacity) * Math.min(1, dtSec * 10);

        this._updateContactShadow(guy, engine.walls);
        this._updateVfx(dtSec, isSuper, guy);
    }

    _detectWallSide(guy, walls) {
        if (!walls) return guy.vx >= 0 ? 1 : -1;
        const gy0 = guy.y + 4;
        const gy1 = guy.y + 20;
        for (const w of walls) {
            if (!w || w.memRemoved || w.activated === false) continue;
            if (gy1 <= w.y || gy0 >= w.y + w.h) continue;
            if (Math.abs((guy.x + 26) - w.x) <= 3.5) return 1;
            if (Math.abs(guy.x - (w.x + w.w)) <= 3.5) return -1;
        }
        return guy.vx >= 0 ? 1 : -1;
    }

    _updateVfx(dtSec, isSuper, guy) {
        // 1. Asymmetric torn metallic-paper starbursts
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
                const s = 0.42 + ease * 0.95;
                sb.mesh.scale.set(s, s, 1);
                sb.mesh.material.opacity = 1 - t * t;
            }
        }

        // 2. Tumbling paper shards & puffs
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
            p.mesh.rotation.z += p.spinZ * dtSec;
            const rem = 1 - p.age / p.maxAge;
            p.mesh.material.opacity = Math.min(1, rem * 1.4);
        }

        // 3. FPS-independent DISTANCE-SAMPLED streamer ribbon (max visible length ~110 logical units!)
        if (isSuper && guy && !guy.exploded) {
            this.streamerFade = 1.0;
            const curPt = { x: guy.x + 13, y: -(guy.y + 12) };
            const last = this.streamerPoints[this.streamerPoints.length - 1];
            if (!last || Math.hypot(curPt.x - last.x, curPt.y - last.y) >= 4.2) {
                this.streamerPoints.push(curPt);
            } else {
                // Keep head glued to Goober's live position
                this.streamerPoints[this.streamerPoints.length - 1] = curPt;
            }
            // Trim tail strictly by cumulative path length <= 110 logical units!
            while (this.streamerPoints.length > 2) {
                let total = 0;
                for (let i = 1; i < this.streamerPoints.length; i++) {
                    total += Math.hypot(
                        this.streamerPoints[i].x - this.streamerPoints[i - 1].x,
                        this.streamerPoints[i].y - this.streamerPoints[i - 1].y
                    );
                }
                if (total <= 112 && this.streamerPoints.length <= this.maxStreamerPts) break;
                this.streamerPoints.shift();
            }
        } else {
            // Codex Spec: fade duration 180-260ms
            this.streamerFade = Math.max(0, this.streamerFade - dtSec * 4.2);
            if (this.streamerFade <= 0.01) {
                this.streamerPoints.length = 0;
            }
        }

        if (this.streamerPoints.length >= 2 && this.streamerFade > 0.01) {
            this.streamerMesh.visible = true;
            this.streamerMat.opacity = this.streamerFade * 0.96;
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
                // Codex Spec: width 0-2u at tail -> 9-14u near body!
                const halfW = 0.8 + u * 5.8;
                const v0 = i * 2;
                posAttr.setXYZ(v0, pt.x + nx * halfW, pt.y + ny * halfW, 1.0);
                posAttr.setXYZ(v0 + 1, pt.x - nx * halfW, pt.y - ny * halfW, 1.0);
                uvAttr.setXY(v0, u, 0);
                uvAttr.setXY(v0 + 1, u, 1);
            }
            posAttr.needsUpdate = true;
            uvAttr.needsUpdate = true;
            this.streamerGeom.setDrawRange(0, (n - 1) * 6);
        } else {
            this.streamerMesh.visible = false;
        }
    }

    onScroll(scrollDelta) {
        for (const pt of this.streamerPoints) pt.y -= scrollDelta;
        for (const sb of this.starbursts) sb.mesh.position.y -= scrollDelta;
        for (const p of this.particles) p.mesh.position.y -= scrollDelta;
        if (this.lastWallContactY !== null) this.lastWallContactY -= scrollDelta;
    }

    resetForLevel() {
        this.streamerPoints.length = 0;
        this.streamerFade = 0;
        this.streamerMesh.visible = false;
        this.superJumpElapsed = 0;
        this.landingTimer = 0;
        this.lastWallContactX = null;
        this.lastWallContactY = null;
        this.prevVy = 0;
        this.prevCanJump = false;
        this.prevExploded = false;
        this.root.visible = true;
        this.contactShadow.visible = false;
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
        this.resetForLevel();
        this.parentGroup.remove(this.root);
        this.parentGroup.remove(this.vfxGroup);
        this.parentGroup.remove(this.contactShadow);
        this.streamerGeom.dispose();
        this.streamerMat.dispose();
    }
}
