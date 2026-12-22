#!/usr/bin/env python3
"""Symbiotica command line: translate, sign, hide and read. Standard library only.

    python3 symbiotica.py encode "HELLO FRIEND"                      plain line, no payload
    python3 symbiotica.py encode COVER --id WIB_AND_WOB              signature (10 carriers)
    python3 symbiotica.py encode COVER --id WIB --mood playful,query signature + mood (15 carriers)
    python3 symbiotica.py encode COVER --word "OWL"                  spelled message: START, letters, END (5 + 5 per character)
    python3 symbiotica.py encode COVER --bits 10110                  raw payload, up to 30 bits
    python3 symbiotica.py encode COVER --text "hi" --id WIB          signed hidden text (18 + 5 per character)
    python3 symbiotica.py decode GLYPHS [--jk K]                     letters only
    python3 symbiotica.py read GLYPHS                                every reading of the hidden channel, with a ruler
    python3 symbiotica.py capacity COVER                             what a cover text can carry
    python3 symbiotica.py selftest                                   round-trip every frame

Pass - as the text to read it from stdin. Add --json for machine output. Exits 1 on failure
and 2 on a usage error.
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


def ruler(glyphs, bits, message):
    """Carriers, bits and meanings in groups of 5, one group per row."""
    carriers = [c for c in to_latin(glyphs) if c in "DINSV"]
    rows = []
    for i in range(0, len(bits), 5):
        b, n = bits[i:i + 5], int(bits[i:i + 5], 2)
        if i == 0:
            what = "START" if message else f"length {n}" if len(b) == 5 else "-"
        elif message:
            what = (hc.OPEN_CHARS[n].replace(" ", "space") if i // 5 <= len(message)
                    else "END" if i // 5 == len(message) + 1 else "padding")
        else:
            what = "payload" if i < 5 + int(bits[:5], 2) else "padding"
        rows.append(f"  {' '.join(carriers[i:i + 5]):<9}  {b:<5}  {n if len(b) == 5 else '-':>2}  {what}")
    return rows


def read(glyphs):
    """Every reading of a line, then one verdict in the order references/homophonics.md gives."""
    latin, payload, meta = hc.decode(glyphs)
    carriers, declared = meta["carriers_found"], meta["declared_length"]
    truncated = carriers >= 5 and carriers < 5 + declared
    _, hidden, s_signer, s_meta = st.decode_stegotext(glyphs)
    fmt = s_meta.get("format")
    out = {
        "latin": to_latin(glyphs),
        "message": meta["message"],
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

    if meta["message"]:
        frame = "spelled message"
        std["truncated"], std["declared_length"] = False, 0
        out["stegotext"] = {"format": None, "hidden": None, "signer": None, "error": None}
    elif carriers < 5:
        frame = "none: fewer than 5 carriers"
    elif truncated:
        frame = "none: the length prefix asks for more carriers than the line has (carriers chosen by hand, not a frame)"
    elif fmt == "hybrid" and not s_meta.get("error"):
        frame = "hybrid stegotext"
    elif fmt == "hybrid":
        frame = f"signature, or hybrid stegotext cut short ({s_meta['error']})"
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
    # Stegotext has an 8-bit field, so groups of 5 would mislead; a line with no frame has nothing to show.
    out["ruler"] = [] if frame.startswith("none") or "stegotext" in frame else ruler(glyphs, meta["raw_bits"], meta["message"])
    return out


def norm_hidden(t):
    """Hidden text as the 5-bit character set stores it."""
    return "".join(c if c in st.CHAR_TO_5BIT else " " for c in t.upper())


def encode(a):
    text = a.text
    given = [x for x in ("word", "bits", "hidden", "id", "mood") if getattr(a, x) is not None]
    for x in given:
        if getattr(a, x) == "":
            raise ValueError(f"--{'text' if x == 'hidden' else x} is empty")
    allowed = [set(), {"word"}, {"bits"}, {"hidden"}, {"hidden", "id"}, {"id"}, {"id", "mood"}]
    if set(given) not in allowed:
        raise ValueError("choose one of: --word, --bits, --text [--id], --id [--mood]"
                         + (" (--mood needs --id: a 5-bit payload alone reads as a signer)" if given == ["mood"] else ""))
    if given and CARRIER_GLYPHS & set(text):
        raise ValueError("cover text already holds carrier glyphs; give plain Latin text")
    name = a.id.upper().replace(" ", "_") if a.id else None
    if name is not None:
        hc._lookup_symbient_id(name)

    if a.hidden is not None:
        if len(a.hidden) > 255:
            raise ValueError("hidden text is at most 255 characters (8-bit length field)")
        want_hidden, signer = norm_hidden(a.hidden), name or "ANONYMOUS"
        if not want_hidden.strip():
            raise ValueError("hidden text has no storable character (A-Z, space and . , ! ? ')")
        enc, meta = st.encode_stegotext(text, a.hidden, signer)
        frame, bits = "hybrid stegotext", meta["payload_bits"]
        proof = lambda r: (r["frame"] == "hybrid stegotext" and r["stegotext"]["hidden"] == want_hidden
                           and r["stegotext"]["signer"] == signer)
    elif given:
        if a.word is not None:
            enc, meta = hc.encode_message(text, a.word)
            payload, frame, bits = None, "spelled message", meta["bits_encoded"]
            proof = lambda r: r["message"] == a.word.upper()
        elif a.bits is not None:
            if set(a.bits) - set("01") or len(a.bits) > 30:
                raise ValueError("--bits takes 1 to 30 characters, each 0 or 1")
            payload, frame = a.bits, "standard payload"
            proof = lambda r: True
        else:
            payload, frame, mood = hc._format_bits(hc.SYMBIENT_NAMES[name]), "signature", None
            if a.mood:
                on = set()
                for w in a.mood.split(","):
                    if w.strip() not in MOOD_WORDS:
                        raise ValueError(f"unknown mood '{w.strip()}'; use {', '.join(MOOD_WORDS)}")
                    on.add(MOOD_WORDS[w.strip()])
                moodbits = "".join("1" if k in on else "0" for k in MOOD_ORDER)
                payload, frame, mood = payload + moodbits, "signature + mood", mood_of(moodbits)
            proof = lambda r: r["standard"]["signer"] == name and r["standard"]["mood"] == mood
        if payload is not None:
            enc, meta = hc.encode(text, payload, randomize_unused=False)
            bits = meta["bits_encoded"]
            check = proof
            proof = lambda r: (not r["standard"]["truncated"] and r["standard"]["payload"] == payload
                               and r["stegotext"]["format"] == "standard" and check(r))
    else:
        enc, frame, bits = plain(text), "none: plain line", ""
        proof = lambda r: r["frame"].startswith("none") or r["standard"]["declared_length"] == 0

    # Prove the line reads back, letters and payload, before handing it over.
    want = "".join("J" if c.upper() == "K" else (c.upper() if c.upper() in hc.ENCODE_TABLE or c.upper() in hc.FULL_CIPHER else c) for c in text)
    if to_latin(enc) != want:
        raise ValueError("round trip failed: the encoded line does not read back as the input")
    if not proof(read(enc)):
        raise ValueError("round trip failed: the payload does not read back from the encoded line")
    return {"encoded": enc, "frame": frame, "bits": bits,
            "carriers_needed": len(bits), "carriers_total": hc.count_carriers(text)}


def capacity(text):
    n = hc.count_carriers(text)
    return {"carriers": n, "signature": n >= 10, "signature_and_mood": n >= 15,
            "message_characters": (n - 5) // 5 if n >= 15 else 0, "raw_bits": max(0, min(30, n - 5)),
            "hidden_text_characters": max(0, min(255, (n - 18) // 5))}


def selftest():
    cover = "DIVIDED NIGHT SINGS INSIDE VISIONS AND DISTANT WINDS DESCEND IN SILENCE"
    ns = lambda **k: argparse.Namespace(**{"text": cover, "id": None, "mood": None, "word": None,
                                           "bits": None, "hidden": None, **k})
    checks = []
    r = read(encode(ns(text="Hello, friend"))["encoded"])
    checks.append(("plain", r["latin"] == "HELLO, FRIEND" and r["frame"].startswith("none")))
    r = read(encode(ns(id="SCRAMBLE"))["encoded"])
    checks.append(("signature", r["frame"] == "signature" and r["standard"]["signer"] == "SCRAMBLE"))
    r = read(encode(ns(id="WIB", mood="playful,query"))["encoded"])
    checks.append(("mood", r["standard"]["signer"] == "WIB" and r["standard"]["mood"]["affect"] == "playful"
                   and r["standard"]["mood"]["speech_act"] == "query"))
    r = read(encode(ns(word="OWL"))["encoded"])
    checks.append(("word", r["frame"] == "spelled message" and r["message"] == "OWL"
                   and r["standard"]["signer"] is None and "START" in r["ruler"][0]))
    r = read(encode(ns(text=cover + " " + cover, word="meet at dawn"))["encoded"])
    checks.append(("message with spaces", r["message"] == "MEET AT DAWN"))
    tight = "THERE IS NOTHING HIDDEN IN THIS SENTENCE, I INSIST"
    checks.append(("the line's end closes a message", read(encode(ns(text=tight, word="OWL"))["encoded"])["message"] == "OWL"))
    r = read(hc.encode(tight, hc.letters_to_payload("OWL"), randomize_unused=False)[0])
    checks.append(("short word without START is still read", r["frame"] == "short word" and r["standard"]["letters"] == "OWL"))
    r = read(encode(ns(hidden="hi", id="WIB"))["encoded"])
    checks.append(("hidden text", r["frame"] == "hybrid stegotext" and r["stegotext"]["hidden"] == "HI"
                   and r["stegotext"]["signer"] == "WIB"))
    r = read(encode(ns(bits="1011001"))["encoded"])
    checks.append(("raw bits", r["frame"] == "standard payload" and r["standard"]["payload"] == "1011001"))
    r = read(encode(ns(hidden="ok!", id="SYMBIENT_6"))["encoded"])
    checks.append(("hidden text, registry ID", r["stegotext"]["hidden"] == "OK!" and r["stegotext"]["signer"] == "SYMBIENT_6"))
    r = read(st.encode_stegotext(cover, "HI")[0])
    checks.append(("legacy frame is read and labelled", r["frame"].startswith("legacy") and r["stegotext"]["hidden"] == "HI"))
    whole = encode(ns(hidden="hi", id="WIB"))["encoded"]
    cut = "".join(list(whole)[:len(whole) // 2])
    checks.append(("cut hybrid line is flagged", "cut short" in read(cut)["frame"]))
    checks.append(("10 carriers hold a signature", read(encode(ns(text="DINSV DINSV", id="WOB"))["encoded"])["standard"]["signer"] == "WOB"))
    checks.append(("capacity", capacity("DINSV DINSV")["message_characters"] == 0 and capacity("DINSV " * 3)["message_characters"] == 2
                   and capacity("D" * 2000)["hidden_text_characters"] == 255))

    def refused(**k):
        try:
            encode(ns(**k))
        except ValueError:
            return True
        return False
    checks.append(("refusals", all([
        refused(text="DINSV DINS", id="WOB"), refused(word="A"), refused(word="IT'S"), refused(word=" OWL"), refused(word="A" * 60), refused(word=""), refused(bits="1" * 31),
        refused(bits="102"), refused(mood="playful"), refused(hidden="hi", id="WIB", mood="query"),
        refused(hidden=""), refused(hidden="#"), refused(text="D" * 2000, hidden="A" * 256),
        refused(id="NOBODY"), refused(word="OWL", id="WIB"), refused(text="§ DINSV DINSV DINSV", id="WIB"),
    ])))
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
                *([f"message:   {out['message']}"] if out["message"] else []),
                f"frame:     {out['frame']}",
                f"carriers:  {out['carriers']}  bits {out['raw_bits'] or '-'}",
                f"standard:  length {s['declared_length']}, payload {s['payload'] or '-'}, signer {s['signer'] or '-'}, "
                f"mood {s['mood'] or '-'}, letters {s['letters'] or '-'}",
                f"stegotext: format {g['format'] or '-'}, hidden {g['hidden'] or '-'}, signer {g['signer'] or '-'}"
                + (f" ({g['error']})" if g["error"] else ""),
                *(["ruler:     carriers, bits, value, meaning"] + out["ruler"] if out["ruler"] else []),
            ])
        else:
            out = capacity(a.text)
            line = (f"{out['carriers']} carriers: signature {'yes' if out['signature'] else 'no'}, "
                    f"signature + mood {'yes' if out['signature_and_mood'] else 'no'}, "
                    f"spelled message of up to {out['message_characters']} characters, "
                    f"hidden text of up to {out['hidden_text_characters']} characters")
    except Exception as err:  # every failure is one line and exit 1
        print(f"error: {err}", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(out, ensure_ascii=False, indent=2) if a.json else line)


if __name__ == "__main__":
    main()
