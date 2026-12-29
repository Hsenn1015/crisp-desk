"""Check T3 installation and rollback entirely under a disposable provider directory."""
from pathlib import Path
import subprocess
import sys
import tempfile
from unittest.mock import patch

scripts = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(scripts))
import install_t3


def check(home):
    skills = home / "个人 skills"
    target = skills / "crisp-t3"
    bridge = target / "scripts/hermes_t3.py"
    cmd = [sys.executable, "-B", scripts / "install_t3.py", skills]

    def run(*args, rejected=False):
        result = subprocess.run([*cmd, *args], capture_output=True, text=True)
        if rejected:
            assert result.returncode and "未覆盖" in result.stderr, result
        else:
            assert result.returncode == 0 and result.stdout.strip() == str(target), result

    run("--upgrade")
    assert (target / "examples/工程复盘.md").is_file()
    assert "工程场景选图" in (target / "SKILL.md").read_text(encoding="utf-8")
    original = install_t3.fingerprint(target)
    assert original in install_t3.ORIGINALS and not bridge.exists()
    run(rejected=True)
    run("--upgrade")
    assert not list(home.glob("crisp-t3-backup-*"))

    rename = Path.rename

    def fail_swap(source, destination):
        if destination == target and source.parent.parent == skills:
            raise OSError("simulated swap failure")
        return rename(source, destination)

    with patch.object(Path, "rename", fail_swap):
        try:
            install_t3.install(skills, hermes=True, upgrade=True)
        except OSError as exc:
            assert str(exc) == "simulated swap failure"
        else:
            raise AssertionError("Expected simulated swap failure")
    assert install_t3.fingerprint(target) == original
    assert not list(home.glob("crisp-t3-backup-*"))

    run("--hermes", "--upgrade")
    backup, = home.glob("crisp-t3-backup-*/crisp-t3")
    assert install_t3.fingerprint(backup) == original
    upgraded = install_t3.fingerprint(target)
    assert upgraded in install_t3.ORIGINALS and bridge.is_file()
    run("--upgrade")
    assert install_t3.fingerprint(target) == upgraded
    assert list(home.glob("crisp-t3-backup-*/crisp-t3")) == [backup]

    extra = target / "local.md"
    extra.write_bytes(b"local")
    run("--upgrade", rejected=True)
    assert extra.read_bytes() == b"local"
    extra.unlink()
    bridge.write_bytes(b"custom")
    run("--upgrade", rejected=True)
    assert bridge.read_bytes() == b"custom"
    bridge.rename(home / "custom")
    bridge.symlink_to(home / "custom")
    run("--upgrade", rejected=True)
    assert bridge.is_symlink() and bridge.read_bytes() == b"custom"
    target.rename(home / "elsewhere")
    target.symlink_to(backup, target_is_directory=True)
    run("--upgrade", "--hermes", rejected=True)
    assert target.is_symlink() and install_t3.fingerprint(backup) == original


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        check(Path(tmp).resolve())
    print("T3 fresh install, no-op, backup, rollback, ACP and custom path protections passed.")
