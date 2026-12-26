// DioramaTextures.js — procedural PBR fallbacks, matte clay bump, asymmetric
// torn metallic-paper Super-Jump starburst, tapered gold-lime ribbon, Boost
// chevron ribbons, and clipped 4x chamfered paper speech cards (Codex Specs 3.7, 3.8, 3.9).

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

function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

function toThreeTexture(THREE, canvas, { repeat = true, srgb = true, linear = false } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    if (srgb && !linear && THREE.SRGBColorSpace && 'colorSpace' in tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
    } else if (linear && THREE.NoColorSpace && 'colorSpace' in tex) {
        tex.colorSpace = THREE.NoColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
}

function paintPaperGrain(ctx, w, h, rng, intensity = 14) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 8) continue;
        const n = (rng() - 0.5) * intensity;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
}

function createPaperBumpTexture(THREE, seed = 101) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(seed);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    paintPaperGrain(ctx, size, size, rng, 30);
    return toThreeTexture(THREE, c, { repeat: true, linear: true });
}

function createClayBumpTexture(THREE) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(202);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 45; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 12 + rng() * 32;
        const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
        const v = rng() > 0.5 ? 142 : 114;
        grad.addColorStop(0, `rgba(${v},${v},${v},0.18)`);
        grad.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    paintPaperGrain(ctx, size, size, rng, 10);
    return toThreeTexture(THREE, c, { repeat: true, linear: true });
}

// Codex Spec 3.7: Asymmetric 8-point torn metallic-paper burst with irregular hollow center!
function createPaperStarburstTexture(THREE) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(7711);
    const cx = size / 2;
    const cy = size / 2;
    const spikes = 8;

    const traceIrregularStar = (outerScale, innerScale) => {
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
            const isOut = i % 2 === 0;
            const baseAng = (i * Math.PI) / spikes - Math.PI * 0.42;
            const jitter = (rng() - 0.5) * 0.18;
            const r = isOut
                ? outerScale * (86 + rng() * 34)
                : innerScale * (34 + rng() * 18);
            const x = cx + Math.cos(baseAng + jitter) * r;
            const y = cy + Math.sin(baseAng + jitter) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
    };

    // Subtle soft paper drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(57, 39, 64, 0.42)';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 5;
    traceIrregularStar(1.0, 1.0);
    const g = ctx.createLinearGradient(25, 25, 230, 230);
    g.addColorStop(0.0, '#FFF4BA');
    g.addColorStop(0.45, '#F2CF61');
    g.addColorStop(0.85, '#E3B03E');
    g.addColorStop(1.0, '#D49A2E');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    // Inner bright folded-paper metallic crease layer
    traceIrregularStar(0.76, 0.82);
    ctx.fillStyle = 'rgba(255, 248, 210, 0.65)';
    ctx.fill();

    // Crisp cream torn-paper highlight edge
    ctx.strokeStyle = '#FFF7D4';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    // Asymmetric torn hollow center
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const r = 24 + (i % 3) * 5;
        const x = cx + 4 + Math.cos(ang) * r;
        const y = cy - 2 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
}

// Codex Spec 3.7: Irregular metallic-paper gold & lime tapered ribbon (NO dashed white line!)
function createStreamerTexture(THREE) {
    const w = 256;
    const h = 64;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rng = mulberry32(7722);

    // Three parallel tapered torn metallic-paper slivers (#F2CF61, #FFF0A5, #B9DB58)
    const strands = [
        { y0: 0.24, thick: 11, col0: 'rgba(185,219,88,0.0)', col1: 'rgba(185,219,88,0.82)', col2: 'rgba(242,207,97,0.94)' },
        { y0: 0.50, thick: 16, col0: 'rgba(242,207,97,0.0)', col1: 'rgba(242,207,97,0.92)', col2: 'rgba(255,240,165,1.0)' },
        { y0: 0.76, thick: 10, col0: 'rgba(242,207,97,0.0)', col1: 'rgba(255,240,165,0.78)', col2: 'rgba(185,219,88,0.92)' },
    ];
    for (const s of strands) {
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0.0, s.col0);
        grad.addColorStop(0.32, s.col1);
        grad.addColorStop(1.0, s.col2);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
            const t = x / w;
            const half = (s.thick * 0.5) * (0.15 + t * 0.85);
            const jitter = Math.sin(t * 14 + s.y0 * 10) * 2.2;
            const y = h * s.y0 - half + jitter;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        for (let x = w; x >= 0; x -= 12) {
            const t = x / w;
            const half = (s.thick * 0.5) * (0.15 + t * 0.85);
            const jitter = Math.sin(t * 14 + s.y0 * 10) * 2.2;
            ctx.lineTo(x, h * s.y0 + half + jitter);
        }
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
    }

    // Subtle fine paper fiber flecks along the ribbon
    for (let i = 0; i < 65; i++) {
        const x = 35 + rng() * (w - 40);
        const y = 10 + rng() * (h - 20);
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,210,0.65)' : 'rgba(185,219,88,0.55)';
        ctx.fillRect(x, y, 3 + rng() * 6, 1.5);
    }
    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
}

