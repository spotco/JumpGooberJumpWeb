// DepthBlurPipeline.js — Crisp macro-photographed paper shadowbox compositor with
// proper linear->sRGB color encoding (#include <colorspace_fragment>), REAL-TIME
// inter-layer physical paper cast shadows (mid -> far, near -> mid, platforms -> forest),
// and restrained lens depth-of-field so cotton-paper fibers & knife-cut cardstock stay tactile!

const FULLSCREEN_VERTEX = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// 9-tap separable Gaussian blur (operates in linear RT space)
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

// Final-screen blit with straight-alpha un-premultiply + proper linear -> sRGB encoding so
// photographic cardstock & fuzzy wool felt retain exact luminous pastel colors with ZERO edge halos!
const BLIT_SRGB_FRAGMENT = `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
    vec4 c = texture2D(tDiffuse, vUv);
    if (c.a > 0.001 && c.a < 0.999) {
        c.rgb = min(vec3(1.0), c.rgb / c.a);
    }
    gl_FragColor = c;
    #include <colorspace_fragment>
}
`;

// Soft-edged millimeter-offset physical paper drop shadow (with proper linear -> sRGB output!)
const LAYER_SHADOW_FRAGMENT = `
uniform sampler2D tSource;
uniform vec2 uUvOffset;
uniform vec2 uBlurStep;
uniform vec3 uShadowColor;
uniform float uShadowOpacity;
uniform float uUseAlpha;
varying vec2 vUv;

float sampleMask(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    vec4 c = texture2D(tSource, uv);
    return mix(c.r, c.a, uUseAlpha);
}

void main() {
    vec2 p = vUv - uUvOffset;
    // Crisp-yet-soft 9-tap miniature studio shadow kernel (1-4mm physical elevation feel)
    float m = sampleMask(p) * 0.24;
    m += sampleMask(p + vec2( uBlurStep.x,  0.0)) * 0.11;
    m += sampleMask(p + vec2(-uBlurStep.x,  0.0)) * 0.11;
    m += sampleMask(p + vec2( 0.0,  uBlurStep.y)) * 0.11;
    m += sampleMask(p + vec2( 0.0, -uBlurStep.y)) * 0.11;
    m += sampleMask(p + vec2( uBlurStep.x,  uBlurStep.y) * 0.78) * 0.08;
    m += sampleMask(p + vec2(-uBlurStep.x,  uBlurStep.y) * 0.78) * 0.08;
    m += sampleMask(p + vec2( uBlurStep.x, -uBlurStep.y) * 0.78) * 0.08;
    m += sampleMask(p + vec2(-uBlurStep.x, -uBlurStep.y) * 0.78) * 0.08;
    gl_FragColor = vec4(uShadowColor, m * uShadowOpacity);
    #include <colorspace_fragment>
}
`;

