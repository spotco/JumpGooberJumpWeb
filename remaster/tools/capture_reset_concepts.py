"""Capture LIVE IN-ENGINE W1-1 hero frames (1000x1040 + 500x520) for all 3 Creative Direction Reset Concepts!

Temporarily installs shared new W1 photographic slate cardstock + snipped grass/dandelion textures
and swaps Concept A, Concept B, and Concept C backdrops live in assets/diorama/bg/w1_*.png,
capturing exact comparable W1-1 opening frames from the real Three.js engine!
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
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_baseline import QuietHandler
from verify_remaster import connect_cdp, eval_js, kill_chrome, pick_free_port, start_chrome

REPO_ROOT = Path(__file__).resolve().parents[2]
PROC_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "processed"
OUT_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "live_captures"
OUT_DIR.mkdir(parents=True, exist_ok=True)

TEX_DIR = REPO_ROOT / "assets" / "diorama" / "tex"
BG_DIR = REPO_ROOT / "assets" / "diorama" / "bg"


def install_shared_textures():
    for fname in [
        "stone_w1_horiz_albedo.png", "stone_w1_horiz_normal.png",
        "stone_w1_vert_albedo.png", "stone_w1_vert_normal.png",
        "stone_w1_mass_albedo.png", "stone_w1_mass_normal.png",
        "grass_w1_strip.png",
    ]:
        shutil.copy2(PROC_DIR / fname, TEX_DIR / fname)
    print("Installed shared photographic slate cardstock + snipped grass textures.")


def install_concept_bg(prefix: str):
    shutil.copy2(PROC_DIR / f"{prefix}_far.png", BG_DIR / "w1_far.png")
    shutil.copy2(PROC_DIR / f"{prefix}_mid.png", BG_DIR / "w1_mid.png")
    shutil.copy2(PROC_DIR / f"{prefix}_near.png", BG_DIR / "w1_near.png")
    print(f"Installed {prefix} backdrop layers into assets/diorama/bg/w1_*.png")


def capture_concept_in_engine(concept_id: str, cast_mid_shadow: bool) -> tuple[Image.Image, Image.Image, Image.Image]:
    install_concept_bg(concept_id)
    port = pick_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), QuietHandler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    try:
        dp = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            proc = start_chrome(dp, tmp, f"http://127.0.0.1:{port}/index.html?render=3d&cb={int(time.time()*1000)}", 1040, 1100)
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

                eval_js(ws, f"""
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
                            if (surf.blurPipeline) {{
                                surf.blurPipeline.castMidShadow = {'true' if cast_mid_shadow else 'false'};
                            }}
                            surf.freezeCosmeticTime = false;
                            surf.elapsedSec = 1.25;
                        }}
                        for (let i = 0; i < 34; i++) {{
                            if (eng.kill || eng.pendingReload) break;
                            eng.tick();
                            if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, i * 33.33, 33.33);
                        }}
                        if (surf) surf.freezeCosmeticTime = true;
                        eng.uiContainer.setVisible(false);
                        if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 0);
                        return true;
                    }})()
                """)
                time.sleep(0.12)

                def snap(fname: str, w: int = 1000, h: int = 1040) -> Image.Image:
                    rect = eval_js(ws, """
                        (() => {
                            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine;
                            if (eng?.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 0);
                            const c = document.querySelector('#game-container canvas');
                            const r = c.getBoundingClientRect();
                            return { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 };
                        })()
                    """)
                    res = ws.call("Page.captureScreenshot", {"format": "png", "clip": rect})
                    raw = base64.b64decode(res["data"])
                    img = Image.open(io.BytesIO(raw))
                    (OUT_DIR / fname).write_bytes(raw)
                    print(f"Captured {fname} {img.size}")
                    return img

                hero_img = snap(f"{concept_id}_hero_1000x1040.png")

                # Env-only shot
                eval_js(ws, """
                    (() => {
                        const surf = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.gameplayRenderer.threeSurface;
                        surf.worldGroup.visible = false;
                        surf.shadowMaskGroup.visible = false;
                    })()
                """)
                env_img = snap(f"{concept_id}_env_only.png")
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.gameplayRenderer.threeSurface.worldGroup.visible = true;
                        eng.gameplayRenderer.threeSurface.shadowMaskGroup.visible = true;
                        eng.uiContainer.setVisible(true);
                    })()
                """)

                # 500x520 true gameplay scale shot
                ws.call("Emulation.setDeviceMetricsOverride", {
                    "width": 500, "height": 520, "deviceScaleFactor": 1, "mobile": False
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
                scale_img = snap(f"{concept_id}_500x520.png", 500, 520)

                errs = eval_js(ws, "window.__errs") or []
                if errs:
                    print(f"[{concept_id}] Console errors:", errs)
                return hero_img, env_img, scale_img
            finally:
                kill_chrome(proc)
    finally:
        httpd.shutdown()
        httpd.server_close()


def main():
    install_shared_textures()
    results = {}
    for cid, cast_mid in [
        ("conceptA", True),
        ("conceptB", False),
        ("conceptC", True),
    ]:
        hero, env, scale = capture_concept_in_engine(cid, cast_mid)
        results[cid] = (hero, env, scale)

    # Build side-by-side 3-concept comparison board (1500x560)
    board = Image.new("RGB", (1500, 560), (24, 18, 30))
    draw = ImageDraw.Draw(board)
    labels = [
        ("conceptA", "Concept A: Cut-Paper Branch Lattice (Decomposed Photo)"),
        ("conceptB", "Concept B: Hybrid Blender 5.1 Cycles 3D Shadowbox Kit"),
        ("conceptC", "Concept C: Theatrical Proscenium Arch (Panel 1 North Star)"),
    ]
    for i, (cid, title) in enumerate(labels):
        im = results[cid][0].resize((500, 520), Image.Resampling.LANCZOS)
        board.paste(im, (i * 500, 40))
        draw.text((i * 500 + 14, 12), title, fill=(242, 232, 248))
    board.save(OUT_DIR / "concepts_ABC_comparison.png")
    print("Saved concepts_ABC_comparison.png")


if __name__ == "__main__":
    main()
