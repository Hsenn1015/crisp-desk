"""Install from the project directory or a standalone .pyz, without changing Hermes settings."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

PRIOR_FILES = ["SKILL.md", "scripts/publish.py", "assets/theme.css", "assets/widgets.js",
         "assets/reader.js", "assets/desk.js", "assets/desk.html",
         "assets/travel.css", "assets/travel.js", "assets/charts.css", "assets/charts.js",
         "assets/blocks.css", "assets/blocks.js", "references/travel.md", "references/research.md"]
READER_FILES = PRIOR_FILES + ["assets/" + name + ext for name in ("cards", "plots", "canvas", "diagrams")
                       for ext in (".css", ".js")] + ["references/components.md"]
EDITOR_FILES = READER_FILES + ["scripts/t3_editor.css", "scripts/t3_fields.js", "scripts/t3_editor.js"]
CHART_FILES = EDITOR_FILES + ["assets/data-charts.css", "assets/data-charts.js"]
FILES = CHART_FILES + ["assets/engineering.css", "assets/engineering.js", "examples/工程复盘.md"]


def original_skill(target):
    # Only known, unmodified distributions are eligible for automatic migration.
    checksum = hashlib.sha256()
    if target.is_symlink() or not target.is_dir():
        return False
    items = list(target.rglob("*"))
    if any(p.is_symlink() for p in items):
        return False
    names = sorted(p.relative_to(target).as_posix() for p in items if p.is_file())
    if names not in (sorted(PRIOR_FILES[:7]), sorted(PRIOR_FILES), sorted(READER_FILES), sorted(EDITOR_FILES), sorted(CHART_FILES), sorted(FILES)):
        return False
    for name in names:
        checksum.update(name.encode() + b"\0" + (target/name).read_bytes() + b"\0")
    return checksum.hexdigest() in {
        "bd83b7d9be1b6bb18dbb397a78d8c3c9a436d4cb08a7da6050140c946ca0be52",
        "1bc730aa05cc28d60648d1eec8c8ac9e2a11aa9ee487fa1b51b1675696a4ae49",
        "d6e6539ee961536de560aa696de66ae64443b89d947596ab9713463abcfca3aa",
        "f994a9d1ed4beac5e27d4ac53effbb4ca536139118db1ab822f127de06f210eb",
        "bb53734bf39981b3e0cd3d48653d581a2a919cc345456b5381c6daa757f3312e",
        "23b42e40f318cd2a95040e414cfce9e67118629827ae83aa22cdcd379dab326a",
        "fbc1da112fdba6c7eba2dd3085b02457b54c2e9b9e425c68a9bf00be5ef88643",
        "9d8a3874cf84f99f032f4b2f8762b62cdb25dc2310d6688b8ca9977f066ad77c",
        "5f41c295c633b980309f424ff94f0b91af547d2c1dc47430667ed7f17459a4fd",
        "fd57dac1da15961606e1d8703e4a3dc7a58de05b56f01e941a7ac24801be7ac6",
        "1d1350d11975bd221ac758a4c85f1b097a65a42b18a1c1b3058bcf7653d99f99",
        "c03d88f7bcceb84feccd22dd4c52c9a679ecca1edcbd246332e3ea83168b047b",
        "c9b7bee904e85babf17de874ef32ea486d968cd62ddbd635dadf23489e740ee7",
        "f238303f97239f393a0f2ca3a96ce82aab09a8d69e4fa127daaee318d4a73c47",
        "84d7f5b61aaf479a10946c29a51d3f720ff1d8dd71106e5d0ad9bc34453bb45f",
        "ce8c2045aa8b82fa2bfaa34293a972b5c9d1ce635b693cccca92f1efc66e731d",
        "2d27116872565f3327de93f192b1b39316fd123f6272b1de27c94702f51aa22d",
        "63efba844e256aaeff0b26ecdf56e5a29f39217c376de42c40a0857ea89d7591",
        "5108d61569cb40a2e335887c1a798dffd76939d814eb7eac4bfc8a32c06ce7ab",
        "ff7cfbaf8f34bed234f8dc006d50d425902debbaaaeb90c02df5e7b412341040",
        "02ce125136e07b898f1402325fb3375e74c02f1389d20b5896577d530182efd3",
        "d927088cee6bbbe4df10d104a857a112382f188843b1a92fd71d891fe99f08b1",
        "cf821c97192cb907af64dcea9753290c06b33e4aff7909e502974201cb154e03",
        "9ea05a0a85f41ad97caabcd730564fac3b693048528dae0851c43c2909f7cd78",
        "1be568e88002164e660276f90720b07b9c8eeeda74ebaa2954cad65a7f21687f",
        "c3a8b92d9fdc0a3dde99e9416bf80965b20eccfa9b14341b7e194a55660c734a",
        "e8cd1a04f7e543ab5ddfb20893b992d5c33603c2fd1aba27fccc42990827018a",
    }


def check_delivery(package):
    # Never seed a real mailbox with the smoke test.
    with tempfile.TemporaryDirectory() as sandbox:
        for kind, body, check in [
            ("message", "# 试投递\n\n短回复", "短回复"),
            ("report", "# 试报告\n\n```sketch-bar\n甲: 2 mint\n乙: 1 blue\n```", "甲: 2 mint"),
        ]:
            result = subprocess.check_output(
                [sys.executable, str(package / "scripts/publish.py"), kind],
                input=body.encode(), env=dict(os.environ, HERMES_HOME=sandbox))
            attachment = result.decode().strip()
            files = list((Path(sandbox) / "crisp-desk/messages").glob("*-" + kind + ".md"))
            if not attachment.startswith("MEDIA:") or len(files) != 1 or files[0].read_bytes() != body.encode():
                raise SystemExit("试投递未通过，停止安装")
            page = Path(attachment[6:]).read_text(encoding="utf-8")
            if not all(marker in page for marker in (check, "function t3Editor(", "function t3Fields(")):
                raise SystemExit("试投递未通过，停止安装")
        print("短回复和报告均已通过隔离投递测试")


def check_discovery(home):
    for binary in [Path.home()/".local/bin/hermes", home/"hermes-agent/venv/bin/hermes", shutil.which("hermes")]:
        if binary and os.access(binary, os.X_OK):
            try:
                result = subprocess.run([str(binary), "skills", "list"], capture_output=True, timeout=40)
                if result.returncode == 0 and b"crisp-desk" in result.stdout + result.stderr:
                    print("Hermes 技能列表已识别 crisp-desk")
                    return
            except (OSError, subprocess.TimeoutExpired):
                pass
            break
    print("尚未从 Hermes 命令行确认技能发现，请在新会话里验证。")


def install():
    os.umask(0o077)
    home = Path(os.environ.get("HERMES_HOME") or "~/.hermes").expanduser().resolve()
    if not (home / "skills").is_dir():
        raise SystemExit("未找到 Hermes 技能目录，请用正在运行网关的账户并确认 HERMES_HOME。")
    target = home / "skills/crisp-desk"
    upgrade = target.exists() or target.is_symlink()
    if upgrade and ("--upgrade" not in sys.argv or not original_skill(target)):
        raise SystemExit("已存在同名技能或版本与原包不符，未覆盖 " + str(target))
    with tempfile.TemporaryDirectory(dir=home) as stage:
        package = Path(stage) / "crisp-desk"
        if zipfile.is_zipfile(sys.argv[0]):
            with zipfile.ZipFile(sys.argv[0]) as archive:
                archive.extractall(package, members=FILES)
        else:
            for name in FILES:
                (package/name).parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(Path(__file__).parent / name, package/name)
        if upgrade and all((target/name).is_file() and (target/name).read_bytes() == (package/name).read_bytes()
                           for name in FILES):
            print("已是当前版本", target)
            return
        check_delivery(package)
        if upgrade:
            backup = Path(tempfile.mkdtemp(dir=home, prefix="crisp-desk-backup-")) / target.name
            target.rename(backup)
            print("旧版已备份", backup)
        try:
            package.rename(target)
        except OSError:
            if upgrade:
                backup.rename(target)
            raise
    (home / "crisp-desk/messages").mkdir(exist_ok=True, parents=True)
    print("已安装",target)
    check_discovery(home)
    print("在 Hermes 中使用 /crisp-desk 给我一份简短的进展报告")


if __name__ == "__main__":
    install()
