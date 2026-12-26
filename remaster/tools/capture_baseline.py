"""Capture representative baseline screenshots across JumpGooberJumpWeb.

Starts an ephemeral local HTTP server on an unused port, drives headless Chrome
via CDP, captures clean 500x520 screenshots for Worlds 1-3, Menu, and Level
Editor, and exits cleanly with no background processes left running.
"""

from __future__ import annotations

import base64
import http.server
import json
import os
import socket
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "remaster" / "baseline" / "screenshots"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(REPO_ROOT), **kwargs)

    def log_message(self, format, *args):
        pass


class SimpleWS:
    def __init__(self, ws_url: str):
        rest = ws_url[5:]
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            f"GET /{path} HTTP/1.1\r\n"
            f"Host: {hostport}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.msg_id = 0

    def _recv_exact(self, n: int) -> bytes:
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise EOFError("ws closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, text: str) -> None:
        data = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        n = len(data)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", n))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", n))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def recv(self) -> str:
        chunks = []
        while True:
            b1, b2 = self._recv_exact(2)
            fin = b1 & 0x80
            opcode = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recv_exact(8))[0]
            payload = self._recv_exact(length)
            if opcode == 8:
                raise EOFError("close frame")
            if opcode == 9:
                continue
            chunks.append(payload)
            if fin:
                return b"".join(chunks).decode("utf-8")

    def call(self, method: str, params: dict | None = None) -> dict:
        self.msg_id += 1
        cid = self.msg_id
        self.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.recv())
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(str(msg["error"]))
                return msg.get("result", {})

    def close(self) -> None:
        try:
            self.sock.close()
        except Exception:
            pass


def eval_js(ws: SimpleWS, expr: str):
    res = ws.call(
        "Runtime.evaluate",
        {"expression": expr, "returnByValue": True, "awaitPromise": True},
    )
    if "exceptionDetails" in res:
        raise RuntimeError("JS exception: " + json.dumps(res["exceptionDetails"]))
    return res.get("result", {}).get("value")


def save_shot(ws: SimpleWS, name: str) -> Path:
    time.sleep(0.15)
    shot = ws.call("Page.captureScreenshot", {"format": "png"})
    out = OUT_DIR / f"{name}.png"
    out.write_bytes(base64.b64decode(shot["data"]))
    print(f"Captured {out.relative_to(REPO_ROOT)}", flush=True)
    return out


