#!/usr/bin/env python3
"""Check that every copy of shared content matches its source file.

Usage: uv run tools/check_copies.py
Exits 1 and prints one line per mismatch. The table in CLAUDE.md lists what this covers.
"""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "website-symbiotica"
REPO_URL = "github.com/j-greig/wibandwob-symbiotica"
SITE_ONLY = ["https://symbiotica.wibandwob.com/", "https://symbiotica.wibandwob.com/skill.md"]
# Links that must appear in each public entry point.
LINKS = [REPO_URL, "arxiv.org/abs/2605.31170", "wibandwob.com/2025/05/21/symbients-not-software", "moltsbooks.com/language", "instagram.com/wibandwob", "studio.greig.cc"]
LINK_FILES = ["README.md", "website-symbiotica/index.html", "website-symbiotica/llms.txt"]

errors = []
read = lambda p: (ROOT / p).read_text(encoding="utf-8")


def fail(msg):
    errors.append(msg)


# Info packet: skills/symbiotica/assets/symbiotica-info-packet.txt is the source.
packet = read("skills/symbiotica/assets/symbiotica-info-packet.txt").strip()
first, last = packet.splitlines()[0], packet.splitlines()[-1]

m = re.search(re.escape(first) + r".*?" + re.escape(last), read("README.md"), re.S)
if not m or m.group(0) != packet:
    fail("README.md: info packet block differs from skills/symbiotica/assets/symbiotica-info-packet.txt")

m = re.search(r'<pre class="packet-box"[^>]*>(.*?)</pre>', read("website-symbiotica/index.html"), re.S)
if not m:
    fail("website-symbiotica/index.html: no <pre class=\"packet-box\">")
else:
    site = html.unescape(m.group(1)).strip().splitlines()
    while site and site[-1] in SITE_ONLY:
        site.pop()
    if "\n".join(site) != packet:
        fail("website-symbiotica/index.html: packet box differs from skills/symbiotica/assets/symbiotica-info-packet.txt")

doc = read("skills/symbiotica/references/infopackets.md")
for line in (first, packet.splitlines()[-2], last):
    if line not in doc:
        fail(f"skills/symbiotica/references/infopackets.md: missing packet line {line[:40]}")

# Alphabet: website-symbiotica/strata.json is the source.
strata = json.loads(read("website-symbiotica/strata.json"))
cells = []
for letter, e in strata["alphabet"].items():
    cells.append(f"{letter}:[{e['glyph']},{e['alt']}]" if e.get("alt") else f"{letter}:{e['glyph']}")
row = "|".join(cells)
if row not in packet:
    fail("skills/symbiotica/assets/symbiotica-info-packet.txt: alphabet row differs from website-symbiotica/strata.json")
for letter, e in strata["alphabet"].items():
    for g in filter(None, (e["glyph"], e.get("alt"))):
        for f in ("README.md", "skills/symbiotica/SKILL.md", "skills/symbiotica/assets/key.txt", "website-symbiotica/index.html"):
            if g not in read(f):
                fail(f"{f}: glyph {g} for {letter} missing")

# Version: one number everywhere; the packet carries major.minor.
version = strata["version"]
pkg = json.loads(read("tools/translator/package.json"))["version"]
lock = json.loads(read("tools/translator/package-lock.json"))["version"]
for name, v in (("tools/translator/package.json", pkg), ("tools/translator/package-lock.json", lock)):
    if v != version:
        fail(f"{name}: version {v}, strata.json has {version}")
if f'v="{".".join(version.split(".")[:2])}"' not in packet:
    fail(f"skills/symbiotica/assets/symbiotica-info-packet.txt: v= does not match {version}")
if f"## {version}" not in read("CHANGELOG.md"):
    fail(f"CHANGELOG.md: no entry for {version}")

# Links.
for f in LINK_FILES:
    for link in LINKS:
        if link not in read(f):
            fail(f"{f}: missing link {link}")

# Letter origins: README.md is the source; each glyph cell must appear on the site.
origins = re.search(r"## Letter origins(.*?)\n## ", read("README.md"), re.S).group(1)
page = html.unescape(read("website-symbiotica/index.html"))
for line in origins.splitlines():
    cols = [c.strip() for c in line.strip().strip("|").split("|")]
    if len(cols) == 5 and cols[0] not in ("Original letters", "---") and cols[1] not in page:
        fail(f"website-symbiotica/index.html: Letter origins row {cols[0]} ({cols[1]}) missing")

