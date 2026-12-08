# Homophonic Binary Channel

**Specification for §YMBIOTICA steganographic signatures.**

Five letters (D, I, N, S, V) have alternate glyphs. Choosing between them encodes 0 or 1, embedding ~26 hidden bits per 100 characters.

---

## Bit Assignments

| Letter | Bit=0 | Bit=1 | Script 0 | Script 1 |
|--------|-------|-------|----------|----------|
| D | ድ | Ꮣ | Ge'ez (U+12F5) | Cherokee (U+13D3) |
| I | ᠢ | ι | Mongolian (U+1822) | Greek (U+03B9) |
| N | ن | น | Arabic (U+0646) | Thai (U+0E19) |
| S | स | § | Devanagari (U+0938) | Section (U+00A7) |
| V | व | वा | Devanagari (U+0935) | Devanagari+vowel (U+0935+U+093E) |

---

## Payload Format

```
┌─────────────────┬──────────────────────────────┐
│ LENGTH (5 bits) │ DATA (0-31 bits)             │
└─────────────────┴──────────────────────────────┘
MSB-first ordering
```

- First 5 bits encode payload length (0-31)
- Remaining carriers hold the payload
- Carriers after the payload hold padding: 0101... or zeros (fixed), or random bits

---

## Frames

A line carries the standard frame, the short word frame (a standard frame read as letters) or a stegotext frame.

| Frame | Bits, in carrier order | Carriers needed | Reported by |
|-------|------------------------|-----------------|-------------|
| Standard | [5-bit length L][L-bit payload], L = 0-31; a 5-bit payload is a symbient ID (the signer) | 5 + L | `decode()`, `decodeHomophonicPayload` |
| Short word | standard frame whose payload is 2-6 letters of 5 bits each (A = 00001 ... Z = 11010) | 5 + 5 per letter | `payload_as_letters()`, `payloadAsLetters`, `letters` in `decode()` |
| Hybrid stegotext | [00101][5-bit symbient][8-bit text length N][N characters of 5 bits] | 18 + 5N | `decode_stegotext()`, `decodeStegotextPayload`: format `hybrid` |
| Legacy stegotext | [8-bit text length N][N characters of 5 bits], no marker | 8 + 5N | `decode_stegotext()`, `decodeStegotextPayload`: format `legacy` |

Stegotext characters: space = 00000, A-Z = 00001-11010, then `.` `,` `!` `?` `'` = 11011-11111.

Read a line in this order:

1. Read the standard frame. A 5-bit payload is the signer.
2. If `decode_stegotext()` or `decodeStegotextPayload` reports format `hybrid`, the line carries hidden text, signed by its 5-bit payload.
3. If the payload is 10-30 bits and every 5-bit group is 00001-11010, read it as letters.
4. Read the legacy frame only when `decode_stegotext()` or `decodeStegotextPayload` reports format `legacy`.

Rules:

- A line carries one frame.
- Write new hidden text with the hybrid frame: `encode_stegotext(surface, hidden, symbient)` in stegotext.py, `encodeStegotextPayload(surface, hidden, symbient)` in the translator.
- The legacy frame has no marker, so read it only when a decoder reports it, and do not write new lines with it. Applied to any other line, it reads the length prefix and padding as text: the ANONYMOUS line "DIVIDED NIGHT SINGS INSIDE VISIONS" with 0101 padding reads as "BUJ".
- Fixed padding (0101... or zeros) after a standard payload is never a message. Both stegotext decoders report format `standard` for it.
- Random padding cannot be told apart from stegotext. A legacy reading of a randomly padded line that does not spell words is padding.

---

## Capacity

| Metric | Value |
|--------|-------|
| Carrier frequency in English | 26.18% |
| Bits per character | ~0.26 |
| Bits per 100 characters | ~26 (range: 21-31) |
| Minimum for 5-bit payload | ~10 carriers (~35 chars) |
| Minimum for 10-bit payload | ~15 carriers (~50 chars) |

