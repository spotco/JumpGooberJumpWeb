// DioramaTextures.js — procedural PBR cardstock, felt, matte polymer clay,
// glossy coral-resin, riveted tin, corrugated cardboard, and paper-VFX textures
// for the 3D Paper Pop-Up Book Diorama renderer.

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
    }
    tex.needsUpdate = true;
    return tex;
}

// Add tactile watercolor cardstock fiber grain onto a canvas
function paintPaperGrain(ctx, w, h, rng, intensity = 14) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        const n = (rng() - 0.5) * intensity;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
    ctx.save();
    for (let i = 0; i < 420; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const len = 6 + rng() * 18;
        const ang = rng() * Math.PI;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(25,20,40,0.045)';
        ctx.lineWidth = 0.8 + rng() * 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
    }
    ctx.restore();
}

function createPaperBumpTexture(THREE, seed = 101) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(seed);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    paintPaperGrain(ctx, size, size, rng, 34);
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
        const v = rng() > 0.5 ? 148 : 108;
        grad.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
        grad.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    paintPaperGrain(ctx, size, size, rng, 14);
    return toThreeTexture(THREE, c, { repeat: true, linear: true });
}

// Handcrafted layered cut-paper slate strata (organic sculpted paper rock,
// zero spiky wireframe triangles — rich tactile shadowbox cardstock feel!)
function createStonePaperSet(THREE, worldIndex) {
    const size = 512;
    const albedo = makeCanvas(size, size);
    const bump = makeCanvas(size, size);
    const actx = albedo.getContext('2d');
    const bctx = bump.getContext('2d');
    const rng = mulberry32(310 + worldIndex * 91);

    const palettes = {
        1: {
            base: '#54738f',
            layers: ['#6283a1', '#4c6b87', '#6c8fae', '#43607a', '#5a7a96'],
            crack: '#2c4257',
            highlight: '#a7cde0',
            wash: 'rgba(182, 218, 236, 0.14)',
        },
        2: {
            base: '#617799',
            layers: ['#7189ad', '#566c8c', '#7d96ba', '#4b5f7d', '#677ea1'],
            crack: '#32405c',
            highlight: '#cde0f5',
            wash: 'rgba(220, 234, 255, 0.16)',
        },
        3: {
            base: '#546078',
            layers: ['#62708a', '#4a556b', '#6d7c99', '#414b5e', '#596680'],
            crack: '#2a3142',
            highlight: '#c2cedf',
            wash: 'rgba(215, 224, 240, 0.12)',
        },
    };
    const pal = palettes[worldIndex] || palettes[1];

    actx.fillStyle = pal.base;
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#7c7c7c';
    bctx.fillRect(0, 0, size, size);

    // 1. Soft watercolor mottling wash across cardstock base
    for (let i = 0; i < 36; i++) {
        const cx = rng() * size;
        const cy = rng() * size;
        const rad = 45 + rng() * 95;
        for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
                const g = actx.createRadialGradient(cx + ox * size, cy + oy * size, 4, cx + ox * size, cy + oy * size, rad);
                g.addColorStop(0, rng() > 0.45 ? pal.wash : 'rgba(24, 38, 56, 0.13)');
                g.addColorStop(1, 'rgba(0,0,0,0)');
                actx.fillStyle = g;
                actx.fillRect(cx + ox * size - rad, cy + oy * size - rad, rad * 2, rad * 2);
            }
        }
    }

    // 2. Layered hand-cut overlapping organic paper-rock strata strips (seamless X & Y)
    const stripCount = 8;
    const stripH = size / stripCount;
    for (let row = 0; row < stripCount; row++) {
        const yBase = row * stripH;
        const ptsTop = [];
        const ptsBot = [];
        const segs = 12;
        for (let s = 0; s <= segs; s++) {
            const x = (s / segs) * size;
            const wave = Math.sin((s / segs) * Math.PI * 2 + row * 1.4) * 10
                + Math.cos((s / segs) * Math.PI * 4 + row * 2.1) * 5;
            ptsTop.push({ x, y: yBase + wave });
            ptsBot.push({ x, y: yBase + stripH + wave * 0.7 + 8 });
        }
        const col = pal.layers[row % pal.layers.length];
        const bVal = 115 + (row % 3) * 28;

        for (let oy = -1; oy <= 1; oy++) {
            const dy = oy * size;
            // Subtle cast paper-edge shadow beneath each overlapping rock-paper strip
            actx.save();
            actx.shadowColor = 'rgba(20, 30, 46, 0.42)';
            actx.shadowBlur = 7;
            actx.shadowOffsetY = 4;
            actx.beginPath();
            ptsTop.forEach((p, idx) => (idx === 0 ? actx.moveTo(p.x, p.y + dy) : actx.lineTo(p.x, p.y + dy)));
            for (let i = ptsBot.length - 1; i >= 0; i--) {
                actx.lineTo(ptsBot[i].x, ptsBot[i].y + dy);
            }
            actx.closePath();
            actx.fillStyle = col;
            actx.fill();
            actx.restore();

            // Sunlit cut-paper top rim highlight along each layer fold
            actx.beginPath();
            ptsTop.forEach((p, idx) => (idx === 0 ? actx.moveTo(p.x, p.y + dy + 1) : actx.lineTo(p.x, p.y + dy + 1)));
            actx.strokeStyle = pal.highlight + '55';
            actx.lineWidth = 2.0;
            actx.stroke();

            // Matching sculpted bump height
            bctx.beginPath();
            ptsTop.forEach((p, idx) => (idx === 0 ? bctx.moveTo(p.x, p.y + dy) : bctx.lineTo(p.x, p.y + dy)));
            for (let i = ptsBot.length - 1; i >= 0; i--) {
                bctx.lineTo(ptsBot[i].x, ptsBot[i].y + dy);
            }
            bctx.closePath();
            bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
            bctx.fill();
            bctx.strokeStyle = '#383838';
            bctx.lineWidth = 3;
            bctx.stroke();
        }
    }

    // 3. Soft hand-cut rock fissure accents & paper facets (organic, non-grid!)
    for (let i = 0; i < 18; i++) {
        const sx = rng() * size;
        const sy = rng() * size;
        const len = 32 + rng() * 68;
        const ang = (rng() - 0.5) * 1.1 + Math.PI * 0.5;
        const mx = sx + Math.cos(ang) * (len * 0.5) + (rng() - 0.5) * 16;
        const my = sy + Math.sin(ang) * (len * 0.5);
        const ex = sx + Math.cos(ang) * len;
        const ey = sy + Math.sin(ang) * len;
        for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
                actx.strokeStyle = pal.crack + '88';
                actx.lineWidth = 2.6;
                actx.lineCap = 'round';
                actx.beginPath();
                actx.moveTo(sx + ox * size, sy + oy * size);
                actx.lineTo(mx + ox * size, my + oy * size);
                actx.lineTo(ex + ox * size, ey + oy * size);
                actx.stroke();

                actx.strokeStyle = pal.highlight + '44';
                actx.lineWidth = 1.4;
                actx.beginPath();
                actx.moveTo(sx + ox * size + 2, sy + oy * size);
                actx.lineTo(mx + ox * size + 2, my + oy * size);
                actx.lineTo(ex + ox * size + 2, ey + oy * size);
                actx.stroke();

                bctx.strokeStyle = '#282828';
                bctx.lineWidth = 4;
                bctx.beginPath();
                bctx.moveTo(sx + ox * size, sy + oy * size);
                bctx.lineTo(mx + ox * size, my + oy * size);
                bctx.lineTo(ex + ox * size, ey + oy * size);
                bctx.stroke();
            }
        }
    }

    // World 3 subtle paperboard masonry rivets
    if (worldIndex === 3) {
        for (let i = 0; i < 24; i++) {
            const rx = rng() * size;
            const ry = rng() * size;
            actx.fillStyle = '#8b9ab5';
            actx.beginPath();
            actx.arc(rx, ry, 2.8, 0, Math.PI * 2);
            actx.fill();
            bctx.fillStyle = '#efefef';
            bctx.beginPath();
            bctx.arc(rx, ry, 3.0, 0, Math.PI * 2);
            bctx.fill();
        }
    }

    paintPaperGrain(actx, size, size, rng, 15);
    paintPaperGrain(bctx, size, size, rng, 18);

    return {
        map: toThreeTexture(THREE, albedo, { repeat: true, srgb: true }),
        bumpMap: toThreeTexture(THREE, bump, { repeat: true, linear: true }),
    };
}

