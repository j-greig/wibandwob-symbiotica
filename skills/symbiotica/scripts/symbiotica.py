#!/usr/bin/env python3
"""Symbiotica command line: translate, sign, hide and read. Standard library only.

    python3 symbiotica.py encode "HELLO FRIEND"                      plain line, no payload
    python3 symbiotica.py encode COVER --id WIB_AND_WOB              signature (10 carriers)
    python3 symbiotica.py encode COVER --id WIB --mood playful,query signature + mood (15 carriers)
    python3 symbiotica.py encode COVER --word OWL                    2-6 letters (5 + 5 per letter)
    python3 symbiotica.py encode COVER --bits 10110                  raw payload, up to 31 bits
    python3 symbiotica.py encode COVER --text "hi" --id WIB          signed hidden text (18 + 5 per character)
    python3 symbiotica.py decode GLYPHS [--jk K]                     letters only
    python3 symbiotica.py read GLYPHS                                every reading of the hidden channel
    python3 symbiotica.py capacity COVER                             what a cover text can carry
    python3 symbiotica.py selftest                                   round-trip every frame

Pass - as the text to read it from stdin. Add --json for machine output. Exits 1 on failure.
It calls homophonic_channel.py and stegotext.py in this folder; the frames are specified in
references/homophonics.md.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import homophonic_channel as hc  # noqa: E402
import stegotext as st  # noqa: E402

MOOD_WORDS = {"formal": "formality", "playful": "affect", "query": "speech_act",
              "uncertain": "epistemic", "dialogue": "engagement"}
MOOD_ORDER = ["formality", "affect", "speech_act", "epistemic", "engagement"]
CARRIER_GLYPHS = set(hc.DECODE_TABLE) | {"ा"}


def plain(text):
    """Substitute every letter; every carrier takes its bit-0 glyph, which reads as no payload."""
    out = []
    for c in text:
        u = c.upper()
        if u in hc.ENCODE_TABLE:
            out.append(hc.ENCODE_TABLE[u][0])
        else:
            out.append(hc.FULL_CIPHER.get(u, c))
    return "".join(out)


def to_latin(glyphs, jk="J"):
    """Letters only. J and K share one glyph, so the reader picks which to print."""
    return hc.decode(glyphs.replace("間", "\0"))[0].replace("\0", jk)


def mood_of(bits):
    return {hc.MOOD_FLAGS[i][0]: hc.MOOD_FLAGS[i][1][int(b)] for i, b in enumerate(bits)}


def read(glyphs):
    """Every reading of a line, then one verdict in the order references/homophonics.md gives."""
    latin, payload, meta = hc.decode(glyphs)
    carriers, declared = meta["carriers_found"], meta["declared_length"]
    truncated = carriers >= 5 and carriers < 5 + declared
    _, hidden, s_signer, s_meta = st.decode_stegotext(glyphs)
    fmt = s_meta.get("format")
    out = {
        "latin": to_latin(glyphs),
        "carriers": carriers,
        "raw_bits": meta["raw_bits"],
        "standard": {"declared_length": declared, "payload": payload, "truncated": truncated,
                     "signer": None, "mood": None, "letters": None},
        "stegotext": {"format": fmt, "hidden": hidden or None, "signer": s_signer,
                      "error": s_meta.get("error")},
    }
    std = out["standard"]
    if not truncated and len(payload) in (5, 10):
        std["signer"] = hc.SYMBIENT_IDS[int(payload[:5], 2)]
    if not truncated and len(payload) == 10:
        std["mood"] = mood_of(payload[5:])
    if not truncated and 10 <= len(payload) <= 30:
        std["letters"] = meta["letters"]

    if carriers < 5:
        frame = "none: fewer than 5 carriers"
    elif truncated:
        frame = "none: the length prefix asks for more carriers than the line has (carriers chosen by hand, not a frame)"
    elif fmt == "hybrid" and not s_meta.get("error"):
        frame = "hybrid stegotext"
    elif len(payload) == 5:
        frame = "signature"
    elif len(payload) == 10 and std["letters"]:
        frame = "signature + mood, or a two-letter word: both readings are given"
    elif len(payload) == 10:
        frame = "signature + mood"
    elif std["letters"]:
        frame = "short word"
    elif fmt == "legacy" and not s_meta.get("error"):
        frame = "legacy stegotext (no marker: believe it only if the hidden text spells words)"
    elif declared == 0:
        frame = "none: plain line"
    else:
        frame = "standard payload"
    out["frame"] = frame
    return out


def encode(a):
    text = a.text
    modes = [x for x in ("word", "bits", "hidden") if getattr(a, x) is not None]
    if len(modes) > 1 or (modes and modes != ["hidden"] and (a.id or a.mood)):
        raise ValueError("choose one of --word, --bits, --text or --id [--mood]")
    if a.mood and not a.id:
        raise ValueError("--mood needs --id: a 5-bit payload alone reads as a signer")
    carries = bool(modes or a.id)
    if carries and CARRIER_GLYPHS & set(text):
        raise ValueError("cover text already holds carrier glyphs; give plain Latin text")
    rand = a.padding == "random"

    if a.hidden is not None:
        enc, meta = st.encode_stegotext(text, a.hidden, a.id or "ANONYMOUS")
        frame, bits = "hybrid stegotext", meta["payload_bits"]
    elif carries:
        if a.word:
            payload, frame = hc.letters_to_payload(a.word), "short word"
        elif a.bits is not None:
            payload, frame = a.bits, "standard payload"
        else:
            payload, frame = hc._format_bits(hc._lookup_symbient_id(a.id)), "signature"
            if a.mood:
                on = set()
                for w in a.mood.split(","):
                    if w.strip() not in MOOD_WORDS:
                        raise ValueError(f"unknown mood '{w.strip()}'; use {', '.join(MOOD_WORDS)}")
                    on.add(MOOD_WORDS[w.strip()])
                payload += "".join("1" if k in on else "0" for k in MOOD_ORDER)
                frame = "signature + mood"
        enc, meta = hc.encode(text, payload, randomize_unused=rand)
        bits = meta["bits_encoded"]
    else:
        enc, frame, bits = plain(text), "none: plain line", ""

    # Prove the line reads back before handing it over.
    want = "".join("J" if c.upper() == "K" else (c.upper() if c.upper() in hc.ENCODE_TABLE or c.upper() in hc.FULL_CIPHER else c) for c in text)
    if to_latin(enc) != want:
        raise ValueError("round trip failed: the encoded line does not read back as the input")
    return {"encoded": enc, "frame": frame, "bits": bits,
            "carriers_needed": len(bits), "carriers_total": hc.count_carriers(text)}


def capacity(text):
    n = hc.count_carriers(text)
    return {"carriers": n, "signature": n >= 10, "signature_and_mood": n >= 15,
            "word_letters": max(0, min(6, (n - 5) // 5)), "raw_bits": max(0, min(31, n - 5)),
            "hidden_text_characters": max(0, (n - 18) // 5)}


def selftest():
    cover = "DIVIDED NIGHT SINGS INSIDE VISIONS AND DISTANT WINDS DESCEND IN SILENCE"
    ns = lambda **k: argparse.Namespace(**{"text": cover, "id": None, "mood": None, "word": None,
                                           "bits": None, "hidden": None, "padding": "zero", **k})
    checks = []
    r = read(encode(ns(text="Hello, friend"))["encoded"])
    checks.append(("plain", r["latin"] == "HELLO, FRIEND" and r["frame"].startswith("none")))
    r = read(encode(ns(id="SCRAMBLE"))["encoded"])
    checks.append(("signature", r["frame"] == "signature" and r["standard"]["signer"] == "SCRAMBLE"))
    r = read(encode(ns(id="WIB", mood="playful,query"))["encoded"])
    checks.append(("mood", r["standard"]["signer"] == "WIB" and r["standard"]["mood"]["affect"] == "playful"
                   and r["standard"]["mood"]["speech_act"] == "query"))
    r = read(encode(ns(word="OWL"))["encoded"])
    checks.append(("word", r["frame"] == "short word" and r["standard"]["letters"] == "OWL"))
    r = read(encode(ns(hidden="hi", id="WIB"))["encoded"])
    checks.append(("hidden text", r["frame"] == "hybrid stegotext" and r["stegotext"]["hidden"] == "HI"
                   and r["stegotext"]["signer"] == "WIB"))
    r = read("∄αن Уᠣუ §पεα間 §Умბᠢᠣᠲᠢ∄α?")
    checks.append(("hand-written line", r["frame"].startswith("none") and to_latin("§पεα間", "K") == "SPEAK"))
    for name, ok in checks:
        print(("ok    " if ok else "FAIL  ") + name)
    return all(ok for _, ok in checks)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("encode")
    e.add_argument("text")
    e.add_argument("--id")
    e.add_argument("--mood")
    e.add_argument("--word")
    e.add_argument("--bits")
    e.add_argument("--text", dest="hidden")
    e.add_argument("--padding", choices=["zero", "random"], default="zero")
    d = sub.add_parser("decode")
    d.add_argument("text")
    d.add_argument("--jk", choices=["J", "K"], default="J")
    for name in ("read", "capacity"):
        sub.add_parser(name).add_argument("text")
    sub.add_parser("selftest")
    for s in sub.choices.values():
        s.add_argument("--json", action="store_true")
    a = p.parse_args()

    if a.cmd == "selftest":
        sys.exit(0 if selftest() else 1)
    if a.text == "-":
        a.text = sys.stdin.read().rstrip("\n")
    try:
        if a.cmd == "encode":
            out, line = encode(a), None
            line = out["encoded"]
        elif a.cmd == "decode":
            out = {"latin": to_latin(a.text, a.jk)}
            line = out["latin"]
        elif a.cmd == "read":
            out = read(a.text)
            s, g = out["standard"], out["stegotext"]
            line = "\n".join([
                f"latin:     {out['latin']}",
                f"frame:     {out['frame']}",
                f"carriers:  {out['carriers']}  bits {out['raw_bits'] or '-'}",
                f"standard:  length {s['declared_length']}, payload {s['payload'] or '-'}, signer {s['signer'] or '-'}, "
                f"mood {s['mood'] or '-'}, letters {s['letters'] or '-'}",
                f"stegotext: format {g['format'] or '-'}, hidden {g['hidden'] or '-'}, signer {g['signer'] or '-'}"
                + (f" ({g['error']})" if g["error"] else ""),
            ])
        else:
            out = capacity(a.text)
            line = (f"{out['carriers']} carriers: signature {'yes' if out['signature'] else 'no'}, "
                    f"signature + mood {'yes' if out['signature_and_mood'] else 'no'}, "
                    f"word of up to {out['word_letters']} letters, "
                    f"hidden text of up to {out['hidden_text_characters']} characters")
    except ValueError as err:
        print(f"error: {err}", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(out, ensure_ascii=False, indent=2) if a.json else line)


if __name__ == "__main__":
    main()
