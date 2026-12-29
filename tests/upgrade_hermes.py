"""Verify repeat Hermes upgrades from source and .pyz without a real account."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    home = Path(tmp)
    env = dict(os.environ, HOME=tmp, HERMES_HOME=tmp, PATH=tmp)
    target = home / "skills/crisp-desk"
    target.parent.mkdir()

    def run(*args, ok=True):
        result = subprocess.run([sys.executable, "-B", *args], cwd=root, env=env,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        assert (result.returncode == 0) == ok, result.stdout
        return result.stdout

    archive = home / "Crisp-Desk.pyz"
    run("tests/package.py", archive)
    assert "隔离投递测试" in run("install.py")
    assert "未覆盖" in run("install.py", ok=False)
    skill = target / "SKILL.md"
    assert (target / "examples/工程复盘.md").is_file()
    assert "工程评审与季度汇报" in skill.read_text(encoding="utf-8")
    before = skill.stat()
    for installer in ("install.py", archive):
        output = run(installer, "--upgrade")
        assert "已是当前版本" in output and "投递" not in output, output
        assert skill.stat().st_ino == before.st_ino and skill.stat().st_mtime_ns == before.st_mtime_ns
    skill.write_bytes(b"custom")
    assert "未覆盖" in run(archive, "--upgrade", ok=False)
    assert skill.read_bytes() == b"custom"
    assert not list(home.glob("crisp-desk-backup-*"))
    assert not list((home / "crisp-desk/messages").iterdir())
    print("Hermes repeat upgrades and custom file protection passed.")