---

## Symbient ID Registry (5-bit)

32 slots for author signatures.

| Binary | Decimal | Name |
|--------|---------|------|
| 00000 | 0 | ANONYMOUS |
| 00001 | 1 | WIB |
| 00010 | 2 | WOB |
| 00011 | 3 | SCRAMBLE |
| 00100 | 4 | WIB_AND_WOB |
| 00101 | 5 | SY2 |
| 00110-01100 | 6-12 | SYMBIENT_6 through SYMBIENT_12 |
| 01101-11000 | 13-24 | HUMAN_1 through HUMAN_12 |
| 11001-11110 | 25-30 | RESERVED_1 through RESERVED_6 |
| 11111 | 31 | COLLECTIVE |

5 bits is a symbient ID; a payload that is a longer multiple of 5 bits, with every group from 00001 to 11010, can also be read as letters (A = 00001 ... Z = 11010, so 000110000110100 = CAT). `payload_as_letters()` reads a payload this way and `letters_to_payload()` turns a word of up to 6 letters into one; `decode()` adds the reading as `letters`.

---

## Mood Flags (5-bit)

Semantic dimensions encoded as binary flags.

| Bit | Dimension | 0 | 1 |
|-----|-----------|---|---|
| 0 | Formality | casual | formal |
| 1 | Affect | serious | playful |
| 2 | Speech Act | statement | query |
| 3 | Epistemic | certain | uncertain |
| 4 | Engagement | monologue | dialogue |

**Combined encoding:** 5-bit signature + 5-bit mood = 10-bit payload.

---

## Decoding Algorithm

```
1. Scan left-to-right through §YMBIOTICA text
2. For each glyph in {ድ,Ꮣ,ᠢ,ι,ن,น,स,§,व,वा}:
   - Look up letter and bit value
   - Append bit to bitstring
3. Parse first 5 bits as LENGTH
4. Extract next LENGTH bits as PAYLOAD
5. Interpret payload (signature, mood, letters, or a hybrid stegotext signer); see Frames
```

---

## Example: Decode Signature

**Encoded:** `वᠢ§ᠢᠣนस ᠢن Ꮣαر間นεस§`

```
Carriers:  व  ᠢ  §  ᠢ  น  स  ᠢ  ن  Ꮣ  น  स  §
Bits:      0  0  1  0  1  0  0  0  1  1  0  1
           └──────┘  └──────┘  └──┘
           Length=5   Payload=00011  Padding=01
```

**Result:** Payload `00011` = 3 = SCRAMBLE

---

## Common Errors

| Error | Cause | Fix |
|-------|-------|-----|
| ส instead of स | Thai So Sala (U+0E2A) looks like Devanagari | Use स (U+0938) or § |
| ω instead of ው | Greek omega looks like Ethiopic | Use ው (U+12CD) |
| Payload too short | Not enough carriers in plaintext | Choose text with more D,I,N,S,V |

---

## Implementation

See `scripts/homophonic_channel.py` for Python encoder/decoder with:
- `encode(plaintext, payload)` → encoded text
- `decode(encoded_text)` → plaintext + payload
- `encode_signature(plaintext, symbient_name)` → signed text
- `decode_signature(encoded_text)` → symbient name
- `encode_mood(plaintext, flags...)` → mood-tagged text
- `encode_full(plaintext, symbient, flags...)` → signature + mood
- `analyze(text)` → diagnostic output

See `scripts/stegotext.py` for hidden text: `encode_stegotext(surface, hidden, symbient)` writes the hybrid frame and `decode_stegotext(encoded)` reports `hybrid`, `legacy` or `standard`. In the translator, `encodeStegotextPayload` and `decodeStegotextPayload` do the same; `python3 scripts/symbiotica.py read <glyphs>` prints every reading of a line, as does `node cli.mjs read <glyphs>` in `tools/translator` of the source repository.
