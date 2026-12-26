"""Install winning Concept A as active W1-1 showcase, capture final W1-1 hero pack
(1000x1040 no-HUD, 1000x1040 with HUD, 500x520 true gameplay scale, F8 hitbox check,
and Classic 2D swap check), and assemble the 4-way visual acceptance comparison board:
  1. Original Visual Guide (dirB_v2_mockup_w1_l1.png)
  2. Round 1 Implementation (w1_review/w1_01_intro.png)
  3. Round 2 Implementation (w1_round2/A00_w1_1_nohud_hero.png)
  4. Proposed New Direction (live in-engine Concept A)
"""

from __future__ import annotations

import base64
import http.server
import io
import shutil
import sys
import tempfile
import threading
import time
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_baseline import QuietHandler
from verify_remaster import connect_cdp, eval_js, kill_chrome, pick_free_port, start_chrome

REPO_ROOT = Path(__file__).resolve().parents[2]
PROC_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "processed"
OUT_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "final_review"
OUT_DIR.mkdir(parents=True, exist_ok=True)

TEX_DIR = REPO_ROOT / "assets" / "diorama" / "tex"
BG_DIR = REPO_ROOT / "assets" / "diorama" / "bg"


def install_winning_concept_a():
    for fname in [
        "stone_w1_horiz_albedo.png", "stone_w1_horiz_normal.png",
        "stone_w1_vert_albedo.png", "stone_w1_vert_normal.png",
        "stone_w1_mass_albedo.png", "stone_w1_mass_normal.png",
        "grass_w1_strip.png",
    ]:
        shutil.copy2(PROC_DIR / fname, TEX_DIR / fname)
    shutil.copy2(PROC_DIR / "conceptA_far.png", BG_DIR / "w1_far.png")
    shutil.copy2(PROC_DIR / "conceptA_mid.png", BG_DIR / "w1_mid.png")
    shutil.copy2(PROC_DIR / "conceptA_near.png", BG_DIR / "w1_near.png")
    print("Installed winning Concept A assets into assets/diorama/.")


