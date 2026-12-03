// Checks the built translator against tools/homophonic_channel.py, tools/stegotext.py
// and website-symbiotica/strata.json. Run: npm test (in tools/translator). Exits 1 on failure.
import * as t from "../../website-symbiotica/translator/translator.js";
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const W = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const py = (code, ...args) => execFileSync('uv', ['run', 'python', '-c', code, ...args], {cwd: W+'/tools', encoding: 'utf8'}).trim();
let fails = 0;
const ok = (name, cond, detail='') => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : ' :: ' + detail)); };
const cover = 'Inside the studio, seven visitors inspected the silver designs and divided the dishes.';
// 1 encode/decode parity with the Python reference
for (const p of ['', '00011', '1011001110', '1'.repeat(31)]) {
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
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
