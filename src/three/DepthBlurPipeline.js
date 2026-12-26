// DepthBlurPipeline.js — 3-band logical-pixel-scaled Depth-of-Field blur +
// foreground platform cast-shadow silhouette pass (#392740 offset (+5,+9))
// composited cleanly behind the 100% razor-sharp foreground gameplay plane!

const FULLSCREEN_VERTEX = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// 9-tap separable Gaussian blur (premultiplied-alpha safe when source has alpha)
const BLUR_FRAGMENT = `
uniform sampler2D tDiffuse;
uniform vec2 uTexelStep;
varying vec2 vUv;
void main() {
    vec4 sum = texture2D(tDiffuse, vUv) * 0.2270270270;
    sum += texture2D(tDiffuse, vUv + uTexelStep * 1.3846153846) * 0.3162162162;
    sum += texture2D(tDiffuse, vUv - uTexelStep * 1.3846153846) * 0.3162162162;
    sum += texture2D(tDiffuse, vUv + uTexelStep * 3.2307692308) * 0.0702702703;
    sum += texture2D(tDiffuse, vUv - uTexelStep * 3.2307692308) * 0.0702702703;
    gl_FragColor = sum;
}
`;

// Prelit Cycles backdrops render straight sRGB without double-ACES grading!
const BLIT_FRAGMENT = `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
    gl_FragColor = texture2D(tDiffuse, vUv);
}
`;

// Soft muted-plum platform shadow composite (#392740) displaced by (+5,+9) logical px
const SHADOW_COMPOSITE_FRAGMENT = `
uniform sampler2D tMask;
uniform vec2 uUvOffset;
uniform vec3 uShadowColor;
uniform float uShadowOpacity;
varying vec2 vUv;
void main() {
    vec2 sampleUv = vUv - uUvOffset;
    if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) {
        gl_FragColor = vec4(0.0);
        return;
    }
    float a = texture2D(tMask, sampleUv).r * uShadowOpacity;
    gl_FragColor = vec4(uShadowColor, a);
}
`;

export default class DepthBlurPipeline {
    constructor(THREE, renderer) {
        this.THREE = THREE;
        this.renderer = renderer;
        this.logicalW = 500;
        this.logicalH = 520;

        this.farA = null;
        this.farB = null;
        this.midA = null;
        this.midB = null;
        this.nearA = null;
        this.nearB = null;
        this.shdA = null;
        this.shdB = null;

        this.quadScene = new THREE.Scene();
        this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        this.blurMat = new THREE.ShaderMaterial({
            vertexShader: FULLSCREEN_VERTEX,
            fragmentShader: BLUR_FRAGMENT,
            uniforms: {
                tDiffuse: { value: null },
                uTexelStep: { value: new THREE.Vector2(0, 0) },
            },
            depthTest: false,
            depthWrite: false,
            transparent: false,
            toneMapped: false,
        });

        this.blitMat = new THREE.ShaderMaterial({
            vertexShader: FULLSCREEN_VERTEX,
            fragmentShader: BLIT_FRAGMENT,
            uniforms: {
                tDiffuse: { value: null },
            },
            depthTest: false,
            depthWrite: false,
            transparent: true,
            toneMapped: false,
        });

        this.shadowCompositeMat = new THREE.ShaderMaterial({
            vertexShader: FULLSCREEN_VERTEX,
            fragmentShader: SHADOW_COMPOSITE_FRAGMENT,
            uniforms: {
                tMask: { value: null },
                // (+5, +9) logical px down-right -> (+5/500, -9/520) in WebGL UV space!
                uUvOffset: { value: new THREE.Vector2(5 / 500, -9 / 520) },
                uShadowColor: { value: new THREE.Color(0x392740) },
                uShadowOpacity: { value: 0.36 },
            },
            depthTest: false,
            depthWrite: false,
            transparent: true,
            toneMapped: false,
        });

        this.quadGeom = new THREE.PlaneGeometry(2, 2);
        this.quadMesh = new THREE.Mesh(this.quadGeom, this.blurMat);
        this.quadScene.add(this.quadMesh);

        this.resize(500, 520);
    }

    resize(pixelW, pixelH) {
        const fw = Math.max(256, Math.floor(pixelW * 0.60));
        const fh = Math.max(256, Math.floor(pixelH * 0.60));
        const mw = Math.max(384, Math.floor(pixelW * 0.80));
        const mh = Math.max(384, Math.floor(pixelH * 0.80));
        const nw = Math.max(440, Math.floor(pixelW * 0.90));
        const nh = Math.max(440, Math.floor(pixelH * 0.90));
        const sw = Math.max(160, Math.floor(pixelW * 0.35));
        const sh = Math.max(160, Math.floor(pixelH * 0.35));

        if (this.farA && this.farA.width === fw && this.farA.height === fh) {
            return;
        }
        this._disposeTargets();
        const baseOpts = {
            minFilter: this.THREE.LinearFilter,
            magFilter: this.THREE.LinearFilter,
            format: this.THREE.RGBAFormat,
            depthBuffer: true,
            stencilBuffer: false,
        };
        this.farA = new this.THREE.WebGLRenderTarget(fw, fh, baseOpts);
        this.farB = new this.THREE.WebGLRenderTarget(fw, fh, { ...baseOpts, depthBuffer: false });
        this.midA = new this.THREE.WebGLRenderTarget(mw, mh, baseOpts);
        this.midB = new this.THREE.WebGLRenderTarget(mw, mh, { ...baseOpts, depthBuffer: false });
        this.nearA = new this.THREE.WebGLRenderTarget(nw, nh, baseOpts);
        this.nearB = new this.THREE.WebGLRenderTarget(nw, nh, { ...baseOpts, depthBuffer: false });
        this.shdA = new this.THREE.WebGLRenderTarget(sw, sh, { ...baseOpts, depthBuffer: false });
        this.shdB = new this.THREE.WebGLRenderTarget(sw, sh, { ...baseOpts, depthBuffer: false });
    }

