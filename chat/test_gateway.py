"""Additional adapter checks in the Hermes Python runtime, with no live model."""
import asyncio
import sqlite3
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

try:
    from gateway.platforms.event import ProcessingOutcome
except ModuleNotFoundError as error:
    if error.name != "gateway":
        raise
    raise unittest.SkipTest("Requires the NAS Hermes gateway runtime") from None

from crispdesk import adapter


class AdapterTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.channel = object.__new__(adapter.CrispDeskAdapter)
        self.channel.gateway_runner = SimpleNamespace(_startup_restore_in_progress=False)
        self.channel.turns, self.channel.waiting = {}, {}
        self.channel.build_source = lambda **fields: SimpleNamespace(**fields)
        self.channel._event_session_key = lambda event: event.source.chat_id
        self.channel._session_store = SimpleNamespace(peek_session_id=lambda key: "native")
        self.chat = "a" * 24

    async def test_startup_and_clarification(self):
        seen = []
        async def receive(event):
            seen.append(event)
            if len(seen) == 1:
                event._gateway_accepted = True
                await self.channel.send(self.chat, "选择日期", metadata={"crisp_question": True})
            else:
                await self.channel.send(self.chat, "星期五", metadata={"notify": True})
                await self.channel.send(self.chat, "进度", metadata={"_interim_send": True})
                await self.channel.on_processing_complete(seen[0], ProcessingOutcome.SUCCESS)

        self.channel.handle_message = receive
        self.channel.gateway_runner._startup_restore_in_progress = True
        task = asyncio.create_task(self.channel._dispatch(self.chat, "1"*16, "排计划"))
        await asyncio.sleep(0)
        self.assertFalse(seen)
        self.channel.gateway_runner._startup_restore_in_progress = False
        self.assertEqual((await asyncio.wait_for(task, 2))["text"], "选择日期")
        answer = await asyncio.wait_for(self.channel._dispatch(self.chat, "2"*16, "周五"), 2)
        self.assertEqual(answer, {"session": "native", "text": "星期五"})
        self.assertEqual([e.text for e in seen], ["排计划", "周五"])
        self.assertEqual({e.source.user_id for e in seen}, {adapter.OWNER})
        self.assertFalse(self.channel.waiting)

    async def test_approval_requires_human_response(self):
        async def receive(event):
            event._gateway_accepted = True
            await self.channel.send(self.chat, "授权？", metadata={"_interim_send": True, "is_approval_prompt": True})
        self.channel.handle_message = receive
        reply = await asyncio.wait_for(self.channel._dispatch(self.chat, "3"*16, "测试"), 2)
        self.assertEqual(reply["text"], "授权？")
        self.assertEqual(self.channel.waiting, {self.chat: "3"*16})

    async def test_late_delivery_to_existing_chats_only(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(adapter, "DATABASE", Path(tmp)/"test.db"):
            db = sqlite3.connect(adapter.DATABASE)
            self.addCleanup(db.close)
            db.executescript("CREATE TABLE chats(id PRIMARY KEY); CREATE TABLE messages(chat,role,body,created,status);")
            db.execute("INSERT INTO chats VALUES(?)", (self.chat,))
            db.commit()
            self.assertFalse((await self.channel.send("b"*24, "错误地址")).success)
            self.assertTrue((await self.channel.send(self.chat, "补充结果")).success)
            self.assertEqual(db.execute("SELECT chat,body,status FROM messages").fetchall(),
                             [(self.chat, "补充结果", "done")])
