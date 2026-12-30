"""Install only the Crisp T3 skill in a provider's personal skills directory."""
import argparse
import hashlib
from pathlib import Path
import shutil
import sys
import tempfile

from publish import MODULES


# Complete, unmodified packages from main, including the optional Hermes bridge.
ORIGINALS = {
    "59615af05bc739f9004ba861e1f61016a7a61ddf0aee63cd66cce91bc56ad0dd",  # 36eec27
    "955caca41413c3574b386d0bc83cb2bf6a875e32ff03aaf91c0b3e17d901e5cf",  # 56dc03c
    "8b9a07946e2a912cf7984eb7e8f3426fc4f247a0b9ae7df2e08884e0bf629f00",  # 56dc03c ACP
    "56f96e420e9b29acbd65dba3410f094835f02508345dca714388831428225306",  # c05f98c
    "a274d5ec7f7913e1f8752e99f8b832b31a6a7da0659a48768c6a22072a55eb46",  # c05f98c ACP
    "ae141939f285ebe0e6f80fc4048e868412b9929521447f652bdbebc0a227a432",  # 53 components
    "6b00bb7c658692334057a067891d9d6d08f6b2c9cd7998bc114906681bf87131",  # 53 components ACP
    "41a4162bfab70d6bb87f7f6709981261760e6c2156089603e6631d602fbd7b31",  # 57 components
    "d9b848b4c450c131b2934fbf3d7fcc6ea750c643a19dc794b3bd40e74ead7a30",  # 57 components ACP
    "5fa77481ee817b37abac1e5ef44aa7995869fa215f254a8ea91bb2e491ae8406",  # 57 component checks
    "02af12b9200a0a57fa167d2798003d3ad5bcb5f3cc9023c5590f04162d142f72",  # 57 component checks ACP
    "ffde97c83dda7a7cd638145edf5d6d1346b39d21440c217fe1b65fe1e57ba4a0",  # responsive report
    "7ad1a203c744a662c2e215c31339e799982741e2971e737f3e99e26c36520045",  # responsive report ACP
    "374819a8b119d5bce333dfa31a87cb0da909d1423502cb242cbbc16a20796768",  # report typography
    "4fb8fa104c431ed1a3e914b183b5a401555dacce72f92afbc2c44a0707ed61c2",  # report typography ACP
    "8ad9e60806f024a8123cd9753377fcebf7dc408312e75d4f48f7ca82f69c07ee",  # responsive type scale
    "63f0d6b3a4dd3f35218cf1b6ed652eb01c4a91647fbd0568738a3f35702fa860",  # responsive type scale ACP
    "00a55051a38bc7128ceac21a78fef3c595985be7f6097b60b53b1b8fdbb40684",  # Hermes author
    "c4d14c15542a522595923a715e8794fc559585e4c1a1f47a5b100c3e96f66ff2",  # Hermes author ACP
    "8d36581233b5f830d9f69b89c53031ac7b0ab9e2ce8198064c8eeff3aae40df3",  # LR flowcharts
    "9f9744fa6c85ff8478d52f4d8b12c37547bfb4da305778250e045a78af44ed87",  # LR flowcharts ACP
    "1e920d828a46bcac162c99a8c80c53d8343ec6f21e9bdae1fcbbfb997de3abda",  # global reading style
    "1fd0595791e50677698af15da133fc7e9d1e021b4d9e5fc75e63b1d1f245503b",  # global reading style ACP
    "53e70e95b3386ec7e71778deebfd075532f0b64877a2b9eb45f569e61bcdffdc",  # T3 project preview
    "bff5bbc5e75d6e18f1905f3c27a84f6b819da11624edc654e6cd2af9fa3de011",  # T3 project preview ACP
}


def fingerprint(folder):
    digest = hashlib.sha256()
    for item in sorted(folder.rglob("*"), key=lambda p: p.parts):
        if item.is_symlink() or not (item.is_file() or item.is_dir()):
            return None
        name = item.relative_to(folder).as_posix()
        digest.update((name + ("/" if item.is_dir() else "")).encode() + b"\0")
        if item.is_file():
            digest.update(hashlib.sha256(item.read_bytes()).digest())
    return digest.hexdigest()


def install(skills, hermes=False, upgrade=False):
    root = Path(__file__).resolve().parents[1]
    skills = skills.expanduser()
    if upgrade and skills.is_symlink():
        raise SystemExit(f"技能目录是链接，未覆盖 {skills}。请核对实际技能目录。")
    target = skills.resolve() / "crisp-t3"
    current = None
    if target.exists() or target.is_symlink():
        if not upgrade:
            raise SystemExit(f"已有同名技能或链接，未覆盖 {target}。更新原版请加 --upgrade。")
        if target.is_symlink() or not target.is_dir():
            raise SystemExit(f"安装位置是链接或非目录，未覆盖 {target}。请核对实际技能目录。")
        current = fingerprint(target)
        if current not in ORIGINALS:
            raise SystemExit(f"发现自定义内容、链接或未知版本，未覆盖 {target}。请先对比并保留本地改动。")
        hermes = hermes or (target / "scripts/hermes_t3.py").is_file()

    files = ["scripts/render_t3.py", "scripts/publish.py", "references/components.md",
             "scripts/t3_style.py", "scripts/t3_panel.html",
             "scripts/t3_editor.css", "scripts/t3_editor.js", "scripts/t3_fields.js",
             "examples/周末试用.md", "examples/阅读月报.md", "examples/工程复盘.md",
             "assets/theme.css", "assets/widgets.js", "assets/reader.js"]
    if hermes:
        files.append("scripts/hermes_t3.py")
    files.extend(f"assets/{name}.{ext}" for name in MODULES for ext in ("css", "js"))
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as stage:
        package = Path(stage) / target.name
        package.mkdir()
        shutil.copyfile(root / ".agents/skills/crisp-t3/SKILL.md", package / "SKILL.md")
        for name in files:
            (package / name).parent.mkdir(exist_ok=True)
            shutil.copyfile(root / name, package / name)
        if current:
            if current == fingerprint(package):
                print("已是当前版本，无需备份或更新", file=sys.stderr)
                print(target)
                return
            backup = Path(tempfile.mkdtemp(dir=target.parent.parent, prefix="crisp-t3-backup-")) / target.name
        try:
            if current:
                target.rename(backup)
            package.rename(target)
        except OSError:
            if current:
                if backup.exists():
                    backup.rename(target)
                backup.parent.rmdir()
            raise
        if current:
            print("旧版已备份", backup, file=sys.stderr)
    print(target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("skills", type=Path, help="当前 Agent 的个人 skills 目录")
    parser.add_argument("--hermes", action="store_true", help="同时安装 Hermes ACP 转接脚本")
    parser.add_argument("--upgrade", action="store_true", help="备份并升级未修改的原版，保留已有 Hermes ACP")
    args = parser.parse_args()
    install(args.skills, args.hermes, args.upgrade)