// Glossy sculpted coral-red resin hazard texture
function createCoralResinSet(THREE) {
    const size = 256;
    const albedo = makeCanvas(size, size);
    const bump = makeCanvas(size, size);
    const actx = albedo.getContext('2d');
    const bctx = bump.getContext('2d');
    const rng = mulberry32(404);

    actx.fillStyle = '#9e1c18';
    actx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#3a3a3a';
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 95; i++) {
        const cx = rng() * size;
        const cy = rng() * size;
        const r = 10 + rng() * 20;
        const a0 = rng() * Math.PI * 2;
        const a1 = a0 + 1.4 + rng() * 2.8;
        const lw = 5 + rng() * 5;

        for (let ox = -1; ox <= 1; ox++) {
            for (let oy = -1; oy <= 1; oy++) {
                actx.strokeStyle = '#630c0a';
                actx.lineWidth = lw + 4;
                actx.lineCap = 'round';
                actx.beginPath();
                actx.arc(cx + ox * size, cy + oy * size, r, a0, a1);
                actx.stroke();

                actx.strokeStyle = rng() > 0.35 ? '#e0392b' : '#f2523d';
                actx.lineWidth = lw;
                actx.beginPath();
                actx.arc(cx + ox * size, cy + oy * size, r, a0, a1);
                actx.stroke();

                actx.strokeStyle = 'rgba(255, 206, 188, 0.58)';
                actx.lineWidth = lw * 0.28;
                actx.beginPath();
                actx.arc(cx + ox * size - 1, cy + oy * size - 1.5, r, a0 + 0.15, a1 - 0.15);
                actx.stroke();

                bctx.strokeStyle = '#dcdcdc';
                bctx.lineWidth = lw;
                bctx.lineCap = 'round';
                bctx.beginPath();
                bctx.arc(cx + ox * size, cy + oy * size, r, a0, a1);
                bctx.stroke();
            }
        }
    }

    return {
        map: toThreeTexture(THREE, albedo, { repeat: true, srgb: true }),
        bumpMap: toThreeTexture(THREE, bump, { repeat: true, linear: true }),
    };
}

