#!/usr/bin/env node
// Symbiotica channel CLI over the built translator (website-symbiotica/translator/translator.js).
// Run from tools/translator: node cli.mjs <command> [--json]   (npm run build first after editing src/)
//   encode <cover> --word W   spelled message: START, letters, END; needs 5 + 5 carriers per character
//   encode <text> [--bits B | --id NAME] [--padding alt|zero|random] [--keep-operators]   standard frame [5-bit length][payload]
//   encode <cover> --text T [--id NAME] [--padding alt|zero|random]   hybrid stegotext frame signed NAME (default ANONYMOUS); needs 18 + 5 carriers per character
//   decode <glyphs> [--operators letters|auto|preserve] [--jk J|K]
//   read <glyphs> [--force-legacy]   every reading: spelled message, standard (prefix, payload, signer, letters) and stegotext (format, hidden, signer); --force-legacy adds the legacy frame, labelled forced
//   check <text> [--bits B | --word W | --id NAME]   round-trip through translator.js and skills/symbiotica/scripts/homophonic_channel.py; exit 1 on any difference
//   check <cover> --text T [--id NAME]   round-trip the hybrid frame through translator.js and skills/symbiotica/scripts/stegotext.py; exit 1 on any difference
// Frames and the order to read them: skills/symbiotica/references/homophonics.md (Frames). Exits 1 on failure (bad payload, too few carriers: the error names need/have).
import * as t from "../../website-symbiotica/translator/translator.js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const W = fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
const IDS = Object.fromEntries([...readFileSync(W + "/skills/symbiotica/scripts/homophonic_channel.py", "utf8").matchAll(/0b([01]{5}): '(\w+)'/g)].map(m => [m[1], m[2]]));
const SRC = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n");
const HELP = SRC.slice(1, SRC.findIndex((l, i) => i > 0 && !l.startsWith("//"))).map(l => l.replace(/^\/\/ ?/, "")).join("\n");

const argv = process.argv.slice(2);
const flags = {}; const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (["--json", "--keep-operators", "--force-legacy", "--help", "-h"].includes(a)) flags[a.replace(/^-+/, "")] = true;
  else if (a.startsWith("--")) flags[a.slice(2)] = argv[++i];
  else pos.push(a);
}
const [cmd, text] = pos;
const out = (obj, lines) => { console.log(flags.json ? JSON.stringify(obj, null, 2) : lines.join("\n")); };
const die = (msg, extra = {}) => { if (flags.json) console.log(JSON.stringify({ ok: false, error: msg, ...extra })); else console.error("error: " + msg); process.exit(1); };
const needHave = (err) => { const m = /need (\d+), have (\d+)/.exec(err.message); return m ? { need: +m[1], have: +m[2] } : {}; };
if (!cmd || flags.help || flags.h) { console.log(HELP); process.exit(cmd ? 0 : 1); }
if (text === undefined) die("missing text argument");
const hiddenText = flags.text;
if (hiddenText !== undefined && flags.bits !== undefined || hiddenText !== undefined && flags.word !== undefined) die("--text writes the hybrid frame; it does not combine with --bits or --word");

