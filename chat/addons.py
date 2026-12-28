"""Private, file-backed components. The registry only handles data, never code."""
import asyncio
import json
import os
import re
import stat
from contextlib import contextmanager
from pathlib import Path

from aiohttp import web

HTML_LIMIT = 1024 * 1024
REQUEST_LIMIT = 2 * HTML_LIMIT + 128 * 1024  # JSON escaping and metadata
IDENTIFIER = re.compile(r"[a-z][a-z0-9-]{0,39}")


class Invalid(Exception):
    pass


def identifier(value):
    if not isinstance(value, str) or not IDENTIFIER.fullmatch(value):
        raise Invalid("组件 ID 应以小写字母开头，只用小写字母、数字和短横线，最多 40 位。")
    return value


def line(value, limit, label):
    if not isinstance(value, str) or len(value) > limit or not value.isprintable():
        raise Invalid(f"{label}应为不超过 {limit} 字的单行文字。")
    return value.strip()


def validate(data):
    if not isinstance(data, dict):
        raise Invalid("组件清单需要 JSON 对象。")
    key = identifier(data.get("id"))
    name = line(data.get("name"), 48, "名称")
    description = line(data.get("description", ""), 180, "说明")
    version = line(data.get("version", "1.0.0"), 32, "版本")
    if not name or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise Invalid("请填写组件名称和版本号，例如 1.0.0。")
    fields = data.get("fields")
    if not isinstance(fields, dict) or not 1 <= len(fields) <= 16:
        raise Invalid("fields 需要 1 至 16 个字段和对应的默认文字。")
    defaults = {}
    for label, value in fields.items():
        if (not re.fullmatch(r"[\u3400-\u4dbf\u4e00-\u9fffA-Za-z0-9 _-]{1,24}", label) or label != label.strip()
                or label in {"__proto__", "constructor", "prototype"}):
            raise Invalid("字段名请用中文、英文字母、数字、空格、短横线或下划线，最多 24 字。")
        defaults[label] = line(value, 500, label + "的默认值")
    html = data.get("html", "")
    if not isinstance(html, str) or re.search(r"[\0\ud800-\udfff]", html):
        raise Invalid("请提供 UTF-8 编码的 HTML 文档。")
    if len(html.encode()) > HTML_LIMIT:
        raise Invalid("交互页面不能超过 1 MiB。")
    if html and not re.match(r"\s*(?:<!doctype\s+html\s*>|<html\b)", html, re.I):
        raise Invalid("请提供完整的单文件 HTML 文档。")
    return dict(id=key, name=name, version=version, description=description, fields=defaults, html=html)


# Keep all user-controlled names relative to open, non-symlink directories.
@contextmanager
def directory(path, parent=None):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    try:
        yield fd
    finally:
        os.close(fd)


def read(folder, name, limit):
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=folder)
    with os.fdopen(fd, "rb") as file:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise Invalid("组件内只允许普通文件。")
        raw = file.read(limit + 1)
    if len(raw) > limit:
        raise Invalid(name + " 文件过大。")
    return raw.decode("utf-8-sig")


def load(folder, key):
    try:
        files = os.listdir(folder)
        data = json.loads(read(folder, "manifest.json", REQUEST_LIMIT))
        if "index.html" in files and isinstance(data, dict):
            if data.get("html"):
                raise Invalid("请只保留 html 或 index.html 中的一份。")
            data["html"] = read(folder, "index.html", HTML_LIMIT)
        item = validate(data)
        if item["id"] != key:
            raise Invalid("组件 ID 与文件夹名不一致。")
        if ".disabled" in files:
            read(folder, ".disabled", 0)
        return dict(item, interactive=bool(item["html"]), enabled=".disabled" not in files)
    except (OSError, ValueError, RecursionError):
        raise Invalid("请检查 manifest.json、文件编码和权限。") from None


def catalog(folder: Path):
    items, errors = [], []
    try:
        with directory(folder) as root:
            for key in sorted(os.listdir(root)):
                if key.startswith("."):
                    continue
                try:
                    with directory(identifier(key), root) as addon:
                        item = load(addon, key)
                    del item["html"]
                    items.append(item)
                except Invalid as exc:
                    errors.append(f"{key} · {exc}")
                except OSError:
                    errors.append(f"{key} · 请确认组件是可读的普通文件夹。")
    except FileNotFoundError:
        pass  # Empty on first use.
    except OSError:
        errors.append("组件目录不可用。")
    return {"items": items, "errors": errors}


def install(root, data):
    item = validate(data)
    key = item["id"]
    raw = json.dumps(item, ensure_ascii=False, indent=2).encode()
    os.mkdir(key, mode=0o700, dir_fd=root)  # Exclusive reservation, even for simultaneous installs.
    with directory(key, root) as addon:
        fd = os.open("manifest.json", os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600, dir_fd=addon)
        with os.fdopen(fd, "wb") as file:
            file.write(raw)


def dispatch(folder, path, data):
    if data is None and path == "/api/addons":
        return catalog(folder)
    if data is not None:
        action = data.get("action")
        if action == "install":
            folder.mkdir(mode=0o700, exist_ok=True)
            with directory(folder) as root:
                install(root, data.get("item"))
            return {"ok": True}
        if action not in ("enable", "disable"):
            raise Invalid("不支持的组件操作。")
        key = identifier(data.get("id"))
    else:
        key = identifier(path.removeprefix("/api/addons/"))
    with directory(folder) as root, directory(key, root) as addon:
        item = load(addon, key)
        if data is None:
            if not item["enabled"]:
                raise FileNotFoundError
            return {"item": item}
        if action == "enable" and not item["enabled"]:
            os.unlink(".disabled", dir_fd=addon)
        elif action == "disable" and item["enabled"]:
            os.close(os.open(".disabled", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600, dir_fd=addon))
        return {"ok": True}


async def handle(req, folder: Path):
    if req.method != "GET" and not (req.method == "POST" and req.path == "/api/addons"):
        return web.json_response({"error": "不支持该操作。"}, status=405)
    try:
        data = await req.json() if req.method == "POST" else None
        if req.method == "POST" and not isinstance(data, dict):
            raise Invalid("请提供组件操作。")
        result = await asyncio.to_thread(dispatch, folder, req.path, data)
        return web.json_response(result)
    except Invalid as exc:
        return web.json_response({"error": str(exc)}, status=400)
    except FileExistsError:
        return web.json_response({"error": "组件已存在，请换一个 ID。"}, status=409)
    except (FileNotFoundError, NotADirectoryError):
        return web.json_response({"error": "组件不存在或已停用。"}, status=404)
    except OSError:
        return web.json_response({"error": "组件目录读写失败。"}, status=500)


def agent_catalog(folder):
    # Only field names and identities are needed for Hermes to compose a reply.
    return [{"fence": "sketch-x-" + item["id"], "name": item["name"], "fields": list(item["fields"])}
            for item in catalog(folder)["items"] if item["enabled"]]


if __name__ == "__main__":
    folder = Path.home() / ".local/share/crisp-chat/state/components"
    print(json.dumps(agent_catalog(folder), ensure_ascii=False))
