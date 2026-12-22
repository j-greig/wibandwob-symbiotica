#!/usr/bin/env python3
"""Copy the skill into the site folder. Run before every deploy.

Usage: uv run tools/build_site.py [output folder]   (default website-symbiotica/)
skills/symbiotica/ is the only copy in git. This writes gitignored paths so the site
serves the same bytes:
  website-symbiotica/skill.md     SKILL.md
  website-symbiotica/skill/       the whole skill folder
  website-symbiotica/references/, scripts/, assets/symbiotica-info-packet.txt
                                  the same files where the relative links in /skill.md point
  website-symbiotica/key.txt      assets/key.txt, the one-page reader's key
  website-symbiotica/tools/*.py   the two channel tools, at the URLs published before 2.6.0
"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "skills" / "symbiotica"
SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "website-symbiotica"
SITE.mkdir(parents=True, exist_ok=True)

for d in ("skill", "tools", "references", "scripts"):
    shutil.rmtree(SITE / d, ignore_errors=True)
shutil.copytree(SKILL, SITE / "skill", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copyfile(SKILL / "SKILL.md", SITE / "skill.md")
shutil.copyfile(SKILL / "assets" / "key.txt", SITE / "key.txt")
for d in ("references", "scripts"):
    shutil.copytree(SKILL / d, SITE / d, ignore=shutil.ignore_patterns("__pycache__"))
(SITE / "assets").mkdir(exist_ok=True)
for p in (SKILL / "assets").iterdir():
    shutil.copyfile(p, SITE / "assets" / p.name)
(SITE / "tools").mkdir()
for name in ("homophonic_channel.py", "stegotext.py"):
    shutil.copyfile(SKILL / "scripts" / name, SITE / "tools" / name)
print("site: skill.md, tools/ (2 files), skill/ (%d files)" % sum(1 for p in (SITE / "skill").rglob("*") if p.is_file()))
