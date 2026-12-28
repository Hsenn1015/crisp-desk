"""Crisp Desk private chat, with an optional Cloudflare Access listener."""
import argparse
import asyncio
import base64
import gzip
import hashlib
import hmac
import io
import ipaddress
import json
import logging
import os
import re
import secrets
import sqlite3
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from aiohttp import web

import addons
import hermes

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import segno
from scripts.publish import reader_assets

STATIC = ROOT / "chat/static"
COOKIE = "crisp_device"
LIFETIME = 90 * 86400
COMPONENT_LIMIT = 512 * 1024
LIVE_FRAME = "/live-frame.html"
LIVE_CSP = ("default-src 'none'; sandbox allow-scripts; script-src 'unsafe-inline'; "
            "style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; "
            "connect-src 'none'; frame-src 'none'; worker-src 'none'; "
            "base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
PRIVATE = ipaddress.ip_network("100.64.0.0/10")
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "connect-src 'self'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; "
       "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


def now():
    return datetime.now(timezone.utc).isoformat()


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def problem(code, message):
    return web.json_response({"error": message}, status=code)


def valid_request_id(rid):
    return isinstance(rid, str) and re.fullmatch("[a-zA-Z0-9_-]{16,80}", rid) is not None


def label(value, limit):
    if isinstance(value, str) and "\0" not in value:
        value = " ".join(value.split())
        if 0 < len(value) <= limit:
            return value


def component_at(body, block):
    # Mirror reader.js. Count lines in the immutable original, skipping whole
    # fenced examples so a nested Sketch snippet cannot target another block.
    lines = iter(enumerate(re.split(r"\r\n?|\n", body)))
    for index, line in lines:
        if index > block:
            break
        start = re.match(r"[\s\ufeff]*(`{3,}|~{3,})(.*)", line)
        if not start:
            continue
        marker, kind = start.groups()
        close = re.compile(r"[\s\ufeff]*" + marker[0] + "{%d,}" % len(marker) + r"[\s\ufeff]*")
        rows = []
        for _, text in lines:
            if close.fullmatch(text):
                break
            if index == block:
                rows.append(text)
        else:
            return False
        if index == block:
            return kind.strip(), close, "\n".join(rows)
    return False


def valid_component(body, block, source):
    found = component_at(body, block)
    if not found:
        return False
    name, close, _ = found
    return (re.fullmatch(r"sketch-[a-z-]+|sketch-x-[a-z][a-z0-9-]{0,39}|mermaid", name)
            and not any(close.fullmatch(text) for text in re.split(r"\r\n?|\n", source or "")))


def database(folder):
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    db = sqlite3.connect(folder / "chat.sqlite3")
    db.row_factory = sqlite3.Row
    db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS devices (key TEXT PRIMARY KEY, remote TEXT, expires REAL);
        CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, title TEXT, session TEXT);
        CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
        CREATE TABLE IF NOT EXISTS chat_state (
            chat TEXT PRIMARY KEY REFERENCES chats(id),
            folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
            pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
            trashed INTEGER NOT NULL DEFAULT 0);
        INSERT OR IGNORE INTO chat_state(chat) SELECT id FROM chats;
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY, chat TEXT, role TEXT, body TEXT, created TEXT,
            status TEXT, request_id TEXT UNIQUE);
        CREATE INDEX IF NOT EXISTS by_chat ON messages(chat, id);
        CREATE TABLE IF NOT EXISTS component_edits (
            message INTEGER REFERENCES messages(id) ON DELETE CASCADE, block INTEGER,
            source TEXT, changes INTEGER NOT NULL, PRIMARY KEY(message, block));
        CREATE TABLE IF NOT EXISTS live_progress (
            message INTEGER REFERENCES messages(id) ON DELETE CASCADE, block INTEGER,
            version TEXT, state TEXT, revision INTEGER NOT NULL, PRIMARY KEY(message, block));
        UPDATE messages SET status='error', body='服务重启时回复中断，请重试。' WHERE status='pending';
    """)
    return db


class Channel:
    def __init__(self, folder, host, port, owner, ask=hermes.ask):
        self.db = database(folder)
        self.live = folder / 'live'
        self.addons = folder / 'components'
        self.host, self.owner = f"{host}:{port}", owner
        self.url = "http://" + self.host
        self.access_bind = None
        self.ask = ask
        self.jobs = set()
        self.code = None
        css, js = reader_assets()
        self.assets = {}
        for filename, text in [("reader.css", css), ("reader.js", js)] + [
                (name, (STATIC / name).read_text(encoding="utf-8"))
                for name in ("chat.js", "library.js", "appearance.js", "reading.js", "chat.css", "access.js", "access.css",
                             "components.js", "components.css", "live.js", "live.css",
                             "addons.js", "addons.css", "quote.css")]:
            raw = text.encode()
            self.assets["/" + filename] = raw, gzip.compress(raw), digest(text)

    def authenticated(self, req):
        key = digest(req.cookies.get(COOKIE, ""))
        return self.db.execute("SELECT 1 FROM devices WHERE key=? AND remote=? AND expires>?",
                               (key, req.remote, time.time())).fetchone() is not None

    async def login(self, req):
        data = await req.json()
        if data.get("mac") is True:
            if req.remote != self.owner:
                return problem(403, "请从已授权的电脑获取配对码。")
        else:
            code = str(data.get("code", "")).strip()
            if not self.code or time.monotonic() > self.expires:
                return problem(403, "配对码已失效，请在电脑上重新获取。")
            self.tries -= 1
            if not re.fullmatch("[0-9]{8}", code) or not hmac.compare_digest(self.code, code):
                if self.tries <= 0:
                    self.code = None
                return problem(403, "配对码不正确，请核对电脑上的数字。")
            self.code = None
        key = secrets.token_urlsafe(32)
        with self.db:
            self.db.execute("DELETE FROM devices WHERE expires<=?", (time.time(),))
            self.db.execute("INSERT INTO devices VALUES (?,?,?)",
                            (digest(key), req.remote, time.time() + LIFETIME))
        response = web.json_response({"ok": True})
        response.set_cookie(COOKIE, key, max_age=LIFETIME, httponly=True, samesite="Strict")
        return response

    def pair(self, req):
        if req.remote != self.owner:
            return problem(403, "请在已授权的电脑上打开「连接手机」。")
        self.code = f"{secrets.randbelow(100000000):08d}"
        self.expires = time.monotonic() + 300
        self.tries = 6
        buf = io.BytesIO()
        segno.make_qr(self.url + "/#pair=" + self.code).save(buf, kind="png", scale=7)
        return web.json_response({"code": self.code, "url": self.url, "seconds": 300,
                                  "qr": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()})

    def chats(self):
        items = []
        for row in self.db.execute("""
            SELECT c.id, c.title, s.folder_id, s.pinned, s.archived, s.trashed,
                   m.created AS updated, m.status, substr(m.body,1,180) AS body, coalesce(e.version,0) AS edit_version
            FROM chats c JOIN chat_state s ON s.chat=c.id JOIN messages m ON m.id=(
                SELECT max(id) FROM messages WHERE chat=c.id
            ) LEFT JOIN (
                SELECT m.chat, sum(changes) AS version FROM component_edits JOIN messages m ON m.id=message
                GROUP BY m.chat
            ) e ON e.chat=c.id ORDER BY m.created DESC, m.id DESC"""):
            chat = dict(row)
            for flag in ("pinned", "archived", "trashed"):
                chat[flag] = bool(chat[flag])
            body = chat.pop("body")
            chat["preview"] = re.sub(r"[*_#>~]+", "", body.split(chr(96)*3)[0]).strip().replace("\n", " ")[:75] or "组件消息"
            items.append(chat)
        folders = self.db.execute("SELECT id,name FROM folders ORDER BY rowid")
        return web.json_response({"chats": items, "folders": [dict(row) for row in folders]})

    def search(self, query):
        query = query.strip()
        if not query:
            return web.json_response({"ids": []})
        rows = self.db.execute("""
            SELECT id FROM chats c WHERE instr(lower(c.title),lower(?))
            OR EXISTS (SELECT 1 FROM messages m WHERE m.chat=c.id AND instr(lower(m.body),lower(?)))
            OR EXISTS (SELECT 1 FROM messages m JOIN component_edits e ON e.message=m.id
                       WHERE m.chat=c.id AND instr(lower(e.source),lower(?)))
        """, (query, query, query))
        return web.json_response({"ids": [row[0] for row in rows]})

    def valid_folder(self, folder):
        if folder is None:
            return True
        return isinstance(folder, str) and self.db.execute(
            "SELECT 1 FROM folders WHERE id=?", (folder,)).fetchone() is not None

    def folders(self, data):
        action, folder = data.get("action"), data.get("id")
        if action not in ("create", "rename", "delete"):
            return problem(400, "未知分类操作。")
        if action != "create" and (folder is None or not self.valid_folder(folder)):
            return problem(404, "分类不存在，请刷新。")
        name = label(data.get("name"), 32)
        if action != "delete" and not name:
            return problem(400, "分类名称需要 1 至 32 个字符。")
        try:
            with self.db:
                if action == "create":
                    folder = secrets.token_hex(12)
                    self.db.execute("INSERT INTO folders VALUES (?,?)", (folder, name))
                elif action == "rename":
                    self.db.execute("UPDATE folders SET name=? WHERE id=?", (name, folder))
                else:
                    self.db.execute("DELETE FROM folders WHERE id=?", (folder,))
        except sqlite3.IntegrityError:
            return problem(409, "已存在同名分类。")
        return web.json_response({"id": folder})

    def manage(self, data):
        action, ids = data.get("action"), data.get("ids")
        flags = {"pin": "pinned=1", "unpin": "pinned=0", "archive": "archived=1",
                 "unarchive": "archived=0", "trash": "trashed=1", "restore": "trashed=0"}
        if not isinstance(action, str) or (action not in flags and action not in ("rename", "move")):
            return problem(400, "未知会话操作。")
        if (not isinstance(ids, list) or not ids or not all(isinstance(i, str) and i for i in ids)
                or len(ids) != len(set(ids)) or len(ids) >= self.db.getlimit(sqlite3.SQLITE_LIMIT_VARIABLE_NUMBER)):
            return problem(400, "请选择有效的会话。")
        slots = ",".join("?" for _ in ids)
        with self.db:
            count, trashed = self.db.execute(
                f"SELECT count(*),max(trashed) FROM chat_state WHERE chat IN ({slots})", ids).fetchone()
            if count != len(ids):
                return problem(404, "部分会话不存在，请刷新。")
            if trashed and action not in ("restore", "trash"):
                return problem(409, "请先从回收站恢复会话。")
            if action == "trash" and self.db.execute(
                    f"SELECT 1 FROM messages WHERE chat IN ({slots}) AND status='pending'", ids).fetchone():
                return problem(409, "所选会话仍在回复，请稍后再删除。")
            if action == "rename":
                title = label(data.get("title"), 96)
                if len(ids) != 1 or not title:
                    return problem(400, "请选择一段会话，标题需要 1 至 96 个字符。")
                self.db.execute("UPDATE chats SET title=? WHERE id=?", (title, ids[0]))
            elif action == "move":
                if "folder_id" not in data or not self.valid_folder(data["folder_id"]):
                    return problem(404, "分类不存在，请刷新。")
                self.db.execute(f"UPDATE chat_state SET folder_id=? WHERE chat IN ({slots})", [data["folder_id"], *ids])
            else:
                self.db.execute(f"UPDATE chat_state SET {flags[action]} WHERE chat IN ({slots})", ids)
        return web.json_response({"ok": True})

    def detail(self, chat):
        rows = self.db.execute("SELECT id,role,body,created,status FROM messages WHERE chat=? ORDER BY id", (chat,))
        messages = {r["id"]: dict(r, edits={}, revision=0) for r in rows}
        if not messages:
            return problem(404, "未找到这段会话。")
        for row in self.db.execute("""
                SELECT message,block,source,changes FROM component_edits JOIN messages ON messages.id=message
                WHERE messages.chat=?""", (chat,)):
            item = messages[row["message"]]
            item["revision"] += row["changes"]
            if row["source"] is not None:
                item["edits"][str(row["block"])] = row["source"]
        title = self.db.execute("SELECT title FROM chats WHERE id=?", (chat,)).fetchone()[0]
        return web.json_response({"id": chat, "title": title, "messages": list(messages.values())})

    def component(self, data):
        chat, message, block, revision, source = (data.get(k) for k in (
            "chat_id", "message_id", "block", "revision", "source"))
        if (not isinstance(chat, str) or not chat or re.search(r"[\x00\ud800-\udfff]", chat) or "source" not in data
                or any(type(n) is not int or not 0 <= n < 2**63 for n in (message, block, revision))):
            return problem(400, "无效的组件编辑请求。")
        if source is not None and (not isinstance(source, str) or not source.strip()
                                   or re.search(r"[\x00\ud800-\udfff]", source) or len(source.encode()) > COMPONENT_LIMIT):
            return problem(400, "组件内容必须为非空文字，最长 512 KiB。")
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            row = self.db.execute("""
                SELECT m.role,m.status,m.body,s.trashed,
                       (SELECT coalesce(sum(changes),0) FROM component_edits WHERE message=m.id) AS revision
                FROM messages m JOIN chat_state s ON s.chat=m.chat WHERE m.chat=? AND m.id=?""",
                (chat, message)).fetchone()
            if not row:
                return problem(404, "未找到这条消息。")
            if row["trashed"] or row["role"] != "assistant" or row["status"] != "done":
                return problem(409, "这条消息当前不可编辑。")
            if row["revision"] != revision:
                return problem(409, "这条回复已在其他地方修改，请重新打开组件后再编辑。")
            if not valid_component(row["body"], block, source):
                return problem(400, "组件位置或代码围栏无效。")
            # Restoring clears the override but still advances the message version.
            self.db.execute("""
                INSERT INTO component_edits(message,block,source,changes) VALUES(?,?,?,1)
                ON CONFLICT(message,block) DO UPDATE SET source=excluded.source,changes=changes+1""",
                (message, block, source))
        return web.json_response({"revision": revision + 1})

    def progress(self, message, block, version, data=None):
        if len(version) > 64:
            return problem(400, "组件版本无效")
        with self.db:
            if data is not None:
                self.db.execute("BEGIN IMMEDIATE")
            row = self.db.execute("""
                SELECT m.body,s.trashed,e.source,p.state,p.version,coalesce(p.revision,0) AS revision
                FROM messages m JOIN chat_state s ON s.chat=m.chat
                LEFT JOIN component_edits e ON e.message=m.id AND e.block=?
                LEFT JOIN live_progress p ON p.message=m.id AND p.block=?
                WHERE m.id=? AND m.role='assistant' AND m.status='done'""", (block, block, message)).fetchone()
            found = row and component_at(row["body"], block)
            if not found or not re.fullmatch("sketch-live|sketch-x-[a-z][a-z0-9-]{0,39}", found[0]):
                return problem(404, "未找到交互组件")
            # Style edits don't invalidate a model. New code, fields or plugin versions do.
            source = re.sub(r"(?im)^\s*@style\s*[:：].*$", "", row["source"] or found[2]).strip()
            key = digest(version + "\n" + source)
            rev = row["revision"]
            if data is None:
                state = json.loads(row["state"]) if key == row["version"] else None
                return web.json_response({"revision": rev, "key": key, "state": state})
            if row["trashed"] or data.get("revision") != rev or data.get("key") != key:
                return problem(409, "作品或进度已更新，请重新打开")
            try:
                state = json.dumps(data.get("state"), allow_nan=False, ensure_ascii=False)
                if not isinstance(data.get("state"), dict) or len(state.encode()) > 16384:
                    raise ValueError
            except (ValueError, RecursionError):
                return problem(400, "进度需为 16 KiB 内的 JSON 对象")
            self.db.execute("INSERT OR REPLACE INTO live_progress VALUES(?,?,?,?,?)",
                            (message, block, key, state, rev + 1))
        return web.json_response({"revision": rev + 1})

    def preview(self, name):
        # Metadata and a small local WebP only. Never parse or execute the asset here.
        result = {}
        if not self.live.is_symlink():
            meta = self.live / (name + ".json")
            image = self.live / (name + ".webp")
            try:
                if not meta.is_symlink() and meta.is_file() and meta.stat().st_size <= 4096:
                    fields = json.loads(meta.read_text(encoding="utf-8"))
                    if isinstance(fields, dict):
                        for k in ("title", "description", "version"):
                            if isinstance(fields.get(k), str):
                                result[k] = fields[k][:64]
                if not image.is_symlink() and image.is_file() and image.stat().st_size <= 200000:
                    result["cover"] = "data:image/webp;base64," + base64.b64encode(image.read_bytes()).decode()
            except (ValueError, OSError, RecursionError):
                pass
        return web.json_response(result)

    def receipt(self, data):
        rid = data.get("request_id")
        if not valid_request_id(rid):
            return problem(400, "消息编号无效，请刷新。")
        row = self.db.execute("SELECT chat FROM messages WHERE request_id=?", (rid,)).fetchone()
        return web.json_response({"chat_id": row["chat"] if row else None})

    async def send(self, req):
        data = await req.json()
        body, chat, rid = (data.get(k) for k in ("body", "chat_id", "request_id"))
        if not isinstance(body, str) or not body.strip() or "\0" in body or len(body.encode()) > 64000:
            return problem(400, "消息需为非空文字，最长 64 KB。")
        if not valid_request_id(rid):
            return problem(400, "消息编号无效，请刷新。")
        old = self.db.execute("SELECT chat,body FROM messages WHERE request_id=?", (rid,)).fetchone()
        if old:
            if old["body"] != body or chat not in (None, old["chat"]):
                return problem(409, "消息编号已使用。")
            return web.json_response({"chat_id": old["chat"]})
        if len(self.jobs) >= 3:
            return problem(429, "Hermes 有多条消息正在处理，请稍后重试。")
        with self.db:
            if chat is None:
                folder = data.get("folder_id")
                if not self.valid_folder(folder):
                    return problem(404, "分类不存在，请刷新。")
                chat = secrets.token_hex(12)
                title = " ".join(body.strip().split())[:24]
                self.db.execute("INSERT INTO chats VALUES (?,?,NULL)", (chat, title))
                self.db.execute("INSERT INTO chat_state(chat,folder_id) VALUES (?,?)", (chat, folder))
            else:
                if not isinstance(chat, str):
                    return problem(400, "无效会话。")
                row = self.db.execute("SELECT trashed,archived FROM chat_state WHERE chat=?", (chat,)).fetchone()
                if not row:
                    return problem(404, "会话不存在，请新建聊天。")
                if row["trashed"]:
                    return problem(409, "请先从回收站恢复会话。")
                if self.db.execute("SELECT 1 FROM messages WHERE chat=? AND status='pending'", (chat,)).fetchone():
                    return problem(409, "这段会话正在回复，请稍候。")
                if row["archived"]:
                    self.db.execute("UPDATE chat_state SET archived=0 WHERE chat=?", (chat,))
            self.db.execute("INSERT INTO messages VALUES(NULL,?,'user',?,?,'done',?)", (chat, body, now(), rid))
            msg = self.db.execute("INSERT INTO messages VALUES(NULL,?,'assistant','',?,'pending',NULL)",
                                  (chat, now())).lastrowid
        job = asyncio.create_task(self.reply(chat, msg, rid, body))
        self.jobs.add(job)
        job.add_done_callback(self.jobs.discard)
        return web.json_response({"chat_id": chat}, status=202)

    async def reply(self, chat, msg, rid, body):
        status = "error"
        try:
            session, text = await self.ask(body, chat, rid)
            status = "done"
        except asyncio.TimeoutError:
            text = "Hermes 等待超时，请稍后重试。"
        except hermes.ReplyError as e:
            text = str(e)
        except Exception as e:
            logging.error("Hermes bridge: %s", type(e).__name__)
            text = "暂时无法连接 Hermes，请稍后重试。"
        with self.db:
            self.db.execute("UPDATE messages SET status=?,body=?,created=? WHERE id=?", (status, text, now(), msg))
            if status == "done":
                self.db.execute("UPDATE chats SET session=? WHERE id=?", (session, chat))

    async def handle(self, req):
        path = req.path
        # Select authentication by the local listening address, never by forwarded headers.
        public = self.access_bind is not None and req.transport.get_extra_info("sockname")[0] == self.access_bind
        if public:
            if req.headers.get("Host") != self.access_host or not await self.access.allowed(
                    req.headers.get("Cf-Access-Jwt-Assertion")):
                return problem(403, "请通过 Cloudflare Access 登录。")
            if path in ("/pair", "/api/login", "/api/pair", "/api/logout"):
                return problem(404, "未找到页面。")
            origin = "https://" + self.access_host
            if req.method == "POST" and req.headers.get("Origin") != origin:
                return problem(403, "请从聊天页面访问。")
        else:
            if req.headers.get("Host") != self.host or not req.remote:
                return problem(403, "访问地址不正确。")
            if not (ipaddress.ip_address(req.remote).is_loopback or ipaddress.ip_address(req.remote) in PRIVATE):
                return problem(403, "请使用个人网络。")
            origin = self.url
        if req.method == "GET":
            if path == LIVE_FRAME:
                # A fixed bootstrap only. No user content is ever served as HTML.
                return web.FileResponse(STATIC / "live-frame.html")
            if path in self.assets:
                raw, zipped, key = self.assets[path]
                etag = f'W/"{key}"'
                headers = {"Vary": "Accept-Encoding", "ETag": etag, "Cache-Control": "private, no-cache"}
                if req.headers.get("If-None-Match") == etag:
                    return web.Response(status=304, headers=headers)
                if "gzip" in req.headers.get("Accept-Encoding", ""):
                    headers["Content-Encoding"] = "gzip"
                    raw = zipped
                return web.Response(body=raw, headers=headers,
                                    content_type="text/javascript" if path.endswith(".js") else "text/css")
            if path in ("/icon.png", "/icon-192.png", "/sw.js", "/manifest.webmanifest"):
                return web.FileResponse(STATIC / path[1:])
            if path in ("/", "/pair"):
                req["frame_origin"] = origin
                return web.FileResponse(STATIC / ("index.html" if path == "/" and (public or self.authenticated(req))
                                                   else "access.html"))
        if req.headers.get("X-Crisp") != "1" or req.headers.get("Origin", origin) != origin:
            return problem(403, "请从聊天页面访问。")
        if req.method == "POST":
            if req.content_type != "application/json":
                return problem(400, "需要 JSON。")
            if path == "/api/component":
                # Leave room for JSON escapes around a 512 KiB component.
                req = req.clone(client_max_size=2 * COMPONENT_LIMIT + 4096)
            if path == "/api/addons":
                req = req.clone(client_max_size=addons.REQUEST_LIMIT)
            try:
                if not isinstance(await req.json(), dict):
                    return problem(400, "无效请求。")
            except (UnicodeError, ValueError):
                return problem(400, "无效请求。")
            if path == "/api/login":
                return await self.login(req)
        if path == "/api/device" and req.method == "GET":
            if public:
                return web.json_response({"mac": False, "logged": True, "access": True})
            return web.json_response({"mac": req.remote == self.owner, "logged": self.authenticated(req)})
        if not public and not self.authenticated(req):
            return problem(401, "请先登录。")
        if path == "/api/addons" or path.startswith("/api/addons/"):
            if req.method == "POST" and public:
                return problem(403, "请从私网打开聊天，在已配对的设备上管理组件")
            return await addons.handle(req, self.addons)
        match = re.fullmatch(r"/api/progress/([0-9]{1,18})/([0-9]{1,8})", path)
        if match and req.method in ("GET", "POST"):
            return self.progress(int(match[1]), int(match[2]), req.query.get("v", ""),
                                 await req.json() if req.method == "POST" else None)
        if req.method == "GET":
            if re.fullmatch(r"/api/live-preview/[a-z0-9][a-z0-9_-]{0,63}", path):
                return self.preview(path.rsplit("/", 1)[1])
            if re.fullmatch(r"/api/live/[a-z0-9][a-z0-9_-]{0,63}", path):
                asset = self.live / (path.rsplit("/", 1)[1] + ".html")
                if self.live.is_symlink() or asset.is_symlink() or not asset.is_file():
                    return problem(404, "未登记这个 Live 资源")
                if asset.stat().st_size > 12 * 1024 * 1024:
                    return problem(413, "Live 资源超过 12 MiB")
                return web.json_response({"html": await asyncio.to_thread(asset.read_text, encoding="utf-8")})
            if path == "/api/chats":
                return self.chats()
            if path == "/api/search":
                return self.search(req.query.get("q", ""))
            if path.startswith("/api/chats/"):
                return self.detail(path.split("/")[-1])
        if req.method == "POST":
            if path == "/api/pair":
                return self.pair(req)
            if path == "/api/messages":
                return await self.send(req)
            if path == "/api/component":
                return self.component(await req.json())
            if path == "/api/receipt":
                return self.receipt(await req.json())
            if path == "/api/manage":
                return self.manage(await req.json())
            if path == "/api/folders":
                return self.folders(await req.json())
            if path == "/api/logout":
                with self.db:
                    self.db.execute("DELETE FROM devices WHERE key=?", (digest(req.cookies[COOKIE]),))
                if req.remote == self.owner:
                    self.code = None
                response = web.json_response({"ok": True})
                response.del_cookie(COOKIE)
                return response
        return problem(404, "未找到页面。")

    async def cleanup(self, app):
        jobs = list(self.jobs)
        for job in jobs:
            job.cancel()
        await asyncio.gather(*jobs, return_exceptions=True)
        self.db.close()

    def application(self):
        app = web.Application(client_max_size=256 * 1024)
        app.on_cleanup.append(self.cleanup)
        app.on_response_prepare.append(headers)
        app.router.add_route("*", "/{path:.*}", self.handle)
        return app


async def headers(req, response):
    response.headers.setdefault("Cache-Control", "private, no-store")
    response.headers.update({"X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer"})
    if req.path == LIVE_FRAME and response.status == 200:
        response.headers.update({"Content-Security-Policy": LIVE_CSP,
                                 "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), clipboard-read=(), clipboard-write=()",
                                 "X-DNS-Prefetch-Control": "off"})
    else:
        # Use only the server's verified origin, never a forwarded Host header.
        policy = CSP
        if "frame_origin" in req:
            policy += "; frame-src " + req["frame_origin"] + LIVE_FRAME
        response.headers.update({"Content-Security-Policy": policy, "X-Frame-Options": "DENY"})


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8417)
    parser.add_argument("--owner", "--mac", dest="owner", default="127.0.0.1",
                        help="可直接登录并生成配对码的电脑 IPv4 地址")
    parser.add_argument("--state", required=True, type=Path)
    parser.add_argument("--access", nargs=5, metavar=("BRIDGE_IP", "HOST", "TEAM", "AUD", "EMAIL"))
    args = parser.parse_args()
    for ip in [args.bind, args.owner]:
        address = ipaddress.ip_address(ip)
        if address.version != 4 or not (address.is_loopback or address in PRIVATE):
            parser.error("只能使用本机或 Tailscale IPv4 地址")
    channel = Channel(args.state, args.bind, args.port, args.owner)
    hosts = [args.bind]
    if args.access:
        from cf_access import Access
        bridge, channel.access_host, team, audience, email = args.access
        if not ipaddress.IPv4Address(bridge).is_private or bridge == args.bind or bridge == "0.0.0.0":
            parser.error("Cloudflare 入口须独立绑定 NAS 的本地网桥地址")
        channel.access_bind = bridge
        channel.access = Access(team, audience, email)
        hosts.append(bridge)
    web.run_app(channel.application(), host=hosts, port=args.port, access_log=None)
