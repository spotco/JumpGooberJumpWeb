"""Record a full 1000x1040 30fps MP4 playthrough of World 1-1 using the human recording
in test/e2e/recordings/recording-2026-10-20T01-23-36.json!

Replays the recorded input timing sequence deterministically through GameEngine's 30 Hz
logic tick in 3D Paper Diorama mode, capturing every frame via Chrome CDP and streaming
directly into ffmpeg (H.264 yuv420p) for crisp, silky playback.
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

sys.path.insert(0, str(Path(__file__).resolve().parent))
from capture_baseline import CHROME, QuietHandler
from verify_remaster import connect_cdp, eval_js, kill_chrome, pick_free_port


def start_chrome_gpu(debug_port: int, user_dir: str, url: str, width: int = 1040, height: int = 1100):
    """Launch headless Chrome using hardware GPU (ANGLE D3D11) instead of CPU SwiftShader."""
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

REPO_ROOT = Path(__file__).resolve().parents[2]
RECORDING_PATH = REPO_ROOT / "test" / "e2e" / "recordings" / "recording-2026-10-20T01-23-36.json"
OUT_DIR = REPO_ROOT / "remaster" / "concepts_reset" / "final_review"
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_MP4 = OUT_DIR / "w1_1_playthrough_reset_30fps.mp4"

FFMPEG = r"C:\Users\mooto\OneDrive\Documents\ffmpeg-master-latest-win64-gpl-shared\bin\ffmpeg.exe"
TICK_MS = 1000.0 / 30.0


def main():
    rec = json.loads(RECORDING_PATH.read_text(encoding="utf-8"))
    events = sorted(rec.get("events", []), key=lambda e: e.get("t", 0))
    duration_ms = float(rec.get("durationMs", 23223.5))
    total_ticks = int(duration_ms / TICK_MS) + 25
    print(f"Loaded recording {rec.get('name')} ({len(events)} events, {duration_ms:.1f}ms -> up to {total_ticks} ticks)")

    port = pick_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), QuietHandler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    ffmpeg_proc = None
    try:
        dp = pick_free_port()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            proc = start_chrome_gpu(dp, tmp, f"http://127.0.0.1:{port}/index.html?render=3d", 1040, 1100)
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
                for _ in range(120):
                    if eval_js(ws, "!!(window.jumpGooberJumpGame?.scene?.getScene('MenuScene')?.scene?.isActive())"):
                        break
                    time.sleep(0.15)

                # Start World 1-1 cleanly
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

                # Wait for all World 1 assets & pause automatic stepping so we drive exact 30Hz ticks!
                missing = eval_js(ws, """
                    (async () => {
                        const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
                        eng.e2eManualStep = true;
                        eng.tickAccumulator = 0;
                        // Prevent auto-advance to W1-2 mid-recording while still flagging goal completion!
                        window.__goalHit = false;
                        const origNext = eng.loadnextlevel.bind(eng);
                        eng.loadnextlevel = function(hitGoal) {
                            if (hitGoal) {
                                window.__goalHit = true;
                            }
                            return origNext(hitGoal);
                        };
                        const surf = eng.gameplayRenderer?.threeSurface;
                        if (surf && surf.assets) {
                            if (!surf.assets.ready) {
                                await surf.assets.whenReady();
                                surf._upgradeMaterialsWithBlenderBakes();
                                surf.onLevelLoaded(eng);
                            }
                            surf.freezeCosmeticTime = false;
                        }
                        if (eng.gameplayRenderer) eng.gameplayRenderer.render(eng, 0, 16.67);
                        return surf && surf.assets ? surf.assets.getMissingWorld1Keys() : ['no_surface'];
                    })()
                """)
                if missing:
                    raise RuntimeError(f"Missing W1 assets: {missing}")

                # Get exact canvas clip rect
                clip_rect = eval_js(ws, """
                    (() => {
                        const c = document.querySelector('#game-container canvas');
                        const r = c.getBoundingClientRect();
                        return { x: r.left, y: r.top, width: r.width, height: r.height, scale: 1 };
                    })()
                """)
                print("Canvas clip rect:", clip_rect)

                # Upload full event script to browser once so per-frame JS call is super lightweight!
                eval_js(ws, f"""
                    (() => {{
                        window.__recEvents = {json.dumps(events)};
                        window.__recIdx = 0;
                        window.__stepReplayTick = function(tickIdx) {{
                            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine;
                            if (!eng || eng.cleared) {{
                                return {{ done: true, goalHit: !!window.__goalHit, reason: 'cleared' }};
                            }}
                            const nowMs = tickIdx * {TICK_MS};
                            while (window.__recIdx < window.__recEvents.length && window.__recEvents[window.__recIdx].t <= nowMs) {{
                                const ev = window.__recEvents[window.__recIdx++];
                                if (ev.type === 'down') eng.onKeyPress({{ code: ev.code }});
                                else eng.onKeyUp({{ code: ev.code }});
                            }}
                            eng.tick();
                            if (eng.gameplayRenderer) {{
                                eng.gameplayRenderer.render(eng, nowMs, {TICK_MS});
                            }}
                            const g = eng.testguy;
                            return {{
                                done: !g || !!window.__goalHit,
                                goalHit: !!window.__goalHit,
                                deaths: eng.deathcount || 0,
                                currenty: Math.round(eng.currenty || 0),
                                x: g ? Math.round(g.x) : -1,
                                y: g ? Math.round(g.y) : -1,
                                superJump: !!eng.superJumpActive,
                                isslide: !!(g && g.isslide),
                                levelName: eng.displayname || '',
                            }};
                        }};
                        return true;
                    }})()
                """)

                # Launch ffmpeg receiving fast high-quality MJPEG frames on stdin -> crisp H.264 30fps MP4!
                ffmpeg_cmd = [
                    FFMPEG,
                    "-y",
                    "-f", "image2pipe",
                    "-vcodec", "mjpeg",
                    "-framerate", "30",
                    "-i", "-",
                    "-c:v", "libx264",
                    "-preset", "fast",
                    "-crf", "17",
                    "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart",
                    str(OUT_MP4),
                ]
                ffmpeg_proc = subprocess.Popen(
                    ffmpeg_cmd,
                    stdin=subprocess.PIPE,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )

                t0 = time.time()
                frames_written = 0
                goal_hit_tick = None
                max_scroll = 0
                sj_frames = 0

                for tick in range(total_ticks):
                    st = eval_js(ws, f"window.__stepReplayTick({tick})")
                    if st.get("currenty", 0) > max_scroll:
                        max_scroll = st["currenty"]
                    if st.get("superJump"):
                        sj_frames += 1

                    res = ws.call("Page.captureScreenshot", {"format": "jpeg", "quality": 94, "clip": clip_rect})
                    jpg_bytes = base64.b64decode(res["data"])
                    ffmpeg_proc.stdin.write(jpg_bytes)
                    frames_written += 1

                    if tick % 90 == 0 or st.get("goalHit"):
                        print(
                            f"  tick={tick:3d}/{total_ticks}  curY={st.get('currenty',0):4d}  "
                            f"guy=({st.get('x',0):3d},{st.get('y',0):3d})  deaths={st.get('deaths',0)}  "
                            f"sj={st.get('superJump',False)}  goal={st.get('goalHit',False)}  "
                            f"elapsed={time.time()-t0:.1f}s",
                            flush=True,
                        )

                    if st.get("goalHit") and goal_hit_tick is None:
                        goal_hit_tick = tick
                        # Hold 18 frames (~0.6s) on goal touch and stop cleanly!
                        for _ in range(18):
                            ffmpeg_proc.stdin.write(jpg_bytes)
                            frames_written += 1
                        break

                    if st.get("done") and not st.get("goalHit"):
                        break

                ffmpeg_proc.stdin.close()
                ffmpeg_proc.wait(timeout=30)
                if ffmpeg_proc.returncode != 0:
                    raise RuntimeError(f"ffmpeg failed with exit code {ffmpeg_proc.returncode}")

                errs = eval_js(ws, "window.__errs") or []
                print(
                    f"\nDONE! Encoded {frames_written} frames ({frames_written/30.0:.2f}s) -> {OUT_MP4} "
                    f"({OUT_MP4.stat().st_size:,} bytes) | maxScroll={max_scroll} | superJumpFrames={sj_frames} | "
                    f"goalHitTick={goal_hit_tick} | errors={len(errs)}"
                )
                if errs:
                    print("Console errors:", errs)
            finally:
                kill_chrome(proc)
    finally:
        httpd.shutdown()
        httpd.server_close()


if __name__ == "__main__":
    main()
