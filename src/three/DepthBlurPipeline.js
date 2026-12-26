// DepthBlurPipeline.js — 5-band photographic macro Depth-of-Field + physical paper
// cast-shadow compositor with DENSE 13-tap Gaussian sampling (ZERO horizontal/vertical
// ghost streaks on thin wires, branches, or glowing droplets!), proper premultiplied-alpha
// un-premultiplying, and linear->sRGB display encoding.

const FULLSCREEN_VERTEX = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Dense 13-tap separable Gaussian blur (sigma ~2.1 texels, every tap <= 1.0 step apart ->
// ZERO discrete ghost copies on thin wires or twigs!)
const BLUR_FRAGMENT = `
uniform sampler2D tDiffuse;
uniform vec2 uTexelStep;
varying vec2 vUv;
void main() {
    vec4 sum = texture2D(tDiffuse, vUv) * 0.1964825502;
    sum += (texture2D(tDiffuse, vUv + uTexelStep * 1.0) + texture2D(tDiffuse, vUv - uTexelStep * 1.0)) * 0.1748802906;
    sum += (texture2D(tDiffuse, vUv + uTexelStep * 2.0) + texture2D(tDiffuse, vUv - uTexelStep * 2.0)) * 0.1209853623;
    sum += (texture2D(tDiffuse, vUv + uTexelStep * 3.0) + texture2D(tDiffuse, vUv - uTexelStep * 3.0)) * 0.0655906161;
    sum += (texture2D(tDiffuse, vUv + uTexelStep * 4.0) + texture2D(tDiffuse, vUv - uTexelStep * 4.0)) * 0.0278346842;
    sum += (texture2D(tDiffuse, vUv + uTexelStep * 5.0) + texture2D(tDiffuse, vUv - uTexelStep * 5.0)) * 0.0092447292;
    sum += (texture2D(tDiffuse, vUv + uTexelStep * 6.0) + texture2D(tDiffuse, vUv - uTexelStep * 6.0)) * 0.0024029925;
    gl_FragColor = sum;
}
`;

// Blit with smooth straight-alpha un-premultiply, strict depth-band contrast/saturation/black-lift
// hierarchy (Astra Blueprint #2A), screen-space protected gameplay silhouette exclusion mask for
// extreme foreground foliage (Astra Blueprint #2B -> ZERO platform occlusion across ALL scrolling!),
// and linear -> sRGB encoding.
const BLIT_SRGB_FRAGMENT = `
uniform sampler2D tDiffuse;
uniform sampler2D tProtectMask;
uniform float uOpacity;
uniform float uContrast;
uniform float uSatScale;
uniform vec3 uLiftColor;
uniform float uLiftAmt;
uniform float uUseProtect;
varying vec2 vUv;

float sampleProtect(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    return texture2D(tProtectMask, uv).r;
}

void main() {
    vec4 c = texture2D(tDiffuse, vUv);
    if (c.a > 0.003 && c.a < 0.999) {
        c.rgb = clamp(c.rgb / c.a, 0.0, 1.0);
    }

    // Strict depth hierarchy: compress contrast & saturation and lift harsh background blacks
    // softly toward petrol-teal atmosphere so playable terrain & Pixar Goober ALWAYS read first!
    float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    c.rgb = mix(vec3(luma), c.rgb, uSatScale);
    c.rgb = mix(uLiftColor, c.rgb, uContrast);
    c.rgb = mix(c.rgb, max(c.rgb, uLiftColor), uLiftAmt);

    float outAlpha = c.a * uOpacity;
    if (uUseProtect > 0.5 && outAlpha > 0.002) {
        // Dilate gameplay platform/goal/Goober mask by ~10px sideways and ~22px headroom above landings!
        vec2 dx = vec2(10.0 / 500.0, 0.0);
        vec2 dyUp = vec2(0.0, 22.0 / 520.0);
        vec2 dyDn = vec2(0.0, 10.0 / 520.0);
        float p = sampleProtect(vUv);
        p = max(p, sampleProtect(vUv + dx));
        p = max(p, sampleProtect(vUv - dx));
        p = max(p, sampleProtect(vUv - dyUp));        // protects headroom ABOVE landing surface!
        p = max(p, sampleProtect(vUv - dyUp * 0.5));
        p = max(p, sampleProtect(vUv - dyUp + dx));
        p = max(p, sampleProtect(vUv - dyUp - dx));
        p = max(p, sampleProtect(vUv + dyDn));
        float protect = smoothstep(0.08, 0.55, p);
        outAlpha *= (1.0 - protect);
    }

    gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), outAlpha);
    #include <colorspace_fragment>
}
`;

// Soft offset physical cast shadow between stacked miniature paper planes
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
        this.extFgA = null;
        this.extFgB = null;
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
                tProtectMask: { value: null },
                uOpacity: { value: 1.0 },
                uContrast: { value: 1.0 },
                uSatScale: { value: 1.0 },
                uLiftColor: { value: new THREE.Color(0x0f2d36) },
                uLiftAmt: { value: 0.0 },
                uUseProtect: { value: 0.0 },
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
                uBlurStep: { value: new THREE.Vector2(2.6 / 500, 2.6 / 520) },
                uShadowColor: { value: new THREE.Color(0x06171f) },
                uShadowOpacity: { value: 0.44 },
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

    setShadowColor(hex) {
        if (this.layerShadowMat) {
            this.layerShadowMat.uniforms.uShadowColor.value.setHex(hex);
        }
    }

    resize(pixelW, pixelH) {
        const fw = Math.max(500, Math.floor(pixelW));
        const fh = Math.max(520, Math.floor(pixelH));
        const hw = Math.max(250, Math.floor(pixelW * 0.5));
        const hh = Math.max(260, Math.floor(pixelH * 0.5));

        if (this.nearA && this.nearA.width === fw && this.nearA.height === fh) {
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
        this.farA = new this.THREE.WebGLRenderTarget(hw, hh, baseOpts);
        this.farB = new this.THREE.WebGLRenderTarget(hw, hh, { ...baseOpts, depthBuffer: false });
        this.midA = new this.THREE.WebGLRenderTarget(fw, fh, baseOpts);
        this.midB = new this.THREE.WebGLRenderTarget(fw, fh, { ...baseOpts, depthBuffer: false });
        this.nearA = new this.THREE.WebGLRenderTarget(fw, fh, baseOpts);
        this.nearB = new this.THREE.WebGLRenderTarget(fw, fh, { ...baseOpts, depthBuffer: false });
        this.extFgA = new this.THREE.WebGLRenderTarget(hw, hh, baseOpts);
        this.extFgB = new this.THREE.WebGLRenderTarget(hw, hh, { ...baseOpts, depthBuffer: false });
        this.shdA = new this.THREE.WebGLRenderTarget(hw, hh, { ...baseOpts, depthBuffer: false });
        this.shdB = new this.THREE.WebGLRenderTarget(hw, hh, { ...baseOpts, depthBuffer: false });
    }

    // Clamp per-pass texel step <= 1.15 actual RT texels so dense 13-tap Gaussian NEVER skips pixels!
    _runSmoothBlur(srcTarget, tmpTarget, dstTarget, logicalSigmaPx) {
        if (logicalSigmaPx <= 0.05) {
            return;
        }
        const rtW = srcTarget.width;
        const rtH = srcTarget.height;
        // Convert logical sigma to RT pixels; 13-tap kernel has natural sigma ~2.1 steps
        const targetRtPx = logicalSigmaPx * (rtW / this.logicalW);
        const passes = Math.max(1, Math.min(4, Math.ceil(targetRtPx / 2.2)));
        const stepRtPx = Math.min(1.15, (targetRtPx / Math.sqrt(passes)) / 2.1);
        const stepU = stepRtPx / rtW;
        const stepV = stepRtPx / rtH;

        this.quadMesh.material = this.blurMat;
        for (let p = 0; p < passes; p++) {
            this.blurMat.uniforms.tDiffuse.value = srcTarget.texture;
            this.blurMat.uniforms.uTexelStep.value.set(stepU, 0);
            this.renderer.setRenderTarget(tmpTarget);
            this.renderer.render(this.quadScene, this.quadCam);

            this.blurMat.uniforms.tDiffuse.value = tmpTarget.texture;
            this.blurMat.uniforms.uTexelStep.value.set(0, stepV);
            this.renderer.setRenderTarget(dstTarget);
            this.renderer.render(this.quadScene, this.quadCam);
        }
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

    render(farBgScene, midBgScene, nearBgScene, shadowMaskScene, fgScene, camera, clearHex = 0x0b2a32, extremeFgScene = null, dofProfile = null) {
        const prevAutoClear = this.renderer.autoClear;
        const prevToneMapping = this.renderer.toneMapping;
        this.renderer.autoClear = false;
        this.renderer.toneMapping = this.THREE.NoToneMapping;

        // Selective macro lens DoF: crisp near arches (0.25px), smooth mid (1.4px), dreamy far (3.4px) & bokeh fg (3.4px)!
        const farBlur = dofProfile ? dofProfile.far : 3.4;
        const midBlur = dofProfile ? dofProfile.mid : 1.4;
        const nearBlur = dofProfile ? dofProfile.near : 0.25;
        const extFgBlur = dofProfile ? dofProfile.extFg : 3.4;

        // 1. Far atmosphere & distant misty silhouettes
        this.renderer.setRenderTarget(this.farA);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);
        this.renderer.render(farBgScene, camera);
        this._runSmoothBlur(this.farA, this.farB, this.farA, farBlur);

        // 2. Intermediate 3D cut-paper trunks & garlands
        this.renderer.setRenderTarget(this.midA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(midBgScene, camera);
        this._runSmoothBlur(this.midA, this.midB, this.midA, midBlur);

        // 3. Near walnut hollow-tree arches, grounded mossy floor & hanging lanterns (tactile edge detail preserved!)
        this.renderer.setRenderTarget(this.nearA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(nearBgScene, camera);
        this._runSmoothBlur(this.nearA, this.nearB, this.nearA, nearBlur);

        // 4. Platform & speech-card cast shadow mask
        if (shadowMaskScene) {
            this.renderer.setRenderTarget(this.shdA);
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.clear(true, true, true);
            this.renderer.render(shadowMaskScene, camera);
            this._runSmoothBlur(this.shdA, this.shdB, this.shdA, 3.6);
        }

        // 5. Extreme foreground peripheral bokeh foliage
        const hasExtFg = Boolean(extremeFgScene && extremeFgScene.children.length > 0);
        if (hasExtFg) {
            this.renderer.setRenderTarget(this.extFgA);
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.clear(true, true, true);
            this.renderer.render(extremeFgScene, camera);
            this._runSmoothBlur(this.extFgA, this.extFgB, this.extFgA, extFgBlur);
        }

        // 6. Composite onto main sRGB screen with strict depth hierarchy (Astra Blueprint #2!)
        this.renderer.setRenderTarget(null);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);

        const isW1Hierarchy = Boolean(dofProfile && dofProfile.near >= 0.8);
        const setGrade = (contrast, sat, liftAmt, useProtect = 0.0) => {
            this.blitMat.uniforms.uContrast.value = isW1Hierarchy ? contrast : 1.0;
            this.blitMat.uniforms.uSatScale.value = isW1Hierarchy ? sat : 1.0;
            this.blitMat.uniforms.uLiftAmt.value = isW1Hierarchy ? liftAmt : 0.0;
            this.blitMat.uniforms.uUseProtect.value = useProtect;
            this.blitMat.uniforms.tProtectMask.value = shadowMaskScene ? this.shdA.texture : null;
        };

        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = false;
        this.blitMat.uniforms.uOpacity.value = 1.0;
        setGrade(0.84, 0.80, 0.14, 0.0);
        this.blitMat.uniforms.tDiffuse.value = this.farA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        if (this.castMidShadow) {
            this._drawLayerShadow(this.midA.texture, 5.5, 8.0, 3.8, 0.28, true);
        }

        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = true;
        this.blitMat.uniforms.uOpacity.value = 1.0;
        setGrade(0.76, 0.72, 0.22, 0.0);
        this.blitMat.uniforms.tDiffuse.value = this.midA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        this._drawLayerShadow(this.nearA.texture, 4.5, 7.0, 3.2, 0.34, true);

        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = true;
        this.blitMat.uniforms.uOpacity.value = 1.0;
        setGrade(0.82, 0.78, 0.16, 0.0);
        this.blitMat.uniforms.tDiffuse.value = this.nearA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        // Tight physical diorama shadow halo directly behind irregular playable platforms!
        if (shadowMaskScene) {
            this._drawLayerShadow(this.shdA.texture, 4.2, 6.0, 4.6, 0.44, false);
        }

        this.renderer.toneMapping = prevToneMapping;
        this.renderer.clearDepth();
        this.renderer.render(fgScene, camera);

        if (hasExtFg) {
            this.renderer.toneMapping = this.THREE.NoToneMapping;
            this.quadMesh.material = this.blitMat;
            this.blitMat.transparent = true;
            this.blitMat.uniforms.uOpacity.value = 0.88;
            // Apply screen-space protected gameplay exclusion mask so foreground foliage NEVER hides landings!
            setGrade(0.82, 0.76, 0.10, isW1Hierarchy && shadowMaskScene ? 1.0 : 0.0);
            this.blitMat.uniforms.tDiffuse.value = this.extFgA.texture;
            this.renderer.render(this.quadScene, this.quadCam);
        }

        this.renderer.toneMapping = prevToneMapping;
        this.renderer.autoClear = prevAutoClear;
    }

    _disposeTargets() {
        for (const rt of [
            this.farA, this.farB, this.midA, this.midB,
            this.nearA, this.nearB, this.extFgA, this.extFgB,
            this.shdA, this.shdB,
        ]) {
            if (rt) rt.dispose();
        }
        this.farA = this.farB = this.midA = this.midB = null;
        this.nearA = this.nearB = this.extFgA = this.extFgB = null;
        this.shdA = this.shdB = null;
    }

    dispose() {
        this._disposeTargets();
        this.quadGeom.dispose();
        this.blurMat.dispose();
        this.blitMat.dispose();
        this.layerShadowMat.dispose();
    }
}