// Codex Spec 3.9: Folding golden paper upward chevron ribbon for Boost updrafts!
function createBoostChevronTexture(THREE) {
    const w = 128;
    const h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');

    // Repeating upward pale-gold folded cardstock chevrons (#F8D769 / #FFF0AC)
    const count = 4;
    const step = h / count;
    for (let i = 0; i < count; i++) {
        const cy = (i + 0.55) * step;
        // Left sunlit chevron wing
        ctx.beginPath();
        ctx.moveTo(w * 0.5, cy - 22);
        ctx.lineTo(w * 0.16, cy + 10);
        ctx.lineTo(w * 0.16, cy + 24);
        ctx.lineTo(w * 0.5, cy - 8);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 240, 172, 0.88)';
        ctx.fill();

        // Right slightly warmer shaded fold wing
        ctx.beginPath();
        ctx.moveTo(w * 0.5, cy - 22);
        ctx.lineTo(w * 0.84, cy + 10);
        ctx.lineTo(w * 0.84, cy + 24);
        ctx.lineTo(w * 0.5, cy - 8);
        ctx.closePath();
        ctx.fillStyle = 'rgba(248, 215, 105, 0.78)';
        ctx.fill();
    }
    return toThreeTexture(THREE, c, { repeat: true, srgb: true });
}

function createPaintedTinTexture(THREE) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(606);
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#85aac9');
    grad.addColorStop(0.5, '#6e93b3');
    grad.addColorStop(1, '#5e809e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 320; i++) {
        const y = rng() * size;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(235,248,255,0.09)' : 'rgba(30,50,75,0.07)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + (rng() - 0.5) * 3);
        ctx.stroke();
    }
    paintPaperGrain(ctx, size, size, rng, 12);
    return toThreeTexture(THREE, c, { repeat: true, srgb: true });
}

function createGlowDotTexture(THREE, inner = '#ffffff', mid = '#7ef2ff', outer = 'rgba(126,242,255,0)') {
    const size = 64;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
}