function createFeltTexture(THREE, baseHex = '#e6a5b4', darkHex = '#c77f94', seed = 505) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(seed);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 120; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const r = 8 + rng() * 24;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rng() > 0.5 ? 'rgba(255,240,245,0.22)' : darkHex + '30');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1500; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const len = 3 + rng() * 8;
        const ang = rng() * Math.PI * 2;
        ctx.strokeStyle = rng() > 0.45 ? 'rgba(255,240,246,0.22)' : 'rgba(110,52,74,0.12)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
    }
    return toThreeTexture(THREE, c, { repeat: true, srgb: true });
}

// Brighter weathered painted sky-slate tin texture for TrackWall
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

    // Subtle brushed steel & painted edge highlight
    for (let i = 0; i < 320; i++) {
        const y = rng() * size;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(235,248,255,0.09)' : 'rgba(30,50,75,0.07)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + (rng() - 0.5) * 3);
        ctx.stroke();
    }
    paintPaperGrain(ctx, size, size, rng, 14);
    return toThreeTexture(THREE, c, { repeat: true, srgb: true });
}

// Lavender-stone corrugated paperboard for World 3 towers (matching North Star W3!)
function createCardboardTexture(THREE, base = '#9e89ad', groove = '#7e6a8f') {
    const size = 128;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const rng = mulberry32(707);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 10) {
        ctx.fillStyle = groove;
        ctx.fillRect(0, y, size, 2.5);
        ctx.fillStyle = 'rgba(255,245,255,0.14)';
        ctx.fillRect(0, y + 2.5, size, 1.5);
    }
    paintPaperGrain(ctx, size, size, rng, 15);
    return toThreeTexture(THREE, c, { repeat: true, srgb: true });
}

