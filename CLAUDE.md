# wibandwob-symbiotica

The Symbiotica alphabet: agent skill, translator and site. Folder layout: README.md (Repository). Channel format: `skills/symbiotica/references/homophonics.md`.

## Rules

- `skills/symbiotica/` is the only copy in git of the channel tools, the spec and the info packet. Edit them there.
- Never edit or commit `website-symbiotica/skill.md`, `key.txt`, `skill/`, `tools/`, `references/`, `scripts/` or `assets/symbiotica-info-packet.txt` in the site folder: `tools/build_site.py` writes them from the skill and they are gitignored.
- Never edit `website-symbiotica/translator/`: `npm run build` in `tools/translator` overwrites it. Edit `tools/translator/src/`, `index.html`, `style.css` and commit the built files with the source.
- After any change run all three: `python3 skills/symbiotica/scripts/symbiotica.py selftest`, `npm test` in `tools/translator` (needs `uv`), `uv run tools/check_copies.py`.
- This repository is public. `tools/hooks/pre-push` stops a push that carries a file copied from a private one (`git config core.hooksPath tools/hooks` once per clone). Read private drawings from where they live; never copy them in.
- Deploy only when James approves.

## Gotchas

- `git push` does not update the site. Cloudflare Pages project `symbiotica` has no Git connection.
- The site copies of the skill must be real files, not redirects to GitHub: the published instruction is `curl -s .../skill.md`, and `curl -s` does not follow redirects.
- A version bump changes the packet's `v="major.minor"`, and the packet is shown in three other files (table below).
- `stegotext.py` repeats the glyph tables of `homophonic_channel.py` so it runs as a single downloaded file. Change both; `npm test` compares them with the translator.
- Frames written before 2.7.0 (short word, legacy) are in published lines. Keep every decoder reading them.
- After a standard payload write zeros or 0101 as padding. Random padding reads as hidden text.
- Plain encoding writes S as स (bit 0). The name §Умბᠢᠣᠲᠢ∄α uses § (bit 1) as style, so hand-written lines hold bits that are not a frame.
- 間 is both J and K; decoders print J unless told K.
- `website-symbiotica/index.html` has its own small inline translator. No build writes it; `npm test` checks its alphabet and round trip. It decodes 間 as K, where the full translator defaults to J.
- The plugin marketplace is named `wibandwob-symbiotica` and the plugin `symbiotica` (`.claude-plugin/marketplace.json`; `claude plugin validate .`). The README install lines depend on both names.

## Shared content: edit the source, then the copies

Bump the version and add a `CHANGELOG.md` entry when a row marked "yes" changes. `uv run tools/check_copies.py` exits 1 and names each file that differs; add a check to it when you add a row. Anything other than "yes" under Checked needs reading by eye. Paths starting `skill/` are under `skills/symbiotica/`; `site/` is `website-symbiotica/`.

| Content | Source | Copies | Bump | Checked |
|---|---|---|---|---|
| Info packet | `skill/assets/symbiotica-info-packet.txt` | `README.md` (Info packet block), `site/index.html` (`<pre class="packet-box">`), `skill/references/infopackets.md` (quoted lines) | yes | yes |
| Alphabet | `site/strata.json` | packet alphabet row, `README.md`, `skill/SKILL.md`, `site/index.html`, `site/llms.txt`, `tools/translator/src/`, both Python tools | yes | glyphs present; code by `npm test` |
| Hidden-message example (the OWL line and ruler) | `encode_message()` in `skill/scripts/homophonic_channel.py` | `README.md`, `skill/SKILL.md`, `skill/references/homophonics.md`, `site/index.html`, `site/llms.txt`, `tools/translator/test.mjs` | yes | yes |
| Hidden-message example, worked word by word | `encode_message()` | `skill/assets/key.txt`, `skill/SKILL.md` | yes | line and bits in the key |
| Version | `site/strata.json` | `tools/translator/package.json`, `package-lock.json`, packet `v=`, `CHANGELOG.md` | n/a | yes |
| Letter origins, J and K note | `README.md` | `site/index.html`, `skill/references/origins.md` | no | glyph cells on the site only |
| External links | `README.md` | `site/index.html`, `site/llms.txt` | no | yes |
| Carriers and mood flags | `skill/scripts/homophonic_channel.py` | `skill/references/homophonics.md`, `skill/SKILL.md`, `site/llms.txt`, `README.md` | yes | no |
| Frames and reading order | `skill/references/homophonics.md` (Frames) | `skill/scripts/stegotext.py`, `tools/translator/src/translator.ts` | yes | by `npm test` |

## Test the docs on cold readers

After changing how a hidden message is explained: `python3 tools/reader_test.py --reader claude:sonnet --doc key --doc home --runs 3` on a machine where `claude` or `codex` is signed in. Each run uses a new line and word. Readers given only the line find no word, so the key must travel with it.

Claude's biology safety filter sometimes blocks a message holding Symbiotica text, most often the info packet. Record a block as a result. Do not reword the docs to get past it.

## Translator command line

`node cli.mjs --help` in `tools/translator`: encode, decode, read every frame, and `check` (round-trips a line through translator.js and the Python tools; exits 1 on any difference).

## Deploy

1. Run the three checks under Rules.
2. `git pull --ff-only`, commit, push `main`.
3. `uv run tools/build_site.py`
4. `npx wrangler pages deploy website-symbiotica --project-name symbiotica`
5. Confirm: `curl -s https://symbiotica.wibandwob.com/strata.json | grep version` and `curl -s https://symbiotica.wibandwob.com/skill.md | head -3`.
