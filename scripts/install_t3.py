"""Install only the Crisp T3 skill in a provider's personal skills directory."""
import argparse
from pathlib import Path
import shutil
import tempfile

from publish import MODULES


def install(skills, hermes=False):
    root = Path(__file__).resolve().parents[1]
    target = skills.expanduser().resolve() / "crisp-t3"
    if target.exists() or target.is_symlink():
        raise SystemExit(f"已有同名技能或链接，未覆盖 {target}")

    files = ["scripts/render_t3.py", "scripts/publish.py", "references/components.md",
             "scripts/t3_editor.css", "scripts/t3_editor.js", "scripts/t3_fields.js",
             "examples/周末试用.md", "examples/阅读月报.md",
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
        package.rename(target)
    print(target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("skills", type=Path, help="当前 Agent 的个人 skills 目录")
    parser.add_argument("--hermes", action="store_true", help="同时安装 Hermes ACP 转接脚本")
    args = parser.parse_args()
    install(args.skills, args.hermes)
