"""Offline HTTP regressions. Neither the real database nor Hermes is used."""
import asyncio
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from aiohttp.test_utils import TestClient, TestServer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from server import Channel


class ChannelTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        sandbox = tempfile.TemporaryDirectory()
        self.addCleanup(sandbox.cleanup)
        self.state = Path(sandbox.name)
        self.ask = AsyncMock()
        await self.start()

    async def start(self):
        self.channel = Channel(self.state, "127.0.0.1", 8417, "127.0.0.1", ask=self.ask)
        headers = {"Host": self.channel.host, "Origin": self.channel.url, "X-Crisp": "1"}
        self.client = TestClient(TestServer(self.channel.application()), headers=headers)
        self.addAsyncCleanup(self.client.close)
        await self.client.start_server()

    async def api(self, path, data=None, status=200):
        method = "GET" if data is None else "POST"
        async with self.client.request(method, "/api/" + path, json=data) as response:
            result = await response.json()
            self.assertEqual(response.status, status, result)
            return result

    async def send(self, body, chat=None, rid=None, status=202):
        payload = dict(body=body, chat_id=chat, request_id=rid or uuid4().hex)
        result = await self.api("messages", payload, status)
        return result.get("chat_id")

    async def history(self, chat):
        await asyncio.gather(*self.channel.jobs)
        return (await self.api("chats/" + chat))["messages"]

    async def test_live_isolation(self):
        self.channel.live.mkdir()
        html = "<html><body>example</body></html>"
        asset = self.channel.live / "sample.html"
        asset.write_text(html)
        (self.channel.live / "link.html").symlink_to(asset)
        await self.api("live/sample", status=401)
        await self.api("login", {"mac": True})
        self.assertEqual((await self.api("live/sample"))["html"], html)
        for invalid in ("missing", "link", "sample.html", "sample/other"):
            await self.api("live/"+invalid, status=404)
        async with self.client.get("/") as page:
            policy = page.headers["Content-Security-Policy"]
            self.assertIn("script-src 'self';", policy)
            self.assertIn("frame-src "+self.channel.url+"/live-frame.html", policy)
            self.assertEqual(page.headers["X-Frame-Options"], "DENY")
        async with self.client.get("/live-frame.html") as frame:
            policy = frame.headers["Content-Security-Policy"]
            for value in ("sandbox allow-scripts;", "connect-src 'none'", "frame-src 'none'", "form-action 'none'"):
                self.assertIn(value, policy)
            self.assertNotIn("allow-same-origin", policy)
            self.assertNotIn(html, await frame.text())

    async def test_one_time_pairing(self):
        await self.api("addons", status=401)
        await self.api("addons", {"action":"install","item":{}}, 401)
        await self.api("live-preview/sample", status=401)
        await self.api("progress/1/0", status=401)
        await self.api("chats", status=401)
        await self.api("search?q=消息", status=401)
        await self.api("receipt", {"request_id": uuid4().hex}, 401)
        await self.api("component", {}, 401)
        await self.api("folders", {"action": "create", "name": "拒绝"}, 401)
        await self.api("manage", {"action": "pin", "ids": []}, 401)
        await self.api("pair", {}, 401)
        await self.send("拒绝", status=401)
        self.ask.assert_not_awaited()
        await self.api("login", {"mac": True})
        code = (await self.api("pair", {}))["code"]
        self.assertRegex(code, r"^[0-9]{8}$")
        self.client.session.cookie_jar.clear()
        self.channel.owner = "127.0.0.2"  # This client is now a non-owner device.
        await self.api("login", {"mac": True}, 403)
        await self.api("login", {"code": code})
        item = {"id": "study", "name": "学习", "fields": {"进度": ""}}
        await self.api("addons", {"action": "install", "item": item})
        for action in ("disable", "enable"):
            await self.api("addons", {"action": action, "id": "study"})
            self.assertEqual((await self.api("addons"))["items"][0]["enabled"], action == "enable")
        self.assertEqual((await self.api("chats"))["chats"], [])
        await self.api("pair", {}, 403)
        await self.api("logout", {})
        await self.api("addons", {"action": "disable", "id": "study"}, 401)
        await self.api("login", {"code": code}, 403)
        await self.api("chats", status=401)

    async def test_saved_progress(self):
        await self.api("login", {"mac": True})
        self.ask.return_value = ("one", "示例\n```sketch-x-book2\n书名: 手记\n```")
        chat = await self.send("查看")
        msg = (await self.history(chat))[-1]
        path = f"progress/{msg['id']}/1?v=1"
        initial = await self.api(path)
        self.assertIsNone(initial["state"])
        await self.api(path, dict(initial, state={"page": "a"*17000}), 400)
        self.assertEqual((await self.api(path, dict(initial, state={"page": 72})))["revision"], 1)
        await self.api(path, dict(initial, state={"page": 73}), 409)
        self.assertEqual((await self.api(path))["state"], {"page":72})
        self.assertIsNone((await self.api(path+"b"))["state"])
        edit = dict(chat_id=chat,message_id=msg["id"],block=1,revision=0,source="@style: w=400\n书名: 手记")
        await self.api("component",edit)
        self.assertEqual((await self.api(path))["state"], {"page":72})
        await self.api("component",dict(edit, revision=1,source="书名: 新书"))
        self.assertIsNone((await self.api(path))["state"])
        await self.api(f"progress/{msg['id']}/0",status=404)
        self.assertEqual((await self.history(chat))[-1]["body"],msg["body"])

    async def test_access_isolation_and_shared_history(self):
        await self.api("login", {"mac": True})
        self.ask.return_value = ("one", "已保存")
        chat = await self.send("私网消息")
        await self.history(chat)
        self.channel.access_bind = "127.0.0.1"
        self.channel.access_host = "chat.example.org"
        self.channel.access = AsyncMock()
        self.channel.access.allowed.side_effect = lambda token: token == "unit"
        headers = self.client.session.headers
        # Neither the private Host, trusted client IP, cookie nor spoofed headers bypass Access.
        await self.api("chats", status=403)
        headers.update({"Host": "chat.example.org", "Origin": "https://chat.example.org",
                        "X-Forwarded-For": self.channel.owner, "Cf-Access-Authenticated-User-Email": "me@example.org"})
        await self.api("chats", status=403)
        await self.send("拒绝", status=403)
        self.client.session.cookie_jar.clear()
        headers["Cf-Access-Jwt-Assertion"] = "unit"
        self.assertEqual(await self.api("device"), dict(mac=False, logged=True, access=True))
        self.assertEqual((await self.api("addons"))["items"], [])
        await self.api("addons", {"action": "disable", "id": "study"}, 403)
        await self.api("addons", {"action": "install", "item": {}}, 403)
        self.assertEqual((await self.history(chat))[-1]["body"], "已保存")
        for path in ("login", "logout", "pair"):
            await self.api(path, {"mac": True}, status=404)
        del headers["Origin"]
        await self.send("拒绝", status=403)
        await self.api("receipt", {"request_id": uuid4().hex}, 403)
        await self.api("component", {}, 403)
        await self.api("manage", {"action": "trash", "ids": [chat]}, 403)
        headers["Origin"] = "https://other.example.org"
        await self.send("拒绝", status=403)
        await self.api("folders", {"action": "create", "name": "拒绝"}, 403)
        headers["Origin"] = "https://chat.example.org"
        await self.send("手机追问", chat)
        await self.history(chat)
        self.assertEqual(self.ask.await_count, 2)
        self.assertEqual(self.ask.await_args.args[:2], ("手机追问", chat))
        del headers["Cf-Access-Jwt-Assertion"]
        await self.api("chats", status=403)
        self.channel.access_bind = None
        headers.update({"Host": self.channel.host, "Origin": self.channel.url, "Cf-Access-Jwt-Assertion": "unit"})
        await self.api("chats", status=401)

    async def test_receipt_is_read_only(self):
        await self.api("login", {"mac": True})
        rid = "a_" + "x" * 13 + "-"
        await self.api("receipt", status=404)
        for invalid in [None, 1, [], rid[:-1], rid * 5 + "a", rid + "/"]:
            await self.api("receipt", {"request_id": invalid}, 400)
        self.assertEqual(await self.api("receipt", {"request_id": rid * 5}), {"chat_id": None})
        self.ask.assert_not_awaited()
        self.ask.return_value = ("one", "答复")
        chat = await self.send("提问", rid=rid)
        await self.history(chat)
        await self.api("manage", {"action": "trash", "ids": [chat]})
        writes = self.channel.db.total_changes
        self.assertEqual(await self.api("receipt", {"request_id": rid}), {"chat_id": chat})
        self.assertEqual(self.channel.db.total_changes, writes)
        self.ask.assert_awaited_once()

    async def test_component_edits_survive_restart_and_restore_without_changing_history(self):
        original = "原文\r\n```sketch-vinyl\r\ntitle: 夜航\r\n```\r\n~~~mermaid\r\ngraph LR\r\nA --> B\r\n~~~~"
        self.ask.return_value = ("native", original)
        await self.api("login", {"mac": True})
        chat = await self.send("两张卡")
        message = (await self.history(chat))[-1]
        self.assertEqual(message["revision"], 0)
        self.assertEqual(message["edits"], {})
        self.assertEqual((await self.api("chats"))["chats"][0]["edit_version"], 0)
        edit = dict(chat_id=chat, message_id=message["id"], block=1, revision=0,
                    source="@style: w=480\ntitle: 晨光")
        self.assertEqual(await self.api("component", edit), {"revision": 1})
        await self.api("component", dict(edit, source="title: 旧设备"), 409)
        other = dict(edit, block=4, revision=1, source="%% @style: w=620\ngraph LR\nB --> C")
        self.assertEqual(await self.api("component", other), {"revision": 2})
        await self.client.close()
        await self.start()
        await self.api("login", {"mac": True})
        self.assertEqual((await self.api("chats"))["chats"][0]["edit_version"], 2)
        item = (await self.history(chat))[-1]
        self.assertEqual(item, dict(message, revision=2, edits={"1": edit["source"], "4": other["source"]}))
        self.assertEqual(await self.api("search?q=晨光"), {"ids": [chat]})
        self.assertEqual(await self.api("component", dict(edit, revision=2, source=None)), {"revision": 3})
        self.assertEqual((await self.history(chat))[-1]["edits"], {"4": other["source"]})
        self.assertEqual(await self.api("search?q=晨光"), {"ids": []})
        await self.api("component", dict(other, revision=3, source=None))
        self.assertEqual((await self.history(chat))[-1], dict(message, revision=4))
        self.assertEqual((await self.api("chats"))["chats"][0]["edit_version"], 4)
        self.ask.assert_awaited_once()

    async def test_component_edit_boundaries(self):
        original = "~~~~text\n```sketch-bar\n甲: 1\n```\n~~~~\n```sketch-bar\n乙: 2\n```\n```sketch-text\n未闭合"
        self.ask.return_value = ("native", original)
        await self.api("login", {"mac": True})
        chat = await self.send(original)
        user, reply = await self.history(chat)
        edit = dict(chat_id=chat, message_id=reply["id"], block=5, revision=0, source="丙: 3")
        await self.api("component", dict(edit, chat_id=await self.send("其他会话")), 404)
        await self.api("component", dict(edit, message_id=user["id"]), 409)
        for block in (True, -1, 0, 1, 6, 7, 8, 15):
            await self.api("component", dict(edit, block=block), 400)
        for source in ([], "", "  ", "x\0y", "甲: 4\r ```` \n正文", "a" * (512 * 1024 + 1)):
            await self.api("component", dict(edit, source=source), 400)
        await self.api("component", dict(edit, revision=False), 400)
        await self.api("component", dict(edit, message_id=1 << 64), 400)
        await self.api("component", {k: v for k, v in edit.items() if k != "source"}, 400)
        await self.api("manage", {"action": "trash", "ids": [chat]})
        await self.api("component", edit, 409)
        await self.api("manage", {"action": "restore", "ids": [chat]})
        self.assertEqual((await self.history(chat))[-1], reply)
        await self.api("component", dict(edit, source="a" * (512 * 1024)))
        self.assertEqual((await self.history(chat))[-1]["revision"], 1)

    async def test_pending_and_replay(self):
        ready = asyncio.Event()

        async def paused(body, chat, rid):
            await ready.wait()
            return "one", "答复"

        self.ask.side_effect = paused
        await self.api("login", {"mac": True})
        rid = uuid4().hex
        chat = await self.send("提问", rid=rid)
        self.assertEqual(await self.api("receipt", {"request_id": rid}), {"chat_id": chat})
        self.assertEqual(await self.send("提问", rid=rid, status=200), chat)
        await self.send("冲突", rid=rid, status=409)
        await self.send("同时追问", chat, status=409)
        pending = (await self.api("chats/" + chat))["messages"][-1]
        await self.api("component", dict(chat_id=chat, message_id=pending["id"], block=0, revision=0, source="x"), 409)
        await self.api("manage", {"action": "trash", "ids": [chat]}, 409)
        ready.set()
        self.assertEqual([m["body"] for m in await self.history(chat)], ["提问", "答复"])
        self.assertEqual(await self.send("提问", chat, rid, 200), chat)
        self.ask.assert_awaited_once_with("提问", chat, rid)

    async def test_upgrade_and_restore_preserve_history_session_and_request(self):
        self.ask.return_value = ("native", "旧回复")
        await self.api("login", {"mac": True})
        rid = uuid4().hex
        chat = await self.send("提问", rid=rid)
        before = await self.history(chat)
        # Recreate the pre-folder schema in this test's temporary database.
        self.channel.db.executescript("DROP TABLE chat_state; DROP TABLE folders;")
        await self.client.close()
        await self.start()
        await self.api("login", {"mac": True})
        initial = await self.api("chats")
        self.assertEqual(initial["folders"], [])
        item = initial["chats"][0]
        self.assertIsNone(item["folder_id"])
        for key in ("pinned", "archived", "trashed"):
            self.assertIs(item[key], False)
        for action in ("pin", "archive", "trash"):
            await self.api("manage", dict(action=action, ids=[chat]))
        await self.send("拒绝", chat, status=409)
        await self.api("manage", dict(action="rename", ids=[chat], title="拒绝"), 409)
        await self.client.close()
        await self.start()
        await self.api("login", {"mac": True})
        item = (await self.api("chats"))["chats"][0]
        for key in ("pinned", "archived", "trashed"):
            self.assertIs(item[key], True)
        await self.api("manage", dict(action="restore", ids=[chat]))
        self.assertEqual(await self.send("提问", rid=rid, status=200), chat)
        self.assertEqual(await self.history(chat), before)
        self.assertEqual(self.channel.db.execute("SELECT session FROM chats").fetchone()[0], "native")
        self.ask.assert_awaited_once()
        await self.send("继续", chat)
        await self.history(chat)
        item = (await self.api("chats"))["chats"][0]
        self.assertIs(item["archived"], False)
        self.assertIs(item["trashed"], False)
        self.assertIs(item["pinned"], True)

    async def test_folders_and_atomic_batch(self):
        self.ask.return_value = ("native", "答复")
        await self.api("login", {"mac": True})
        folder = (await self.api("folders", dict(action="create", name="  研究  ")))["id"]
        await self.api("folders", dict(action="create", name="研究"), 409)
        await self.api("folders", dict(action="rename", id=folder, name="阅读"))
        a = (await self.api("messages", dict(request_id=uuid4().hex, body="甲", folder_id=folder), 202))["chat_id"]
        await self.history(a)
        self.assertEqual((await self.api("chats"))["chats"][0]["folder_id"], folder)
        b = await self.send("乙")
        await self.history(b)
        await self.api("manage", dict(action="pin", ids=[a, "missing"]), 404)
        await self.api("manage", dict(action="move", ids=[a, b], folder_id="missing"), 404)
        await self.api("manage", dict(action="rename", ids=[a, b], title="错"), 400)
        await self.api("manage", dict(action="move", ids=[b], folder_id=folder))
        result = await self.api("chats")
        self.assertEqual(result["folders"], [{"id": folder, "name": "阅读"}])
        for item in result["chats"]:
            self.assertIs(item["pinned"], False)
            self.assertEqual(item["folder_id"], folder)
        await self.api("manage", dict(action="move", ids=[a], folder_id=None))
        await self.api("manage", dict(action="archive", ids=[a, b]))
        await self.api("manage", dict(action="trash", ids=[a, b]))
        await self.api("folders", dict(action="delete", id=folder))
        await self.api("messages", dict(request_id=uuid4().hex, body="丙", folder_id=folder), 404)
        await self.api("manage", dict(action="restore", ids=[a, b]))
        await self.api("manage", dict(action="unarchive", ids=[a, b]))
        result = await self.api("chats")
        self.assertEqual(result["folders"], [])
        self.assertEqual({item["id"] for item in result["chats"]}, {a, b})
        for item in result["chats"]:
            self.assertIsNone(item["folder_id"])
            self.assertIs(item["trashed"], False)
            self.assertIs(item["archived"], False)

    async def test_history_search_and_rename(self):
        self.ask.side_effect = [("native", "较早的回复 100%_OK"), ("native", "最新回复")]
        await self.api("login", {"mac": True})
        chat = await self.send("试读")
        await self.history(chat)
        await self.send("追问", chat)
        await self.history(chat)
        await self.api("manage", dict(action="rename", ids=[chat], title="  阅读   计划  "))
        self.assertEqual((await self.api("chats/" + chat))["title"], "阅读 计划")
        for query in ["计划", "试读", "较早", "100%25_ok", "最新"]:
            self.assertEqual(await self.api("search?q=" + query), {"ids": [chat]})
        self.assertEqual(await self.api("search?q=%25%25"), {"ids": []})
        self.assertEqual(await self.api("search?q="), {"ids": []})

    async def test_invalid_management_input(self):
        await self.api("login", {"mac": True})
        for action, ids in [("pin", []), ("pin", "all"), ("trash", [None]), ("purge", ["id"]), ([], ["id"])]:
            await self.api("manage", dict(action=action, ids=ids), 400)
        for name in [" ", None, {}, "x" * 33, "a\0b"]:
            await self.api("folders", dict(action="create", name=name), 400)

    async def test_continuity_across_restart_and_isolation(self):
        card = "```sketch-bar\n甲: 3 mint\n乙: 2 blue\n```"
        self.ask.side_effect = [("a", card), ("b", "第二组"), ("a2", "追问一"), ("b", "追问二")]
        await self.api("login", {"mac": True})
        a = await self.send("第一组")
        b = await self.send("新话题")
        self.assertNotEqual(a, b)
        before = await self.history(a)
        self.assertEqual(before[-1]["body"], card)
        await self.client.close()
        await self.start()
        await self.api("login", {"mac": True})
        self.assertEqual(await self.history(a), before)
        await self.send("继续", a)
        await self.send("继续", b)
        self.assertEqual((await self.history(a))[-1]["body"], "追问一")
        self.assertEqual((await self.history(b))[-1]["body"], "追问二")
        self.assertEqual([c.args[1] for c in self.ask.await_args_list], [a, b, a, b])
        self.assertEqual(len({c.args[2] for c in self.ask.await_args_list}), 4)

    async def test_failed_reply_retries_with_previous_session(self):
        self.ask.side_effect = [("one", "已记住"), asyncio.TimeoutError(), ("two", "已恢复")]
        await self.api("login", {"mac": True})
        chat = await self.send("记住甲")
        await self.history(chat)
        await self.send("继续", chat)
        self.assertEqual((await self.history(chat))[-1]["status"], "error")
        await self.send("继续", chat)
        result = (await self.history(chat))[-1]
        self.assertEqual((result["status"], result["body"]), ("done", "已恢复"))
        self.assertEqual(self.ask.await_args.args[1], chat)

    async def test_restart_clears_interrupted_reply(self):
        async def interrupted(body, chat, rid):
            await asyncio.Event().wait()

        self.ask.side_effect = interrupted
        await self.api("login", {"mac": True})
        chat = await self.send("总结")
        self.assertEqual((await self.api("chats"))["chats"][0]["status"], "pending")
        await self.client.close()
        await self.start()
        await self.api("login", {"mac": True})
        self.assertEqual((await self.history(chat))[-1]["status"], "error")
        self.ask.side_effect = [("fresh", "完成")]
        await self.send("总结", chat)
        self.assertEqual((await self.history(chat))[-1]["body"], "完成")


if __name__ == "__main__":
    unittest.main()
