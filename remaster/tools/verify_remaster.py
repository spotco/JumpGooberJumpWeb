"""Verify JumpGooberJumpWeb 2D/3D parity and capture live 3D Paper Diorama screenshots.

Runs:
1. All 28 deterministic e2e tests in 2D Classic mode (?render=2d).
2. All 28 deterministic e2e tests in 3D Paper Diorama mode (?render=3d) and compares results.
3. Live 1000x1040 (2x) browser captures across Worlds 1-3, live Wall-Slide Super-Jump
   mid-flight VFX, F8 hitbox alignment overlay, and live instant 2D swap-in.
"""

from __future__ import annotations

import base64
import http.server
import json
import os
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_baseline import CHROME, QuietHandler, SimpleWS

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "remaster" / "live_captures"


def pick_free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def start_chrome(debug_port: int, user_dir: str, url: str, width: int = 1000, height: int = 1040):
    args = [
        CHROME,
        "--headless=new",
        "--no-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader-webgl",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
        "--autoplay-policy=no-user-gesture-required",
        f"--remote-debugging-port={debug_port}",
        f"--user-data-dir={user_dir}",
        f"--window-size={width},{height}",
        url,
    ]
    return subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def connect_cdp(debug_port: int, url_contains: str) -> SimpleWS:
    deadline = time.time() + 25
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{debug_port}/json/list", timeout=2) as r:
                pages = json.loads(r.read().decode("utf-8"))
            for p in pages:
                if p.get("type") == "page" and url_contains in p.get("url", ""):
                    ws = SimpleWS(p["webSocketDebuggerUrl"])
                    ws.call("Runtime.enable")
                    ws.call("Page.enable")
                    return ws
        except Exception:
            pass
        time.sleep(0.25)
    raise RuntimeError(f"Could not connect to Chrome page matching {url_contains}")


def eval_js(ws: SimpleWS, expr: str):
    res = ws.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
    if "exceptionDetails" in res:
        raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
    return res.get("result", {}).get("value")


def kill_chrome(proc):
    try:
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def run_e2e_suite(port: int, render_mode: str) -> dict:
    debug_port = pick_free_port()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        url = f"http://127.0.0.1:{port}/test/e2e/harness.html?render={render_mode}"
        proc = start_chrome(debug_port, tmp, url, 600, 620)
        try:
            ws = connect_cdp(debug_port, "harness.html")
            eval_js(ws, """
                window.__errs = [];
                window.addEventListener('error', e => window.__errs.push('ERR: ' + e.message + ' @ ' + e.filename + ':' + e.lineno));
                window.addEventListener('unhandledrejection', e => window.__errs.push('REJ: ' + e.reason));
            """)
            deadline = time.time() + 45
            while time.time() < deadline:
                txt = eval_js(ws, "document.getElementById('e2e-results')?.textContent || ''")
                if txt.startswith("DONE|"):
                    errs = eval_js(ws, "window.__errs") or []
                    if errs:
                        print(f"Console errors ({render_mode}):", errs)
                    return json.loads(txt[5:])
                if txt.startswith("ERROR|"):
                    raise RuntimeError(f"Harness error ({render_mode}): {txt[6:]}")
                errs = eval_js(ws, "window.__errs") or []
                if errs:
                    raise RuntimeError(f"Runtime JS error ({render_mode}): {errs}")
                time.sleep(0.3)
            raise RuntimeError(f"Timeout waiting for e2e harness ({render_mode})")
        finally:
            kill_chrome(proc)


