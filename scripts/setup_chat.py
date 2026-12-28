"""Install the local chat runtime, user service, Hermes platform and skill without activating them."""
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from install import FILES, install


def main():
    os.umask(0o077)
    home = Path.home()
    hermes = Path(os.environ.get("HERMES_HOME") or home / ".hermes").expanduser().resolve()
    base = home / ".local/share/crisp-chat"
    python = base / "venv/bin/python"
    if not (hermes / "skills").is_dir():
        raise SystemExit("未找到 Hermes 的 skills 目录，请先初始化 Hermes 并核对 HERMES_HOME。")
    if not python.is_file():
        raise SystemExit("请按 chat/README.md 先创建聊天服务的虚拟环境并安装依赖。")
    subprocess.run([str(python), "-B", "-c",
                    "import sys, aiohttp, segno, jwt; sys.exit(0 if sys.version_info >= (3, 11) else '需要 Python 3.11+')"],
                   check=True)

    # Install only the runtime. Keep the checkout, private state and credentials separate.
    app = base / "app"
    plugin = hermes / "plugins/crispdesk"
    service = home / ".config/systemd/user/crisp-chat.service"
    skill = hermes / "skills/crisp-desk"
    runtime = ["chat/server.py", "chat/addons.py", "chat/cf_access.py", "chat/hermes.py"]
    runtime += [f for f in FILES if f.startswith(("assets/", "scripts/"))]
    runtime += ["chat/static/" + p.name for p in (ROOT / "chat/static").iterdir()
                if p.suffix in (".html", ".js", ".css", ".png", ".webmanifest") and not p.name.startswith(".")]
    files = {app / name: ROOT / name for name in runtime}
    for name in ("__init__.py", "adapter.py", "instructions.py", "plugin.yaml"):
        files[plugin / name] = ROOT / "chat/crispdesk" / name
    files[service] = ROOT / "chat/crisp-chat.service"
    for path in (app, plugin, service, skill):
        if path.is_symlink() or path.exists() and path != skill:
            raise SystemExit(f"目标已存在，未覆盖 {path}。升级前请按 chat/README.md 备份并移出旧程序。")
    if skill.exists() and any(not (skill / f).is_file() or (skill / f).read_bytes() != (ROOT / f).read_bytes()
                              for f in FILES):
        raise SystemExit("已有其他版本的技能，请先按说明升级或备份，未覆盖。")
    if any(src.is_symlink() or not src.is_file() for src in files.values()):
        raise SystemExit("源码不完整或包含符号链接，请使用完整发行包。")
    if not skill.exists():
        install()
    for dst, src in files.items():
        dst.parent.mkdir(parents=True, exist_ok=True)
        with dst.open("xb") as file:
            file.write(src.read_bytes())
    print("已放置聊天服务、渠道插件和技能。尚未启用。")
    print("继续按 chat/README.md 设置 CRISPDESK_ALLOWED_USERS，启用 crispdesk 并启动服务。")


if __name__ == "__main__":
    main()
