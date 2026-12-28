"""Crisp Desk private text channel for the Hermes gateway."""
import asyncio
import json
import os
import re
import secrets
import sqlite3
from contextlib import closing
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from gateway.config import Platform
from gateway.platforms._shared import get_scoped_secret
from gateway.platforms.base import BasePlatformAdapter, SendResult
from gateway.platforms.event import MessageEvent, ProcessingOutcome

from .instructions import instructions

OWNER = "crispdesk-owner"
ALLOWLIST = "CRISPDESK_ALLOWED_USERS"
SOCKET = f"/run/user/{os.getuid()}/crispdesk.sock"
DATABASE = Path.home() / ".local/share/crisp-chat/state/chat.sqlite3"
LIMIT = 512 * 1024


def configured(config):
    return get_scoped_secret(ALLOWLIST, "").strip() == OWNER


def deliver_later(chat, content):
    """A native reply can arrive after a prompt, a timeout or a web restart."""
    with closing(sqlite3.connect(DATABASE.as_uri() + "?mode=rw", uri=True)) as db, db:
        result = db.execute("""
            INSERT INTO messages(chat,role,body,created,status)
            SELECT id,'assistant',?,?,'done' FROM chats WHERE id=?
        """, (content, datetime.now(timezone.utc).isoformat(), chat))
        return result.rowcount == 1


def register(ctx):
    ctx.register_platform(
        name="crispdesk", label="Crisp Desk", adapter_factory=CrispDeskAdapter,
        check_fn=lambda: True, is_connected=configured, validate_config=configured,
        allowed_users_env=ALLOWLIST, allowlist_suppresses_pairing=True,
        max_message_length=LIMIT, platform_hint=instructions(),
    )


@dataclass
class Turn:
    rid: str
    done: asyncio.Event = field(default_factory=asyncio.Event)
    final: str = ""
    plain: str = ""
    success: bool = False


class CrispDeskAdapter(BasePlatformAdapter):
    MAX_MESSAGE_LENGTH = LIMIT
    SUPPORTS_MESSAGE_EDITING = False

    def __init__(self, config):
        super().__init__(config=config, platform=Platform("crispdesk"))
        self.server = None
        self.turns = {}
        self.waiting = {}

    async def connect(self, *, is_reconnect=False):
        if not configured(self.config):
            return False
        self.server = await asyncio.start_unix_server(self._receive, path=SOCKET, limit=256 * 1024)
        os.chmod(SOCKET, 0o600)
        self._mark_connected()
        return True

    async def disconnect(self):
        if self.server:
            self.server.close()
            for turn in self.turns.values():
                turn.done.set()
            await self.server.wait_closed()
        self._mark_disconnected()

    async def get_chat_info(self, chat_id):
        return {"type": "dm", "name": "Crisp Desk"}

    async def _receive(self, reader, writer):
        try:
            line = await asyncio.wait_for(reader.readline(), 5)
            request = json.loads(line)
            result = await self._dispatch(request["chat"], request["id"], request["text"])
            writer.write(json.dumps(result, ensure_ascii=False).encode() + b"\n")
            await writer.drain()
        except (KeyError, ValueError, TypeError, ConnectionError, asyncio.TimeoutError):
            pass
        finally:
            writer.close()

    async def _dispatch(self, chat, rid, text):
        if not (re.fullmatch("[0-9a-f]{24}", chat) and re.fullmatch("[a-zA-Z0-9_-]{16,80}", rid)
                and isinstance(text, str) and text.strip() and "\0" not in text and len(text.encode()) <= 64000):
            return {"error": "无效的聊天消息。"}
        # During restore the gateway completes an empty turn and replays it later.
        # Wait for the gate so a retry cannot execute the same input twice.
        for _ in range(120):
            if not getattr(self.gateway_runner, "_startup_restore_in_progress", False):
                break
            await asyncio.sleep(0.25)
        else:
            return {"error": "Hermes 网关正在恢复会话，请稍后重试。"}
        if chat in self.turns:
            return {"error": "Hermes 正在回复，请稍后重试。"}
        source = self.build_source(chat_id=chat, chat_type="dm", user_id=OWNER, message_id=rid)
        event = MessageEvent(text=text, source=source, user_id=OWNER, message_id=rid, reply_expected=True)
        # Hermes consumes an answer to a clarification or approval inline. The
        # completion callback still belongs to the original message.
        original = self.waiting.get(chat)
        turn = self.turns[chat] = Turn(original or rid)
        try:
            await self.handle_message(event)
            if not event._gateway_accepted and not original:
                return {"error": "Hermes 网关未接收消息，请检查渠道状态。"}
            try:
                await asyncio.wait_for(turn.done.wait(), 600)
            except asyncio.TimeoutError:
                return {"error": "Hermes 仍未返回结果，稍后可在此会话查看回复。"}
            reply = (turn.final or turn.plain) if turn.success else ""
            if not reply:
                return {"error": "Hermes 未返回文字回复，请稍后重试。"}
            key = self._event_session_key(event)
            return {"session": self._session_store.peek_session_id(key) or key, "text": reply}
        finally:
            self.turns.pop(chat, None)

    async def on_processing_complete(self, event, outcome):
        chat = event.source.chat_id
        if self.waiting.get(chat) == event.message_id:
            self.waiting.pop(chat)
        turn = self.turns.get(chat)
        if turn and event.message_id == turn.rid:
            turn.success = outcome == ProcessingOutcome.SUCCESS
            turn.done.set()

    async def send_clarify(self, *args, metadata=None, **kwargs):
        return await super().send_clarify(*args, metadata={**(metadata or {}), "crisp_question": True}, **kwargs)

    async def send(self, chat_id, content, reply_to=None, metadata=None):
        turn = self.turns.get(chat_id)
        meta = metadata or {}
        prompt = meta.get("is_approval_prompt") or meta.get("crisp_question")
        if len(content.encode()) > LIMIT:
            return SendResult(success=False, error="Crisp Desk limit is 512 KB")
        if meta.get("_interim_send") and not prompt:
            # The chat UI displays its own pending indicator.
            return SendResult(success=True)
        if not turn or turn.done.is_set():
            try:
                if not await asyncio.to_thread(deliver_later, chat_id, content):
                    return SendResult(success=False, error="Unknown Crisp Desk chat")
            except sqlite3.Error:
                return SendResult(success=False, error="Crisp Desk storage unavailable")
        elif prompt:
            self.waiting[chat_id] = turn.rid
            turn.final = content
            turn.success = True
            turn.done.set()
        elif meta.get("notify"):
            turn.final = content
        else:
            turn.plain = content
        return SendResult(success=True, message_id=secrets.token_hex(12))
