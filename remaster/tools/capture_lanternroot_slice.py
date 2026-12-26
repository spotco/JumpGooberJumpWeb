"""Capture full Phase C visual review pack for the World 1 Lanternroot Cathedral x Moonpetal
Hybrid B 3D spatial vertical slice:
  1. Opening screenshots at 1000x1040 (with HUD & clean no-HUD) and true 500x520 gameplay scale
  2. Opening F8 collision hitbox verification shot
  3. Representative vertical climb stills across the full 1,600-unit ascent (Act I spawn,
     Act II mid-climb bracket fungus + timber bridge, Act II upper wall-climb shaft,
     Act III sunlit canopy + Goal Lantern-Blossom Shrine, plus Goal F8 check!)
  4. Real-time, non-accelerated 30fps H.264 playthrough recording (with exact tick-synced HUD clock!)
  5. Classic 2D mode sanity check
  6. Side-by-side comparison board: Previous Reset vs. Hybrid B North Star vs. New Live 3D Slice!
"""

from __future__ import annotations

import base64
import http.server
import json
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_baseline import CHROME, QuietHandler
from verify_remaster import connect_cdp, eval_js, kill_chrome, pick_free_port

REPO_ROOT = Path(__file__).resolve().parents[2]
RECORDING_PATH = REPO_ROOT / "test" / "e2e" / "recordings" / "recording-2026-10-20T01-23-36.json"
OUT_DIR = REPO_ROOT / "remaster" / "lanternroot_review"
OUT_DIR.mkdir(parents=True, exist_ok=True)
FFMPEG = r"C:\Users\mooto\OneDrive\Documents\ffmpeg-master-latest-win64-gpl-shared\bin\ffmpeg.exe"
TICK_MS = 1000.0 / 30.0


def start_chrome_gpu(debug_port: int, user_dir: str, url: str, width: int = 1040, height: int = 1100):
    args = [
        CHROME,
        "--headless=new",
        "--no-sandbox",
        "--ignore-gpu-blocklist",
        "--autoplay-policy=no-user-gesture-required",
        f"--remote-debugging-port={debug_port}",
        f"--user-data-dir={user_dir}",
        f"--window-size={width},{height}",
        url,
    ]
    return subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def save_shot(ws, clip_rect, out_path: Path):
    res = ws.call("Page.captureScreenshot", {"format": "png", "clip": clip_rect})
    out_path.write_bytes(base64.b64decode(res["data"]))
    im = Image.open(out_path)
    print(f"Captured {out_path.name} ({im.size})")
    return im