export default class DepthBlurPipeline {
    constructor(THREE, renderer) {
        this.THREE = THREE;
        this.renderer = renderer;
        this.logicalW = 500;
        this.logicalH = 520;
        this.castMidShadow = true;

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
            fragmentShader: BLIT_SRGB_FRAGMENT,
            uniforms: {
                tDiffuse: { value: null },
            },
            depthTest: false,
            depthWrite: false,
            transparent: true,
            toneMapped: false,
        });

        this.layerShadowMat = new THREE.ShaderMaterial({
            vertexShader: FULLSCREEN_VERTEX,
            fragmentShader: LAYER_SHADOW_FRAGMENT,
            uniforms: {
                tSource: { value: null },
                uUvOffset: { value: new THREE.Vector2(5 / 500, -8 / 520) },
                uBlurStep: { value: new THREE.Vector2(2.4 / 500, 2.4 / 520) },
                // Soft warm plum-violet shadow in linear space (THREE.Color converts hex sRGB -> linear!)
                uShadowColor: { value: new THREE.Color(0x463052) },
                uShadowOpacity: { value: 0.34 },
                uUseAlpha: { value: 1.0 },
            },
            depthTest: false,
            depthWrite: false,
            transparent: true,
            toneMapped: false,
        });

        this.quadGeom = new THREE.PlaneGeometry(2, 2);
        this.quadMesh = new THREE.Mesh(this.quadGeom, this.blurMat);
        this.quadScene.add(this.quadMesh);

        this.resize(1000, 1040);
    }

    resize(pixelW, pixelH) {
        const fw = Math.max(500, Math.floor(pixelW));
        const fh = Math.max(520, Math.floor(pixelH));
        const sw = Math.max(250, Math.floor(pixelW * 0.5));
        const sh = Math.max(260, Math.floor(pixelH * 0.5));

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
        this.midA = new this.THREE.WebGLRenderTarget(fw, fh, baseOpts);
        this.midB = new this.THREE.WebGLRenderTarget(fw, fh, { ...baseOpts, depthBuffer: false });
        this.nearA = new this.THREE.WebGLRenderTarget(fw, fh, baseOpts);
        this.nearB = new this.THREE.WebGLRenderTarget(fw, fh, { ...baseOpts, depthBuffer: false });
        this.shdA = new this.THREE.WebGLRenderTarget(sw, sh, { ...baseOpts, depthBuffer: false });
        this.shdB = new this.THREE.WebGLRenderTarget(sw, sh, { ...baseOpts, depthBuffer: false });
    }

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

    _drawLayerShadow(sourceTex, offsetX, offsetY, blurPx, opacity, useAlpha = true) {
        this.quadMesh.material = this.layerShadowMat;
        this.layerShadowMat.uniforms.tSource.value = sourceTex;
        this.layerShadowMat.uniforms.uUvOffset.value.set(offsetX / this.logicalW, -offsetY / this.logicalH);
        this.layerShadowMat.uniforms.uBlurStep.value.set(blurPx / this.logicalW, blurPx / this.logicalH);
        this.layerShadowMat.uniforms.uShadowOpacity.value = opacity;
        this.layerShadowMat.uniforms.uUseAlpha.value = useAlpha ? 1.0 : 0.0;
        this.renderer.render(this.quadScene, this.quadCam);
    }

    render(farBgScene, midBgScene, nearBgScene, shadowMaskScene, fgScene, camera, clearHex = 0xe4d5e8) {
        const prevAutoClear = this.renderer.autoClear;
        const prevToneMapping = this.renderer.toneMapping;
        this.renderer.autoClear = false;
        this.renderer.toneMapping = this.THREE.NoToneMapping;

        // 1. Far luminous cotton-rag lavender backing + distant silhouettes (tactile grain preserved!)
        this.renderer.setRenderTarget(this.farA);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);
        this.renderer.render(farBgScene, camera);
        this._runLogicalBlur(this.farA, this.farB, this.farA, 0.25);

        // 2. Mid hand-cut plum/orchid paper forest (razor-crisp cardstock edges!)
        this.renderer.setRenderTarget(this.midA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(midBgScene, camera);

        // 3. Near plush pink wool felt hills (razor-crisp fuzzy wool fibers!)
        this.renderer.setRenderTarget(this.nearA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(nearBgScene, camera);

        // 4. Foreground platform + speech-card shadow silhouette mask
        if (shadowMaskScene) {
            this.renderer.setRenderTarget(this.shdA);
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.clear(true, true, true);
            this.renderer.render(shadowMaskScene, camera);
            this._runLogicalBlur(this.shdA, this.shdB, this.shdA, 2.8);
        }

        // 5. Composite onto main sRGB screen (back-to-front with real-time cast shadows!)
        this.renderer.setRenderTarget(null);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);

        // 5a. Far luminous backing (linear -> sRGB encoded!)
        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = false;
        this.blitMat.uniforms.tDiffuse.value = this.farA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        // 5b. Live parallax-tracking physical cast shadow of Mid cut-paper trees onto Far lavender wall!
        if (this.castMidShadow) {
            this._drawLayerShadow(this.midA.texture, 5.5, 8.0, 2.8, 0.36, true);
        }

        // 5c. Mid cut-paper trees (linear -> sRGB encoded!)
        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = true;
        this.blitMat.uniforms.tDiffuse.value = this.midA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        // 5d. Live physical cast shadow of Near plush pink felt hills onto Mid & Far!
        this._drawLayerShadow(this.nearA.texture, 3.5, 6.0, 2.6, 0.30, true);

        // 5e. Near plush pink felt hills (linear -> sRGB encoded!)
        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = true;
        this.blitMat.uniforms.tDiffuse.value = this.nearA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        // 5f. Crisp-yet-soft physical cast shadows of foreground platforms & speech cards onto the paper forest!
        if (shadowMaskScene) {
            this._drawLayerShadow(this.shdA.texture, 6.5, 10.5, 2.8, 0.44, false);
        }

        // 5g. Restore ACES Filmic tone mapping for live-lit 3D foreground geometry!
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
        this.layerShadowMat.dispose();
    }
}