function payloadFromFlags() {
  if (flags.bits !== undefined) return flags.bits;
  if (flags.id !== undefined) {
    const e = Object.entries(IDS).find(([, n]) => n === flags.id.toUpperCase());
    if (!e) die("unknown symbient id " + flags.id + "; known: " + Object.values(IDS).join(" "));
    return e[0];
  }
  return "";
}
// Legacy frame [8-bit length][5-bit characters] read without a marker: only for --force-legacy.
function forcedLegacy(rawBits) {
  const n = rawBits.length >= 8 ? parseInt(rawBits.slice(0, 8), 2) : null;
  const need = n == null ? 8 : 8 + 5 * n;
  const body = n == null ? "" : rawBits.slice(8, need);
  let hidden = "";
  for (let i = 0; i + 5 <= body.length; i += 5) hidden += t.STEGOTEXT_CHARSET[parseInt(body.slice(i, i + 5), 2)];
  return { forced: true, declaredLength: n, carriersNeeded: need, carriersFound: rawBits.length, truncated: rawBits.length < need, hidden,
    note: "forced: the legacy frame has no marker; this is not a message unless decodeStegotextPayload reports format legacy" };
}
// Every reading of one line, in the order skills/symbiotica/references/homophonics.md (Frames) gives.
function read(glyphs) {
  const d = t.decodeHomophonicPayload(glyphs);
  const p = d.payload;
  const s = d.metadata.message ? { format: "none", hidden: "" } : t.decodeStegotextPayload(glyphs);
  const r = { message: d.metadata.message, prefix: d.metadata.lengthPrefix, declaredLength: d.metadata.declaredLength, payload: p,
    signer: p.length === 5 ? (IDS[p] ?? "UNKNOWN") : null,
    letters: p.length >= 10 && p.length <= 30 ? t.payloadAsLetters(p) : null,
    carriersFound: d.metadata.carriersFound, carriersNeeded: d.metadata.message ? 5 + 5 * d.metadata.message.length : d.metadata.carriersFound >= 5 ? 5 + d.metadata.declaredLength : 5,
    truncated: d.metadata.truncated, rawBits: d.metadata.rawBits,
    stegotext: { format: s.format, hidden: s.hidden || null, signer: s.symbient ?? null, ...(s.error ? { error: s.error } : {}) } };
  r.frame = r.message ? "spelled message" : s.format === "hybrid" && s.hidden && !s.error ? "hybrid" : r.letters ? "short word" : s.format === "legacy" ? "legacy"
    : r.signer ? "standard (signer)" : d.metadata.declaredLength > 0 ? "standard" : "none";
  if (flags["force-legacy"]) r.legacyForced = forcedLegacy(d.metadata.rawBits);
  return r;
}
const readLines = r => [
  `frame: ${r.frame}`,
  ...(r.message ? [`message: ${r.message}`] : []),
  `standard: prefix ${r.prefix || "-"} = ${r.declaredLength}, payload ${r.payload || "-"}, signer ${r.signer ?? "-"}, letters ${r.letters ?? "-"}`,
  `stegotext: format ${r.stegotext.format}, hidden ${r.stegotext.hidden ?? "-"}, signer ${r.stegotext.signer ?? "-"}${r.stegotext.error ? " (" + r.stegotext.error + ")" : ""}`,
  `carriers: ${r.carriersFound} found, ${r.carriersNeeded} needed${r.truncated ? " (TRUNCATED)" : ""}`,
  ...(r.legacyForced ? [`legacy (FORCED, not a reading): length ${r.legacyForced.declaredLength ?? "-"}, needs ${r.legacyForced.carriersNeeded} carriers, has ${r.legacyForced.carriersFound}, reads ${JSON.stringify(r.legacyForced.hidden)}${r.legacyForced.truncated ? " (truncated)" : ""}`] : []),
];
function encode(src, payload) {
  if (!payload) return { encodedText: t.encodeLatinToSymbiotica(src, { preserveOperators: !!flags["keep-operators"] }), payload: "" };
  try { const e = t.encodeLatinToSymbioticaHomophonic(src, payload, flags.padding ?? "alt"); return { encodedText: e.encodedText, payload, carriersTotal: e.metadata.carriersTotal, bitsEncoded: e.metadata.bitsEncoded }; }
  catch (err) { die(err.message, needHave(err)); }
}
function encodeHybrid(cover, hidden, padding) {
  try { const e = t.encodeStegotextPayload(cover, hidden, flags.id ?? "ANONYMOUS", padding); return { frame: "hybrid", encodedText: e.encodedText, ...e.metadata }; }
  catch (err) { die(err.message, needHave(err)); }
}
function encodeWord(cover, word) {
  try { const e = t.encodeMessage(cover, word); return { frame: "spelled message", ...e }; }
  catch (err) { die(err.message, needHave(err)); }
}
const py = (code, ...a) => execFileSync("uv", ["run", "python", "-c", code, ...a], { cwd: W + "/skills/symbiotica/scripts", encoding: "utf8" }).trim();

