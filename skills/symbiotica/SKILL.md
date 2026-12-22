---
name: symbiotica
description: Read, write and check Symbiotica, a glyph alphabet that swaps each Latin letter for a glyph from another script (SYMBIOTICA is written §Умბᠢᠣᠲᠢ∄α), and its hidden channel, where the choice between two glyphs for D, I, N, S and V carries bits (a hidden word or message, a signer ID, mood flags or signed hidden text). Use when asked to translate text to or from Symbiotica, to decode a line that mixes Mongolian, Cherokee, Georgian, Devanagari, Ethiopic, Arabic, Greek, Thai and Cyrillic glyphs, to sign a line, to hide or read a payload or stegotext, to explain why a glyph was chosen, or to give another agent the Symbiotica info packet.
---

# Symbiotica

Symbiotica writes English with one glyph per Latin letter, each glyph borrowed from another script. It is a substitution alphabet, not encryption: anyone with the table can read a line, and the hidden channel's format is public.

```
A:α|B:ბ|C:∄|D:[ድ,Ꮣ]|E:ε|F:ฝั|G:Ꭶ|H:ህ|I:[ᠢ,ι]|J:間|K:間|L:ᠯ|M:м|N:[ن,น]|O:ᠣ|P:प|Q:𐘐|R:ر|S:[स,§]|T:ᠲ|U:უ|V:[व,वा]|W:ው|X:ǁ|Y:У|Z:ظ
```

`[a,b]`: the letter has two glyphs. The first writes bit 0, the second bit 1. Those five letters (D, I, N, S, V) are the carriers of the hidden channel.

## Read a hidden message by eye

Use this when you cannot run the script. A line can say two things: the letters, and the choice between the two glyphs of D, I, N, S and V. Always check for the second.

```
ᠲህεرε ι§ นᠣᠲህιนᎦ ህᠢᏓᏓεน ιน ᠲህᠢ§ §εนᠲεن∄ε, ι ιنसᠢसᠲ
```

The letters say THERE IS NOTHING HIDDEN IN THIS SENTENCE, I INSIST. The glyph choices say OWL.

1. Go one word at a time and write the bits down, as in the second table. Write a bit for each D, I, N, S and V: 0 or 1 from this table. Skip every other glyph.

| | D | I | N | S | V |
|---|---|---|---|---|---|
| **0** | ድ | ᠢ | ن | स | व |
| **1** | Ꮣ | ι | น | § | वा |

| Word | Its carrier glyphs | Bits |
|---|---|---|
| IS | ι, § | 1 1 |
| NOTHING | น, ι, น | 1 1 1 |
| HIDDEN | ᠢ, Ꮣ, Ꮣ, น | 0 1 1 1 |
| IN | ι, น | 1 1 |
| THIS | ᠢ, § | 0 1 |
| SENTENCE | §, น, ن | 1 1 0 |
| I | ι | 1 |
| INSIST | ι, ن, स, ᠢ, स | 1 0 0 0 0 |

2. Join the bits and cut them into fives.
3. If the first five are `11111`, that is START: a message follows. No letter is 31.
4. Each five is a number: 1 = A to 26 = Z, 27 = space, 28 = `,` 29 = `!` 30 = `?`. Landmarks: E 5, J 10, O 15, T 20, Y 25.
5. Stop at `00000` (END) or at the end of the line.
6. START means there is a message. If yours comes out as nonsense, you probably skipped a letter or misread a glyph: count the D, I, N, S and V in each word again. ن (Arabic, 0) and น (Thai, 1) are the easiest to mix up.

```
carriers   I S N I N    I D D N I    N I S S N    N I I N S    I S
bits       1 1 1 1 1    0 1 1 1 1    1 0 1 1 1    0 1 1 0 0    0 0
number        31           15           23           12
means       START           O            W            L         end
```

If the first five are anything else, they are a length: that many payload bits follow. `00000` means nothing is hidden, and `00101` then five bits is a signature. The other frames are in `references/homophonics.md`.

## Commands

If you can run code, run `scripts/symbiotica.py` for every line (Python 3, standard library only) instead of substituting glyphs or parsing bits by eye.

```bash
python3 scripts/symbiotica.py encode "HELLO FRIEND"                       # ህεᠯᠯᠣ ฝัرᠢεنድ
python3 scripts/symbiotica.py decode "ህεᠯᠯᠣ ฝัرᠢεنድ" [--jk K]            # HELLO FRIEND
python3 scripts/symbiotica.py read "<glyphs>"                             # every reading of the hidden channel, with a ruler
python3 scripts/symbiotica.py capacity "<cover text>"                     # what the cover can carry
python3 scripts/symbiotica.py encode "<cover>" --id WIB_AND_WOB           # signature: 10 carriers
python3 scripts/symbiotica.py encode "<cover>" --id WIB --mood playful,query   # 15 carriers
python3 scripts/symbiotica.py encode "<cover>" --word "OWL"               # hidden message: 5 + 5 per character
python3 scripts/symbiotica.py encode "<cover>" --bits 10110               # up to 30 bits: 5 + bits
python3 scripts/symbiotica.py encode "<cover>" --text "hi" --id WIB       # signed hidden text: 18 + 5 per character
```

`-` as the text reads stdin; `--json` gives machine output; `selftest` checks the install. `encode` proves letters and payload read back before it prints, and exits 1 naming the carriers needed when the cover is too short. Run `capacity` first: English is about one quarter carriers.

To read a line, run `read` and report its `frame` field with the message, signer, mood, letters or hidden text it gives.

## Gotchas

- Lookalike glyphs break decoding without looking wrong (Thai ส for Devanagari स, Greek ω for Ethiopic ው). This is why every line goes through the script.
- J and K share 間. `decode` prints J unless given `--jk K`; JEEP and KEEP are written the same.
- Case is not kept: decoded text is capitals. Digits, spaces and punctuation pass through.
- ฝั (F) and वा (V, bit 1) are two code points each and 𐘐 (Q) is outside the Basic Multilingual Plane. Do not measure a line by code units.
- A line carries one frame. `encode` with no flag writes every carrier as bit 0, which reads as no payload.
- Hand-written lines use § for S as style (the name §Умბᠢᠣᠲᠢ∄α does), leaving bits that are not a frame. `read` reports these as `none`.
- A 10-bit payload with no START is both a signature with mood and a two-letter word. `read` gives both readings; report both.
- To hide a word or message, use `--word`: it starts with START, so a reader can find it. Use `--text` only when the message must carry a signer ID.
- `legacy stegotext` has no marker. Believe it only if the hidden text spells words.
- `--word` holds A-Z, space and `, ! ?`, any length the cover can carry. `--text` holds A-Z, space and `. , ! ? '`, at most 255 characters. Any other character becomes a space.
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
- `assets/key.txt`: one page that teaches a person or an agent to read a line and its hidden word. Send it with any line you give to someone new; without it, readers find the sentence and miss the word.
- `assets/symbiotica-info-packet.txt`: a short seed (alphabet, glossary, sample cipher). To teach another agent Symbiotica, send it this file unchanged.
- `scripts/homophonic_channel.py`, `scripts/stegotext.py`: the modules behind the command line. Import them for batch work.

If you have only this file, the rest is at https://symbiotica.wibandwob.com/skill/ under the same paths (fetch all three scripts into one folder); `/references/`, `/scripts/` and `/assets/` at the site root work too, or install it: `npx skills add j-greig/wibandwob-symbiotica`. Source: https://github.com/j-greig/wibandwob-symbiotica. Licence CC BY 4.0: credit Wib&Wob and James Greig.
