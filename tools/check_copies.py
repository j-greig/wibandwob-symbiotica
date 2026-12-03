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
SKILL_LINKS = [l for l in LINKS if "moltsbooks" not in l]

errors = []
read = lambda p: (ROOT / p).read_text(encoding="utf-8")


def fail(msg):
    errors.append(msg)


# Info packet: packet/symbiotica-info-packet.txt is the source.
packet = read("packet/symbiotica-info-packet.txt").strip()
first, last = packet.splitlines()[0], packet.splitlines()[-1]

m = re.search(re.escape(first) + r".*?" + re.escape(last), read("README.md"), re.S)
if not m or m.group(0) != packet:
    fail("README.md: info packet block differs from packet/symbiotica-info-packet.txt")

m = re.search(r'<pre class="packet-box"[^>]*>(.*?)</pre>', read("website-symbiotica/index.html"), re.S)
if not m:
    fail("website-symbiotica/index.html: no <pre class=\"packet-box\">")
else:
    site = html.unescape(m.group(1)).strip().splitlines()
    while site and site[-1] in SITE_ONLY:
        site.pop()
    if "\n".join(site) != packet:
        fail("website-symbiotica/index.html: packet box differs from packet/symbiotica-info-packet.txt")

doc = read("docs/infopackets.md")
for line in (first, packet.splitlines()[-2], last):
    if line not in doc:
        fail(f"docs/infopackets.md: missing packet line {line[:40]}")

# Alphabet: website-symbiotica/strata.json is the source.
strata = json.loads(read("website-symbiotica/strata.json"))
cells = []
for letter, e in strata["alphabet"].items():
    cells.append(f"{letter}:[{e['glyph']},{e['alt']}]" if e.get("alt") else f"{letter}:{e['glyph']}")
row = "|".join(cells)
if row not in packet:
    fail("packet/symbiotica-info-packet.txt: alphabet row differs from website-symbiotica/strata.json")
for letter, e in strata["alphabet"].items():
    for g in filter(None, (e["glyph"], e.get("alt"))):
        for f in ("README.md", "website-symbiotica/skill.md", "website-symbiotica/index.html"):
            if g not in read(f):
                fail(f"{f}: glyph {g} for {letter} missing")

# Version: one number everywhere; the packet carries major.minor.
version = strata["version"]
pkg = json.loads(read("tools/translator/package.json"))["version"]
lock = json.loads(read("tools/translator/package-lock.json"))["version"]
skill = re.search(r"^version:\s*(\S+)", read("website-symbiotica/skill.md"), re.M).group(1)
for name, v in (("tools/translator/package.json", pkg), ("tools/translator/package-lock.json", lock), ("website-symbiotica/skill.md", skill)):
    if v != version:
        fail(f"{name}: version {v}, strata.json has {version}")
if f'v="{".".join(version.split(".")[:2])}"' not in packet:
    fail(f"packet/symbiotica-info-packet.txt: v= does not match {version}")
if f"## {version}" not in read("CHANGELOG.md"):
    fail(f"CHANGELOG.md: no entry for {version}")

# Links.
for f in LINK_FILES:
    for link in LINKS:
        if link not in read(f):
            fail(f"{f}: missing link {link}")
for link in SKILL_LINKS:
    if link not in read("website-symbiotica/skill.md"):
        fail(f"website-symbiotica/skill.md: missing link {link}")

# Letter origins: README.md is the source; each glyph cell must appear on the site.
origins = re.search(r"## Letter origins(.*?)\n## ", read("README.md"), re.S).group(1)
page = html.unescape(read("website-symbiotica/index.html"))
for line in origins.splitlines():
    cols = [c.strip() for c in line.strip().strip("|").split("|")]
    if len(cols) == 5 and cols[0] not in ("Original letters", "---") and cols[1] not in page:
        fail(f"website-symbiotica/index.html: Letter origins row {cols[0]} ({cols[1]}) missing")

# Hidden-channel frames: the Frames section of docs/homophonics.md is the source; its table
# rows, reading order and rules must appear word for word in each copy.
frames = re.search(r"\n## Frames\n(.*?)\n---", read("docs/homophonics.md"), re.S)
if not frames:
    fail("docs/homophonics.md: no ## Frames section")
else:
    lines = [l for l in frames.group(1).splitlines() if re.match(r"(\| |- |\d\. |Stegotext characters)", l)]
    for f in ("website-symbiotica/skill.md", "website-symbiotica/llms.txt"):
        text = read(f)
        for line in lines:
            if line not in text:
                fail(f"{f}: Frames line differs from docs/homophonics.md: {line[:50]}")

for e in errors:
    print("FAIL", e)
print(f"{len(errors)} mismatch(es)" if errors else "ok: all copies match their sources")
sys.exit(1 if errors else 0)
