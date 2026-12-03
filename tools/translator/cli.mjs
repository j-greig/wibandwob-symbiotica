#!/usr/bin/env node
// Symbiotica channel CLI over the built translator (website-symbiotica/translator/translator.js).
// Run from tools/translator: node cli.mjs <command> [--json]   (npm run build first after editing src/)
//   encode <text> [--bits B | --word W | --id NAME] [--padding alt|zero|random] [--keep-operators]
//   decode <glyphs> [--operators letters|auto|preserve] [--jk J|K]
//   read <glyphs>                    prefix, payload, signer, letters reading, carriers found/needed
//   check <text> [--bits B | --word W | --id NAME]   round-trip through translator.js and tools/homophonic_channel.py; exit 1 on any difference
// Exits 1 on failure (bad payload, too few carriers: the error names need/have).
import * as t from "../../website-symbiotica/translator/translator.js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const W = fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
const IDS = Object.fromEntries([...readFileSync(W + "/tools/homophonic_channel.py", "utf8").matchAll(/0b([01]{5}): '(\w+)'/g)].map(m => [m[1], m[2]]));
const HELP = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 8).map(l => l.replace(/^\/\/ ?/, "")).join("\n");

const argv = process.argv.slice(2);
const flags = {}; const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--json" || a === "--keep-operators" || a === "--help" || a === "-h") flags[a.replace(/^-+/, "")] = true;
  else if (a.startsWith("--")) flags[a.slice(2)] = argv[++i];
  else pos.push(a);
}
const [cmd, text] = pos;
const out = (obj, lines) => { console.log(flags.json ? JSON.stringify(obj, null, 2) : lines.join("\n")); };
const die = (msg, extra = {}) => { if (flags.json) console.log(JSON.stringify({ ok: false, error: msg, ...extra })); else console.error("error: " + msg); process.exit(1); };
if (!cmd || flags.help || flags.h) { console.log(HELP); process.exit(cmd ? 0 : 1); }
if (text === undefined) die("missing text argument");

function payloadFromFlags() {
  if (flags.bits !== undefined) return flags.bits;
  if (flags.word !== undefined) {
    const w = flags.word.toUpperCase();
    if (!/^[A-Z]{1,6}$/.test(w)) die("--word takes 1 to 6 letters A-Z (31-bit limit)");
    return [...w].map(c => (c.charCodeAt(0) - 64).toString(2).padStart(5, "0")).join("");
  }
  if (flags.id !== undefined) {
    const e = Object.entries(IDS).find(([, n]) => n === flags.id.toUpperCase());
    if (!e) die("unknown symbient id " + flags.id + "; known: " + Object.values(IDS).join(" "));
    return e[0];
  }
  return "";
}
function read(glyphs) {
  const d = t.decodeHomophonicPayload(glyphs);
  return { prefix: d.metadata.lengthPrefix, declaredLength: d.metadata.declaredLength, payload: d.payload,
    signer: d.payload.length === 5 ? (IDS[d.payload] ?? "UNKNOWN") : "NONE", letters: t.payloadAsLetters(d.payload),
    carriersFound: d.metadata.carriersFound, carriersNeeded: d.metadata.carriersFound >= 5 ? 5 + d.metadata.declaredLength : 5,
    truncated: d.metadata.truncated, rawBits: d.metadata.rawBits };
}
const readLines = r => [`prefix: ${r.prefix} = ${r.declaredLength}`, `payload: ${r.payload || "-"}`, `signer: ${r.signer}`, `letters: ${r.letters ?? "-"}`, `carriers: ${r.carriersFound} found, ${r.carriersNeeded} needed${r.truncated ? " (TRUNCATED)" : ""}`];
function encode(src, payload) {
  if (!payload) return { encodedText: t.encodeLatinToSymbiotica(src, { preserveOperators: !!flags["keep-operators"] }), payload: "" };
  try { const e = t.encodeLatinToSymbioticaHomophonic(src, payload, flags.padding ?? "alt"); return { encodedText: e.encodedText, payload, carriersTotal: e.metadata.carriersTotal, bitsEncoded: e.metadata.bitsEncoded }; }
  catch (err) { const m = /need (\d+), have (\d+)/.exec(err.message); die(err.message, m ? { need: +m[1], have: +m[2] } : {}); }
}

if (cmd === "encode") {
  const e = encode(text, payloadFromFlags());
  out({ ok: true, ...e, letters: t.payloadAsLetters(e.payload) }, [e.encodedText]);
} else if (cmd === "decode") {
  const latin = t.decodeSymbioticaToLatin(text, { operatorMode: flags.operators ?? "letters", jkPreference: flags.jk ?? "J" });
  const r = read(text);
  out({ ok: true, latin, ...r }, [latin, ...readLines(r)]);
} else if (cmd === "read") {
  const r = read(text);
  out({ ok: true, ...r }, readLines(r));
  if (r.truncated) process.exit(1);
} else if (cmd === "check") {
  const payload = payloadFromFlags();
  flags.padding = "zero";
  const js = encode(text, payload).encodedText;
  const py = (code, ...a) => execFileSync("uv", ["run", "python", "-c", code, ...a], { cwd: W + "/tools", encoding: "utf8" }).trim();
  const pyEnc = payload ? py("import sys,homophonic_channel as h; print(h.encode(sys.argv[1], sys.argv[2], randomize_unused=False)[0])", text, payload) : js;
  const pyDec = JSON.parse(py("import sys,json,homophonic_channel as h; p,b,m=h.decode(sys.argv[1]); print(json.dumps({'latin':p,'payload':b,'letters':m['letters']}))", js));
  const r = read(js);
  const diffs = [];
  if (js !== pyEnc) diffs.push("encoded text differs between translator.js and homophonic_channel.py");
  if (r.payload !== payload) diffs.push(`translator.js reads payload ${r.payload}, expected ${payload}`);
  if (pyDec.payload !== payload) diffs.push(`homophonic_channel.py reads payload ${pyDec.payload}, expected ${payload}`);
  if ((r.letters ?? null) !== (pyDec.letters ?? null)) diffs.push(`letters differ: js ${r.letters} py ${pyDec.letters}`);
  const jsLatin = t.decodeSymbioticaToLatin(js);
  if (jsLatin !== pyDec.latin) diffs.push("plaintext differs: js " + jsLatin + " | py " + pyDec.latin);
  out({ ok: !diffs.length, encodedText: js, ...r, diffs }, [js, ...readLines(r), diffs.length ? diffs.map(d => "DIFF " + d).join("\n") : "check: translator.js and homophonic_channel.py agree"]);
  if (diffs.length) process.exit(1);
} else die("unknown command " + cmd + "\n" + HELP);
