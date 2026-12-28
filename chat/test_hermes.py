"""Exercise the same Unix socket framing as the NAS, without invoking a model."""
import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import hermes


class NativeChannelTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = str(Path(temp.name) / "desk.sock")
        self.enterContext(patch.object(hermes, "SOCKET", self.path))

    async def test_preserves_raw_message_and_multiline_reply(self):
        body = "按之前的偏好排版\n甲 15，乙 10"
        reply = "摘要\n\n" + "示例" * 13000
        requests = []

        async def accept(reader, writer):
            requests.append(json.loads(await reader.readline()))
            result = {"session": "native", "text": reply}
            writer.write(json.dumps(result, ensure_ascii=False).encode() + b"\n")
            await writer.drain()
            writer.close()

        async with await asyncio.start_unix_server(accept, path=self.path):
            result = await hermes.ask(body, "a" * 24, "b" * 32)
        self.assertEqual(requests, [{"chat": "a" * 24, "id": "b" * 32, "text": body}])
        self.assertEqual(result, ("native", reply))

    async def test_no_cli_fallback(self):
        with self.assertRaisesRegex(hermes.ReplyError, "渠道未连接"):
            await hermes.ask("你好", "a" * 24, "b" * 32)