def capture_live_3d(port: int) -> list[str]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    debug_port = pick_free_port()
    console_errors: list[str] = []

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        url = f"http://127.0.0.1:{port}/index.html?render=3d"
        proc = start_chrome(debug_port, tmp, url, 1280, 1040)
        try:
            ws = connect_cdp(debug_port, "index.html")
            eval_js(ws, """
                window.__errs = [];
                window.addEventListener('error', e => window.__errs.push('ERR: ' + e.message));
                window.addEventListener('unhandledrejection', e => window.__errs.push('REJ: ' + e.reason));
            """)
            # Wait for BootScene -> MenuScene
            for _ in range(120):
                ready = eval_js(ws, """
                    (() => {
                        const g = window.jumpGooberJumpGame;
                        if (!g) return false;
                        const s = g.scene.getScene('MenuScene');
                        return !!(s && s.scene.isActive());
                    })()
                """)
                if ready:
                    break
                time.sleep(0.25)

            def start_level(world: int, level: int, extra_ticks: int = 24):
                eval_js(ws, f"""
                    (() => {{
                        const g = window.jumpGooberJumpGame;
                        const old = g.scene.getScene('GameScene');
                        if (old && old.gameEngine) old.gameEngine.clear();
                        g.scene.stop('MenuScene');
                        g.scene.start('GameScene', {{
                            world: {world},
                            level: {level},
                            cacheKey: 'world{world}_level{level}',
                            name: 'world {world}-{level}',
                            usebackbutton: false,
                            hasskip: true,
                            deathcount: 0,
                        }});
                    }})()
                """)
                for _ in range(60):
                    ok = eval_js(ws, """
                        (() => {
                            const s = window.jumpGooberJumpGame.scene.getScene('GameScene');
                            return !!(s && s.scene.isActive() && s.gameEngine && s.gameEngine.testguy);
                        })()
                    """)
                    if ok:
                        break
                    time.sleep(0.15)
                eval_js(ws, f"""
                    (async () => {{
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.e2eManualStep = true;
                        const surf = eng.gameplayRenderer?.threeSurface;
                        if (surf && surf.assets && !surf.assets.ready) {{
                            await surf.assets.whenReady();
                            surf._upgradeMaterialsWithBlenderBakes();
                            surf.onLevelLoaded(eng);
                        }}
                        for (let i = 0; i < {extra_ticks}; i++) eng.tick();
                        if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 16.67);
                    }})()
                """)
                time.sleep(0.18)

            def snap(filename: str):
                # Force fresh render & clip cleanly to the game canvas bounding box
                rect = eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine;
                        if (eng) {
                            eng.drawHitboxOverlay();
                            if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, performance.now(), 16.67);
                        }
                        const c = document.querySelector('#game-container canvas');
                        const r = c.getBoundingClientRect();
                        return { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 };
                    })()
                """)
                res = ws.call("Page.captureScreenshot", {"format": "png", "clip": rect})
                data = base64.b64decode(res["data"])
                out = OUT_DIR / filename
                out.write_bytes(data)
                print(f"Captured {filename} ({len(data):,} bytes)")

            # 1. World 1-1 3D Paper Diorama
            start_level(1, 1, 22)
            snap("live_01_w1_l1_3d.png")

            # 2. Live Wall-Slide -> Let-Go Super-Jump mid-flight!
            # Move Goober right to slide against the tall stepped cliff, let go & jump!
            sj_info = eval_js(ws, """
                (() => {
                    const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                    // Jump onto right cliff face and wall-slide, then release + jump!
                    eng.onKeyPress({ code: 'ArrowRight' });
                    for (let i = 0; i < 20; i++) { eng.tick(); eng.gameplayRenderer.render(eng, i*33, 33); }
                    eng.onKeyPress({ code: 'Space' });
                    for (let i = 0; i < 12; i++) { eng.tick(); eng.gameplayRenderer.render(eng, (20+i)*33, 33); }
                    eng.onKeyUp({ code: 'Space' });
                    // Slide down the right cliff face until isslide === true
                    let slid = false;
                    for (let i = 0; i < 30; i++) {
                        eng.tick();
                        eng.gameplayRenderer.render(eng, (32+i)*33, 33);
                        if (eng.testguy.isslide) { slid = true; break; }
                    }
                    // Release ArrowRight and tap Space -> SUPER JUMP!
                    eng.onKeyUp({ code: 'ArrowRight' });
                    eng.onKeyPress({ code: 'Space' });
                    let triggered = false;
                    for (let i = 0; i < 6; i++) {
                        eng.tick();
                        if (eng.superJumpActive) triggered = true;
                        eng.gameplayRenderer.render(eng, (62+i)*33, 33);
                    }
                    eng.onKeyUp({ code: 'Space' });
                    return {
                        slid,
                        triggered,
                        superJumpActive: eng.superJumpActive,
                        vx: eng.testguy.vx,
                        vy: eng.testguy.vy,
                        x: eng.testguy.x,
                        y: eng.testguy.y,
                    };
                })()
            """)
            print("Super-Jump test state:", sj_info)
            snap("live_02_w1_l1_superjump_3d.png")

            # 3. F8 Hitbox alignment overlay on 3D W1-1
            start_level(1, 1, 22)
            eval_js(ws, "window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine.toggleHitboxOverlay()")
            snap("live_03_w1_l1_hitboxes_3d.png")

            # 4. Instant live swap to 2D Classic mode on exact same screen!
            eval_js(ws, """
                (() => {
                    const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                    eng.toggleHitboxOverlay();
                    window.renderModeManager.setMode('2d', { persist: false });
                })()
            """)
            time.sleep(0.15)
            snap("live_04_w1_l1_2d_swap.png")

            # Swap back to 3D for remaining world captures!
            eval_js(ws, "window.renderModeManager.setMode('3d', { persist: false })")
            time.sleep(0.15)

            # 5. World 1-11 FlowerBoss
            start_level(1, 11, 45)
            snap("live_05_w1_l11_flowerboss_3d.png")

            # 6. World 2-1 Folded Mountains + Moving Tin TrackWall
            start_level(2, 1, 35)
            snap("live_06_w2_l1_trackwall_3d.png")

            # 7. World 3-2 Clockwork Factory + LaserLauncher
            start_level(3, 2, 35)
            snap("live_07_w3_l2_laser_3d.png")

            # 8. World 3-11 Clockwork Factory + RocketBoss (scroll up to boss arena so RocketBoss + turret are active!)
            start_level(3, 11, 20)
            eval_js(ws, """
                (() => {
                    const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                    // Find the BossActivate zone and place Goober cleanly inside it so RocketBoss spawns for visual QA!
                    const ba = eng.particles.find(p => p && typeof p.type === 'function' && p.type() === 'bossactivate');
                    if (ba) {
                        const targetY = ba.y + ba.h - 80;
                        const delta = 300 - targetY;
                        eng.gameScroll(delta);
                        eng.testguy.x = 240;
                        eng.testguy.y = 300;
                        eng.testguy.vx = 0;
                        eng.testguy.vy = 0;
                        eng.testguy.syncDisplay();
                        for (let i = 0; i < 42; i++) {
                            eng.tick();
                            if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, i*33, 33);
                        }
                    }
                })()
            """)
            snap("live_08_w3_l11_rocketboss_3d.png")

            errs = eval_js(ws, "window.__errs") or []
            console_errors.extend(errs)
        finally:
            kill_chrome(proc)
    return console_errors


def main():
    port = pick_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), QuietHandler)
    httpd.daemon_threads = True
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    try:
        print("=== Running E2E Suite in 2D Classic Mode ===")
        res_2d = run_e2e_suite(port, "2d")
        print("2D summary:", res_2d["summary"])

        print("\n=== Running E2E Suite in 3D Paper Diorama Mode ===")
        res_3d = run_e2e_suite(port, "3d")
        print("3D summary:", res_3d["summary"])

        mismatches = []
        for t2, t3 in zip(res_2d["tests"], res_3d["tests"]):
            if t2["pass"] != t3["pass"] or t2["details"] != t3["details"]:
                mismatches.append((t2["name"], t2["details"], t3["details"]))
        print(f"\n=== 2D vs 3D Parity Diff: {len(mismatches)} mismatches ===")
        for name, d2, d3 in mismatches:
            print(f"  DIFF {name}:\n    2D: {d2}\n    3D: {d3}")
        if not all(x["pass"] for x in res_2d["tests"]) or not all(x["pass"] for x in res_3d["tests"]):
            for x in res_2d["tests"]:
                if not x["pass"]:
                    print("  FAIL 2D:", x)
            for x in res_3d["tests"]:
                if not x["pass"]:
                    print("  FAIL 3D:", x)
            sys.exit(1)

        print("\n=== Capturing Live 3D Paper Diorama Screenshots ===")
        errs = capture_live_3d(port)
        if errs:
            print("Browser console errors:", errs)
            sys.exit(1)
        print("ALL CHECKS PASSED WITH ZERO ERRORS!")
    finally:
        httpd.shutdown()
        httpd.server_close()


if __name__ == "__main__":
    main()
