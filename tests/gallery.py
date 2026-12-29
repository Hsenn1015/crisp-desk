"""Rebuild the offline gallery from plugin snapshots and live Crisp Desk renderers."""
import json
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parent
sys.path.insert(0, str(root))
from scripts.publish import reader_assets
read = lambda f: f.read_text(encoding="utf-8")
plugin = json.loads(read(here / 'preview-plugin.json'))
diagrams = json.loads(read(here / 'preview-mermaid.json'))
guide = read(root / "references/components.md")
examples = {k: (title,body.strip()) for title,k,body in re.findall(
    r'^## ([^\n]+) · ([a-z-]+)\n(.*?)(?=^## |\Z)',guide,re.M|re.S)}
examples.pop('sketch-live')  # Chat only, no matching Obsidian component.
plugin['items'] = diagrams + plugin['items']
assert len(plugin['items'])==41
for item in plugin['items']:
    _,item['desk']=examples.pop(item['lang'])
# Crisp-only charts have live Markdown examples and no Obsidian snapshot.
assert len(examples)==16
for lang,(title,body) in examples.items():
    plugin['items'].append(dict(lang=lang,title=title,desk=body))
plugin['deskCSS'],renderer = reader_assets()
data = json.dumps(plugin,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
template = read(here/'gallery.html')
output = root/'交付/全部组件预览.html'
output.parent.mkdir(exist_ok=True)
output.write_text(template.replace('@@RENDERER@@',renderer).replace('@@DATA@@',data),encoding='utf-8')
print(output)
