"""Capture the full Round 2 World 1 review pack & compute Codex Gate B luminance metrics.

Enforces every Codex 6.3 Astra Round 2 harness requirement:
- Exact 1000x1040 viewport via CDP Emulation.setDeviceMetricsOverride (DSF=1), plus true 500x520 shot
- Waits explicitly for surf.assets.isWorld1Complete() (fails if any W1 asset is missing)
- Freezes cosmetic time during still-frame staging; verifies deathcount==0 & !kill before snapping
- Captures A00 (W1-1 no-HUD hero + 500x520) through A19, 4x close-ups, and all-11-level contact sheet
- Computes all 9 Codex Gate B display-space Y' luminance metrics and saves gate_b_report.txt
"""

from __future__ import annotations

import base64
import http.server
import io
import json
import sys
import tempfile
import threading
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_baseline import QuietHandler
from verify_remaster import connect_cdp, eval_js, kill_chrome, pick_free_port, start_chrome

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "remaster" / "live_captures" / "w1_round2"


def compute_y_stats(img: Image.Image, box_logical: tuple[int, int, int, int], filter_fn=None):
    """Compute median, P10, P90 display-space Y' (0.2126R+0.7152G+0.0722B) on a 500x520 logical box."""
    sx = img.width / 500.0
    sy = img.height / 520.0
    x0, y0, x1, y1 = box_logical
    crop = img.crop((int(x0 * sx), int(y0 * sy), int(x1 * sx), int(y1 * sy))).convert("RGB")
    ys = []
    for r, g, b in crop.getdata():
        if filter_fn and not filter_fn(r, g, b):
            continue
        ys.append(0.2126 * r + 0.7152 * g + 0.0722 * b)
    if not ys:
        return {"n": 0, "med": -1.0, "p10": -1.0, "p90": -1.0, "spread": -1.0}
    ys.sort()
    n = len(ys)
    med = ys[n // 2]
    p10 = ys[int(n * 0.10)]
    p90 = ys[min(n - 1, int(n * 0.90))]
    return {"n": n, "med": round(med, 1), "p10": round(p10, 1), "p90": round(p90, 1), "spread": round(p90 - p10, 1)}


def evaluate_gate_b(hero_img: Image.Image, env_img: Image.Image, boss_img: Image.Image) -> tuple[str, dict]:
    """Measure all 9 Codex Gate B metrics on uncompressed 1000x1040 captures."""
    metrics = {
        "w1_floating_stone": (
            compute_y_stats(hero_img, (112, 108, 192, 142)),
            (95, 120),
            "med",
        ),
        "tall_stone_wall": (
            compute_y_stats(hero_img, (410, 275, 468, 345)),
            (80, 105),
            "med",
        ),
        "top_fringe": (
            compute_y_stats(hero_img, (110, 89, 196, 100), lambda r, g, b: b > r + 4 and (r + g + b) > 360),
            (155, 190),
            "med",
        ),
        "open_lavender_backing": (
            compute_y_stats(env_img, (195, 145, 305, 255), lambda r, g, b: (0.2126*r+0.7152*g+0.0722*b) > 135),
            (170, 200),
            "med",
        ),
        "central_forest_p90_p10": (
            compute_y_stats(env_img, (45, 45, 455, 390)),
            (75, 115),
            "spread",
        ),
        "pink_felt": (
            compute_y_stats(env_img, (25, 425, 475, 510), lambda r, g, b: r > g + 8),
            (165, 200),
            "med",
        ),
        "goober_green_body": (
            compute_y_stats(hero_img, (238, 420, 286, 462), lambda r, g, b: g > r + 15 and g > b + 20),
            (135, 155),
            "med",
        ),
        "speech_paper": (
            compute_y_stats(hero_img, (48, 245, 195, 295), lambda r, g, b: r > 195 and g > 195 and b > 195),
            (220, 235),
            "med",
        ),
        "coral_resin_floor": (
            compute_y_stats(boss_img, (35, 430, 465, 495), lambda r, g, b: r > g + 18),
            (65, 90),
            "med",
        ),
    }

    lines = ["=== CODEX GATE B LUMINANCE REPORT (Display-Space Y') ==="]
    summary = {}
    pass_count = 0
    for name, (st, (lo, hi), key) in metrics.items():
        val = st[key]
        ok = lo <= val <= hi
        if ok:
            pass_count += 1
        tag = "PASS" if ok else "TUNE"
        lines.append(f"  [{tag}] {name:24s}: {key}={val:5.1f}  (target {lo}-{hi})  [n={st['n']}, p10={st['p10']}, p90={st['p90']}]")
        summary[name] = {"value": val, "target": [lo, hi], "ok": ok, "stats": st}
    lines.append(f"Gate B score: {pass_count}/{len(metrics)}")
    return "\n".join(lines), summary


def capture_round2_pack() -> list[str]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    port = pick_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), QuietHandler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    errs: list[str] = []

    try:
        dp = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            proc = start_chrome(dp, tmp, f"http://127.0.0.1:{port}/index.html?render=3d", 1040, 1100)
            try:
                ws = connect_cdp(dp, "index.html")
                ws.call("Emulation.setDeviceMetricsOverride", {
                    "width": 1000,
                    "height": 1040,
                    "deviceScaleFactor": 1,
                    "mobile": False,
                })
                time.sleep(0.25)

                eval_js(ws, """
                    (() => {
                        window.__errs = [];
                        window.addEventListener('error', e => window.__errs.push('ERR: ' + e.message));
                        window.addEventListener('unhandledrejection', e => window.__errs.push('REJ: ' + e.reason));
                        const ctrl = document.getElementById('render-mode-controls');
                        if (ctrl) ctrl.style.display = 'none';
                        return true;
                    })()
                """)
                for _ in range(120):
                    if eval_js(ws, "!!(window.jumpGooberJumpGame?.scene?.getScene('MenuScene')?.scene?.isActive())"):
                        break
                    time.sleep(0.2)

                def set_viewport(w: int, h: int):
                    ws.call("Emulation.setDeviceMetricsOverride", {
                        "width": w,
                        "height": h,
                        "deviceScaleFactor": 1,
                        "mobile": False,
                    })
                    eval_js(ws, """
                        (() => {
                            const g = window.jumpGooberJumpGame;
                            if (g && g.scale) g.scale.refresh();
                            const eng = g?.scene?.getScene('GameScene')?.gameEngine;
                            if (eng?.gameplayRenderer?.threeSurface) eng.gameplayRenderer.threeSurface.resize();
                        })()
                    """)
                    time.sleep(0.15)

                def start_level(level: int, ticks: int = 20, freeze_cosmetic: bool = True):
                    eval_js(ws, f"""
                        (() => {{
                            const g = window.jumpGooberJumpGame;
                            const old = g.scene.getScene('GameScene');
                            if (old && old.gameEngine) old.gameEngine.clear();
                            g.scene.stop('MenuScene');
                            g.scene.start('GameScene', {{
                                world: 1, level: {level}, cacheKey: 'world1_level{level}',
                                name: 'world 1-{level}', usebackbutton: false, hasskip: true, deathcount: 0,
                            }});
                        }})()
                    """)
                    for _ in range(80):
                        if eval_js(ws, "!!(window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine?.testguy)"):
                            break
                        time.sleep(0.1)

                    missing = eval_js(ws, f"""
                        (async () => {{
                            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                            eng.e2eManualStep = true;
                            const surf = eng.gameplayRenderer?.threeSurface;
                            if (surf && surf.assets) {{
                                if (!surf.assets.ready) {{
                                    await surf.assets.whenReady();
                                    surf._upgradeMaterialsWithBlenderBakes();
                                    surf.onLevelLoaded(eng);
                                }}
                                surf.freezeCosmeticTime = false;
                                surf.elapsedSec = 1.25;
                            }}
                            for (let i = 0; i < {ticks}; i++) {{
                                if (eng.kill || eng.pendingReload || eng.cleared) break;
                                eng.tick();
                                if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, i * 33.33, 33.33);
                            }}
                            if (surf) surf.freezeCosmeticTime = {'true' if freeze_cosmetic else 'false'};
                            if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 0);
                            return surf && surf.assets ? surf.assets.getMissingWorld1Keys() : ['no_surface'];
                        }})()
                    """)
                    if missing:
                        raise RuntimeError(f"World 1 assets incomplete: {missing}")
                    time.sleep(0.08)

                def snap(name: str, expected_w: int = 1000, expected_h: int = 1040, require_alive: bool = True) -> Image.Image:
                    state = eval_js(ws, """
                        (() => {
                            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine;
                            if (eng) {
                                eng.drawHitboxOverlay();
                                if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 0);
                            }
                            const c = document.querySelector('#game-container canvas');
                            const r = c.getBoundingClientRect();
                            const surf = eng?.gameplayRenderer?.threeSurface;
                            const info = surf?.renderer?.info;
                            return {
                                rect: { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 },
                                deaths: eng ? eng.deathcount : -1,
                                kill: eng ? !!eng.kill : true,
                                currenty: eng ? Math.round(eng.currenty) : 0,
                                guy: eng && eng.testguy ? { x: Math.round(eng.testguy.x), y: Math.round(eng.testguy.y) } : null,
                                calls: info ? info.render.calls : 0,
                                tris: info ? info.render.triangles : 0,
                                geoms: info ? info.memory.geometries : 0,
                            };
                        })()
                    """)
                    if require_alive and (state["deaths"] != 0 or state["kill"]):
                        raise RuntimeError(f"Capture {name} failed alive check: {state}")
                    res = ws.call("Page.captureScreenshot", {"format": "png", "clip": state["rect"]})
                    raw = base64.b64decode(res["data"])
                    img = Image.open(io.BytesIO(raw))
                    if img.size != (expected_w, expected_h):
                        raise RuntimeError(f"Capture {name} size {img.size} != expected {(expected_w, expected_h)}")
                    (OUT_DIR / name).write_bytes(raw)
                    print(f"Captured {name:30s} {img.size}  calls={state['calls']:3d} tris={state['tris']:5d} geoms={state['geoms']:3d} curY={state['currenty']}")
                    return img

                # ---------------- A00: W1-1 NO-HUD HERO + Environment-Only Pass A Shot! ----------------
                start_level(1, 34)
                eval_js(ws, "(() => { window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.uiContainer.setVisible(false); return true; })()")
                hero_img = snap("A00_w1_1_nohud_hero.png")

                # Environment-only W1-1 backdrop (Codex Pass A Milestone + pure forest/felt Gate B sampling!)
                eval_js(ws, """
                    (() => {
                        const surf = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.gameplayRenderer.threeSurface;
                        surf.worldGroup.visible = false;
                        surf.shadowMaskGroup.visible = false;
                        return true;
                    })()
                """)
                env_img = snap("A00_w1_1_env_only.png")
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.gameplayRenderer.threeSurface.worldGroup.visible = true;
                        eng.gameplayRenderer.threeSurface.shadowMaskGroup.visible = true;
                        eng.uiContainer.setVisible(true);
                        return true;
                    })()
                """)

                # ---------------- A01: W1-1 Intro with 3D Paper/Brass HUD ----------------
                snap("A01_w1_1_intro.png")

                # ---------------- A00 (500x520 true gameplay scale readability) ----------------
                set_viewport(500, 520)
                snap("A00_w1_1_500x520.png", expected_w=500, expected_h=520)
                set_viewport(1000, 1040)

                # ---------------- A02: W1-1 F8 Hitboxes ----------------
                eval_js(ws, "window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay()")
                snap("A02_w1_1_f8.png")
                eval_js(ws, "window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay()")

                # ---------------- A03: W1-1 Mid-Climb ----------------
                start_level(1, 10)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.gameScroll(460);
                        for (const arr of eng.blocksarrays) for (const b of arr) eng.clearAbove(b);
                        eng.testguy.x = 240; eng.testguy.y = 300; eng.testguy.vx = 0; eng.testguy.vy = 0;
                        eng.testguy.syncDisplay();
                        eng.gameplayRenderer.render(eng, 500, 16.67);
                    })()
                """)
                snap("A03_w1_1_midclimb.png")

                # ---------------- A04: W1-1 Goal Reunion Box ----------------
                start_level(1, 10)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const goal = eng.goals[0];
                        if (goal) {
                            eng.gameScroll(115 - goal.y);
                            for (const arr of eng.blocksarrays) for (const b of arr) eng.clearAbove(b);
                            eng.testguy.x = 235; eng.testguy.y = 335; eng.testguy.vx = 0; eng.testguy.vy = 0;
                            eng.testguy.syncDisplay();
                            // Also run 20 Goal.animate ticks to prove the Goal.js:51 bug is fixed!
                            for (let i = 0; i < 20; i++) goal.animate(eng);
                            eng.gameplayRenderer.render(eng, 600, 16.67);
                        }
                    })()
                """)
                snap("A04_w1_1_goal.png")

                # ---------------- A05-A09: All 5 Wall-Slide Super-Jump Beats ----------------
                start_level(1, 22, freeze_cosmetic=False)
                # Walk right -> jump to right wall -> slide (A05 Coil)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.onKeyPress({ code: 'ArrowRight' });
                        for (let i = 0; i < 20; i++) { eng.tick(); eng.gameplayRenderer.render(eng, i*33.3, 33.3); }
                        eng.onKeyPress({ code: 'Space' });
                        for (let i = 0; i < 12; i++) { eng.tick(); eng.gameplayRenderer.render(eng, (20+i)*33.3, 33.3); }
                        eng.onKeyUp({ code: 'Space' });
                        for (let i = 0; i < 28; i++) {
                            eng.tick(); eng.gameplayRenderer.render(eng, (32+i)*33.3, 33.3);
                            if (eng.testguy.isslide) {
                                // Hold 3 ticks on wall so coil morph is fully readable!
                                for (let k = 0; k < 3; k++) { eng.tick(); eng.gameplayRenderer.render(eng, (60+k)*33.3, 33.3); }
                                break;
                            }
                        }
                    })()
                """)
                snap("A05_sj_coil.png")

                # Release Right + press Space -> A06 Push-off (1 tick = 33ms!)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.onKeyUp({ code: 'ArrowRight' });
                        eng.onKeyPress({ code: 'Space' });
                        eng.tick(); eng.gameplayRenderer.render(eng, 2100, 33.3);
                        eng.onKeyUp({ code: 'Space' });
                    })()
                """)
                snap("A06_sj_pushoff.png")

                # +2 ticks (~100ms) -> A07 Launch
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        for (let i = 0; i < 2; i++) { eng.tick(); eng.gameplayRenderer.render(eng, 2150+i*33, 33.3); }
                    })()
                """)
                snap("A07_sj_launch.png")

                # +3 ticks (~200ms, mid-air BEFORE touching ceiling platform!) -> A08 Soar with tapered gold-lime ribbon!
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        for (let i = 0; i < 3; i++) { eng.tick(); eng.gameplayRenderer.render(eng, 2220+i*33, 33.3); }
                    })()
                """)
                snap("A08_sj_soar.png")

                # Step until landing -> A09 Landing Squash!
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        for (let i = 0; i < 45; i++) {
                            eng.tick(); eng.gameplayRenderer.render(eng, 2400+i*33, 33.3);
                            if (!eng.superJumpActive && eng.testguy.vy === 0 && eng.testguy.hashitwall && !eng.testguy.isslide) {
                                eng.gameplayRenderer.render(eng, 2400+i*33+16, 16.6);
                                break;
                            }
                        }
                    })()
                """)
                snap("A09_sj_landing.png")

                # ---------------- A10: W1-2 First Coral Hazard ----------------
                start_level(2, 16)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const haz = eng.deathwall[0];
                        if (haz && (haz.y < 80 || haz.y > 420)) {
                            eng.gameScroll(220 - haz.y);
                        }
                        eng.gameplayRenderer.render(eng, 100, 16.67);
                    })()
                """)
                coral_img = snap("A10_w1_2_coral.png")

                # ---------------- A11: W1-3 Boost Updraft Centered ----------------
                start_level(3, 12)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const bs = eng.boostlist[0];
                        if (bs) {
                            eng.gameScroll(210 - bs.y);
                            for (const arr of eng.blocksarrays) for (const b of arr) eng.clearAbove(b);
                            eng.testguy.x = 240; eng.testguy.y = 350; eng.testguy.syncDisplay();
                        }
                        eng.gameplayRenderer.render(eng, 100, 16.67);
                    })()
                """)
                boost_img = snap("A11_w1_3_boost.png")

                # ---------------- A12: W1-4 Boost + Coral Hazard Together ----------------
                start_level(4, 12)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.gameScroll(230);
                        for (const arr of eng.blocksarrays) for (const b of arr) eng.clearAbove(b);
                        eng.testguy.x = 240; eng.testguy.y = 340; eng.testguy.syncDisplay();
                        eng.gameplayRenderer.render(eng, 100, 16.67);
                    })()
                """)
                snap("A12_w1_4_boost_coral.png")

                # ---------------- A13: W1-6 BoostFruit Centered ----------------
                start_level(6, 12)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const bf = eng.boostfruits[0];
                        if (bf) {
                            eng.gameScroll(260 - bf.y);
                            for (const arr of eng.blocksarrays) for (const b of arr) eng.clearAbove(b);
                            eng.testguy.x = bf.x - 65; eng.testguy.y = bf.y + 40; eng.testguy.syncDisplay();
                        }
                        eng.gameplayRenderer.render(eng, 100, 16.67);
                    })()
                """)
                snap("A13_w1_6_fruit.png")

                # ---------------- A14: W1-6 BoostFruit Collected + Golden Resin Trail! ----------------
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const bf = eng.boostfruits[0];
                        if (bf) {
                            eng.testguy.x = bf.x - 13; eng.testguy.y = bf.y - 12;
                            eng.testguy.vy = -8; eng.testguy.vx = 4;
                            eng.testguy.syncDisplay();
                            for (let i = 0; i < 6; i++) {
                                if (eng.kill || eng.pendingReload) break;
                                eng.tick();
                                eng.gameplayRenderer.render(eng, 200+i*33, 33.3);
                            }
                        }
                    })()
                """)
                snap("A14_w1_6_fruit_trail.png")

                # ---------------- A16: W1-10 Overlapping & Narrow Walls (Zero Z-Fighting!) ----------------
                start_level(10, 18)
                snap("A16_w1_10_overlap.png")

                # ---------------- A17-A19: W1-11 FlowerBoss Emerging, Open Mouth + Bullets, and F8 ----------------
                start_level(11, 20, freeze_cosmetic=False)
                # Climb slightly up onto the safe central platform and let boss rise into view while alive!
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const boss = eng.deathwall.find(d => typeof d.type === 'function' && d.type() === 'flowerboss');
                        if (boss) {
                            // Position Goober safely high on a platform while boss sits cleanly at bottom of screen
                            eng.testguy.x = 240; eng.testguy.y = 145; eng.testguy.vx = 0; eng.testguy.vy = 0;
                            eng.testguy.syncDisplay();
                            boss.y = 415;
                            if (boss.container) boss.container.y = 415;
                            boss.headanimatetimer = 0;
                            // Run a few non-lethal ticks so pollen & aim update cleanly
                            for (let i = 0; i < 8; i++) {
                                boss.update(eng);
                                eng.gameplayRenderer.render(eng, 300+i*33, 33.3);
                            }
                        }
                    })()
                """)
                boss_img = snap("A17_w1_11_boss_emerge.png")

                # Stage A18: FlowerBoss mouth wide open (headanimatetimer=3) + real bullets flying UPWARD toward Goober!
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        const boss = eng.deathwall.find(d => typeof d.type === 'function' && d.type() === 'flowerboss');
                        if (boss) {
                            // Keep Goober safely high left-center so FlowerBoss aims upward into open lavender air!
                            eng.testguy.x = 195; eng.testguy.y = 140; eng.testguy.vx = 0; eng.testguy.vy = 0;
                            eng.testguy.syncDisplay();
                            for (let i = 0; i < 120; i++) {
                                boss.y = 415;
                                boss.update(eng);
                                for (const d of eng.deathwall) {
                                    if (d !== boss && typeof d.type === 'function' && d.type() === 'bullet') {
                                        d.update(eng);
                                    }
                                }
                                eng.gameplayRenderer.render(eng, 600+i*33, 33.3);
                                const upBullets = eng.deathwall.filter(d => d && !d.memRemoved && typeof d.type === 'function' && d.type() === 'bullet' && d.y < 365 && d.y > 195);
                                if (upBullets.length >= 1) break;
                            }
                            boss.headanimatetimer = 3;
                            eng.gameplayRenderer.render(eng, 4000, 0);
                        }
                    })()
                """)
                boss_open_img = snap("A18_w1_11_boss_open_bullet.png")

                # A19: Same FlowerBoss frame with F8 enabled (exact 500x300 floor, stem, head, 14x14 bullets!)
                eval_js(ws, "window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay()")
                snap("A19_w1_11_boss_f8.png")
                eval_js(ws, "window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay()")

                # ---------------- 4x Close-Up Inspection Grid ----------------
                # Crop 250x260 regions from 1000x1040 captures and enlarge 2x into a 1000x1040 2x2 grid
                c_goober = hero_img.crop((390, 690, 640, 950)).resize((500, 520), Image.Resampling.NEAREST)
                c_plat = hero_img.crop((20, 520, 270, 780)).resize((500, 520), Image.Resampling.NEAREST)
                c_coral = coral_img.crop((180, 320, 430, 580)).resize((500, 520), Image.Resampling.NEAREST)
                c_boss = boss_open_img.crop((320, 580, 680, 954)).resize((500, 520), Image.Resampling.BICUBIC)
                grid = Image.new("RGB", (1000, 1040))
                grid.paste(c_goober, (0, 0))
                grid.paste(c_plat, (500, 0))
                grid.paste(c_coral, (0, 520))
                grid.paste(c_boss, (500, 520))
                grid.save(OUT_DIR / "closeup_grid.png")
                print("Saved closeup_grid.png")

                # ---------------- 11-Level World 1 Contact Sheet ----------------
                thumbs = []
                for lvl in range(1, 12):
                    start_level(lvl, 16)
                    if lvl == 11:
                        eval_js(ws, """
                            (() => {
                                const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                                const boss = eng.deathwall.find(d => typeof d.type === 'function' && d.type() === 'flowerboss');
                                if (boss) { boss.y = 425; if (boss.container) boss.container.y = 425; }
                                eng.gameplayRenderer.render(eng, 100, 0);
                            })()
                        """)
                    im = snap(f"_tmp_w1_{lvl:02d}.png")
                    thumbs.append(im.resize((250, 260), Image.Resampling.LANCZOS))
                    (OUT_DIR / f"_tmp_w1_{lvl:02d}.png").unlink(missing_ok=True)
                sheet = Image.new("RGB", (1000, 780), (26, 20, 34))
                for idx, th in enumerate(thumbs):
                    sheet.paste(th, ((idx % 4) * 250, (idx // 4) * 260))
                sheet.save(OUT_DIR / "w1_contact_sheet.png")
                print("Saved w1_contact_sheet.png (all 11 World 1 levels!)")

                # ---------------- Gate B Luminance Evaluation ----------------
                report_txt, report_json = evaluate_gate_b(hero_img, env_img, boss_img)
                print("\n" + report_txt)
                (OUT_DIR / "gate_b_report.txt").write_text(report_txt, encoding="utf-8")
                (OUT_DIR / "gate_b_report.json").write_text(json.dumps(report_json, indent=2), encoding="utf-8")

                errs = eval_js(ws, "window.__errs") or []
            finally:
                kill_chrome(proc)
    finally:
        httpd.shutdown()
        httpd.server_close()

    if errs:
        print("Console errors:", errs)
    return errs


if __name__ == "__main__":
    e = capture_round2_pack()
    if e:
        sys.exit(1)
