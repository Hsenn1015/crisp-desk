"""Build the dependency-free installer from the public skill files, never from an inbox."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from install import FILES

with ZipFile(sys.argv[1], "w", ZIP_DEFLATED) as installer:
    installer.write(root / "install.py", "__main__.py")
    for name in FILES:
        installer.write(root / name, name)
