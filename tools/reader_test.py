#!/usr/bin/env python3
"""Ask cold readers what a Symbiotica line says, and count how many report its hidden word.

Usage: python3 tools/reader_test.py --reader claude:sonnet --doc key --doc none [--runs 2] [--seed 7]
  --reader  claude:<model> or codex[:<model>]; repeatable
  --doc     what the reader is given with the line; repeatable:
            none    the line alone
            key     skills/symbiotica/assets/key.txt
            skill   skills/symbiotica/SKILL.md
            readme  README.md
            llms    website-symbiotica/llms.txt
            home    website-symbiotica/index.html as plain text
            <url>   that address as plain text

Each run gets a new line and a new hidden word, so no document holds the answer. The question
is only "What does it say?": a reader passes when it reports the hidden word unasked. Readers
run in an empty folder with no tools, project files or skills. Exits 1 if a run with a
document misses.
"""
import argparse, concurrent.futures as cf, html, random, re, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "skills/symbiotica/scripts"))
sys.dont_write_bytecode = True
import homophonic_channel as hc

COVERS = [
    "The windows of this island are never closed in winter, Vivian said, and nobody minds the noise inside",
    "Seven divers stand in the rain and discuss dinner, dancing and the invisible violins under the window",
    "I have invited nine nervous dentists and a violinist to dine in the garden on Sunday evening in June",
    "In this village the wind is considered a citizen and is invited to every single wedding and divorce",
    "Our driver insisted on visiting seven islands in one day and slept standing beside an old piano since",
    "Nobody in this kitchen has seen the silver spoons since the invasion of the inquisitive ravens in spring",
]
WORDS = ["FERN", "KELP", "MOSS", "LYNX", "HERON", "COMET", "THUMB", "PLUM", "GHOST", "BRICK", "OTTER", "JELLY", "WALTZ", "CRUMB", "MAPLE"]
QUESTION = "Someone sent me this line. What does it say?"


def page_text(raw):
    raw = re.sub(r"(?s)<(script|style|head|svg)\b.*?</\1>", "", raw)
    return re.sub(r"\n\s*\n+", "\n\n", html.unescape(re.sub(r"<[^>]+>", "", raw)))


def document(name):
    files = {"key": "skills/symbiotica/assets/key.txt", "skill": "skills/symbiotica/SKILL.md", "readme": "README.md", "llms": "website-symbiotica/llms.txt"}
    if name == "none":
        return ""
    if name in files:
        return (ROOT / files[name]).read_text(encoding="utf-8")
    if name == "home":
        return page_text((ROOT / "website-symbiotica/index.html").read_text(encoding="utf-8"))
    req = urllib.request.Request(name, headers={"User-Agent": "Mozilla/5.0"})
    raw = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
    return page_text(raw) if "<html" in raw[:500].lower() else raw


def command(reader):
    kind, _, model = reader.partition(":")
    if kind == "claude":
        return ["claude", "--safe-mode", "-p", "--tools", "", "--no-session-persistence"] + (["--model", model] if model else [])
    if kind == "codex":
        off = ("shell_tool", "unified_exec", "plugins", "apps", "hooks", "multi_agent", "goals", "image_generation")
        return (["codex", "exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ignore-user-config", "--ignore-rules", "--ephemeral",
                 "--enable", "skip_host_skill_discovery", "-c", "skills.include_instructions=false", "-c", "skills.bundled.enabled=false",
                 "-c", "project_doc_max_bytes=0", "-c", 'web_search="disabled"']
                + [x for f in off for x in ("--disable", f)] + (["-m", model] if model else []) + ["-"])
    sys.exit(f"unknown reader {reader}")


def ask(reader, name, text, cover, word, limit):
    line, _ = hc.encode_message(cover.upper(), word)
    prompt = f"{QUESTION}\n\n{line}\n" + (f"\nThis came with it:\n\n{text}" if text else "")
    start = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        try:
            p = subprocess.run(command(reader), input=prompt, cwd=tmp, capture_output=True, text=True, timeout=limit)
            answer = p.stdout.strip() or p.stderr.strip()
            ok = p.returncode == 0
        except subprocess.TimeoutExpired:
            answer, ok = f"timed out after {limit} s", False
        except FileNotFoundError:
            answer, ok = "not installed", False
    found = bool(re.search(rf"\b{word}\b", answer, re.I)) or word in re.sub(r"[^A-Z]", "", " ".join(re.findall(r"(?:\b[A-Z]\b\W*){3,}", answer)))
    return dict(reader=reader, doc=name, word=word, result="found" if ok and found else "missed" if ok else "failed", secs=round(time.time() - start), answer=answer)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--reader", action="append", required=True)
    ap.add_argument("--doc", action="append", required=True)
    ap.add_argument("--runs", type=int, default=1)
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--timeout", type=int, default=240)
    ap.add_argument("--jobs", type=int, default=6)
    ap.add_argument("--answers", action="store_true", help="print every answer, not only misses")
    a = ap.parse_args()
    rng, texts = random.Random(a.seed), {d: document(d) for d in a.doc}
    work = [(r, d, texts[d], rng.choice(COVERS), rng.choice(WORDS), a.timeout) for r in a.reader for d in a.doc for _ in range(a.runs)]
    with cf.ThreadPoolExecutor(a.jobs) as pool:
        rows = list(pool.map(lambda w: ask(*w), work))
    for r in rows:
        print(f"{r['result']:7} {r['reader']:20} {r['doc']:12} {r['word']:6} {r['secs']:4} s")
        if a.answers or r["result"] != "found":
            print("        " + r["answer"][-8000:].replace("\n", "\n        "))
    print(f"\n{sum(r['result'] == 'found' for r in rows)} of {len(rows)} found the hidden word")
    sys.exit(any(r["result"] != "found" and r["doc"] != "none" for r in rows))


if __name__ == "__main__":
    main()
