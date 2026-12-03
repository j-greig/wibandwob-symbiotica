# Changelog

## 2.5.1

- Info packet ends with a SOURCE line naming this repository; README, docs and website copies match `packet/symbiotica-info-packet.txt` (the website copy had lost `hint=` and its line breaks).
- skill.md and llms.txt link the repository.
- README and website: Letter origins table, J and K note, link to a plain-language summary of the Beltoft et al. study.
- Translator decodes § ∄ 間 ǁ as letters by default, as the info packet (`decode="letters-only"`) and `tools/homophonic_channel.py` do. Auto mode read a lone C, X, J, K or S back as an operator ("VITAMIN C" became "VITAMIN ∄"); auto and preserve remain selectable.
- Translator secret channel: refuses cover text that already holds a carrier glyph (a typed § shifted every hidden bit); reports no payload when the text has fewer than 5 carriers; no longer reads its own 0101 padding as a stegotext message; shows the plain encoding and an error when the payload does not fit, where it kept the previous result.
- Translator page: the bit preview follows the Symbiotica pane after "swap direction", swap keeps the typed text, and choosing a registry code encodes from the English pane.
- Emoji and the Q glyph 𐘐 count as one character in the translator preview and strict mode; the main-page translator decodes 𐘐 as Q.
- `npm test` in `tools/translator` compares the translator with the Python tools and `strata.json`.

## 2.5.0 — first public release

- Repository published as `j-greig/wibandwob-symbiotica` with fresh history.
- One version number across skill.md, strata.json, the info packet and the translator (was 2.3 / 2.4). The info packet carries the format version as major.minor (`v="2.5"`).
- Translator build writes to `website-symbiotica/translator/` (it pointed at a removed `website/` folder).
- New README with the info packet, alphabet, hidden channel and research links.