def main():
    install_winning_concept_a()

    port = pick_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), QuietHandler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    try:
        dp = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            proc = start_chrome(dp, tmp, f"http://127.0.0.1:{port}/index.html?render=3d", 1040, 1100)
            try:
                ws = connect_cdp(dp, "index.html")
                ws.call("Emulation.setDeviceMetricsOverride", {
                    "width": 1000, "height": 1040, "deviceScaleFactor": 1, "mobile": False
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
                for _ in range(100):
                    if eval_js(ws, "!!(window.jumpGooberJumpGame?.scene?.getScene('MenuScene')?.scene?.isActive())"):
                        break
                    time.sleep(0.15)

                eval_js(ws, """
                    (() => {
                        const g = window.jumpGooberJumpGame;
                        g.scene.stop('MenuScene');
                        g.scene.start('GameScene', {
                            world: 1, level: 1, cacheKey: 'world1_level1',
                            name: 'world 1-1', usebackbutton: false, hasskip: true, deathcount: 0,
                        });
                    })()
                """)
                for _ in range(80):
                    if eval_js(ws, "!!(window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine?.testguy)"):
                        break
                    time.sleep(0.1)

                missing = eval_js(ws, """
                    (async () => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.e2eManualStep = true;
                        const surf = eng.gameplayRenderer?.threeSurface;
                        if (surf && surf.assets) {
                            if (!surf.assets.ready) {
                                await surf.assets.whenReady();
                                surf._upgradeMaterialsWithBlenderBakes();
                                surf.onLevelLoaded(eng);
                            }
                            surf.freezeCosmeticTime = false;
                            surf.elapsedSec = 1.25;
                        }
                        for (let i = 0; i < 34; i++) {
                            if (eng.kill || eng.pendingReload) break;
                            eng.tick();
                            if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, i * 33.33, 33.33);
                        }
                        if (surf) surf.freezeCosmeticTime = true;
                        eng.uiContainer.setVisible(false);
                        if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 0);
                        return surf && surf.assets ? surf.assets.getMissingWorld1Keys() : ['no_surface'];
                    })()
                """)
                if missing:
                    raise RuntimeError(f"Missing W1 assets: {missing}")
                time.sleep(0.1)

                def snap(fname: str) -> Image.Image:
                    info = eval_js(ws, """
                        (() => {
                            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine;
                            if (eng) {
                                eng.drawHitboxOverlay();
                                if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 0);
                            }
                            const c = document.querySelector('#game-container canvas');
                            const r = c.getBoundingClientRect();
                            const surf = eng?.gameplayRenderer?.threeSurface;
                            const ri = surf?.renderer?.info;
                            return {
                                rect: { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 },
                                deaths: eng ? eng.deathcount : -1,
                                kill: eng ? !!eng.kill : true,
                                calls: ri ? ri.render.calls : 0,
                                tris: ri ? ri.render.triangles : 0,
                            };
                        })()
                    """)
                    res = ws.call("Page.captureScreenshot", {"format": "png", "clip": info["rect"]})
                    raw = base64.b64decode(res["data"])
                    img = Image.open(io.BytesIO(raw))
                    (OUT_DIR / fname).write_bytes(raw)
                    print(f"Captured {fname:32s} {img.size}  calls={info['calls']} tris={info['tris']} deaths={info['deaths']}")
                    return img

                # 1. Final W1-1 No-HUD Hero (1000x1040)
                hero_img = snap("w1_1_reset_nohud_hero_1000x1040.png")

                # 2. Final W1-1 Intro with HUD (1000x1040)
                eval_js(ws, "(() => { window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.uiContainer.setVisible(true); return true; })()")
                snap("w1_1_reset_intro_1000x1040.png")

                # 3. F8 Hitbox parity check
                eval_js(ws, "(() => { window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay(); return true; })()")
                snap("w1_1_reset_f8_hitboxes.png")
                eval_js(ws, "(() => { window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay(); return true; })()")

                # 4. Mid-climb parallax scroll verification (no seams, live shadow tracking!)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.uiContainer.setVisible(false);
                        eng.gameScroll(460);
                        for (const arr of eng.blocksarrays) for (const b of arr) eng.clearAbove(b);
                        eng.testguy.x = 240; eng.testguy.y = 300; eng.testguy.vx = 0; eng.testguy.vy = 0;
                        eng.testguy.syncDisplay();
                        return true;
                    })()
                """)
                snap("w1_1_reset_midclimb_1000x1040.png")

                # Reset back to intro for 500x520 true gameplay scale + Classic 2D check
                eval_js(ws, """
                    (() => {
                        const g = window.jumpGooberJumpGame;
                        const old = g.scene.getScene('GameScene');
                        if (old && old.gameEngine) old.gameEngine.clear();
                        g.scene.start('GameScene', {
                            world: 1, level: 1, cacheKey: 'world1_level1',
                            name: 'world 1-1', usebackbutton: false, hasskip: true, deathcount: 0,
                        });
                        return true;
                    })()
                """)
                for _ in range(80):
                    if eval_js(ws, "!!(window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine?.testguy)"):
                        break
                    time.sleep(0.1)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.e2eManualStep = true;
                        for (let i = 0; i < 34; i++) { eng.tick(); eng.gameplayRenderer.render(eng, i*33.3, 33.3); }
                        return true;
                    })()
                """)
                ws.call("Emulation.setDeviceMetricsOverride", {
                    "width": 500, "height": 520, "deviceScaleFactor": 1, "mobile": False
                })
                eval_js(ws, """
                    (() => {
                        const g = window.jumpGooberJumpGame;
                        if (g && g.scale) g.scale.refresh();
                        const eng = g?.scene?.getScene('GameScene')?.gameEngine;
                        if (eng?.gameplayRenderer?.threeSurface) eng.gameplayRenderer.threeSurface.resize();
                        return true;
                    })()
                """)
                time.sleep(0.15)
                snap("w1_1_reset_500x520.png")

                # 5. Classic 2D mode preservation check
                eval_js(ws, "(() => { if (window.renderModeManager) window.renderModeManager.setMode('2d'); return true; })()")
                time.sleep(0.15)
                snap("w1_1_classic_2d_check.png")

                errs = eval_js(ws, "window.__errs") or []
                if errs:
                    raise RuntimeError(f"Console errors: {errs}")
            finally:
                kill_chrome(proc)
    finally:
        httpd.shutdown()
        httpd.server_close()

    # Build 4-Way Visual Acceptance Comparison Board (2000 x 580):
    #   1. Original Visual Guide | 2. Round 1 | 3. Round 2 | 4. Proposed New Direction
    panels = [
        ("1. Original Visual Guide (Target)", REPO_ROOT / "remaster" / "directions" / "dirB_cutpaper_diorama" / "dirB_v2_mockup_w1_l1.png"),
        ("2. Round 1 Implementation", REPO_ROOT / "remaster" / "live_captures" / "w1_review" / "w1_01_intro.png"),
        ("3. Round 2 Implementation", REPO_ROOT / "remaster" / "live_captures" / "w1_round2" / "A00_w1_1_nohud_hero.png"),
        ("4. Proposed New Direction (Reset)", OUT_DIR / "w1_1_reset_nohud_hero_1000x1040.png"),
    ]
    board = Image.new("RGB", (2000, 568), (24, 18, 30))
    draw = ImageDraw.Draw(board)
    for i, (label, path) in enumerate(panels):
        im = Image.open(path).convert("RGB").resize((500, 520), Image.Resampling.LANCZOS)
        board.paste(im, (i * 500, 48))
        draw.text((i * 500 + 16, 16), label, fill=(245, 236, 250))
    board.save(OUT_DIR / "four_way_comparison.png")
    print("Saved four_way_comparison.png (2000x568)!")


if __name__ == "__main__":
    main()
