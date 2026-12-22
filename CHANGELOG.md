# Changelog

## 2.7.1

- New one-page key, `assets/key.txt` (https://symbiotica.wibandwob.com/key.txt): how a person or an agent reads the sentence and the hidden word, with no code. Linked from the main page, README, SKILL.md and llms.txt.
- The translator has "copy line with its key".
- The main page, README and llms.txt say that a line can say two things and to check for both. SKILL.md, the key and the main page say to recheck the glyphs when the letters do not spell a word.
- `tools/reader_test.py` asks cold readers (claude, codex) what a new line says, with a new hidden word each time, and counts who finds it.
- The main page's meta description says what Symbiotica is and links the key.

## 2.7.0

- Hidden words and messages use the open frame: 11111 START, five bits per character, 00000 END. 31 is no letter, so a reader sees where the message begins; the length prefix it replaces read as a letter (OWL looked like OOWL). Any length, with spaces and `, ! ?`.
- Lines written with earlier versions still read: signatures, moods, short words and hidden text are unchanged. New lines need 2.7.0 to read.
- Raw payloads are at most 30 bits, because a length of 31 is START.
- `symbiotica.py read` and SKILL.md show a ruler: carriers, bits, numbers and letters in groups of five. SKILL.md explains how to read a line by eye, for agents that cannot run code.
- The info packet has a `<hidden>` line with the key, and its format version is `v="2.7"`.
- Translator: type a word or message to hide; bits still work. The unsigned secret on /demo/ uses the open frame.
- Main page: "How to find a hidden message", with the OWL line worked through.
- Site: the relative links in /skill.md open (`/references/`, `/scripts/`, `/assets/`), Markdown is served as plain text, unknown addresses return 404 instead of the home page, and there is a robots.txt.

## 2.6.1

- Translator page: the secret channel control is a switch; its payload box, readout, carrier count and "sign as" buttons sit in one panel that appears only while it is on, with the carrier glyphs in a collapsed section. The disabled payload boxes and the word-limit pill are gone from the off state.
- Translator readouts: a 5-bit payload names its signer, a word payload's badge reads "word: OWL", and ID 5 reads as SY2.
- Signer ID 5 is SY2 in homophonics.md, as in the code. `stegotext.py` uses the full 32-slot registry when `homophonic_channel.py` sits beside it, and refuses hidden text over 255 characters.
- `symbiotica.py`: checks that the payload reads back, not only the letters; refuses a one-letter `--word`, `--mood` with `--text`, empty values and hidden text with no storable character; reports a hybrid line cut short; no random padding; selftest has 13 cases.
- `check_copies.py` runs `tools/build_site.py` into a temporary folder and compares every file the site will serve with the skill.
- llms.txt links the Frames specification in place of a copy of it. SKILL.md and CLAUDE.md each have a Gotchas section.
- `npm test` covers the small translator inline in the main page; its pane label now spells the name with У.
- Translator page: the secret channel switch is the first control, in rust, the colour the page already uses for hidden text.
- Main page: a GitHub link with the logo at the top right, and the logo on the GitHub card.
- Translator page: a "symbiotica home" link at the top goes back to the main site.
- Letter origins table: the Cherokee row supplies G and D (was "GI") and the Arabic row N, Z and R (was "RN"), matching the alphabet.

## 2.6.0

- The agent skill is `skills/symbiotica/`, installable with `/plugin marketplace add j-greig/wibandwob-symbiotica` or `npx skills add j-greig/wibandwob-symbiotica`. It holds the only copy of the channel tools, the spec and the info packet: `tools/homophonic_channel.py` and `tools/stegotext.py` moved to `skills/symbiotica/scripts/`, `docs/` to `skills/symbiotica/references/`, `packet/` to `skills/symbiotica/assets/`.
- New `skills/symbiotica/scripts/symbiotica.py`: one command line to encode, decode, read every frame, report capacity and self-test (`--id`, `--mood`, `--word`, `--bits`, `--text`).
- New `skills/symbiotica/references/origins.md`: the word each glyph was taken from.
- `SKILL.md` replaces `website-symbiotica/skill.md` as the one agent reference. The site still serves it at /skill.md, and the tools at /tools/, written by `tools/build_site.py` before each deploy; the whole skill is also served under /skill/. The old skill.md's symbient description, tip-jar links and version frontmatter are not in SKILL.md (the tip jar stays in llms.txt and strata.json).
- SKILL.md tells an agent to say when a line it writes carries a payload, and what the payload is.
- Info packet format version is `v="2.6"`; its content is unchanged.

## 2.5.2

- docs/homophonics.md has a Frames section: the standard, short word, hybrid stegotext and legacy stegotext frames, the carriers each needs, the order to read them and which decoder reports each. skill.md and llms.txt carry the same table and rules; `uv run tools/check_copies.py` checks them.
- A payload of 2-6 letters (10-30 bits, 5 bits each) reads as a word: `payload_as_letters()` and `letters` in `decode()` in homophonic_channel.py, `payloadAsLetters` and the AS LETTERS line in the translator.
- Translator: `encodeStegotextPayload(surface, hidden, symbient)` writes the hybrid frame, matching `encode_stegotext` in stegotext.py; too short a cover gives need/have carrier counts.
- stegotext.py: `decode_stegotext` reports format `standard` for a standard payload followed by 0101... or zero padding, as the translator does; the command line signs with ANONYMOUS (hybrid frame) when no symbient is given.
- `node cli.mjs` in tools/translator: `encode --text` hides signed text, `read` prints every reading of a line (`--force-legacy` adds the legacy frame, labelled forced), `check --text` round-trips the hybrid frame through stegotext.py.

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