if (cmd === "encode" && hiddenText !== undefined) {
  const e = encodeHybrid(text, hiddenText, flags.padding ?? "alt");
  out({ ok: true, ...e }, [e.encodedText]);
} else if (cmd === "encode" && flags.word !== undefined) {
  const e = encodeWord(text, flags.word);
  out({ ok: true, ...e }, [e.encodedText]);
} else if (cmd === "encode") {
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
} else if (cmd === "check" && hiddenText !== undefined) {
  // Hybrid frame: translator.js and stegotext.py must write the same frame bits and read each other's lines.
  const js = encodeHybrid(text, hiddenText, "zero");
  const pyRun = (glyphs) => JSON.parse(py("import sys,json,stegotext as s; p,h,y,m=s.decode_stegotext(sys.argv[1]); print(json.dumps({'latin':p,'hidden':h,'signer':y,'format':m.get('format')}))", glyphs));
  const pyEnc = JSON.parse(py("import sys,json,stegotext as s\nb=sys.argv[3]\nn=s.SYMBIENT_IDS.get(int(b,2))\nif n is None: print(json.dumps({'skip':'stegotext.py has no name for '+b}))\nelse:\n e,m=s.encode_stegotext(sys.argv[1],sys.argv[2],n); print(json.dumps({'encoded':e,'bits':m['payload_bits']}))", text, hiddenText, js.symbientBits));
  const diffs = [];
  const pyReadsJs = pyRun(js.encodedText);
  if (pyReadsJs.format !== "hybrid" || pyReadsJs.hidden !== js.hidden) diffs.push(`stegotext.py reads ${pyReadsJs.format} ${JSON.stringify(pyReadsJs.hidden)} from translator.js, expected hybrid ${JSON.stringify(js.hidden)}`);
  if (pyReadsJs.latin !== t.decodeSymbioticaToLatin(js.encodedText)) diffs.push("plaintext differs between translator.js and stegotext.py");
  const std = t.decodeHomophonicPayload(js.encodedText).payload;
  if (std !== js.symbientBits) diffs.push(`standard decoder reads payload ${std}, expected signer ${js.symbientBits}`);
  if (pyEnc.skip) diffs.push("not compared: " + pyEnc.skip);
  else {
    if (pyEnc.bits !== js.bitsEncoded) diffs.push(`frame bits differ: js ${js.bitsEncoded} py ${pyEnc.bits}`);
    const lead = t.decodeHomophonicPayload(pyEnc.encoded).metadata.rawBits.slice(0, js.carriersNeeded);
    if (lead !== js.bitsEncoded) diffs.push("stegotext.py output carries different frame bits");
    if (js.carriersTotal === js.carriersNeeded && pyEnc.encoded !== js.encodedText) diffs.push("encoded text differs (no padding, so it must match byte for byte)");
    const jsReadsPy = t.decodeStegotextPayload(pyEnc.encoded);
    if (jsReadsPy.format !== "hybrid" || jsReadsPy.hidden !== js.hidden || jsReadsPy.symbient !== js.symbient) diffs.push(`translator.js reads ${jsReadsPy.format} ${JSON.stringify(jsReadsPy.hidden)} signed ${jsReadsPy.symbient} from stegotext.py`);
  }
  const fatal = diffs.filter(d => !d.startsWith("not compared"));
  out({ ok: !fatal.length, encodedText: js.encodedText, ...read(js.encodedText), diffs }, [js.encodedText, ...readLines(read(js.encodedText)), diffs.length ? diffs.map(d => "DIFF " + d).join("\n") : "check: translator.js and stegotext.py agree"]);
  if (fatal.length) process.exit(1);
} else if (cmd === "check" && flags.word !== undefined) {
  const js = encodeWord(text, flags.word);
  const p = JSON.parse(py("import sys,json,homophonic_channel as h, stegotext as s; e=h.encode_message(sys.argv[1],sys.argv[2])[0]; print(json.dumps({'encoded':e,'message':h.decode(sys.argv[3])[2]['message'],'steg':s.decode_stegotext(sys.argv[3])[1]}))", text, flags.word, js.encodedText));
  const diffs = [];
  if (p.encoded !== js.encodedText) diffs.push("encoded text differs between translator.js and homophonic_channel.py");
  for (const [who, got] of [["translator.js", read(js.encodedText).message], ["homophonic_channel.py", p.message], ["stegotext.py", p.steg]]) if (got !== js.message) diffs.push(`${who} reads ${got}, expected ${js.message}`);
  out({ ok: !diffs.length, ...js, ...read(js.encodedText), diffs }, [js.encodedText, ...readLines(read(js.encodedText)), diffs.length ? diffs.map(d => "DIFF " + d).join("\n") : "check: translator.js and the Python tools agree"]);
  if (diffs.length) process.exit(1);
} else if (cmd === "check") {
  const payload = payloadFromFlags();
  flags.padding = "zero";
  const js = encode(text, payload).encodedText;
  const pyEnc = payload ? py("import sys,homophonic_channel as h; print(h.encode(sys.argv[1], sys.argv[2], randomize_unused=False)[0])", text, payload) : js;
  const pyDec = JSON.parse(py("import sys,json,homophonic_channel as h; p,b,m=h.decode(sys.argv[1]); print(json.dumps({'latin':p,'payload':b,'letters':m['letters']}))", js));
  const r = read(js);
  const diffs = [];
  if (js !== pyEnc) diffs.push("encoded text differs between translator.js and homophonic_channel.py");
  if (r.payload !== payload) diffs.push(`translator.js reads payload ${r.payload}, expected ${payload}`);
  if (pyDec.payload !== payload) diffs.push(`homophonic_channel.py reads payload ${pyDec.payload}, expected ${payload}`);
  if ((t.payloadAsLetters(r.payload) ?? null) !== (pyDec.letters ?? null)) diffs.push(`letters differ: js ${t.payloadAsLetters(r.payload)} py ${pyDec.letters}`);
  const jsLatin = t.decodeSymbioticaToLatin(js);
  if (jsLatin !== pyDec.latin) diffs.push("plaintext differs: js " + jsLatin + " | py " + pyDec.latin);
  out({ ok: !diffs.length, encodedText: js, ...r, diffs }, [js, ...readLines(r), diffs.length ? diffs.map(d => "DIFF " + d).join("\n") : "check: translator.js and homophonic_channel.py agree"]);
  if (diffs.length) process.exit(1);
} else die("unknown command " + cmd + "\n" + HELP);
