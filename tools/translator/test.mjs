// Checks the built translator against skills/symbiotica/scripts/homophonic_channel.py, stegotext.py
// and website-symbiotica/strata.json. Run: npm test (in tools/translator). Exits 1 on failure.
import * as t from "../../website-symbiotica/translator/translator.js";
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const W = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const py = (code, ...args) => execFileSync('uv', ['run', 'python', '-c', code, ...args], {cwd: W+'/skills/symbiotica/scripts', encoding: 'utf8'}).trim();
let fails = 0;
const ok = (name, cond, detail='') => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : ' :: ' + detail)); };
const cover = 'Inside the studio, seven visitors inspected the silver designs and divided the dishes.';
// 1 encode/decode parity with the Python reference
for (const p of ['', '00011', '1011001110', '1'.repeat(30)]) {
  const js = t.encodeLatinToSymbioticaHomophonic(cover + ' ' + cover, p, 'zero').encodedText;
  const pyo = py("import sys,homophonic_channel as h; print(h.encode(sys.argv[1], sys.argv[2], randomize_unused=False)[0])", cover + ' ' + cover, p);
  ok('python parity ' + p.length + ' bits', js === pyo && t.decodeHomophonicPayload(pyo).payload === p && py("import sys,homophonic_channel as h; print(h.decode(sys.argv[1])[1])", js) === p);
}
// 2 stegotext from stegotext.py still decodes
const long = (cover + ' ').repeat(6);
const st = py("import sys,stegotext as s; print(s.encode_stegotext(sys.argv[1], 'HI WOB', 'SCRAMBLE')[0])", long);
const s1 = t.decodeStegotextPayload(st); ok('stego hybrid', s1.hidden === 'HI WOB' && s1.symbient === 'SCRAMBLE' && s1.format === 'hybrid', JSON.stringify(s1).slice(0,120));
const st2 = py("import sys,stegotext as s; print(s.encode_stegotext(sys.argv[1], 'HI WOB')[0])", long);
const s2 = t.decodeStegotextPayload(st2); ok('stego legacy', s2.hidden === 'HI WOB' && s2.format === 'legacy', JSON.stringify(s2).slice(0,120));
// 3 default decode reads back what the encoder writes
for (const s of ['VITAMIN C', 'PLAN X', 'X-RAY VISION', 'J. K. ROWLING', 'U.S. SENATE', 'JEEP A JEEP', 'HELLO, FRIEND!', 'I SAW 3 CATS', 'NAÏVE CAFÉ 😀 OK', 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG']) {
  const back = t.decodeSymbioticaToLatin(t.encodeLatinToSymbiotica(s));
  ok('roundtrip ' + s, back === s.replace(/K/g, 'J'), back); // J and K share 間; default reads J
}
const e2 = t.encodeLatinToSymbioticaHomophonic('S S S S S S S S S S', '11111', 'zero').encodedText;
ok('standalone S with bit 1', t.decodeSymbioticaToLatin(e2) === 'S S S S S S S S S S', t.decodeSymbioticaToLatin(e2));
ok('K preference', t.decodeSymbioticaToLatin(t.encodeLatinToSymbiotica('KEEP'), {jkPreference: 'K'}) === 'KEEP');
// auto and preserve remain available
ok('auto keeps a lone operator', t.decodeSymbioticaToLatin('α ∄ β', {operatorMode: 'auto'}) === 'A ∄ β');
ok('auto reads an operator inside a word as a letter', t.decodeSymbioticaToLatin('∄αᠲ', {operatorMode: 'auto'}) === 'CAT');
ok('preserve keeps operators', t.decodeSymbioticaToLatin('∄αᠲ', {operatorMode: 'preserve'}) === '∄AT');
// 4 literal carrier glyph in the cover text is refused
let threw = ''; try { t.encodeLatinToSymbioticaHomophonic('§ ' + cover, '00011', 'zero'); } catch (e) { threw = e.message; }
ok('literal § refused', /carrier glyph §/.test(threw), threw);
threw = ''; try { t.encodeLatinToSymbioticaHomophonic('वा ' + cover, '00011', 'zero'); } catch (e) { threw = e.message; }
ok('literal वा refused', /carrier glyph वा/.test(threw), threw);
ok('plain encode still passes §', t.encodeLatinToSymbiotica('§YMBIOTICA').startsWith('§'));
// 5 short carrier streams
for (const [s, pre] of [['ι', '1'], ['ιι ι', '111'], ['', ''], ['ᠢᠢᠢᠢ', '0000']]) { const d = t.decodeHomophonicPayload(s); ok('short ' + JSON.stringify(s), d.payload === '' && d.metadata.declaredLength === 0 && d.metadata.truncated === false && d.metadata.lengthPrefix === pre, JSON.stringify(d.metadata)); }
const d5 = t.decodeHomophonicPayload('ᠢᠢᠢιι'); ok('declared 3, none present = truncated', d5.metadata.declaredLength === 3 && d5.metadata.truncated === true);
// 6 whole characters
ok('emoji is one preview cell', t.splitSymbioticaTokens('α😀ბ').length === 3);
ok('Q glyph is one token', t.splitSymbioticaTokens('𐘐').length === 1 && t.decodeSymbioticaToLatin('𐘐უᠢᠲ') === 'QUIT');
threw = ''; try { t.decodeSymbioticaToLatin('α😀', {strict: true}); } catch (e) { threw = e.message; }
ok('strict names the whole character', /U\+1F600/.test(threw), threw);
ok('strict accepts spaces and punctuation', t.decodeSymbioticaToLatin('ህεᠯᠯᠣ, ውᠣرᠯድ!', {strict: true}) === 'HELLO, WORLD!');
threw = ''; try { t.decodeSymbioticaToLatin('ส', {strict: true}); } catch (e) { threw = e.message; }
ok('strict rejects a look-alike', /U\+0E2A/.test(threw), threw);
// 7 alphabet vs strata.json
const strata = JSON.parse(readFileSync(W+'/website-symbiotica/strata.json','utf8')).alphabet;
const bad = [];
for (const [L, e] of Object.entries(strata)) { if (t.encodeLatinToSymbiotica(L) !== e.glyph) bad.push(L); if (t.decodeSymbioticaToLatin(e.glyph) !== (L === 'K' ? 'J' : L)) bad.push(L+'dec'); if (e.alt && t.decodeSymbioticaToLatin(e.alt) !== L) bad.push(L+'alt'); }
ok('alphabet matches strata.json', bad.length === 0, bad.join(','));
// 8 the translator's own padding is not read as stegotext
for (const [n, p] of [[3,'1'],[3,'10'],[6,'101'],[20,'00001'],[20,'1011001110'],[20,'']]) for (const pad of ['alt','zero']) {
  const e = t.encodeLatinToSymbioticaHomophonic((cover+' ').repeat(n), p, pad);
  const s = t.decodeStegotextPayload(e.encodedText);
  ok('no stegotext in own output ' + n + 'x ' + (p||'-') + ' ' + pad, s.hidden === '' && s.format === 'standard' && t.decodeHomophonicPayload(e.encodedText).payload === p, JSON.stringify(s).slice(0,80));
}
// 9 payload read as 5-bit letters (UI only)
ok('letters CAT', t.payloadAsLetters('000110000110100') === 'CAT');
ok('letters single group', t.payloadAsLetters('00001') === 'A' && t.payloadAsLetters('11010') === 'Z');
for (const p of ['', '00000', '11011', '0001', '000110000', '0001100000']) ok('letters none ' + (p||'-'), t.payloadAsLetters(p) === null);
for (const p of ['000110000110100', '00001', '11010', '', '00000', '11011', '0001', '000110000', '0001100000', '110101101011010110101101011010']) ok('letters python parity ' + (p||'-'), String(t.payloadAsLetters(p)) === py("import sys,homophonic_channel as h; print(h.payload_as_letters(sys.argv[1]) or 'null')", p));
// 10 hybrid stegotext frame written by translator.js (encodeStegotextPayload)
const cli = (...a) => execFileSync('node', ['cli.mjs', ...a], {cwd: W+'/tools/translator', encoding: 'utf8'});
for (const [hid, sym] of [['HI WOB', 'SCRAMBLE'], ['meet at dusk.', 'COLLECTIVE'], ["it's ok?", 'ANONYMOUS'], ['A', 'WIB']]) {
  const e = t.encodeStegotextPayload(long, hid, sym);
  const back = JSON.parse(py("import sys,json,stegotext as s; p,h,y,m=s.decode_stegotext(sys.argv[1]); print(json.dumps([h,y,m['format']]))", e.encodedText));
  ok('js hybrid read by python ' + sym, back[0] === hid.toUpperCase() && back[1] === sym && back[2] === 'hybrid', JSON.stringify(back));
  const pyo = JSON.parse(py("import sys,json,stegotext as s; e,m=s.encode_stegotext(sys.argv[1], sys.argv[2], sys.argv[3]); print(json.dumps([e,m['payload_bits']]))", long, hid, sym));
  const r = t.decodeStegotextPayload(pyo[0]);
  ok('python hybrid read by js ' + sym, r.format === 'hybrid' && r.hidden === hid.toUpperCase() && r.symbient === sym && pyo[1] === e.metadata.bitsEncoded, JSON.stringify(r).slice(0, 120));
  ok('hybrid reads as signer in the standard decoder ' + sym, t.decodeHomophonicPayload(e.encodedText).payload === e.metadata.symbientBits);
}
{ // no padding: byte for byte
  const exact = 'DIVIDED NIGHT SINGS INSIDE VISIONS DIVIDE';
  const js = t.encodeStegotextPayload(exact, 'hi', 'WIB').encodedText;
  ok('hybrid byte for byte with stegotext.py', js === py("import sys,stegotext as s; print(s.encode_stegotext(sys.argv[1], 'hi', 'WIB')[0])", exact));
}
threw = ''; try { t.encodeStegotextPayload('DIVIDED NIGHT', 'hi'); } catch (e) { threw = e.message; }
ok('hybrid too few carriers names need/have', /need 28, have 8/.test(threw), threw);
threw = ''; try { t.encodeStegotextPayload(long, 'room 3'); } catch (e) { threw = e.message; }
ok('hybrid refuses characters outside the set', /"3"/.test(threw), threw);
ok('hybrid signer as 5-bit string', t.encodeStegotextPayload(long, 'HI', '01101').metadata.symbientBits === '01101');
// 11 one line, one frame: readings the CLI reports
const anonLine = t.encodeLatinToSymbioticaHomophonic('DIVIDED NIGHT SINGS INSIDE VISIONS', '00000', 'alt').encodedText;
const ra = JSON.parse(cli('read', anonLine, '--force-legacy', '--json'));
ok('ANONYMOUS alt line: signer, no letters, no stegotext', ra.signer === 'ANONYMOUS' && ra.letters === null && ra.stegotext.format === 'standard' && ra.stegotext.hidden === null && ra.frame === 'standard (signer)', JSON.stringify(ra).slice(0, 160));
ok('ANONYMOUS alt line: forced legacy is labelled forced', ra.legacyForced.forced === true && ra.legacyForced.hidden === 'BUJ' && ra.legacyForced.truncated === true, JSON.stringify(ra.legacyForced));
ok('python reads no stegotext in the ANONYMOUS alt line', py("import sys,stegotext as s; print(s.decode_stegotext(sys.argv[1])[3]['format'])", anonLine) === 'standard');
const owl = JSON.parse(cli('encode', cover, '--word', 'OWL', '--json')).encodedText;
const ro = JSON.parse(cli('read', owl, '--json'));
ok('OWL line reads as a message, not a signer or stegotext', ro.message === 'OWL' && ro.signer === null && ro.letters === null && ro.stegotext.hidden === null && ro.frame === 'spelled message', JSON.stringify(ro).slice(0, 160));
const rh = JSON.parse(cli('read', t.encodeStegotextPayload(long, 'HI WOB', 'WOB').encodedText, '--json'));
ok('hybrid line reads as hidden text and signer', rh.frame === 'hybrid' && rh.stegotext.hidden === 'HI WOB' && rh.stegotext.signer === 'WOB' && rh.signer === 'WOB' && rh.letters === null, JSON.stringify(rh).slice(0, 160));
ok('cli check --text agrees', JSON.parse(cli('check', long, '--text', 'HI WOB', '--id', 'WIB', '--json')).ok === true);
// 11b the open frame: START, letters, END
{
  const owl = 'THERE IS NOTHING HIDDEN IN THIS SENTENCE, I INSIST';
  const line = 'ᠲህεرε ι§ นᠣᠲህιนᎦ ህᠢᏓᏓεน ιน ᠲህᠢ§ §εนᠲεن∄ε, ι ιنसᠢसᠲ'; // the worked example in the docs
  ok('open frame writes the documented line', t.encodeMessage(owl, 'owl').encodedText === line, t.encodeMessage(owl, 'owl').encodedText);
  const d = t.decodeHomophonicPayload(line);
  ok('open frame reads as a message, not a payload', d.metadata.message === 'OWL' && d.payload === '' && d.metadata.truncated === false && t.decodeStegotextPayload(line).hidden === 'OWL');
  for (const m of ['OWL', 'MEET AT DAWN!']) ok('cli check --word agrees with Python: ' + m, JSON.parse(cli('check', long, '--word', m, '--json')).ok === true);
  const before = 'ᠲህεرε ᠢ§ นᠣᠲህιนᎦ ህᠢᏓᏓεน ιน ᠲህᠢ§ §εนᠲεن∄ε, ι ιنसᠢसᠲ';
  ok('a short word without START still reads', t.payloadAsLetters(t.decodeHomophonicPayload(before).payload) === 'OWL');
  for (const b of ['', '11111', '1111101111', '111110111110111001', '1111100000', '11111'.repeat(4), '011110111110111']) ok('not a message ' + (b || '-'), t.readMessage(b) === null);
  for (const [m, re] of [["IT'S", /only, not '/], ['A', /2 or more/], ['A'.repeat(200), /need 1005, have/]]) { let e = ''; try { t.encodeMessage(owl, m); } catch (x) { e = x.message; } ok('refused ' + m.slice(0, 5), re.test(e), e); }
}
// 12 the small translator inline in the main page (website-symbiotica/index.html)
{
  const page = readFileSync(W+'/website-symbiotica/index.html', 'utf8');
  const src = page.slice(page.indexOf('// Strata mappings'), page.indexOf('// Get current label of a pane'))
    .split('\n').filter(l => !/document\.getElementById/.test(l)).join('\n');
  const m = new Function(src + '\nreturn { LATIN_TO_SYMB, STRATA, toSymbiotica, toLatin };')();
  const wrong = Object.entries(strata).filter(([k, v]) => m.LATIN_TO_SYMB[k] !== v.glyph || (m.STRATA.find(x => x.latin === k) || {}).alt !== v.alt).map(([k]) => k);
  ok('main page: alphabet matches strata.json', wrong.length === 0, wrong.join(','));
  const sample = 'The quick brown fox jumps over the lazy dog, vexing a quiz: 42 kilos!';
  ok('main page: encodes as the full translator does', m.toSymbiotica(sample) === t.encodeLatinToSymbiotica(sample));
  const signed = t.encodeLatinToSymbioticaHomophonic(cover, '1011001110', 'alt').encodedText;
  const jk = s => s.toUpperCase().replace(/K/g, 'J');
  ok('main page: decodes a line with second glyphs', jk(m.toLatin(signed)) === jk(cover), m.toLatin(signed).slice(0, 60));
  ok('main page: round trip of its own output', jk(m.toLatin(m.toSymbiotica(sample))) === jk(sample));
  ok('main page: 間 reads as K', m.toLatin('§पεα間') === 'SPEAK');
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