function createContactShadowTexture(THREE) {
    const size = 128;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    g.addColorStop(0.0, 'rgba(57, 39, 64, 0.72)');
    g.addColorStop(0.55, 'rgba(57, 39, 64, 0.32)');
    g.addColorStop(1.0, 'rgba(57, 39, 64, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
}

// Codex Spec 3.8: High-res 4x chamfered #F4F1EF speech card, strictly clipped paper grain,
// medium-weight #272329 text, zero truncation across all 46 World 1 text strings!
export function createPaperSpeechTexture(THREE, text, flipped = false) {
    const scale = 4;
    const logW = 166;
    const rawText = String(text || '').trim();

    // Measure wrapped lines at 4x before committing canvas height so nothing ever truncates!
    const tmp = makeCanvas(16, 16).getContext('2d');
    const fontSize = 10.5 * scale;
    tmp.font = `600 ${fontSize}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    const maxTextW = (logW - 28) * scale;
    const words = rawText.split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (tmp.measureText(test).width > maxTextW && cur) {
            lines.push(cur);
            cur = w;
        } else {
            cur = test;
        }
    }
    if (cur) lines.push(cur);

    const lineH = 13.5 * scale;
    const minBubbleLogH = 54;
    const neededBubbleLogH = Math.max(minBubbleLogH, Math.ceil((lines.length * lineH) / scale) + 18);
    const logH = neededBubbleLogH + 22;

    const w = logW * scale;
    const h = logH * scale;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rng = mulberry32(909 + rawText.length * 17);

    const padX = 5 * scale;
    const padY = 4 * scale;
    const bw = (logW - 10) * scale;
    const bh = neededBubbleLogH * scale;
    const ch = 5 * scale;

    const traceBubble = () => {
        ctx.beginPath();
        ctx.moveTo(padX + ch, padY);
        ctx.lineTo(padX + bw - ch, padY);
        ctx.lineTo(padX + bw, padY + ch);
        ctx.lineTo(padX + bw, padY + bh - ch);
        ctx.lineTo(padX + bw - ch, padY + bh);
        if (flipped) {
            ctx.lineTo(padX + bw - 14 * scale, padY + bh);
            ctx.lineTo(padX + bw - 7 * scale, padY + bh + 12 * scale);
            ctx.lineTo(padX + bw - 26 * scale, padY + bh);
        } else {
            ctx.lineTo(padX + 26 * scale, padY + bh);
            ctx.lineTo(padX + 7 * scale, padY + bh + 12 * scale);
            ctx.lineTo(padX + 14 * scale, padY + bh);
        }
        ctx.lineTo(padX + ch, padY + bh);
        ctx.lineTo(padX, padY + bh - ch);
        ctx.lineTo(padX, padY + ch);
        ctx.closePath();
    };

    // Soft Codex-spec plum drop shadow offset (1.5, 3.0), blur 3.5 logical units
    ctx.save();
    ctx.shadowColor = 'rgba(57, 39, 64, 0.34)';
    ctx.shadowBlur = 3.5 * scale;
    ctx.shadowOffsetX = 1.5 * scale;
    ctx.shadowOffsetY = 3.0 * scale;
    traceBubble();
    const grad = ctx.createLinearGradient(padX, padY, padX, padY + bh);
    grad.addColorStop(0, '#EEEAE7');
    grad.addColorStop(1, '#E3DFDB');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Clip all interior paper grain & fold highlights strictly inside the bubble silhouette!
    ctx.save();
    traceBubble();
    ctx.clip();
    // Subtle sunlit top-left folded paper highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(padX, padY, bw, 3 * scale);
    // Subtle cotton fiber strokes strictly inside clip
    for (let i = 0; i < 160; i++) {
        const fx = padX + rng() * bw;
        const fy = padY + rng() * bh;
        const len = (3 + rng() * 8) * scale;
        const ang = rng() * Math.PI;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(85,72,92,0.045)';
        ctx.lineWidth = 0.7 * scale;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
        ctx.stroke();
    }
    ctx.restore();

    // Crisp subtle paper rim
    traceBubble();
    ctx.strokeStyle = 'rgba(182, 170, 166, 0.85)';
    ctx.lineWidth = 1.1 * scale;
    ctx.stroke();

    // Crisp medium-weight #272329 ink typography
    ctx.fillStyle = '#272329';
    ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = 'top';
    const totalTextH = lines.length * lineH;
    const startY = padY + Math.max(8 * scale, (bh - totalTextH) * 0.5);
    lines.forEach((ln, idx) => {
        ctx.fillText(ln, padX + 9 * scale, startY + idx * lineH);
    });

    const tex = toThreeTexture(THREE, c, { repeat: false, srgb: true });
    return { tex, logW, logH };
}

export default class DioramaTextures {
    constructor(THREE) {
        this.THREE = THREE;
        this.paperBump = createPaperBumpTexture(THREE, 101);
        this.clayBump = createClayBumpTexture(THREE);
        this.paintedTin = createPaintedTinTexture(THREE);
        this.starburst = createPaperStarburstTexture(THREE);
        this.streamer = createStreamerTexture(THREE);
        this.boostChevron = createBoostChevronTexture(THREE);
        this.contactShadow = createContactShadowTexture(THREE);
        this.cyanGlow = createGlowDotTexture(THREE, '#ffffff', '#8af2ff', 'rgba(138,242,255,0)');
        this.goldGlow = createGlowDotTexture(THREE, '#fffef0', '#ffd85c', 'rgba(255,216,92,0)');
        this.warmLampGlow = createGlowDotTexture(THREE, '#fffef5', '#ffcf78', 'rgba(255,200,110,0)');
    }

    dispose() {
        for (const t of [
            this.paperBump, this.clayBump, this.paintedTin, this.starburst, this.streamer,
            this.boostChevron, this.contactShadow, this.cyanGlow, this.goldGlow, this.warmLampGlow,
        ]) {
            if (t && typeof t.dispose === 'function') t.dispose();
        }
    }
}