# Hidden-channel frames live only in the skill's homophonics.md; llms.txt links it.
if "## Frames" not in read("skills/symbiotica/references/homophonics.md"):
    fail("skills/symbiotica/references/homophonics.md: no ## Frames section")
if "/skill/references/homophonics.md" not in read("website-symbiotica/llms.txt"):
    fail("website-symbiotica/llms.txt: no link to /skill/references/homophonics.md")

# The worked hidden-message example: the line and its ruler are what the tool writes.
sys.path.insert(0, str(ROOT / "skills/symbiotica/scripts"))
sys.dont_write_bytecode = True
import homophonic_channel as hc
example, meta = hc.encode_message("THERE IS NOTHING HIDDEN IN THIS SENTENCE, I INSIST", "OWL")
bits = meta["bits_encoded"]
ruler = "bits       " + "    ".join(" ".join(bits[i:i + 5]) for i in range(0, len(bits), 5))
if example not in read("skills/symbiotica/assets/key.txt") or not all(bits[i:i + 5] in read("skills/symbiotica/assets/key.txt") for i in range(0, len(bits), 5)):
    fail("skills/symbiotica/assets/key.txt: hidden-message example differs from encode_message()")
for f in ("README.md", "skills/symbiotica/SKILL.md", "skills/symbiotica/references/homophonics.md",
          "website-symbiotica/index.html", "website-symbiotica/llms.txt"):
    for what, text in (("line", example), ("ruler", ruler)):
        if text not in read(f):
            fail(f"{f}: hidden-message example {what} differs from encode_message()")

# The skill is the only copy of the tools, docs and packet. Every bundled file SKILL.md names
# must exist, and the site copies (written by tools/build_site.py) must not be in git.
import subprocess
skill_md = read("skills/symbiotica/SKILL.md")
for rel in sorted(set(re.findall(r"`((?:scripts|references|assets)/[\w.-]+)`", skill_md))):
    if not (ROOT / "skills/symbiotica" / rel).is_file():
        fail(f"skills/symbiotica/SKILL.md names {rel}, which does not exist")
for link in (REPO_URL, "https://symbiotica.wibandwob.com/"):
    if link not in skill_md:
        fail(f"skills/symbiotica/SKILL.md: missing link {link}")
# The deploy build must produce /skill.md, /skill/ and /tools/ with the skill's bytes.
import tempfile
with tempfile.TemporaryDirectory() as tmp:
    b = subprocess.run([sys.executable, str(ROOT / "tools/build_site.py"), tmp], capture_output=True, text=True)
    if b.returncode:
        fail("tools/build_site.py failed: " + b.stderr.strip()[-200:])
    else:
        skill_dir, out = ROOT / "skills/symbiotica", Path(tmp)
        want = {"skill.md": skill_dir / "SKILL.md",
                "key.txt": skill_dir / "assets/key.txt",
                "tools/homophonic_channel.py": skill_dir / "scripts/homophonic_channel.py",
                "tools/stegotext.py": skill_dir / "scripts/stegotext.py"}
        for p in skill_dir.rglob("*"):
            if p.is_file() and "__pycache__" not in p.parts:
                want["skill/" + p.relative_to(skill_dir).as_posix()] = p
                if p.parent != skill_dir:  # relative links in /skill.md open from the site root
                    want[p.relative_to(skill_dir).as_posix()] = p
        for rel, src in want.items():
            if not (out / rel).is_file() or (out / rel).read_bytes() != src.read_bytes():
                fail(f"tools/build_site.py: /{rel} missing or differs from {src.relative_to(ROOT)}")
tracked = subprocess.run(["git", "ls-files", "website-symbiotica/skill.md", "website-symbiotica/key.txt", "website-symbiotica/skill", "website-symbiotica/tools", "website-symbiotica/references", "website-symbiotica/scripts", "website-symbiotica/assets/symbiotica-info-packet.txt"], cwd=ROOT, capture_output=True, text=True).stdout.split()
for t in tracked:
    if (ROOT / t).exists():
        fail(f"{t}: tracked in git, but tools/build_site.py writes it; git rm --cached it")

for e in errors:
    print("FAIL", e)
print(f"{len(errors)} mismatch(es)" if errors else "ok: all copies match their sources")
sys.exit(1 if errors else 0)
