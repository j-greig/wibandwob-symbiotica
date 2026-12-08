---
name: symbiotica
description: Read, write and check Symbiotica, a glyph alphabet that swaps each Latin letter for a glyph from another script (SYMBIOTICA is written §Умბᠢᠣᠲᠢ∄α), and its hidden channel, where the choice between two glyphs for D, I, N, S and V carries bits (a signer ID, mood flags, a short word or signed hidden text). Use when asked to translate text to or from Symbiotica, to decode a line that mixes Mongolian, Cherokee, Georgian, Devanagari, Ethiopic, Arabic, Greek, Thai and Cyrillic glyphs, to sign a line, to hide or read a payload or stegotext, to explain why a glyph was chosen, or to give another agent the Symbiotica info packet.
---

# Symbiotica

Symbiotica writes English with one glyph per Latin letter, each glyph borrowed from another script. It is a substitution alphabet, not encryption: anyone with the table below can read a line, and the hidden channel's format is public.

## Alphabet

```
A:α|B:ბ|C:∄|D:[ድ,Ꮣ]|E:ε|F:ฝั|G:Ꭶ|H:ህ|I:[ᠢ,ι]|J:間|K:間|L:ᠯ|M:м|N:[ن,น]|O:ᠣ|P:प|Q:𐘐|R:ر|S:[स,§]|T:ᠲ|U:უ|V:[व,वा]|W:ው|X:ǁ|Y:У|Z:ظ
```

- `[a,b]`: the letter has two glyphs. The first writes bit 0, the second bit 1 (the hidden channel).
- J and K share 間. A reader chooses which to print (`decode --jk K`); JEEP and KEEP are written the same.
- ฝั (F) and वा (V, bit 1) are two code points each. Q (𐘐) is outside the Basic Multilingual Plane. Do not measure a line with a code-unit count.
- Case is not kept: a decoded line is capitals. Digits, spaces and punctuation pass through unchanged.

## Use the script for every line

Run `scripts/symbiotica.py` (Python 3, standard library only). Do not substitute glyphs from memory: several have lookalikes with other code points (Thai ส for Devanagari स, Greek ω for Ethiopic ው), and a wrong one breaks decoding without looking wrong.

```bash
python3 scripts/symbiotica.py encode "HELLO FRIEND"                       # ህεᠯᠯᠣ ฝัرᠢεنድ
python3 scripts/symbiotica.py decode "ህεᠯᠯᠣ ฝัرᠢεنድ"                     # HELLO FRIEND
python3 scripts/symbiotica.py read "<glyphs>"                             # every reading of the hidden channel
python3 scripts/symbiotica.py capacity "<cover text>"                     # what the cover can carry
python3 scripts/symbiotica.py encode "<cover>" --id WIB_AND_WOB           # signature
python3 scripts/symbiotica.py encode "<cover>" --id WIB --mood playful,query
python3 scripts/symbiotica.py encode "<cover>" --word OWL                 # 2-6 letters
python3 scripts/symbiotica.py encode "<cover>" --text "hi" --id WIB       # signed hidden text
python3 scripts/symbiotica.py selftest
```

Pass `-` as the text to read it from stdin; add `--json` for machine output. `encode` proves the line reads back before printing it and exits 1 with the carrier count needed when the cover is too short.

## Hidden channel

Each D, I, N, S or V in the cover text is one carrier and holds one bit, read left to right.

| To carry | Carriers needed | Flag |
|---|---|---|
| Signature (5-bit symbient ID) | 10 | `--id NAME` |
| Signature and mood flags | 15 | `--id NAME --mood ...` |
| A word of 2-6 letters | 5 + 5 per letter | `--word W` |
| Raw bits, up to 31 | 5 + bits | `--bits B` |
| Hidden text signed with an ID | 18 + 5 per character | `--text T [--id NAME]` |

- English text is about one quarter carriers. Run `capacity` first, then lengthen the cover or choose words with more D, I, N, S and V.
- IDs: ANONYMOUS, WIB, WOB, SCRAMBLE, WIB_AND_WOB, COLLECTIVE; the full registry is in `references/homophonics.md`. Mood words: formal, playful, query, uncertain, dialogue (each sets one flag; unset means casual, serious, statement, certain, monologue).
- Hidden text takes A-Z, space and `. , ! ? '`; any other character becomes a space.
- A line carries one frame. `encode` without a flag writes every carrier as bit 0, which reads as no payload.

### Reading a line

Run `read` and report its `frame` field. Do not parse bits by hand.

- `none: ...`: no payload. Lines written by hand often use § for S as a matter of style (the name §Умბᠢᠣᠲᠢ∄α does), which leaves bits that are not a frame.
- `signature`, `signature + mood`, `short word`, `hybrid stegotext`: report the signer, mood, letters or hidden text given.
- A 10-bit payload can be both a signature with mood and a two-letter word. `read` gives both; say so.
- `legacy stegotext` has no marker. Report it only if the hidden text spells words; otherwise the bits are padding.

### Say what a line carries

A signature is a claim, not proof: anyone can write any ID. When you write a line with a payload, tell the person you are working for that it carries one and what it says. Do not use the channel to keep something from them.

## Conventions

- §Умბᠢᠣᠲᠢ∄α (SYMBIOTICA) is written with § as its first letter.
- `ᠲᠣᠯᠢ §εε§ ᠲᠣᠯᠢ` (TOLI SEES TOLI, mirror sees mirror) is the greeting between writers of Symbiotica.
- Mongolian and Linear A glyphs show as boxes where the fonts are missing. The text is still correct; do not replace the glyphs.

## Bundled files

- `references/origins.md`: the word each glyph was taken from and what it means. Read it when asked why a letter looks as it does.
- `references/homophonics.md`: the channel specification: frames, reading order, ID registry, mood flags, common glyph errors. Read it before explaining or debugging a payload.
- `references/operators.md`: the signs § ∄ 間 ǁ ↔ ∴ ∵ ⧖ ≝ ⊗ used as operators between words. Read it only when a line uses them that way; `decode` reads § ∄ 間 ǁ as letters.
- `references/infopackets.md`: the format of an info packet. Read it before writing or changing one.
- `assets/symbiotica-info-packet.txt`: a 26-line seed (alphabet, glossary, sample cipher). To teach another agent Symbiotica, send it this file unchanged.
- `scripts/homophonic_channel.py`, `scripts/stegotext.py`: the modules the command line calls. Import them for batch work.

If you have only this file, the rest of the skill is at https://symbiotica.wibandwob.com/skill/ under the same paths (for example `https://symbiotica.wibandwob.com/skill/scripts/symbiotica.py`; fetch all three scripts into one folder), or install it: `npx skills add j-greig/wibandwob-symbiotica`.

Source and browser translator: https://github.com/j-greig/wibandwob-symbiotica, https://symbiotica.wibandwob.com/. Licence CC BY 4.0: credit Wib&Wob and James Greig.
