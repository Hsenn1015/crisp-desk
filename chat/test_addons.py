"""Exercise the authenticated handler with isolated local folders and no running gateway."""
import asyncio
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock

if __package__:
    from . import addons
else:
    import addons


CARD = {"id": "study-2", "name": "学习卡", "fields": {"课程": "物理", "目标": ""}}
HTML = "<!doctype html><html><body>交互演示</body></html>"


class AddonTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "components"

    async def api(self, suffix="", data=None, status=200):
        req = SimpleNamespace(method="GET" if data is None else "POST",
                              path="/api/addons" + suffix, json=AsyncMock(return_value=data))
        response = await addons.handle(req, self.root)
        result = json.loads(response.text)
        self.assertEqual(response.status, status, result)
        if status != 200:
            self.assertTrue(result["error"])
        return result

    async def test_install_toggle_and_reenable(self):
        self.assertEqual(await self.api(), {"items": [], "errors": []})
        self.assertEqual(await self.api(data=dict(action="install", item=CARD)), {"ok": True})
        meta = dict(CARD, description="", version="1.0.0", interactive=False, enabled=True)
        self.assertEqual(await self.api(), {"items": [meta], "errors": []})
        await self.api(data=dict(action="install", item=dict(CARD, name="替换")), status=409)
        for enabled in (False, False, True, True):
            await self.api(data=dict(action="enable" if enabled else "disable", id="study-2"))
            self.assertEqual((await self.api())["items"], [dict(meta, enabled=enabled)])
            result = await self.api("/study-2", status=200 if enabled else 404)
            info = {"fence":"sketch-x-study-2","name":"学习卡","fields":["课程","目标"]}
            self.assertEqual(addons.agent_catalog(self.root), [info] if enabled else [])
            if enabled:
                self.assertEqual(result["item"], dict(meta, html=""))

    async def test_interactive_drop_and_refresh(self):
        folder = self.root / CARD["id"]
        folder.mkdir(parents=True)
        (folder / "manifest.json").write_text(json.dumps(CARD))
        self.assertFalse((await self.api())["items"][0]["interactive"])
        (folder / "index.html").write_text(HTML)
        meta = (await self.api())["items"][0]
        self.assertTrue(meta["interactive"])
        self.assertNotIn("html", meta)
        self.assertEqual((await self.api("/study-2"))["item"]["html"], HTML)
        item = dict(CARD, id="second", html=HTML, version="2.0.1")
        await self.api(data=dict(action="install", item=item))
        self.assertEqual((await self.api("/second"))["item"]["html"], HTML)
        (folder / "index.html").write_text("x" * (addons.HTML_LIMIT + 1))
        result = await self.api()
        self.assertEqual([m["id"] for m in result["items"]], ["second"])
        self.assertEqual(len(result["errors"]), 1)

    async def test_validation_and_boundaries(self):
        for change in (dict(id="../oops"), dict(id="wat/ever"), dict(name=" "), dict(version="v1"),
                       dict(fields={}), dict(fields={"课程": 12}), dict(fields={"A": "a\nb"}),
                       dict(fields={"__proto__": "x"}), dict(fields={"A:B": ""}),
                       dict(fields={str(k): "" for k in range(17)}),
                       dict(html="<script>1</script>"), dict(html=HTML+"x"*addons.HTML_LIMIT)):
            with self.subTest(change=list(change)):
                await self.api(data=dict(action="install", item=dict(CARD, **change)), status=400)
        await self.api(data={"action": "delete"}, status=400)
        await self.api("/study-2", data={"action": "enable"}, status=405)
        await self.api("/../oops", status=400)
        await self.api("/absent", status=404)
        self.assertEqual(await self.api(), {"items": [], "errors": []})

    async def test_bad_plugin_cannot_hide_other_cards_or_follow_links(self):
        await self.api(data=dict(action="install", item=CARD))
        outside = self.root.parent / "other"
        outside.mkdir()
        path = outside / "manifest.json"
        path.write_text(json.dumps(dict(CARD, id="linked")))
        (self.root / "linked").symlink_to(outside, target_is_directory=True)
        for key in ("bad", "wrong", "manifest", "page", "marker"):
            folder = self.root / key
            folder.mkdir()
            file = folder / "manifest.json"
            if key == "bad":
                file.write_text("! Invalid")
            elif key == "wrong":
                file.write_text(json.dumps(CARD))
            elif key == "manifest":
                file.symlink_to(path)
            else:
                file.write_text(json.dumps(dict(CARD, id=key)))
                (folder / ("index.html" if key == "page" else ".disabled")).symlink_to(path)
            await self.api("/"+key, status=400)
        await self.api(data=dict(action="install", item=dict(CARD, id="linked")), status=409)
        await self.api(data=dict(action="disable", id="linked"), status=404)
        result = await self.api()
        self.assertEqual(len(result["errors"]), 6)
        self.assertEqual([m["id"] for m in result["items"]], ["study-2"])
        self.assertEqual(sorted(outside.iterdir()), [path])

    async def test_symlinked_registry_cannot_receive_writes(self):
        target = self.root.parent / "other"
        target.mkdir()
        self.root.symlink_to(target, target_is_directory=True)
        await self.api(data=dict(action="install", item=CARD), status=404)
        self.assertEqual(list(target.iterdir()), [])

    async def test_simultaneous_install_is_exclusive(self):
        def request(name):
            post = dict(action="install", item=dict(CARD, name=name))
            req = SimpleNamespace(method="POST", path="/api/addons", json=AsyncMock(return_value=post))
            return addons.handle(req, self.root)
        replies = await asyncio.gather(request("甲"), request("乙"))
        self.assertEqual(sorted(r.status for r in replies), [200, 409])
        self.assertEqual((await self.api("/study-2"))["item"]["name"],
                         "甲" if replies[0].status == 200 else "乙")
