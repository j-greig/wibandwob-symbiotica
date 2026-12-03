# wibandwob-symbiotica

## Shared content: edit the source, then the copies

The same content appears in several files. Edit the source file first, update each copy, then run the check. Bump the version and add a `CHANGELOG.md` entry when a row marked "yes" changes.

| Content | Source file | Copies to update | Bump version | Checked |
|---|---|---|---|---|
| Info packet | `packet/symbiotica-info-packet.txt` | `README.md` (Info packet block), `website-symbiotica/index.html` (`<pre class="packet-box">`), `docs/infopackets.md` (quoted lines) | yes | yes |
| Alphabet | `website-symbiotica/strata.json` | packet alphabet row, `README.md`, `website-symbiotica/skill.md`, `website-symbiotica/index.html`, `website-symbiotica/llms.txt` (carrier table), `tools/translator/src/`, `tools/homophonic_channel.py` | yes | glyphs present; translator by `npm test` in `tools/translator`; channel not checked |
| Version | `website-symbiotica/strata.json` | `website-symbiotica/skill.md`, `tools/translator/package.json`, `package-lock.json`, packet `v="major.minor"`, `CHANGELOG.md` | n/a | yes |
| Letter origins, J and K note | `README.md` | `website-symbiotica/index.html` | no | glyph cells only |
| External links (repository, paper, essay, study summary, Instagram, Studio Greig) | `README.md` | `website-symbiotica/index.html`, `website-symbiotica/skill.md`, `website-symbiotica/llms.txt` | no | yes |
| Hidden channel carriers and mood flags | `tools/homophonic_channel.py` | `docs/homophonics.md`, `website-symbiotica/skill.md`, `website-symbiotica/llms.txt`, `README.md`, `website-symbiotica/tools/` (served copy) | yes | no |
| Hidden-channel frames (standard, short word, hybrid, legacy) and reading order | `docs/homophonics.md` (Frames) | `website-symbiotica/skill.md` and `website-symbiotica/llms.txt` (same table, list and rules), `tools/stegotext.py` and `website-symbiotica/tools/stegotext.py`, `tools/translator/src/translator.ts` | yes | text yes; code by `npm test` in `tools/translator` |

- Check: `uv run tools/check_copies.py` (exits 1 and names each file that differs). Add a check to the script when you add a row.
- In the "Checked" column, anything other than "yes" needs reading by eye.

## Translator

Edit `tools/translator/src/`, `index.html` and `style.css`; never edit `website-symbiotica/translator/`, which the build overwrites. In `tools/translator`, run `npm test`: it builds into `website-symbiotica/translator/`, then compares the translator with `tools/homophonic_channel.py`, `tools/stegotext.py` and `strata.json` (needs `uv`). Commit the built files with the source. To encode, decode, read or hide a payload (bits, `--word`, `--id`) or signed hidden text (`--text`) from the shell, print every reading of a line (`read`), or round-trip a line through translator.js and `homophonic_channel.py` or `stegotext.py`, run `node cli.mjs --help` in `tools/translator` (`check` exits 1 on any difference). The main page has its own small translator inline in `website-symbiotica/index.html`.

## Deploy

The site (symbiotica.wibandwob.com) is Cloudflare Pages project `symbiotica` with no Git connection: `git push` does not update it. After any change under `website-symbiotica/` (including a translator build), deploy by hand once James approves:

1. `uv run tools/check_copies.py` and, if the translator changed, `npm test` in `tools/translator`.
2. `git pull --ff-only`, commit, push `main`.
3. `npx wrangler pages deploy website-symbiotica --project-name symbiotica`.
4. Confirm the change on the live site: `curl -s https://symbiotica.wibandwob.com/strata.json | grep version`.
