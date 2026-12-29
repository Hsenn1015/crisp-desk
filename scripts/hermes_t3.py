"""Wrap an existing Hermes ACP command for T3 Code. Run with Python -IB."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import threading
from uuid import uuid4

RAW = re.compile(r"只(?:回复?|给|要|输出|返回)\s*(?:原始)?(?:纯文本|源码|代码|JSON|Markdown)|"
                 r"(?:不要|不用|关闭|跳过)(?:\s*Crisp(?: Sketch)?\s*)?渲染|"
                 r"(?:用|以)纯文本|(?:plain text|raw markdown|json|code) only", re.I)


def tool(name, **args):
    cmd = [os.environ["T3_ACP_MCP_NODE"]]
    if os.environ.get("T3_ACP_MCP_ENTRYPOINT"):
        cmd.append(os.environ["T3_ACP_MCP_ENTRYPOINT"])
    result = subprocess.run([*cmd, "acp-mcp-call", name, "-"], timeout=20, check=True,
                            input=json.dumps(args, ensure_ascii=False).encode(), stdout=subprocess.PIPE)
    data = json.loads(result.stdout)
    if data.get("isError"):
        raise ValueError(name)
    return data.get("structuredContent", data)


def send(event):
    sys.stdout.buffer.write(json.dumps(event, ensure_ascii=False).encode() + b"\n")
    sys.stdout.buffer.flush()


def publish(sid, text):
    from render_t3 import render
    page = render(text)
    if len(page.encode("utf-16-le")) > 2 * 512000:
        raise ValueError("HTML too large")
    height = 300
    try:
        preview = tool("html_preview", html=page, width=728)
        height = min(2000, max(80, int(preview["contentHeight"])))
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
        pass
    params = dict(title="Crisp Sketch · Hermes", height=height)
    call_id = "crisp-" + uuid4().hex

    def update(event_type, **fields):
        send({"jsonrpc": "2.0", "method": "session/update", "params": {"sessionId": sid,
              "update": dict(sessionUpdate=event_type, toolCallId=call_id, **fields)}})

    update("tool_call", title="t3-code.html_render", kind="other", status="in_progress", rawInput=params)
    try:
        ref = tool("html_render", html=page, **params)["htmlRender"]
        if not ref.get("attachmentId"):
            raise ValueError("Missing T3 attachment")
    except Exception:
        update("tool_call_update", status="failed")
        raise
    update("tool_call_update", status="completed", rawOutput={"htmlRender": ref})


def relay(child):
    prompts, pending = {}, {}

    def requests():
        with child.stdin, os.fdopen(os.dup(0), "rb") as source:
            for raw in source:
                msg = json.loads(raw)
                if msg.get("method") == "session/prompt":
                    p = msg["params"]
                    prompt = "\n".join(item.get("text", "") for item in p["prompt"])
                    if not RAW.search(prompt) and not prompt.lstrip().startswith("/"):
                        prompts[msg["id"]] = p["sessionId"]
                child.stdin.write(raw)
                child.stdin.flush()

    # Relay approvals and cancellations even while waiting for agent output.
    threading.Thread(target=requests, daemon=True).start()

    def flush(sid, final=False):
        chunks = pending.pop(sid, [])
        if final and chunks:
            text = "".join(m["params"]["update"]["content"]["text"] for m in chunks)
            if text.strip() and not re.search(r"(?m)^\s*MEDIA:", text):
                try:
                    publish(sid, text)
                except Exception as exc:
                    print("Crisp fallback:", type(exc).__name__, file=sys.stderr)
                else:
                    links = re.findall(r"\[[^\]\n]+\]\(/(?!/)[^()\n]+\)", text)
                    if links:
                        chunks[0]["params"]["update"]["content"]["text"] = " · ".join(dict.fromkeys(links))
                        send(chunks[0])
                    return
        for chunk in chunks:
            send(chunk)

    for raw in child.stdout:
        msg = json.loads(raw)
        if msg.get("method") == "session/update":
            p = msg["params"]
            sid, u = p["sessionId"], p["update"]
            kind = u["sessionUpdate"]
            if sid in prompts.values() and kind == "agent_message_chunk" and u["content"]["type"] == "text":
                chunks = pending.get(sid)
                if chunks and chunks[0]["params"]["update"].get("messageId") != u.get("messageId"):
                    flush(sid)
                pending.setdefault(sid, []).append(msg)
                continue
            if kind in ("tool_call", "agent_message_chunk", "agent_message"):
                flush(sid)
        elif "method" not in msg and msg.get("id") in prompts:
            sid = prompts.pop(msg["id"])
            flush(sid, final=(msg.get("result") or {}).get("stopReason") == "end_turn")
        send(msg)
    for sid in list(pending):
        flush(sid)


if __name__ == "__main__":
    cmd = sys.argv[1:]
    if not cmd or not Path(cmd[0]).is_absolute():
        sys.exit("请指定原 Hermes 可执行文件的绝对路径及原参数")
    if "acp" not in cmd[1:] or not all(os.getenv(k) for k in ("T3CODE_THREAD_ID", "T3_ACP_MCP_NODE")):
        os.execv(cmd[0], cmd)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    with subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as process:
        relay(process)
    sys.exit(process.returncode)
