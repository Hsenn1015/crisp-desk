"""Local client for the Crisp Desk platform in the running Hermes gateway."""
import asyncio
import json
import os

SOCKET = f"/run/user/{os.getuid()}/crispdesk.sock"


class ReplyError(Exception):
    pass


async def ask(body, chat, rid):
    try:
        reader, writer = await asyncio.open_unix_connection(SOCKET, limit=4 * 1024 * 1024)
    except (FileNotFoundError, ConnectionRefusedError):
        raise ReplyError("Hermes 网关的 Crisp Desk 渠道未连接，请稍后重试。") from None
    try:
        request = {"chat": chat, "id": rid, "text": body}
        writer.write(json.dumps(request, ensure_ascii=False).encode() + b"\n")
        await writer.drain()
        line = await asyncio.wait_for(reader.readline(), 610)
    finally:
        writer.close()
        await writer.wait_closed()
    reply = json.loads(line or b"{}")
    if reply.get("error"):
        raise ReplyError(reply["error"])
    if not reply.get("text") or not reply.get("session"):
        raise ReplyError("Hermes 没有完成回复，请稍后重试。")
    return reply["session"], reply["text"]
