# wibandwob-symbiotica

## One copy: the skill

`skills/symbiotica/` is the installable agent skill and the only copy in git of the channel tools (`scripts/homophonic_channel.py`, `scripts/stegotext.py`), the command line (`scripts/symbiotica.py`), the spec (`references/`) and the info packet (`assets/`). Edit them there. The site serves the same files at `/skill.md`, `/skill/` and `/tools/`; `tools/build_site.py` writes those three paths, which are gitignored. Never edit or commit them.

After changing the skill: `python3 skills/symbiotica/scripts/symbiotica.py selftest`, `npm test` in `tools/translator`, `uv run tools/check_copies.py`. `.claude-plugin/marketplace.json` lists the skill for `/plugin marketplace add`; check it with `claude plugin validate .`.

## Shared content: edit the source, then the copies

Some content is shown in more than one file. Edit the source file first, update each copy, then run the check. Bump the version and add a `CHANGELOG.md` entry when a row marked "yes" changes.

| Content | Source file | Copies to update | Bump version | Checked |
|---|---|---|---|---|
| Info packet | `skills/symbiotica/assets/symbiotica-info-packet.txt` | `README.md` (Info packet block), `website-symbiotica/index.html` (`<pre class="packet-box">`), `skills/symbiotica/references/infopackets.md` (quoted lines) | yes | yes |
| Alphabet | `website-symbiotica/strata.json` | packet alphabet row, `README.md`, `skills/symbiotica/SKILL.md`, `website-symbiotica/index.html`, `website-symbiotica/llms.txt` (carrier table), `tools/translator/src/`, `skills/symbiotica/scripts/homophonic_channel.py` and `stegotext.py` | yes | glyphs present; translator by `npm test` in `tools/translator`; the Python tables by `npm test` too |
| Version | `website-symbiotica/strata.json` | `tools/translator/package.json`, `package-lock.json`, packet `v="major.minor"`, `CHANGELOG.md` | n/a | yes |
| Letter origins, J and K note | `README.md` | `website-symbiotica/index.html`, `skills/symbiotica/references/origins.md` | no | glyph cells on the site only |
| External links (repository, paper, essay, study summary, Instagram, Studio Greig) | `README.md` | `website-symbiotica/index.html`, `website-symbiotica/llms.txt`; `SKILL.md` carries the repository and site links only | no | yes |
| Hidden channel carriers and mood flags | `skills/symbiotica/scripts/homophonic_channel.py` | `skills/symbiotica/references/homophonics.md`, `skills/symbiotica/SKILL.md`, `website-symbiotica/llms.txt`, `README.md` | yes | no |
| Hidden-channel frames (standard, short word, hybrid, legacy) and reading order | `skills/symbiotica/references/homophonics.md` (Frames) | `website-symbiotica/llms.txt` (same table, list and rules), `skills/symbiotica/scripts/stegotext.py`, `tools/translator/src/translator.ts` | yes | text yes; code by `npm test` in `tools/translator` |

- Check: `uv run tools/check_copies.py` (exits 1 and names each file that differs). Add a check to the script when you add a row.
- In the "Checked" column, anything other than "yes" needs reading by eye.

## Translator

Edit `tools/translator/src/`, `index.html` and `style.css`; never edit `website-symbiotica/translator/`, which the build overwrites. In `tools/translator`, run `npm test`: it builds into `website-symbiotica/translator/`, then compares the translator with `skills/symbiotica/scripts/homophonic_channel.py`, `stegotext.py` and `strata.json` (needs `uv`). Commit the built files with the source. To encode, decode, read or hide a payload (bits, `--word`, `--id`) or signed hidden text (`--text`) from the shell, print every reading of a line (`read`), or round-trip a line through translator.js and the Python tools, run `node cli.mjs --help` in `tools/translator` (`check` exits 1 on any difference). The main page has its own small translator inline in `website-symbiotica/index.html`.

## Deploy

The site (symbiotica.wibandwob.com) is Cloudflare Pages project `symbiotica` with no Git connection: `git push` does not update it. After any change under `website-symbiotica/` or `skills/symbiotica/`, deploy by hand once James approves:

1. `uv run tools/check_copies.py` and, if the translator or the Python tools changed, `npm test` in `tools/translator`.
2. `git pull --ff-only`, commit, push `main`.
3. `uv run tools/build_site.py` (copies the skill into the site folder).
4. `npx wrangler pages deploy website-symbiotica --project-name symbiotica`.
5. Confirm on the live site: `curl -s https://symbiotica.wibandwob.com/strata.json | grep version` and `curl -s https://symbiotica.wibandwob.com/skill.md | head -3`.
