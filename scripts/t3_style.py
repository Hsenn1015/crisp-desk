"""Open a short-lived reading preferences panel in the current T3 thread."""
import errno
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import time

from publish import save
from render_t3 import PREFERENCES, render, valid_style


SAMPLE = """# 一周阅读回顾

## 本周进度
这周读完了三篇随笔。周末留出一段安静的时间，重读书里做过标记的段落。

```sketch-grid
cols: 2
- 86 页 | 本周阅读 | mint | 比上周多 12 页
- 5 天 | 阅读天数 | blue | 达成本周目标
```

## 摘录
把喜欢的句子记下来，再写下它让你想起的事。

## 下周计划
每天读十五分钟，周五整理笔记。"""


class Panel(BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, *args):
        pass

    def allowed(self):
        return self.path == self.server.route and self.headers.get("Host") == self.server.host

    def do_GET(self):
        # The project action needs a stable landing URL. Only a direct navigation
        # can use it, and saves still require the random per-session route.
        if (self.server.preview and self.path == "/crisp-style"
                and self.headers.get("Host") == self.server.host
                and self.headers.get("Sec-Fetch-Site") == "none"
                and self.headers.get("Sec-Fetch-Mode") == "navigate"):
            self.send_response(302)
            self.send_header("Location", self.server.route)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        if not self.allowed():
            return self.send_error(404)
        page = render(SAMPLE, panel=True).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(page)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; "
                         "script-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(page)

    def do_POST(self):
        if (not self.allowed() or self.headers.get("Origin") != "http://" + self.server.host
                or self.headers.get_content_type() != "application/json"):
            return self.send_error(403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            data = json.loads(self.rfile.read(length)) if 0 < length <= 512 else None
        except ValueError:
            data = None
        if not valid_style(data):
            return self.send_error(400)
        try:
            save(PREFERENCES, json.dumps(data))
        except OSError:
            return self.send_error(500)
        self.send_response(204)
        self.end_headers()


def serve(preview_port=None):
    with ThreadingHTTPServer(("127.0.0.1", preview_port or 0), Panel) as server:
        server.preview = preview_port is not None
        server.host = "127.0.0.1:%d" % server.server_port
        server.route = "/" + secrets.token_urlsafe(24)
        print("http://" + server.host + ("/crisp-style" if server.preview else server.route), flush=True)
        # The panel needs no resident service once the user finishes adjusting it.
        server.timeout = 30 * 60
        while True:
            start = time.monotonic()
            server.handle_request()
            if time.monotonic() - start >= server.timeout:
                break


def launch():
    child = subprocess.Popen([sys.executable, "-B", str(Path(__file__).resolve()), "--serve"],
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             start_new_session=True, text=True)
    url = child.stdout.readline().strip()
    if not url:
        sys.exit("无法启动本地样式面板，请确认本机允许回环端口。")
    print(url, flush=True)
    cli = os.environ.get("T3CODE_CLI_PATH") or shutil.which("t3")
    if cli and os.environ.get("T3CODE_THREAD_ID"):
        subprocess.run([cli, "browser", "open", url], check=True)
    else:
        print("将上面的地址粘贴到 T3 右侧浏览器。面板在闲置 30 分钟后关闭。")


if __name__ == "__main__":
    if sys.argv[1:] == ["--serve"]:
        serve()
    elif sys.argv[1:] == ["--preview"]:
        try:
            serve(preview_port=41783)
        except OSError as error:
            if error.errno != errno.EADDRINUSE:
                raise
            print("本机端口 41783 已在使用。如果预览没有显示 Crisp，请检查端口占用。")
    else:
        launch()
