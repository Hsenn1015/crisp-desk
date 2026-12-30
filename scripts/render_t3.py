"""Render one Crisp Markdown message as a self-contained T3 HTML visual."""
import argparse
import html
import json
from pathlib import Path
import re
import sys
import tempfile

from publish import reader_assets

PREFERENCES = Path.home() / ".config/crisp-desk/t3-reading.json"


def valid_style(data):
    return (isinstance(data, dict) and set(data) == {"text", "card", "leading", "report"}
            and all(type(data[k]) is int and 14 <= data[k] <= 24 for k in ("text", "card"))
            and type(data["leading"]) in (float, int) and 1.4 <= data["leading"] <= 2.2
            and round(data["leading"], 1) == data["leading"] and isinstance(data["report"], bool))


def reading_style():
    try:
        data = json.loads(PREFERENCES.read_text(encoding="utf-8"))
        return data if valid_style(data) else {}
    except (OSError, ValueError):
        return {}


def render(markdown, *, panel=False):
    css, js = reader_assets()
    eol = "crlf" if "\r\n" in markdown else "lf"

    def asset(name):
        return Path(__file__).with_name(name).read_text(encoding="utf-8")

    css += "\n" + asset("t3_editor.css")
    if re.search(r"^\s*(?:`{3,}|~{3,})\s*(?:sketch-|mermaid)", markdown, re.M):
        js += "\n" + asset("t3_fields.js")
    js += "\n" + asset("t3_editor.js")
    # T3 sizes the frame to content and rejects viewport-height units even
    # in inactive rules (inbox shell, photo viewer and diagrams).
    css = re.sub(r"(?:max-)?height:\s*[^;{}]*\d(?:d?vh)\b[^;{}]*;?", "", css)
    return f"""<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{'Crisp · 全局阅读样式' if panel else 'Crisp Sketch'}</title>
<style>{css}
html {{padding:8px}}
html:has(#t3-theme) {{padding-inline:0}}
body {{background:transparent}}
#read,body.narrow #read {{margin:0;width:100%;padding:0}}
#read > :first-child {{margin-top:0}}
#read > :last-child {{margin-bottom:0}}
</style></head>
<body>
{asset('t3_panel.html') if panel else ''}
<article id="read" class="markdown-rendered"></article>
<template id="source" data-eol="{eol}">{html.escape(markdown, quote=False)}</template>
<script>
{js}
const compact = matchMedia('(max-width:610px)')
const prefersDark = matchMedia('(prefers-color-scheme:dark)')
function syncAppearance() {{
  const scheme = getComputedStyle(document.documentElement).colorScheme
  const dark = scheme === 'dark' || (scheme !== 'light' && prefersDark.matches)
  document.body.classList.toggle('theme-dark', dark)
  document.body.classList.toggle('theme-light', !dark)
  document.body.classList.toggle('narrow', compact.matches)
}}
syncAppearance()
compact.addEventListener('change', syncAppearance)
prefersDark.addEventListener('change', syncAppearance)
const theme = document.getElementById('t3-theme')
if (theme) new MutationObserver(syncAppearance).observe(theme, {{childList:true, subtree:true, characterData:true}})
t3Editor(el('source').content.textContent, el('read'), null, {json.dumps(reading_style())}{', configurePanel' if panel else ''})
</script></body></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("markdown", type=Path, nargs="?", help="UTF-8 Markdown file (default stdin)")
    args = parser.parse_args()
    body = (args.markdown.read_bytes() if args.markdown else sys.stdin.buffer.read()).decode("utf-8")
    if not body.strip() or "\0" in body:
        parser.error("需要非空的 UTF-8 Markdown")
    page = render(body)
    with tempfile.NamedTemporaryFile("w", prefix="crisp-t3-", suffix=".html", encoding="utf-8", delete=False) as out:
        out.write(page)
    print(out.name)