function createPaperStarburstTexture(THREE) {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const spikes = 12;

    const traceStar = (rOuter, rInner) => {
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
            const r = i % 2 === 0 ? rOuter : rInner;
            const ang = (i * Math.PI) / spikes - Math.PI / 2;
            const x = cx + Math.cos(ang) * r;
            const y = cy + Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
    };

    ctx.save();
    ctx.shadowColor = 'rgba(65, 42, 10, 0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    traceStar(114, 54);
    const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 114);
    g.addColorStop(0, '#fffef5');
    g.addColorStop(0.55, '#ffe77a');
    g.addColorStop(1, '#f2a92c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    traceStar(114, 54);
    ctx.strokeStyle = '#fffbe0';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.beginPath();
    ctx.arc(cx, cy, 37, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff7c7';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
}

function createStreamerTexture(THREE) {
    const w = 256;
    const h = 64;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.0, 'rgba(255, 232, 110, 0.0)');
    grad.addColorStop(0.2, 'rgba(165, 245, 90, 0.85)');
    grad.addColorStop(0.65, 'rgba(255, 238, 115, 0.96)');
    grad.addColorStop(1.0, 'rgba(255, 255, 235, 1.0)');

    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    for (let x = 0; x <= w; x += 16) {
        const wave = Math.sin((x / w) * Math.PI * 10) * 5;
        ctx.lineTo(x, h * 0.14 + wave);
    }
    for (let x = w; x >= 0; x -= 16) {
        const wave = Math.sin((x / w) * Math.PI * 10) * 5;
        ctx.lineTo(x, h * 0.86 - wave);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 245, 0.92)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(14, h / 2);
    ctx.lineTo(w - 4, h / 2);
    ctx.stroke();

    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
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

export function createPaperSpeechTexture(THREE, text, flipped = false) {
    const w = 320;
    const h = 148;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const rng = mulberry32(909 + text.length * 13);

    ctx.save();
    ctx.shadowColor = 'rgba(22, 16, 36, 0.34)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 6;

    const x0 = 10, y0 = 10, bw = 296, bh = 104, ch = 12;
    ctx.beginPath();
    ctx.moveTo(x0 + ch, y0);
    ctx.lineTo(x0 + bw - ch, y0);
    ctx.lineTo(x0 + bw, y0 + ch);
    ctx.lineTo(x0 + bw, y0 + bh - ch);
    ctx.lineTo(x0 + bw - ch, y0 + bh);
    if (flipped) {
        ctx.lineTo(x0 + bw - 30, y0 + bh);
        ctx.lineTo(x0 + bw - 14, y0 + bh + 26);
        ctx.lineTo(x0 + bw - 56, y0 + bh);
    } else {
        ctx.lineTo(x0 + 56, y0 + bh);
        ctx.lineTo(x0 + 16, y0 + bh + 26);
        ctx.lineTo(x0 + 30, y0 + bh);
    }
    ctx.lineTo(x0 + ch, y0 + bh);
    ctx.lineTo(x0, y0 + bh - ch);
    ctx.lineTo(x0, y0 + ch);
    ctx.closePath();

    const grad = ctx.createLinearGradient(x0, y0, x0, y0 + bh);
    grad.addColorStop(0, '#fdfbf6');
    grad.addColorStop(1, '#efe9dd');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#d4cbbd';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#1e1b26';
    ctx.font = 'bold 21px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let cur = '';
    const maxW = bw - 34;
    for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > maxW && cur) {
            lines.push(cur);
            cur = word;
        } else {
            cur = test;
        }
    }
    if (cur) lines.push(cur);
    const lineH = 26;
    const startY = y0 + Math.max(14, (bh - lines.length * lineH) / 2);
    lines.slice(0, 4).forEach((ln, idx) => {
        ctx.fillText(ln, x0 + 18, startY + idx * lineH);
    });

    paintPaperGrain(ctx, w, h, rng, 6);
    return toThreeTexture(THREE, c, { repeat: false, srgb: true });
}

export default class DioramaTextures {
    constructor(THREE) {
        this.THREE = THREE;
        this.paperBump = createPaperBumpTexture(THREE, 101);
        this.clayBump = createClayBumpTexture(THREE);
        this.stone = {
            1: createStonePaperSet(THREE, 1),
            2: createStonePaperSet(THREE, 2),
            3: createStonePaperSet(THREE, 3),
        };
        this.coralResin = createCoralResinSet(THREE);
        this.pinkFelt = createFeltTexture(THREE, '#eaa8b8', '#cc8398', 505);
        this.lavenderPaper = createFeltTexture(THREE, '#ddd2ea', '#c2b0d9', 512);
        this.paintedTin = createPaintedTinTexture(THREE);
        this.cardboard = createCardboardTexture(THREE);
        this.starburst = createPaperStarburstTexture(THREE);
        this.streamer = createStreamerTexture(THREE);
        this.cyanGlow = createGlowDotTexture(THREE, '#ffffff', '#7df4ff', 'rgba(125,244,255,0)');
        this.goldGlow = createGlowDotTexture(THREE, '#fffef0', '#ffd85c', 'rgba(255,216,92,0)');
        this.warmLampGlow = createGlowDotTexture(THREE, '#fffef5', '#ffcf78', 'rgba(255,200,110,0)');
    }

    dispose() {
        const list = [
            this.paperBump, this.clayBump,
            this.stone[1].map, this.stone[1].bumpMap,
            this.stone[2].map, this.stone[2].bumpMap,
            this.stone[3].map, this.stone[3].bumpMap,
            this.coralResin.map, this.coralResin.bumpMap,
            this.pinkFelt, this.lavenderPaper, this.paintedTin, this.cardboard,
            this.starburst, this.streamer, this.cyanGlow, this.goldGlow, this.warmLampGlow,
        ];
        for (const t of list) {
            if (t && typeof t.dispose === 'function') {
                t.dispose();
            }
        }
    }
}