def boot_w1_1(ws, render_mode="3d", viewport=(1000, 1040)):
    vw, vh = viewport
    ws.call("Emulation.setDeviceMetricsOverride", {
        "width": vw, "height": vh, "deviceScaleFactor": 1, "mobile": False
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
        time.sleep(0.12)

    eval_js(ws, """
        (() => {
            const g = window.jumpGooberJumpGame;
            g.scene.stop('MenuScene');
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

    missing = eval_js(ws, f"""
        (async () => {{
            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
            eng.e2eManualStep = true;
            eng.tickAccumulator = 0;
            eng.game_time = 0;
            eng.updateUiText();
            const surf = eng.gameplayRenderer?.threeSurface;
            if ({'true' if render_mode == '3d' else 'false'} && surf && surf.assets) {{
                if (!surf.assets.ready) {{
                    await surf.assets.whenReady();
                }}
                surf._upgradeMaterialsWithBlenderBakes();
                surf.onLevelLoaded(eng);
                surf.freezeCosmeticTime = false;
                if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, 0, 16.67);
                return surf.assets.getMissingWorld1Keys();
            }}
            return [];
        }})()
    """)
    if missing:
        raise RuntimeError(f"Missing World 1 Lanternroot assets: {missing}")

    # Let Goober settle onto the mossy floor (28 idle ticks) for crisp grounded opening stills!
    eval_js(ws, """
        (() => {
            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
            for (let i = 0; i < 28; i++) {
                eng.tick();
                eng.game_time = 0;
                eng.updateUiText();
                if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, i * 33.33, 33.33);
            }
            return true;
        })()
    """)
    time.sleep(0.12)
    clip = eval_js(ws, """
        (() => {
            const c = document.querySelector('#game-container canvas');
            const r = c.getBoundingClientRect();
            return { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 };
        })()
    """)
    return clip


def build_comparisons():
    try:
        font = ImageFont.truetype("arialbd.ttf", 22)
    except Exception:
        font = ImageFont.load_default()

    # 1. 3-way Opening Comparison: Previous Reset vs. Hybrid B North Star vs. New Live 3D World!
    prev_reset = Image.open(REPO_ROOT / "remaster" / "concepts_reset" / "final_review" / "w1_1_reset_intro_1000x1040.png").convert("RGB")
    north_star = Image.open(REPO_ROOT / "remaster" / "north_star" / "w1_hybrid_b_north_star.png").convert("RGB")
    new_live = Image.open(OUT_DIR / "01_w1_1_intro_1000x1040.png").convert("RGB")
    new_clean = Image.open(OUT_DIR / "02_w1_1_intro_nohud_1000x1040.png").convert("RGB")

    cw, ch, hh, gap = 640, 666, 44, 16
    panels = [
        ("1. Previous Reset (Wallpaper 2D)", prev_reset),
        ("2. Hybrid B North Star (Target)", north_star),
        ("3. New 3D Lanternroot (No HUD)", new_clean),
        ("4. New 3D Lanternroot (Live HUD)", new_live),
    ]
    comp = Image.new("RGB", (cw * 4 + gap * 5, ch + hh + gap * 2), (12, 18, 22))
    draw = ImageDraw.Draw(comp)
    for idx, (label, im) in enumerate(panels):
        x = gap + idx * (cw + gap)
        y = gap
        draw.rectangle([x, y, x + cw, y + hh], fill=(20, 32, 38))
        draw.text((x + 12, y + 10), label, fill=(246, 244, 232), font=font)
        comp.paste(im.resize((cw, ch), Image.Resampling.LANCZOS), (x, y + hh))
    comp.save(OUT_DIR / "comparison_reset_vs_new.png", "PNG")
    print("Saved comparison_reset_vs_new.png")

    # 2. Vertical Climb 4-Stage Contact Sheet (Spawn -> Mid Climb -> Upper Wall Shaft -> Goal Summit!)
    climb_files = [
        ("Act I — Spawn Hollow (curY=0)", OUT_DIR / "01_w1_1_intro_1000x1040.png"),
        ("Act II — Mid Climb (Fungi & Stone)", OUT_DIR / "04_w1_1_midclimb_1000x1040.png"),
        ("Act II — Timber Bridge & Wall-Slide", OUT_DIR / "05_w1_1_upper_climb_1000x1040.png"),
        ("Act III — Sunlit Canopy & Goal Shrine", OUT_DIR / "06_w1_1_goal_summit_1000x1040.png"),
    ]
    cw2, ch2 = 500, 520
    sheet = Image.new("RGB", (cw2 * 4 + 12 * 5, ch2 + 40 + 24), (12, 18, 22))
    sdraw = ImageDraw.Draw(sheet)
    try:
        sfont = ImageFont.truetype("arialbd.ttf", 16)
    except Exception:
        sfont = ImageFont.load_default()
    for idx, (label, p) in enumerate(climb_files):
        if not p.exists():
            continue
        x = 12 + idx * (cw2 + 12)
        y = 12
        sdraw.rectangle([x, y, x + cw2, y + 36], fill=(20, 32, 38))
        sdraw.text((x + 10, y + 9), label, fill=(246, 244, 232), font=sfont)
        sheet.paste(Image.open(p).convert("RGB").resize((cw2, ch2), Image.Resampling.LANCZOS), (x, y + 36))
    sheet.save(OUT_DIR / "climb_progression_500x520_strip.png", "PNG")
    print("Saved climb_progression_500x520_strip.png")


def main():
    rec = json.loads(RECORDING_PATH.read_text(encoding="utf-8"))
    events = sorted(rec.get("events", []), key=lambda e: e.get("t", 0))
    duration_ms = float(rec.get("durationMs", 23223.5))
    total_ticks = int(duration_ms / TICK_MS) + 30

    port = pick_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), QuietHandler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    try:
        # ---- Pass 1: 1000x1040 Stills + Full Real-Time 30fps Playthrough Recording ----
        dp = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            proc = start_chrome_gpu(dp, tmp, f"http://127.0.0.1:{port}/index.html?render=3d", 1040, 1100)
            try:
                ws = connect_cdp(dp, "index.html")
                clip = boot_w1_1(ws, "3d", (1000, 1040))

                # 1. Opening 1000x1040 with HUD
                save_shot(ws, clip, OUT_DIR / "01_w1_1_intro_1000x1040.png")

                # 2. Opening 1000x1040 TRUE clean (no HUD AND no speech cards — Astra's decisive test beside Hybrid B!)
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        if (eng.uiContainer) eng.uiContainer.setVisible(false);
                        const surf = eng.gameplayRenderer?.threeSurface;
                        if (surf) {
                            surf.hideSpeechCards = true;
                            surf.syncAndRender(eng, 0, 16.67);
                        }
                        return true;
                    })()
                """)
                save_shot(ws, clip, OUT_DIR / "02_w1_1_intro_nohud_1000x1040.png")

                # Restore HUD & speech cards, enable F8 hitbox wireframe check!
                eval_js(ws, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        if (eng.uiContainer) eng.uiContainer.setVisible(true);
                        const surf = eng.gameplayRenderer?.threeSurface;
                        if (surf) surf.hideSpeechCards = false;
                        if (!eng.showHitboxOverlay) eng.toggleHitboxOverlay();
                        eng.drawHitboxOverlay();
                        if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, 0, 16.67);
                        return true;
                    })()
                """)
                save_shot(ws, clip, OUT_DIR / "03_w1_1_intro_f8_hitboxes.png")

                # Reload clean W1-1 at tick 0 for exact deterministic 30fps replay from spawn to Goal!
                eval_js(ws, """
                    (() => {
                        const g = window.jumpGooberJumpGame;
                        g.scene.stop('GameScene');
                        g.scene.start('GameScene', {
                            world: 1, level: 1, cacheKey: 'world1_level1',
                            name: 'world 1-1', usebackbutton: false, hasskip: true, deathcount: 0,
                        });
                        return true;
                    })()
                """)
                for _ in range(60):
                    if eval_js(ws, "!!(window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine?.testguy)"):
                        break
                    time.sleep(0.08)

                eval_js(ws, f"""
                    (() => {{
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.e2eManualStep = true;
                        eng.tickAccumulator = 0;
                        eng.game_time = 0;
                        eng.updateUiText();
                        window.__goalHit = false;
                        const origNext = eng.loadnextlevel.bind(eng);
                        eng.loadnextlevel = function(hitGoal) {{
                            if (hitGoal) window.__goalHit = true;
                            return origNext(hitGoal);
                        }};
                        window.__recEvents = {json.dumps(events)};
                        window.__recIdx = 0;
                        window.__stepReplayTick = function(tickIdx) {{
                            const e = window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine;
                            if (!e || e.cleared) return {{ done: true, goalHit: !!window.__goalHit }};
                            const nowMs = tickIdx * {TICK_MS};
                            while (window.__recIdx < window.__recEvents.length && window.__recEvents[window.__recIdx].t <= nowMs) {{
                                const ev = window.__recEvents[window.__recIdx++];
                                if (ev.type === 'down') e.onKeyPress({{ code: ev.code }});
                                else e.onKeyUp({{ code: ev.code }});
                            }}
                            e.tick();
                            if (e.cleared || window.__goalHit) {{
                                return {{
                                    done: true,
                                    goalHit: !!window.__goalHit,
                                    deaths: e.deathcount || 0,
                                    currenty: Math.round(e.currenty || 0),
                                    x: e.testguy ? Math.round(e.testguy.x) : -1,
                                    y: e.testguy ? Math.round(e.testguy.y) : -1,
                                    superJump: !!e.superJumpActive,
                                }};
                            }}
                            // Lock HUD timer strictly to real-time 30fps simulation clock (ZERO wall-clock capture drift!)
                            e.game_time = nowMs;
                            e.updateUiText();
                            if (e.gameplayRenderer) {{
                                e.gameplayRenderer.render(e, nowMs, {TICK_MS});
                            }}
                            const g = e.testguy;
                            return {{
                                done: !g,
                                goalHit: false,
                                deaths: e.deathcount || 0,
                                currenty: Math.round(e.currenty || 0),
                                x: g ? Math.round(g.x) : -1,
                                y: g ? Math.round(g.y) : -1,
                                superJump: !!e.superJumpActive,
                            }};
                        }};
                        return true;
                    }})()
                """)

                out_mp4 = OUT_DIR / "w1_1_lanternroot_playthrough_30fps.mp4"
                ffmpeg_cmd = [
                    FFMPEG, "-y",
                    "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", "30", "-i", "-",
                    "-c:v", "libx264", "-preset", "fast", "-crf", "17",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    str(out_mp4),
                ]
                ffmpeg_proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

                captured_mid = False
                captured_upper = False
                captured_goal = False
                frames_written = 0
                t0 = time.time()

                prev_jpg = None
                for tick in range(total_ticks):
                    st = eval_js(ws, f"window.__stepReplayTick({tick})")
                    cur_y = st.get("currenty", 0)

                    if st.get("goalHit"):
                        # Hold the last glorious reunion frame cleanly (never cut to black transition screen!)
                        hold = prev_jpg
                        if hold is not None:
                            for _ in range(24):
                                ffmpeg_proc.stdin.write(hold)
                                frames_written += 1
                        print(f"  tick={tick:3d} curY={cur_y:4d} deaths={st.get('deaths',0)} goal=True ({time.time()-t0:.1f}s)", flush=True)
                        break

                    res = ws.call("Page.captureScreenshot", {"format": "jpeg", "quality": 94, "clip": clip})
                    jpg_bytes = base64.b64decode(res["data"])
                    prev_jpg = jpg_bytes
                    ffmpeg_proc.stdin.write(jpg_bytes)
                    frames_written += 1

                    if not captured_mid and cur_y >= 340:
                        captured_mid = True
                        save_shot(ws, clip, OUT_DIR / "04_w1_1_midclimb_1000x1040.png")
                    if not captured_upper and cur_y >= 820:
                        captured_upper = True
                        save_shot(ws, clip, OUT_DIR / "05_w1_1_upper_climb_1000x1040.png")
                    if not captured_goal and cur_y >= 1615:
                        captured_goal = True
                        save_shot(ws, clip, OUT_DIR / "06_w1_1_goal_summit_1000x1040.png")
                        # Capture Goal F8 hitbox verification right at the summit!
                        eval_js(ws, """
                            (() => {
                                const e = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                                if (!e.showHitboxOverlay) e.toggleHitboxOverlay();
                                e.drawHitboxOverlay();
                                return true;
                            })()
                        """)
                        save_shot(ws, clip, OUT_DIR / "07_w1_1_goal_f8_hitboxes.png")
                        eval_js(ws, """
                            (() => {
                                const e = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                                if (e.showHitboxOverlay) e.toggleHitboxOverlay();
                                e.drawHitboxOverlay();
                                return true;
                            })()
                        """)

                    if tick % 120 == 0 or st.get("goalHit"):
                        print(f"  tick={tick:3d} curY={cur_y:4d} guy=({st.get('x',0):3d},{st.get('y',0):3d}) deaths={st.get('deaths',0)} goal={st.get('goalHit',False)} ({time.time()-t0:.1f}s)", flush=True)

                    if st.get("done"):
                        break

                ffmpeg_proc.stdin.close()
                ffmpeg_proc.wait(timeout=30)
                errs = eval_js(ws, "window.__errs") or []
                print(f"Recorded {frames_written} frames ({frames_written/30.0:.2f}s real-time) -> {out_mp4.name} | errors={len(errs)}")
                if errs:
                    print("Console errors:", errs)
            finally:
                kill_chrome(proc)

        # ---- Pass 2: True 500x520 Gameplay Scale Screenshots (Live HUD + Clean No-Cards beside Hybrid B!) ----
        dp2 = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp2:
            proc2 = start_chrome_gpu(dp2, tmp2, f"http://127.0.0.1:{port}/index.html?render=3d", 540, 580)
            try:
                ws2 = connect_cdp(dp2, "index.html")
                clip2 = boot_w1_1(ws2, "3d", (500, 520))
                save_shot(ws2, clip2, OUT_DIR / "08_w1_1_intro_500x520.png")
                eval_js(ws2, """
                    (() => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        if (eng.uiContainer) eng.uiContainer.setVisible(false);
                        const surf = eng.gameplayRenderer?.threeSurface;
                        if (surf) {
                            surf.hideSpeechCards = true;
                            surf.syncAndRender(eng, 0, 16.67);
                        }
                        return true;
                    })()
                """)
                save_shot(ws2, clip2, OUT_DIR / "08b_w1_1_intro_clean_500x520.png")
            finally:
                kill_chrome(proc2)

        # ---- Pass 3: Classic 2D Mode Parity Sanity Check ----
        dp3 = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp3:
            proc3 = start_chrome_gpu(dp3, tmp3, f"http://127.0.0.1:{port}/index.html?render=2d", 540, 580)
            try:
                ws3 = connect_cdp(dp3, "index.html")
                clip3 = boot_w1_1(ws3, "2d", (500, 520))
                save_shot(ws3, clip3, OUT_DIR / "09_w1_1_classic_2d_500x520.png")
            finally:
                kill_chrome(proc3)

        build_comparisons()
        print("ALL LANTERNROOT PHASE C CAPTURES COMPLETE!")
    finally:
        httpd.shutdown()
        httpd.server_close()


if __name__ == "__main__":
    main()
