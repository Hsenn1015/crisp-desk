import os
from pathlib import Path
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

root = Path(__file__).resolve().parents[1]
os.chdir(root)
test = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()).resolve()
os.environ["HERMES_HOME"] = tempfile.mkdtemp(dir=test)
os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
cli = [sys.executable, "scripts/publish.py"]
def send(body, kind="message", *options):
    output = subprocess.check_output([*cli, kind, *options], input=body)
    assert output.startswith(b"MEDIA:") and len(output.splitlines()) == 1
    path = Path(output[6:].decode().strip())
    assert path.is_file() and (path.stat().st_mode & 0o777) == 0o600
    return path

msg = "# 投递测试 · 一条短回复\n\n已将 **复核计划** 整理成两天的日程。\n".encode()
report = Path("tests/report.md").read_bytes()
single = send(msg)
doc = send(report, "report")
assert "一条短回复" not in doc.read_text() and "本周调研进度" not in single.read_text()
assert "Crisp-Desk.html" not in doc.read_text()
(test/"report.html").write_bytes(doc.read_bytes())
(test/"message.html").write_bytes(single.read_bytes())
def get_mail():
    subprocess.run([sys.executable, "sync.py", str(test/"inbox.html"), sys.executable, "-"],check=True)
get_mail()
assert all(title in (test/"inbox.html").read_text() for title in ["一条短回复", "本周调研进度"])
assert send(report,"report","--markdown").read_bytes()==report
mal = b"# @@DATA@@\n</script><script>window.bad=1</script><img src=x onerror=alert()> [bad](javascript:alert(1))\n\n```sketch-bar\nA: -4\nB: 0\n```\n\n```sketch-other\n@@SCRIPT@@\n```"
(test/"negative.html").write_bytes(send(mal).read_bytes())
for body in (b"",b" "*4,b"\0",b"x"*524289):
    assert subprocess.run(cli+["message"],input=body,capture_output=True).returncode!=0
with ThreadPoolExecutor(4) as pool:
    assert len(set(pool.map(send,[msg]*6)))==6
assert len(list((Path(os.environ["HERMES_HOME"])/"crisp-desk/messages").glob("*.md")))==10
print("Verified private attachments, inbox, exact Markdown, invalid inputs, concurrent delivery.",test)
