"""Store one private Hermes delivery and prepare its single-message attachment."""
import argparse
import base64
import hashlib
import html
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import re
import sys
import tempfile
from uuid import uuid4

ASSETS = Path(__file__).resolve().parents[1] / "assets"
HOME = Path(os.environ.get("HERMES_HOME") or "~/.hermes").expanduser().resolve()
MAIL = HOME / "crisp-desk" / "messages"
DOCS = HOME / "cache" / "documents"
LIMIT = 512 * 1024
MODULES = ("travel", "charts", "blocks", "cards", "plots", "canvas", "diagrams", "data-charts", "engineering")


def reader_assets():
    def join(names, suffix):
        return "\n".join((ASSETS / (name + suffix)).read_text(encoding="utf-8") for name in names)
    return join(("theme", *MODULES), ".css"), join(("widgets", *MODULES, "reader"), ".js")


def page(messages, inbox=False):
    if not inbox and len(messages) != 1:
        raise ValueError("附件仅允许一条消息")
    style, reader = reader_assets()
    # Only offline pages use the local editor. The chat service saves edits via its own API.
    style += "\n" + Path(__file__).with_name("t3_editor.css").read_text(encoding="utf-8")
    scripts = [Path(__file__).with_name("t3_fields.js"), Path(__file__).with_name("t3_editor.js"), ASSETS / "desk.js"]
    script = reader + "\n" + "\n".join(path.read_text(encoding="utf-8") for path in scripts)
    values = {
        "STYLE": style,
        "SCRIPT": script,
        "HASH": base64.b64encode(hashlib.sha256(script.encode()).digest()).decode(),
        "PLAIN": html.escape(messages[0]["body"]) if messages else "收件箱为空",
        "DATA": json.dumps(dict(inbox=inbox, messages=messages), ensure_ascii=False).replace("<", "\\u003c"),
    }
    return re.sub(r"@@([A-Z]+)@@", lambda match: values[match[1]], (ASSETS / "desk.html").read_text(encoding="utf-8"))


def save(path, content):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(content.encode("utf-8"))
            tmp.close()
            os.replace(tmp.name, path)
        finally:
            if os.path.exists(tmp.name):
                os.unlink(tmp.name)


def publish(body, kind, markdown=False):
    stamp = datetime.now(timezone.utc)
    name = stamp.strftime("Crisp-%Y%m%dT%H%M%S%fZ-") + uuid4().hex[:10] + "-" + kind
    message = dict(date=stamp.isoformat(), kind=kind, body=body)
    attachment = DOCS / (name + (".md" if markdown else ".html"))
    save(attachment, body if markdown else page([message]))
    save(MAIL / (name + ".md"), body)
    return attachment


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=["message", "report"])
    parser.add_argument("--markdown", action="store_true", help="Send the source .md instead of HTML")
    args = parser.parse_args()
    data = sys.stdin.buffer.read(LIMIT + 1)
    if not data.strip() or len(data) > LIMIT or b"\x00" in data:
        parser.error("需要非空的 UTF-8 Markdown，单条不超过 512 KiB")
    print("MEDIA:" + str(publish(data.decode("utf-8"), args.kind, args.markdown)))