def load_level(ws: SimpleWS, world: int, level: int, ticks: int = 20, scroll: int = 0, guy_pos: tuple[int, int] | None = None):
    eval_js(
        ws,
        f"""
        (() => {{
            const game = window.jumpGooberJumpGame;
            const old = game.scene.getScene('GameScene');
            if (old && old.gameEngine) old.gameEngine.clear();
            try {{ game.scene.stop('MenuScene'); }} catch (e) {{}}
            game.scene.start('GameScene', {{
                world: {world},
                level: {level},
                name: 'world {world}-{level}',
                hasskip: true,
            }});
        }})()
        """,
    )
    for _ in range(80):
        time.sleep(0.1)
        ok = eval_js(ws, "Boolean(window.jumpGooberJumpGame.scene.getScene('GameScene')?.gameEngine?.testguy)")
        if ok:
            break
    pos_js = ""
    if guy_pos is not None:
        gx, gy = guy_pos
        pos_js = f"eng.testguy.x = {gx}; eng.testguy.y = {gy}; eng.testguy.vx = 0; eng.testguy.vy = 0; eng.testguy.syncDisplay();"
    scroll_js = f"eng.gameScroll({scroll});" if scroll else ""
    eval_js(
        ws,
        f"""
        (() => {{
            const eng = window.jumpGooberJumpGame.scene.getScene('GameScene').gameEngine;
            eng.e2eManualStep = true;
            {scroll_js}
            {pos_js}
            for (let i = 0; i < {ticks}; i++) eng.tick();
            eng.moveUiToFront();
        }})()
        """,
    )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    user_data = tempfile.mkdtemp(prefix="jgj_baseline_")
    cdp_port = 19229
    proc = subprocess.Popen(
        [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--autoplay-policy=no-user-gesture-required",
            f"--remote-debugging-port={cdp_port}",
            f"--user-data-dir={user_data}",
            "--window-size=600,600",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        targets = None
        for _ in range(50):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/list", timeout=1) as r:
                    targets = json.loads(r.read().decode())
                    if targets:
                        break
            except Exception:
                time.sleep(0.2)
        page = next(t for t in targets if t.get("type") == "page")
        ws = SimpleWS(page["webSocketDebuggerUrl"])
        ws.call("Page.enable")
        ws.call("Runtime.enable")
        ws.call(
            "Emulation.setDeviceMetricsOverride",
            {"width": 500, "height": 520, "deviceScaleFactor": 1, "mobile": False},
        )

        ws.call("Page.navigate", {"url": f"http://127.0.0.1:{port}/index.html"})
        for _ in range(100):
            time.sleep(0.2)
            ready = eval_js(
                ws,
                "Boolean(window.jumpGooberJumpGame && window.jumpGooberJumpGame.scene.getScene('MenuScene')?.scene.isActive())",
            )
            if ready:
                break
        # Wait for fonts and hide outer page overlays for clean canvas captures
        eval_js(
            ws,
            """async () => {
                await document.fonts.ready;
                for (const id of ['commit-display', 'rec-ui']) {
                    const el = document.getElementById(id);
                    if (el) el.style.display = 'none';
                }
                document.querySelectorAll('a').forEach(a => a.style.display = 'none');
            }""",
        )
        time.sleep(0.2)
        save_shot(ws, "00_menu_main")

        # Worlds 1-3 representative scenes
        captures = [
            ("01_w1_l1_intro", 1, 1, 25, 0, None),
            ("02_w1_l3_boost", 1, 3, 25, 220, None),
            ("03_w1_l6_boostfruit", 1, 6, 25, 160, None),
            ("04_w1_l11_flowerboss", 1, 11, 75, 0, None),
            ("05_w2_l1_trackwall", 2, 1, 25, 0, None),
            ("06_w2_l4_trackblade", 2, 4, 25, 240, None),
            ("07_w2_l11_cloudboss", 2, 11, 25, 0, None),
            ("08_w3_l1_rocketlauncher", 3, 1, 90, 260, None),
            ("09_w3_l2_laserlauncher", 3, 2, 25, 300, None),
            ("10_w3_l3_activatetrackwall", 3, 3, 25, 0, None),
            ("11_w3_l11_rocketboss", 3, 11, 45, 700, (250, 200)),
        ]
        for label, w, lvl, ticks, scroll, pos in captures:
            load_level(ws, w, lvl, ticks=ticks, scroll=scroll, guy_pos=pos)
            save_shot(ws, label)

        # World 1-1 goal top view
        load_level(ws, 1, 1, ticks=5, scroll=1720, guy_pos=(250, 390))
        save_shot(ws, "01b_w1_l1_goal")

        # Level editor view
        eval_js(
            ws,
            """
            (() => {
                const game = window.jumpGooberJumpGame;
                const gs = game.scene.getScene('GameScene');
                if (gs && gs.gameEngine) gs.gameEngine.clear();
                game.scene.stop('GameScene');
                game.scene.start('MenuScene');
            })()
            """,
        )
        for _ in range(60):
            time.sleep(0.1)
            if eval_js(ws, "Boolean(window.jumpGooberJumpGame.scene.getScene('MenuScene')?.scene.isActive())"):
                break
        eval_js(
            ws,
            """
            (() => {
                window.jumpDieCreateMain.menuStart(window.jumpDieCreateMain.constructor.LEVELEDITOR || 38817);
            })()
            """,
        )
        time.sleep(0.3)
        save_shot(ws, "12_level_editor")

        ws.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        httpd.shutdown()


if __name__ == "__main__":
    main()