    // Blur radius specified in LOGICAL gameplay pixels (independent of viewport/DPR!)
    _runLogicalBlur(srcTarget, tmpTarget, dstTarget, logicalRadiusPx) {
        if (logicalRadiusPx <= 0.05) {
            return;
        }
        const stepU = logicalRadiusPx / this.logicalW;
        const stepV = logicalRadiusPx / this.logicalH;
        this.quadMesh.material = this.blurMat;

        this.blurMat.uniforms.tDiffuse.value = srcTarget.texture;
        this.blurMat.uniforms.uTexelStep.value.set(stepU, 0);
        this.renderer.setRenderTarget(tmpTarget);
        this.renderer.render(this.quadScene, this.quadCam);

        this.blurMat.uniforms.tDiffuse.value = tmpTarget.texture;
        this.blurMat.uniforms.uTexelStep.value.set(0, stepV);
        this.renderer.setRenderTarget(dstTarget);
        this.renderer.render(this.quadScene, this.quadCam);
    }

    render(farBgScene, midBgScene, nearBgScene, shadowMaskScene, fgScene, camera, clearHex = 0xded3e2) {
        const prevAutoClear = this.renderer.autoClear;
        const prevToneMapping = this.renderer.toneMapping;
        this.renderer.autoClear = false;

        // Render prelit Cycles shadowbox layers without double ACES tone mapping!
        this.renderer.toneMapping = this.THREE.NoToneMapping;

        // 1. Far rear lavender wall + distant silhouettes (Codex target: 1.5-2.2 logical px blur)
        this.renderer.setRenderTarget(this.farA);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);
        this.renderer.render(farBgScene, camera);
        this._runLogicalBlur(this.farA, this.farB, this.farA, 1.75);

        // 2. Intermediate & primary cut-paper trees (Codex target: 0.7-1.0 logical px blur)
        this.renderer.setRenderTarget(this.midA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(midBgScene, camera);
        this._runLogicalBlur(this.midA, this.midB, this.midA, 0.80);

        // 3. Near felt hills & handcrafted wire dandelions (Codex target: 0.3-0.55 logical px blur)
        this.renderer.setRenderTarget(this.nearA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(nearBgScene, camera);
        this._runLogicalBlur(this.nearA, this.nearB, this.nearA, 0.38);

        // 4. Foreground platform cast-shadow silhouette mask (Codex target: offset (+5,+9), blur 5-9 logical px)
        if (shadowMaskScene) {
            this.renderer.setRenderTarget(this.shdA);
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.clear(true, true, true);
            this.renderer.render(shadowMaskScene, camera);
            this._runLogicalBlur(this.shdA, this.shdB, this.shdA, 4.2);
            this._runLogicalBlur(this.shdA, this.shdB, this.shdA, 3.0);
        }

        // 5. Composite onto main screen: far -> mid -> near -> platform cast shadows -> RAZOR-SHARP fgScene!
        this.renderer.setRenderTarget(null);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);

        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = false;
        this.blitMat.uniforms.tDiffuse.value = this.farA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        this.blitMat.transparent = true;
        this.blitMat.uniforms.tDiffuse.value = this.midA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        this.blitMat.uniforms.tDiffuse.value = this.nearA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        // Cast physical foreground platform shadows directly onto the paper forest!
        if (shadowMaskScene) {
            this.quadMesh.material = this.shadowCompositeMat;
            this.shadowCompositeMat.uniforms.tMask.value = this.shdA.texture;
            this.renderer.render(this.quadScene, this.quadCam);
        }

        // Restore ACES Filmic tone mapping exclusively for live-lit 3D foreground geometry!
        this.renderer.toneMapping = prevToneMapping;
        this.renderer.clearDepth();
        this.renderer.render(fgScene, camera);

        this.renderer.autoClear = prevAutoClear;
    }

    _disposeTargets() {
        for (const rt of [this.farA, this.farB, this.midA, this.midB, this.nearA, this.nearB, this.shdA, this.shdB]) {
            if (rt) rt.dispose();
        }
        this.farA = this.farB = this.midA = this.midB = this.nearA = this.nearB = this.shdA = this.shdB = null;
    }

    dispose() {
        this._disposeTargets();
        this.quadGeom.dispose();
        this.blurMat.dispose();
        this.blitMat.dispose();
        this.shadowCompositeMat.dispose();
    }
}
