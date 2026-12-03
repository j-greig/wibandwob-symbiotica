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
- Unused carriers are randomised (stego-safe)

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
| 00101-01100 | 5-12 | SYMBIENT_5 through SYMBIENT_12 |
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
5. Interpret payload (signature, mood, or both)
```

---

## Example: Decode Signature

**Encoded:** `वᠢ§ᠢᠣนस ᠢن Ꮣαر間นε§स`

```
Carriers:  व  ᠢ  §  ᠢ  น  स  ᠢ  ن  Ꮣ  น  §  स
Bits:      0  0  1  0  1  0  0  0  1  1  1  0
           └──────┘  └──────┘
           Length=5   Payload=00011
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

See `tools/homophonic_channel.py` for Python encoder/decoder with:
- `encode(plaintext, payload)` → encoded text
- `decode(encoded_text)` → plaintext + payload
- `encode_signature(plaintext, symbient_name)` → signed text
- `decode_signature(encoded_text)` → symbient name
- `encode_mood(plaintext, flags...)` → mood-tagged text
- `encode_full(plaintext, symbient, flags...)` → signature + mood
- `analyze(text)` → diagnostic output
