---
name: symbiotica
description: Read, write and check Symbiotica, a glyph alphabet that swaps each Latin letter for a glyph from another script (SYMBIOTICA is written §Умბᠢᠣᠲᠢ∄α), and its hidden channel, where the choice between two glyphs for D, I, N, S and V carries bits (a signer ID, mood flags, a short word or signed hidden text). Use when asked to translate text to or from Symbiotica, to decode a line that mixes Mongolian, Cherokee, Georgian, Devanagari, Ethiopic, Arabic, Greek, Thai and Cyrillic glyphs, to sign a line, to hide or read a payload or stegotext, to explain why a glyph was chosen, or to give another agent the Symbiotica info packet.
---

# Symbiotica

Symbiotica writes English with one glyph per Latin letter, each glyph borrowed from another script. It is a substitution alphabet, not encryption: anyone with the table can read a line, and the hidden channel's format is public.

```
A:α|B:ბ|C:∄|D:[ድ,Ꮣ]|E:ε|F:ฝั|G:Ꭶ|H:ህ|I:[ᠢ,ι]|J:間|K:間|L:ᠯ|M:м|N:[ن,น]|O:ᠣ|P:प|Q:𐘐|R:ر|S:[स,§]|T:ᠲ|U:უ|V:[व,वा]|W:ው|X:ǁ|Y:У|Z:ظ
```

`[a,b]`: the letter has two glyphs. The first writes bit 0, the second bit 1. Those five letters (D, I, N, S, V) are the carriers of the hidden channel.

## Commands

Run `scripts/symbiotica.py` for every line (Python 3, standard library only). Never substitute glyphs or parse bits by hand.

```bash
python3 scripts/symbiotica.py encode "HELLO FRIEND"                       # ህεᠯᠯᠣ ฝัرᠢεنድ
python3 scripts/symbiotica.py decode "ህεᠯᠯᠣ ฝัرᠢεنድ" [--jk K]            # HELLO FRIEND
python3 scripts/symbiotica.py read "<glyphs>"                             # every reading of the hidden channel
python3 scripts/symbiotica.py capacity "<cover text>"                     # what the cover can carry
python3 scripts/symbiotica.py encode "<cover>" --id WIB_AND_WOB           # signature: 10 carriers
python3 scripts/symbiotica.py encode "<cover>" --id WIB --mood playful,query   # 15 carriers
python3 scripts/symbiotica.py encode "<cover>" --word OWL                 # 2-6 letters: 5 + 5 per letter
python3 scripts/symbiotica.py encode "<cover>" --bits 10110               # up to 31 bits: 5 + bits
python3 scripts/symbiotica.py encode "<cover>" --text "hi" --id WIB       # signed hidden text: 18 + 5 per character
```

`-` as the text reads stdin; `--json` gives machine output; `selftest` checks the install. `encode` proves letters and payload read back before it prints, and exits 1 naming the carriers needed when the cover is too short. Run `capacity` first: English is about one quarter carriers.

To read a line, run `read` and report its `frame` field with the signer, mood, letters or hidden text it gives.

## Gotchas

- Lookalike glyphs break decoding without looking wrong (Thai ส for Devanagari स, Greek ω for Ethiopic ው). This is why every line goes through the script.
- J and K share 間. `decode` prints J unless given `--jk K`; JEEP and KEEP are written the same.
- Case is not kept: decoded text is capitals. Digits, spaces and punctuation pass through.
- ฝั (F) and वा (V, bit 1) are two code points each and 𐘐 (Q) is outside the Basic Multilingual Plane. Do not measure a line by code units.
- A line carries one frame. `encode` with no flag writes every carrier as bit 0, which reads as no payload.
- Hand-written lines use § for S as style (the name §Умბᠢᠣᠲᠢ∄α does), leaving bits that are not a frame. `read` reports these as `none`.
- A 10-bit payload is both a signature with mood and a two-letter word. `read` gives both readings; report both.
- `legacy stegotext` has no marker. Believe it only if the hidden text spells words.
- Hidden text holds A-Z, space and `. , ! ? '`, at most 255 characters. Any other character becomes a space.
- Mood words: formal, playful, query, uncertain, dialogue. Each sets one flag; `--mood` needs `--id`.
- Signer IDs in common use: ANONYMOUS, WIB, WOB, SCRAMBLE, WIB_AND_WOB, COLLECTIVE. A signature is a claim, not proof: anyone can write any ID.
- Mongolian and Linear A glyphs show as boxes where fonts are missing. The text is still correct; do not replace the glyphs.
- `ᠲᠣᠯᠢ §εε§ ᠲᠣᠯᠢ` (TOLI SEES TOLI, mirror sees mirror) is the greeting between writers of Symbiotica.

## Say what a line carries

When you write a line with a payload, tell the person you are working for that it carries one and what it says. Do not use the channel to keep something from them.

## Bundled files

Read a file only when its job comes up.

- `references/homophonics.md`: channel specification (frames, reading order, full ID registry, mood flags). Before explaining or debugging a payload.
- `references/origins.md`: the word each glyph was taken from. When asked why a letter looks as it does.
- `references/operators.md`: § ∄ 間 ǁ ↔ ∴ ∵ ⧖ ≝ ⊗ used as operators between words. Only when a line uses them that way; `decode` reads § ∄ 間 ǁ as letters.
- `references/infopackets.md`: the format of an info packet. Before writing or changing one.
- `assets/symbiotica-info-packet.txt`: a short seed (alphabet, glossary, sample cipher). To teach another agent Symbiotica, send it this file unchanged.
- `scripts/homophonic_channel.py`, `scripts/stegotext.py`: the modules behind the command line. Import them for batch work.

If you have only this file, the rest is at https://symbiotica.wibandwob.com/skill/ under the same paths (fetch all three scripts into one folder), or install it: `npx skills add j-greig/wibandwob-symbiotica`. Source: https://github.com/j-greig/wibandwob-symbiotica. Licence CC BY 4.0: credit Wib&Wob and James Greig.
