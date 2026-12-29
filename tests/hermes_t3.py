"""Exercise the installed ACP bridge with local stand-ins for Hermes and T3."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

script = Path(__file__).resolve()
root = script.parents[1]
report = "## 阅读记录\n\n```sketch-badges\n已读\n```"
media = "\nMEDIA:example.html"


def hermes():
    for line in sys.stdin:
        req = json.loads(line)
        sid = req["params"]["sessionId"]
        for text in ["进度", None, "## ", report[3:] + (media if sid == "attachment" else "")]:
            if text is None:
                event = {"sessionUpdate": "tool_call", "toolCallId": "original", "title": "tool"}
            else:
                event = {"sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": text}}
            print(json.dumps({"jsonrpc": "2.0", "method": "session/update",
                              "params": {"sessionId": sid, "update": event}}))
        reason = "cancelled" if sid == "cancel" else "end_turn"
        print(json.dumps({"jsonrpc": "2.0", "id": req["id"], "result": None if sid == "empty" else {"stopReason": reason}}), flush=True)


def t3(name):
    args = json.load(sys.stdin)
    page = args["html"]
    assert report in page and "进度" not in page.split('<template id="source"')[1].split("</template>")[0]
    assert "function t3Editor" in page
    if name == "html_preview":
        print(json.dumps({"structuredContent": {"contentHeight": 162}}))
    else:
        assert name == "html_render" and args["height"] == 162
        if os.environ["T3CODE_THREAD_ID"] == "failure":
            print(json.dumps({"isError": True}))
        else:
            print(json.dumps({"structuredContent": {"htmlRender": {"attachmentId": "sample"}}}))


def check(directory):
    subprocess.run([sys.executable, "-B", root / "scripts/install_t3.py", directory, "--hermes"], check=True)
    bridge = Path(directory) / "crisp-t3/scripts/hermes_t3.py"
    cmd = [sys.executable, "-IB", bridge, sys.executable, script, "acp"]
    for case in ("render", "failure", "plain", "command", "cancel", "empty", "attachment", "outside"):
        prompt = {"plain": "只回复纯文本", "command": "/help"}.get(case, "生成报告")
        req = {"jsonrpc": "2.0", "method": "session/prompt", "id": 1,
               "params": {"sessionId": case, "prompt": [{"type": "text", "text": prompt}]}}
        env = dict(os.environ, T3_ACP_MCP_NODE=sys.executable, T3_ACP_MCP_ENTRYPOINT=str(script),
                   T3CODE_THREAD_ID="" if case == "outside" else case)
        result = subprocess.run(cmd, input=json.dumps(req) + "\n", text=True, capture_output=True,
                                cwd=directory, env=env, check=True, timeout=10)
        messages = [json.loads(line) for line in result.stdout.splitlines()]
        assert messages[-1]["id"] == 1
        updates = [msg["params"]["update"] for msg in messages[:-1]]
        assert updates[0]["content"]["text"] == "进度" and updates[1]["toolCallId"] == "original"
        body = "".join(u["content"]["text"] for u in updates[2:] if "content" in u)
        if case == "render":
            assert not body and updates[-1]["status"] == "completed", result.stderr
            assert updates[-1]["rawOutput"]["htmlRender"]["attachmentId"] == "sample"
        else:
            assert body == report + (media if case == "attachment" else ""), case
            assert [u["status"] for u in updates if "status" in u] == (
                ["in_progress", "failed"] if case == "failure" else []), case
    print("Verified Hermes ACP rendering, tool failure, plain text, commands, cancellation, attachments and passthrough.")


if __name__ == "__main__":
    if sys.argv[1:] == ["acp"]:
        hermes()
    elif sys.argv[1:2] == ["acp-mcp-call"]:
        t3(sys.argv[2])
    else:
        with tempfile.TemporaryDirectory() as tmp:
            check(tmp)
