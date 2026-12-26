// DepthBlurPipeline.js — clean 2-band separable Gaussian Depth-of-Field blur
// for background diorama shadowbox layers, composited cleanly behind the
// razor-sharp foreground gameplay plane (zero foreground haloing!).

const BLUR_VERTEX = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// 9-tap separable Gaussian blur shader (smooth bokeh feel without banding)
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

const BLIT_FRAGMENT = `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
    gl_FragColor = texture2D(tDiffuse, vUv);
    #include <colorspace_fragment>
}
`;

export default class DepthBlurPipeline {
    constructor(THREE, renderer) {
        this.THREE = THREE;
        this.renderer = renderer;
        this.width = 500;
        this.height = 520;

        this.rtA = null;
        this.rtB = null;
        this.midA = null;
        this.midB = null;

        this.quadScene = new THREE.Scene();
        this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        this.blurMat = new THREE.ShaderMaterial({
            vertexShader: BLUR_VERTEX,
            fragmentShader: BLUR_FRAGMENT,
            uniforms: {
                tDiffuse: { value: null },
                uTexelStep: { value: new THREE.Vector2(0, 0) },
            },
            depthTest: false,
            depthWrite: false,
            transparent: false,
        });

        this.blitMat = new THREE.ShaderMaterial({
            vertexShader: BLUR_VERTEX,
            fragmentShader: BLIT_FRAGMENT,
            uniforms: {
                tDiffuse: { value: null },
            },
            depthTest: false,
            depthWrite: false,
            transparent: true,
        });

        this.quadGeom = new THREE.PlaneGeometry(2, 2);
        this.quadMesh = new THREE.Mesh(this.quadGeom, this.blurMat);
        this.quadScene.add(this.quadMesh);

        this.resize(this.width, this.height);
    }

    resize(pixelW, pixelH) {
        const w = Math.max(128, Math.floor(pixelW * 0.5));
        const h = Math.max(128, Math.floor(pixelH * 0.5));
        const mw = Math.max(192, Math.floor(pixelW * 0.65));
        const mh = Math.max(192, Math.floor(pixelH * 0.65));
        if (this.rtA && this.rtA.width === w && this.rtA.height === h) {
            return;
        }
        this._disposeTargets();
        const opts = {
            minFilter: this.THREE.LinearFilter,
            magFilter: this.THREE.LinearFilter,
            format: this.THREE.RGBAFormat,
            depthBuffer: true,
            stencilBuffer: false,
        };
        this.rtA = new this.THREE.WebGLRenderTarget(w, h, opts);
        this.rtB = new this.THREE.WebGLRenderTarget(w, h, { ...opts, depthBuffer: false });
        this.midA = new this.THREE.WebGLRenderTarget(mw, mh, opts);
        this.midB = new this.THREE.WebGLRenderTarget(mw, mh, { ...opts, depthBuffer: false });
    }

    _runBlur(srcTarget, tmpTarget, dstTarget, radiusPx) {
        const w = srcTarget.width;
        const h = srcTarget.height;
        this.quadMesh.material = this.blurMat;

        // Horizontal pass
        this.blurMat.uniforms.tDiffuse.value = srcTarget.texture;
        this.blurMat.uniforms.uTexelStep.value.set(radiusPx / w, 0);
        this.renderer.setRenderTarget(tmpTarget);
        this.renderer.render(this.quadScene, this.quadCam);

        // Vertical pass
        this.blurMat.uniforms.tDiffuse.value = tmpTarget.texture;
        this.blurMat.uniforms.uTexelStep.value.set(0, radiusPx / h);
        this.renderer.setRenderTarget(dstTarget);
        this.renderer.render(this.quadScene, this.quadCam);
    }

    render(farBgScene, midBgScene, fgScene, camera, clearHex = 0xcec2de) {
        const prevAutoClear = this.renderer.autoClear;
        this.renderer.autoClear = false;

        // 1. Render deep shadowbox backdrop into rtA and apply creamy far-depth blur
        this.renderer.setRenderTarget(this.rtA);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);
        this.renderer.render(farBgScene, camera);
        this._runBlur(this.rtA, this.rtB, this.rtA, 2.2);
        this._runBlur(this.rtA, this.rtB, this.rtA, 1.8);

        // 2. Render mid-ground paper cutouts into transparent midA and apply gentle miniature blur
        this.renderer.setRenderTarget(this.midA);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear(true, true, true);
        this.renderer.render(midBgScene, camera);
        this._runBlur(this.midA, this.midB, this.midA, 0.95);

        // 3. Composite onto main screen: blurred far -> gently blurred mid -> RAZOR-SHARP gameplay plane!
        this.renderer.setRenderTarget(null);
        this.renderer.setClearColor(clearHex, 1);
        this.renderer.clear(true, true, true);

        this.quadMesh.material = this.blitMat;
        this.blitMat.transparent = false;
        this.blitMat.uniforms.tDiffuse.value = this.rtA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        this.blitMat.transparent = true;
        this.blitMat.uniforms.tDiffuse.value = this.midA.texture;
        this.renderer.render(this.quadScene, this.quadCam);

        this.renderer.clearDepth();
        this.renderer.render(fgScene, camera);

        this.renderer.autoClear = prevAutoClear;
    }

    _disposeTargets() {
        for (const rt of [this.rtA, this.rtB, this.midA, this.midB]) {
            if (rt) rt.dispose();
        }
        this.rtA = this.rtB = this.midA = this.midB = null;
    }

    dispose() {
        this._disposeTargets();
        this.quadGeom.dispose();
        this.blurMat.dispose();
        this.blitMat.dispose();
    }
}
