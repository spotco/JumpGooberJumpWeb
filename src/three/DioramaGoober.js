// DioramaGoober.js — Definitive Pixar-Grade Matte Polymer Clay 3D Goober!
// Uses our Blender-sculpted high-res shared-topology morph mesh (goober_poses.json v2)
// with an INTEGRATED sculpted circular eye socket, continuous soft clay eyelid rim,
// hand-pressed recessed crescent clay smile cavity, baked vertex ambient occlusion,
// sculpted eyelid blink morph, optical glossy 3D glass-dome eyeball, 2-stage miniature
// contact shadow, continuous living clay squish-and-pull, and 3D directional body facing!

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

// High-res 512x512 optical Pixar eyeball texture mapped cleanly onto SphereGeometry
// (centered at UV (0.5, 0.5) after rotateY(-PI/2) so iris points straight along +Z!)
export function createPixarEyeTexture(THREE) {
    const W = 512;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // Warm creamy ivory sclera with soft subtle socket ambient occlusion around outer globe
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 18, W * 0.5, H * 0.5, H * 0.65);
    bg.addColorStop(0.0, '#fffdf7');
    bg.addColorStop(0.55, '#f6f3e8');
    bg.addColorStop(0.85, '#dce2d8');
    bg.addColorStop(1.0, '#b9c6ba');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cx = W * 0.5;
    const cy = H * 0.5;
    // Matches owner's Pixar reference: crisp ocean-blue iris framed by generous creamy warm sclera!
    const rx = 46;
    const ry = 46;

    // 1. Soft dark navy-slate limbal ring framing the ocean-blue iris
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.07, ry * 1.07, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0f3258';
    ctx.fill();

    // 2. Deep luminous ocean-blue iris gradient (darker top shadow, bright cerulean lower refraction!)
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    const irisGrad = ctx.createRadialGradient(cx, cy + ry * 0.25, rx * 0.12, cx, cy, rx);
    irisGrad.addColorStop(0.0, '#62ccf2');
    irisGrad.addColorStop(0.45, '#2b88cf');
    irisGrad.addColorStop(0.82, '#175494');
    irisGrad.addColorStop(1.0, '#0c2c52');
    ctx.fillStyle = irisGrad;
    ctx.fill();

    // Delicate radial iris stroma fibers for authentic Pixar optical eye depth
    ctx.clip();
    for (let i = 0; i < 42; i++) {
        const ang = (i / 42) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * rx * 0.34, cy + Math.sin(ang) * ry * 0.34);
        ctx.lineTo(cx + Math.cos(ang) * rx * 0.96, cy + Math.sin(ang) * ry * 0.96);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(135, 224, 255, 0.22)' : 'rgba(10, 35, 70, 0.22)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
    }

    // Soft upper eyelid shadow cast gently across top of iris!
    const topShd = ctx.createLinearGradient(0, cy - ry, 0, cy + ry * 0.2);
    topShd.addColorStop(0.0, 'rgba(8, 24, 48, 0.45)');
    topShd.addColorStop(0.55, 'rgba(8, 24, 48, 0.08)');
    topShd.addColorStop(1.0, 'rgba(8, 24, 48, 0.0)');
    ctx.fillStyle = topShd;
    ctx.fillRect(cx - rx - 4, cy - ry - 4, rx * 2 + 8, ry * 2 + 8);

    // 3. Deep midnight-navy pupil
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry * 0.03, rx * 0.47, ry * 0.47, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#071526';
    ctx.fill();

    // 4. Crisp Pixar curved studio window reflection catchlight (upper-left) + warm secondary glint!
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.28, cy - ry * 0.30, rx * 0.26, ry * 0.20, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx + rx * 0.28, cy + ry * 0.30, rx * 0.11, ry * 0.09, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 248, 226, 0.72)';
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
        tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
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

        // Definitive Pixar Matte Polymer Clay shader:
        // Uses Blender-baked crown-to-belly chartreuse/olive gradient + hand-pressed smile cavity AO
        // + eye-socket crease AO via vertexColors, giving ~150 luma Pixar chiaroscuro!
        this.clayMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.0,
            bumpMap: textures.clayBump,
            bumpScale: 0.14,
            emissive: 0x061002,
            emissiveIntensity: 0.02,
        });

        this.fallbackMat = new THREE.MeshStandardMaterial({
            color: 0x86c83c,
            roughness: 0.78,
            metalness: 0.0,
            bumpMap: textures.clayBump,
            bumpScale: 0.14,
        });

        // Placeholder sphere seamlessly upgraded to 7-pose Blender Pixar sculpt once goober_poses.json loads
        this.morphData = null;
        this.morphPosBuf = null;
        this.morphNrmBuf = null;
        this.morphColBuf = null;
        this.morphIndexPos = null;
        this.morphIndexNeg = null;
        this._lastMorphFlipX = 1;
        this.eyeSocket = { x: 0.0, y: 14.90, z: 8.15, radius: 4.82 };

        this.bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(12.2, 28, 20), this.fallbackMat);
        this.bodyMesh.position.set(0, 11.4, 0);
        this.bodyMesh.castShadow = true;
        this.bodyMesh.receiveShadow = false;
        this.bodyPivot.add(this.bodyMesh);

        // Optical 3D glossy Pixar eyeball seated INSIDE the sculpted clay eye socket!
        // Parented directly to bodyPivot so the eyeball turns physically in 3D with Goober's body!
        this.eyeTex = createPixarEyeTexture(THREE);
        this.eyePivot = new THREE.Group();
        this.eyePivot.position.set(this.eyeSocket.x, this.eyeSocket.y, this.eyeSocket.z);
        this.bodyPivot.add(this.eyePivot);

        const eyeGeom = new THREE.SphereGeometry(this.eyeSocket.radius, 36, 26);
        eyeGeom.rotateY(-Math.PI / 2); // Aligns UV center (0.5, 0.5) dead-center along +Z!
        this.eyeMat = new THREE.MeshStandardMaterial({
            map: this.eyeTex,
            color: 0xffffff,
            roughness: 0.05,
            metalness: 0.04,
            emissive: 0x161c1e,
            emissiveIntensity: 0.12,
        });
        this.eyeMesh = new THREE.Mesh(eyeGeom, this.eyeMat);
        this.eyePivot.add(this.eyeMesh);

        this._tryAttachSculptedPoses();
        if (this.assets && !this.assets.ready) {
            this.assets.whenReady().then(() => this._tryAttachSculptedPoses());
        }

        // Two-stage Pixar miniature contact shadow (dark grounded belly core + wider soft penumbra!)
        this.contactShadowGroup = new THREE.Group();
        this.contactShadowCore = new THREE.Mesh(
            new THREE.PlaneGeometry(20, 5.2),
            new THREE.MeshBasicMaterial({
                map: textures.contactShadow,
                transparent: true,
                opacity: 0.84,
                depthWrite: false,
                toneMapped: false,
            })
        );
        this.contactShadowPenumbra = new THREE.Mesh(
            new THREE.PlaneGeometry(34, 8.8),
            new THREE.MeshBasicMaterial({
                map: textures.contactShadow,
                transparent: true,
                opacity: 0.36,
                depthWrite: false,
                toneMapped: false,
            })
        );
        this.contactShadowPenumbra.position.set(1.2, -0.4, -0.05);
        this.contactShadowGroup.add(this.contactShadowPenumbra, this.contactShadowCore);
        this.parentGroup.add(this.contactShadowGroup);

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

        // Sleek distance-sampled gold-lime paper streamer ribbon
        this.streamerPoints = [];
        this.maxStreamerPts = 28;
        this.streamerFade = 0;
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

        // Pose, continuous living clay squish-and-pull, and 3D directional facing state
        this.poseWeights = { rest: 1, coil: 0, pushoff: 0, launch: 0, soar: 0, landing: 0, blink: 0 };
        this.superJumpElapsed = 0;
        this.landingTimer = 0;
        this.facingDir = 1;
        this.facingYaw = 0.24;
        this.runCycle = 0;
        this.dynScaleX = 1.0;
        this.dynScaleY = 1.0;
        this.dynLeanZ = 0.0;
        this.eyeLookYaw = 0.0;
        this.eyeLookPitch = -0.10; // Curious slight upward Pixar glance toward the next ledge!
        this.lastWallContactX = null;
        this.lastWallContactY = null;
        this.lastWallSide = 1;
        this.blinkTimer = 2.8;
        this.blinkPhase = 0;
        this.prevVy = 0;
        this.prevCanJump = false;
        this.prevExploded = false;
        this.wallPuffTimer = 0;
    }

    _tryAttachSculptedPoses() {
        if (this.morphData || !this.assets) return;
        const data = this.assets.getRawModel('goober_poses');
        if (!data || !data.poses || !data.poses.rest) return;
        const THREE = this.THREE;
        this.morphData = data;
        if (data.eyeSocket) {
            this.eyeSocket = {
                x: data.eyeSocket.x,
                y: data.eyeSocket.y,
                z: data.eyeSocket.z + 0.35,
                radius: data.eyeSocket.radius + 0.20,
            };
            this.eyePivot.position.set(this.eyeSocket.x, this.eyeSocket.y, this.eyeSocket.z);
        }

        const nFloats = data.poses.rest.positions.length;
        this.morphPosBuf = new Float32Array(nFloats);
        this.morphNrmBuf = new Float32Array(nFloats);
        this.morphColBuf = new Float32Array(nFloats);
        this.morphPosBuf.set(data.poses.rest.positions);
        this.morphNrmBuf.set(data.poses.rest.normals);
        if (data.colors) {
            this.morphColBuf.set(data.colors);
        } else {
            for (let i = 0; i < nFloats; i += 3) {
                this.morphColBuf[i] = 0.55;
                this.morphColBuf[i + 1] = 0.82;
                this.morphColBuf[i + 2] = 0.22;
            }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(this.morphPosBuf, 3));
        geom.setAttribute('normal', new THREE.BufferAttribute(this.morphNrmBuf, 3));
        geom.setAttribute('color', new THREE.BufferAttribute(this.morphColBuf, 3));

        // Prebuild positive-X and mirrored-X triangle index buffers so mirroring X NEVER flips winding!
        const srcIdx = data.indices;
        const use32 = (nFloats / 3) > 65535;
        const PosArr = use32 ? Uint32Array : Uint16Array;
        const posArr = new PosArr(srcIdx.length);
        const negArr = new PosArr(srcIdx.length);
        for (let i = 0; i < srcIdx.length; i += 3) {
            posArr[i] = srcIdx[i];
            posArr[i + 1] = srcIdx[i + 1];
            posArr[i + 2] = srcIdx[i + 2];
            negArr[i] = srcIdx[i];
            negArr[i + 1] = srcIdx[i + 2];
            negArr[i + 2] = srcIdx[i + 1];
        }
        this.morphIndexPos = new THREE.BufferAttribute(posArr, 1);
        this.morphIndexNeg = new THREE.BufferAttribute(negArr, 1);
        this._lastMorphFlipX = 1;
        geom.setIndex(this.morphIndexPos);

        this.bodyPivot.remove(this.bodyMesh);
        this.bodyMesh.geometry.dispose();
        this.bodyMesh = new THREE.Mesh(geom, this.clayMat);
        this.bodyMesh.castShadow = true;
        this.bodyMesh.receiveShadow = false;
        this.bodyPivot.add(this.bodyMesh);
    }

    _applyBlendedMorph(weights, flipX = 1, blinkAmt = 0) {
        if (!this.morphData || !this.morphPosBuf) return;
        const signX = flipX < 0 ? -1 : 1;
        if (signX !== this._lastMorphFlipX && this.morphIndexPos && this.morphIndexNeg) {
            this.bodyMesh.geometry.setIndex(signX < 0 ? this.morphIndexNeg : this.morphIndexPos);
            this._lastMorphFlipX = signX;
        }
        const poses = this.morphData.poses;
        const posOut = this.morphPosBuf;
        const nrmOut = this.morphNrmBuf;
        const colOut = this.morphColBuf;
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
            posOut[i] = px * signX;
            posOut[i + 1] = py;
            posOut[i + 2] = pz;
            const nlen = Math.hypot(nx * signX, ny, nz) || 1;
            nrmOut[i] = (nx * signX) / nlen;
            nrmOut[i + 1] = ny / nlen;
            nrmOut[i + 2] = nz / nlen;
        }

        if (this.morphData.colors && this.morphData.blinkColors && colOut) {
            const c0 = this.morphData.colors;
            const c1 = this.morphData.blinkColors;
            const b = Math.max(0, Math.min(1, blinkAmt));
            if (b > 0.01) {
                for (let i = 0; i < len; i++) {
                    colOut[i] = c0[i] + (c1[i] - c0[i]) * b;
                }
            } else {
                colOut.set(c0);
            }
            this.bodyMesh.geometry.attributes.color.needsUpdate = true;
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
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), mat);
        mesh.position.set(wx, wy, 5.5);
        mesh.rotation.z = (this.rng() - 0.5) * 0.8;
        mesh.scale.set(0.42, 0.42, 1);
        this.vfxGroup.add(mesh);
        this.starbursts.push({ mesh, age: 0, maxAge: 0.34 });

        const colors = [0xf2cf61, 0xfff0a5, 0xb9db58, 0xf2cf61];
        for (let i = 0; i < 6; i++) {
            const ang = (dir >= 0 ? -0.5 : Math.PI + 0.5) + (this.rng() - 0.5) * 1.6;
            const spd = 75 + this.rng() * 120;
            this._spawnShard(
                wx, wy, 6.2,
                Math.cos(ang) * spd, Math.sin(ang) * spd + 45,
                colors[i % colors.length],
                4.6 + this.rng() * 2.8,
                0.36 + this.rng() * 0.20,
                true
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
                    this._spawnShard(wx, wy, 4.5, (ev.dir || 1) * (25 + this.rng() * 45), 25 + this.rng() * 40, 0xf6f3ee, 3.6, 0.24, false);
                }
            }
        }
    }

    _updateContactShadow(guy, walls) {
        if (!guy || guy.exploded || !walls) {
            this.contactShadowGroup.visible = false;
            return;
        }
        const gx = guy.x + 13;
        const footY = guy.y + 24;
        let bestDist = 42;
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
            const fade = Math.max(0, 1 - bestDist / 42);
            this.contactShadowGroup.visible = fade > 0.03;
            this.contactShadowGroup.position.set(gx + 0.6, -(supportY + 0.4), 3.1);
            const coreSc = 0.62 + fade * 0.45;
            this.contactShadowCore.scale.set(coreSc, 0.72 + fade * 0.34, 1);
            this.contactShadowCore.material.opacity = fade * fade * 0.84;
            const penSc = 0.78 + fade * 0.32;
            this.contactShadowPenumbra.scale.set(penSc, 0.78 + fade * 0.28, 1);
            this.contactShadowPenumbra.material.opacity = fade * 0.40;
        } else {
            this.contactShadowGroup.visible = false;
        }
    }

    update(engine, dtSec, timeSec) {
        const guy = engine ? engine.testguy : null;
        if (!guy) {
            this.root.visible = false;
            this.contactShadowGroup.visible = false;
            return;
        }

        if (guy.exploded) {
            if (!this.prevExploded) {
                this.prevExploded = true;
                this.spawnExplosion(guy.x + 13, -(guy.y + 12));
            }
            this.root.visible = false;
            this.contactShadowGroup.visible = false;
            this._updateVfx(dtSec, false, guy);
            return;
        }
        this.prevExploded = false;
        this.root.visible = true;

        const isGroundedNow = Boolean(guy.canJump && !guy.isslide && guy.vy === 0);
        if (!this.prevCanJump && isGroundedNow && this.prevVy > 2.2) {
            this.landingTimer = 0.16;
            for (const side of [-1, 1]) {
                this._spawnShard(
                    guy.x + 13 + side * 9, -(guy.y + 23), 3.0,
                    side * (22 + this.rng() * 24), 16 + this.rng() * 16,
                    0xf3ead4, 3.0, 0.24, false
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

        let wallOffsetX = 0;
        let flipX = 1;
        let bodyAngle = 0;

        const targetW = { rest: 0, coil: 0, pushoff: 0, launch: 0, soar: 0, landing: 0, blink: 0 };

        if (guy.isslide) {
            targetW.coil = 0.85;
            targetW.rest = 0.15;
            const wallSide = this._detectWallSide(guy, engine.walls);
            this.lastWallSide = wallSide;
            this.lastWallContactX = wallSide > 0 ? guy.x + 26 : guy.x;
            this.lastWallContactY = -(guy.y + 12);
            flipX = wallSide;
            wallOffsetX = wallSide * 1.8;

            this.wallPuffTimer -= dtSec;
            if (this.wallPuffTimer <= 0) {
                this.wallPuffTimer = 0.10;
                this._spawnShard(
                    this.lastWallContactX + wallSide * 1.5, this.lastWallContactY + (this.rng() - 0.5) * 7, 2.2,
                    -wallSide * (8 + this.rng() * 12), 16 + this.rng() * 16,
                    0xf3ead4, 2.2, 0.22, false
                );
            }
        } else if (isSuper) {
            flipX = (guy.vx >= 0 ? 1 : -1);
            const rawAng = Math.atan2(-guy.vy, Math.abs(guy.vx) + 0.001);
            bodyAngle = flipX * Math.max(-0.26, Math.min(0.26, rawAng * 0.42));
            if (this.superJumpElapsed < 0.055) {
                targetW.pushoff = 0.40;
                targetW.rest = 0.60;
            } else if (this.superJumpElapsed < 0.14) {
                targetW.launch = 0.42;
                targetW.rest = 0.58;
            } else {
                targetW.soar = 0.45;
                targetW.rest = 0.55;
            }
        } else if (this.landingTimer > 0.06) {
            targetW.landing = 0.88;
            targetW.rest = 0.12;
        } else if (this.landingTimer > 0) {
            const t = this.landingTimer / 0.06;
            targetW.landing = t * 0.88;
            targetW.rest = 1 - targetW.landing;
        } else {
            targetW.rest = 1.0;
            if (!isGroundedNow && Math.abs(guy.vy) > 3) {
                targetW.launch = Math.min(0.35, Math.abs(guy.vy) * 0.025);
                targetW.rest = 1 - targetW.launch;
            }
        }

        // Sculpted Pixar eyelid blink!
        this.blinkTimer -= dtSec;
        if (this.blinkTimer <= 0) {
            this.blinkPhase = 0.13;
            this.blinkTimer = 2.6 + this.rng() * 2.8;
        }
        let blinkAmt = 0;
        if (this.blinkPhase > 0) {
            this.blinkPhase = Math.max(0, this.blinkPhase - dtSec);
            blinkAmt = Math.sin((this.blinkPhase / 0.13) * Math.PI);
            targetW.blink = blinkAmt * 0.92;
        }

        const blendRate = Math.min(1, dtSec * 28);
        for (const k of Object.keys(this.poseWeights)) {
            this.poseWeights[k] += (targetW[k] - this.poseWeights[k]) * blendRate;
        }
        this._applyBlendedMorph(this.poseWeights, flipX, blinkAmt);

        // 1. Smooth 3D physical turning toward movement direction (ENTIRE sculpted head, eye socket & smile turn!)
        if (guy.isslide) {
            this.facingDir = -this.lastWallSide;
        } else if (Math.abs(guy.vx) > 0.22) {
            this.facingDir = guy.vx > 0 ? 1 : -1;
        }
        const targetYaw = isSuper
            ? this.facingDir * 0.52
            : (guy.isslide ? this.facingDir * 0.54 : this.facingDir * (Math.abs(guy.vx) > 0.25 ? 0.50 : 0.28));
        this.facingYaw += (targetYaw - this.facingYaw) * Math.min(1, dtSec * 15);

        // 2. Continuous living Pixar clay squish-and-pull!
        let targetSX = 1.0;
        let targetSY = 1.0;
        let targetLean = 0.0;
        const speedX = Math.abs(guy.vx);
        if (guy.isslide) {
            const pulse = Math.sin(timeSec * 11.5) * 0.04;
            targetSX = 0.98 - pulse;
            targetSY = 1.04 + pulse;
            targetLean = this.lastWallSide * 0.07;
        } else if (isSuper) {
            const pulse = Math.sin(timeSec * 18.0) * 0.035;
            targetSX = 1.04 + pulse;
            targetSY = 0.96 - pulse;
        } else if (this.landingTimer > 0) {
            const lt = this.landingTimer / 0.16;
            const bounce = Math.sin((1 - lt) * Math.PI * 1.5);
            targetSX = 1.0 + lt * 0.22 - bounce * 0.07;
            targetSY = 1.0 - lt * 0.19 + bounce * 0.07;
        } else if (!isGroundedNow) {
            const vyMag = Math.abs(guy.vy);
            if (vyMag < 2.6) {
                targetSX = 1.10;
                targetSY = 0.91;
            } else {
                const pull = Math.min(0.18, vyMag * 0.014);
                targetSX = 1.0 - pull * 0.60;
                targetSY = 1.0 + pull;
            }
            targetLean = Math.max(-0.22, Math.min(0.22, -guy.vx * 0.034));
        } else if (speedX > 0.30) {
            this.runCycle += dtSec * (12.0 + speedX * 1.15);
            const hop = Math.sin(this.runCycle);
            targetSX = 1.0 + hop * 0.12;
            targetSY = 1.0 - hop * 0.10;
            targetLean = Math.max(-0.22, Math.min(0.22, -guy.vx * 0.038 + Math.cos(this.runCycle) * 0.05));
        } else {
            // Subtle warm living idle clay breath!
            const breathe = Math.sin(timeSec * 3.8);
            targetSX = 1.0 + breathe * 0.052;
            targetSY = 1.0 - breathe * 0.048;
            targetLean = Math.sin(timeSec * 1.9) * 0.024;
        }
        const sqRate = Math.min(1, dtSec * 18);
        this.dynScaleX += (targetSX - this.dynScaleX) * sqRate;
        this.dynScaleY += (targetSY - this.dynScaleY) * sqRate;
        this.dynLeanZ += (targetLean - this.dynLeanZ) * sqRate;

        // Apply position, body yaw, lean & volume-preserving squish around bottom contact pivot!
        this.root.position.set(baseX + wallOffsetX, baseY, 14.5);
        this.bodyPivot.scale.set(
            this.dynScaleX,
            this.dynScaleY,
            1.0 / Math.sqrt(Math.max(0.5, this.dynScaleX * this.dynScaleY))
        );
        if (Math.abs(bodyAngle) > 0.01) {
            this.bodyPivot.position.set(0, 11.4, 0);
            this.bodyMesh.position.set(0, -11.4, 0);
            this.eyePivot.position.set(this.eyeSocket.x, this.eyeSocket.y - 11.4, this.eyeSocket.z);
            this.bodyPivot.rotation.set(0, this.facingYaw, bodyAngle);
        } else {
            this.bodyPivot.position.set(0, 0, 0);
            this.bodyMesh.position.set(0, 0, 0);
            this.eyePivot.position.set(this.eyeSocket.x, this.eyeSocket.y, this.eyeSocket.z);
            this.bodyPivot.rotation.set(0, this.facingYaw, this.dynLeanZ);
        }

        // Curious Pixar eye gaze glancing gently upward & toward the next landing!
        const targetEyeYaw = Math.max(-0.24, Math.min(0.24, guy.vx * 0.045));
        const targetEyePitch = Math.max(-0.26, Math.min(0.18, -0.10 + guy.vy * 0.016));
        this.eyeLookYaw += (targetEyeYaw - this.eyeLookYaw) * Math.min(1, dtSec * 14);
        this.eyeLookPitch += (targetEyePitch - this.eyeLookPitch) * Math.min(1, dtSec * 14);
        this.eyeMesh.rotation.set(this.eyeLookPitch, this.eyeLookYaw, 0);
        // Tuck eyeball slightly backward when sculpted clay eyelids blink shut
        this.eyeMesh.position.z = -blinkAmt * 0.65;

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
                const s = 0.42 + ease * 0.90;
                sb.mesh.scale.set(s, s, 1);
                sb.mesh.material.opacity = 1 - t * t;
            }
        }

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

        if (isSuper && guy && !guy.exploded) {
            this.streamerFade = 1.0;
            const curPt = { x: guy.x + 13, y: -(guy.y + 12) };
            const last = this.streamerPoints[this.streamerPoints.length - 1];
            if (!last || Math.hypot(curPt.x - last.x, curPt.y - last.y) >= 4.2) {
                this.streamerPoints.push(curPt);
            } else {
                this.streamerPoints[this.streamerPoints.length - 1] = curPt;
            }
            while (this.streamerPoints.length > 2) {
                let total = 0;
                for (let i = 1; i < this.streamerPoints.length; i++) {
                    total += Math.hypot(
                        this.streamerPoints[i].x - this.streamerPoints[i - 1].x,
                        this.streamerPoints[i].y - this.streamerPoints[i - 1].y
                    );
                }
                if (total <= 104 && this.streamerPoints.length <= this.maxStreamerPts) break;
                this.streamerPoints.shift();
            }
        } else {
            this.streamerFade = Math.max(0, this.streamerFade - dtSec * 4.2);
            if (this.streamerFade <= 0.01) {
                this.streamerPoints.length = 0;
            }
        }

        if (this.streamerPoints.length >= 2 && this.streamerFade > 0.01) {
            this.streamerMesh.visible = true;
            this.streamerMat.opacity = this.streamerFade * 0.56;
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
                const halfW = 0.5 + u * 3.4;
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
        this.contactShadowGroup.visible = false;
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
        this.parentGroup.remove(this.contactShadowGroup);
        this.streamerGeom.dispose();
        this.streamerMat.dispose();
        if (this.eyeTex) this.eyeTex.dispose();
        if (this.eyeMat) this.eyeMat.dispose();
    }
}
