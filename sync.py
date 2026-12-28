"""Read the last 100 Markdown deliveries over SSH and render locally, without a server."""
import json
import subprocess
import sys
from pathlib import Path

from scripts.publish import page, save

# Send this reader over stdin so the skill needs no mailbox/list command.
READ = r'''
import json, os, re
from datetime import datetime, timezone
from pathlib import Path
mail = Path(os.environ.get("HERMES_HOME") or "~/.hermes").expanduser() / "crisp-desk/messages"
if not mail.is_dir():
    raise SystemExit('未找到 Crisp Desk 投递目录')
letters = []
for item in sorted(mail.glob("Crisp-*.md"), reverse=True):
    match = re.fullmatch(r"Crisp-(\d{8}T\d{12}Z)-[0-9a-f]{10}-(message|report)\.md", item.name)
    if match and not item.is_symlink() and item.is_file():
        stamp, kind = match.groups()
        date = datetime.strptime(stamp, "%Y%m%dT%H%M%S%fZ").replace(tzinfo=timezone.utc)
        letters.append(dict(date=date.isoformat(), kind=kind, body=item.read_bytes().decode("utf-8")))
        if len(letters) == 100:
            break
print(json.dumps(letters, ensure_ascii=False))
'''


def sync(command, dest):
    # SSH handles connection timeouts. Manual login and transfer share no wall-clock deadline.
    result = subprocess.run(command, input=READ.encode(), stdout=subprocess.PIPE, check=True)
    messages = json.loads(result.stdout)
    save(dest, page(messages, inbox=True))
    print("已同步 %d 条 Hermes 消息" % len(messages))


if __name__ == "__main__":
    sync(sys.argv[2:], Path(sys.argv[1]))
