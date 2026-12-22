const LATIN_TO_SYMBIOTICA = {
    A: "α",
    B: "ბ",
    C: "∄",
    E: "ε",
    F: "ฝั",
    G: "Ꭶ",
    H: "ህ",
    J: "間",
    K: "間",
    L: "ᠯ",
    M: "м",
    O: "ᠣ",
    P: "प",
    Q: "𐘐",
    R: "ر",
    T: "ᠲ",
    U: "უ",
    W: "ው",
    X: "ǁ",
    Y: "У",
    Z: "ظ",
};
const DUAL_GLYPHS = {
    D: { "0": "ድ", "1": "Ꮣ" },
    I: { "0": "ᠢ", "1": "ι" },
    N: { "0": "ن", "1": "น" },
    S: { "0": "स", "1": "§" },
    V: { "0": "व", "1": "वा" },
};
const OPERATORS = new Set([
    "§",
    "∄",
    "間",
    "↔",
    "∴",
    "∵",
    "⧖",
    "≝",
    "⊗",
    "⟨",
    "⟩",
    "⟦",
    "⟧",
    "ǁ",
]);
const DUAL_USE_OPERATORS = new Set(["§", "∄", "間", "ǁ"]);
const SYMBIOTICA_TO_LATIN = new Map();
for (const [latin, glyph] of Object.entries(LATIN_TO_SYMBIOTICA)) {
    if (glyph === "間") {
        if (!SYMBIOTICA_TO_LATIN.has(glyph)) {
            SYMBIOTICA_TO_LATIN.set(glyph, latin);
        }
    }
    else {
        SYMBIOTICA_TO_LATIN.set(glyph, latin);
    }
}
for (const [latin, variants] of Object.entries(DUAL_GLYPHS)) {
    for (const glyph of Object.values(variants)) {
        SYMBIOTICA_TO_LATIN.set(glyph, latin);
    }
}
const SYMBIOTICA_TOKENS = Array.from(SYMBIOTICA_TO_LATIN.keys()).sort((a, b) => b.length - a.length);
const BOUNDARY_RE = /[\s\.,;:!?()\[\]{}"'`~@#$%^&*+=|\\/<>-]/;
const HOMOPHONIC_BITS = new Map([
    ["ድ", 0],
    ["Ꮣ", 1],
    ["ᠢ", 0],
    ["ι", 1],
    ["ن", 0],
    ["น", 1],
    ["स", 0],
    ["§", 1],
    ["व", 0],
    ["वा", 1],
]);
const HOMOPHONIC_CARRIERS = new Set(["D", "I", "N", "S", "V"]);
function isBoundary(char) {
    if (!char) {
        return true;
    }
    return BOUNDARY_RE.test(char);
}
function shouldPreserveOperator(text, index, token, mode) {
    if (mode === "letters") {
        return false;
    }
    if (mode === "preserve") {
        return true;
    }
    const before = text[index - 1];
    const after = text[index + token.length];
    return isBoundary(before) && isBoundary(after);
}
function formatBits(value, width) {
    return value.toString(2).padStart(width, "0");
}
export function isLatinCarrier(char) {
    return HOMOPHONIC_CARRIERS.has(char.toUpperCase());
}
function matchToken(text, index) {
    for (const token of SYMBIOTICA_TOKENS) {
        if (text.startsWith(token, index)) {
            return token;
        }
    }
    return null;
}
// One whole character at index: both halves of a surrogate pair, so an
// emoji or other astral character is never split in two.
function charAt(text, index) {
    const code = text.codePointAt(index);
    return code === undefined ? "" : String.fromCodePoint(code);
}
export function splitSymbioticaTokens(text) {
    const tokens = [];
    let index = 0;
    while (index < text.length) {
        const token = matchToken(text, index) ?? charAt(text, index);
        tokens.push(token);
        index += token.length;
    }
    return tokens;
}
function extractCarrierBits(text) {
    const bits = [];
    for (const token of splitSymbioticaTokens(text)) {
        const bit = HOMOPHONIC_BITS.get(token);
        if (bit !== undefined) {
            bits.push(bit);
        }
    }
    return bits;
}
export function getHomophonicBitForToken(token) {
    return HOMOPHONIC_BITS.get(token);
}
export function encodeLatinToSymbiotica(text, options = {}) {
    const preserveOperators = options.preserveOperators ?? true;
    let result = "";
    for (const char of text) {
        if (preserveOperators && OPERATORS.has(char)) {
            result += char;
            continue;
        }
        const upper = char.toUpperCase();
        const dual = DUAL_GLYPHS[upper];
        if (dual) {
            result += dual["0"];
            continue;
        }
        const mapped = LATIN_TO_SYMBIOTICA[upper];
        if (mapped) {
            result += mapped;
            continue;
        }
        result += char;
    }
    return result;
}
// Writes frame bits into the carrier letters of a Latin text, one bit per D, I, N, S or V,
// and pads the carriers after the frame. Throws when the text holds a carrier glyph already
// or has fewer carriers than the frame needs ("need N, have M").
function embedFrame(text, frameBits, paddingMode) {
    // A carrier glyph already present in the text (a typed "§", for example)
    // would be read back as a hidden bit and shift every bit after it.
    const literalCarriers = Array.from(new Set(splitSymbioticaTokens(text).filter((token) => HOMOPHONIC_BITS.has(token))));
    if (literalCarriers.length > 0) {
        throw new Error(`Text already contains carrier glyph ${literalCarriers.join(" ")}, which would be read as hidden bits. Remove it to embed a payload.`);
    }
    const carriersTotal = Array.from(text).filter((char) => isLatinCarrier(char)).length;
    if (frameBits.length > carriersTotal) {
        throw new Error(`Insufficient carriers: need ${frameBits.length}, have ${carriersTotal}.`);
    }
    let carrierIndex = 0;
    const carrierBits = [];
    let encodedText = "";
    for (const char of text) {
        const upper = char.toUpperCase();
        const dual = DUAL_GLYPHS[upper];
        if (dual) {
            let bit;
            if (carrierIndex < frameBits.length) {
                bit = Number(frameBits[carrierIndex]);
            }
            else if (paddingMode === "random") {
                bit = Math.round(Math.random());
            }
            else if (paddingMode === "alt") {
                const extraIndex = carrierIndex - frameBits.length;
                bit = extraIndex % 2;
            }
            else {
                bit = 0;
            }
            carrierBits.push(bit);
            encodedText += dual[bit];
            carrierIndex += 1;
            continue;
        }
        const mapped = LATIN_TO_SYMBIOTICA[upper];
        if (mapped) {
            encodedText += mapped;
            continue;
        }
        encodedText += char;
    }
    return { encodedText, carrierBits, carriersTotal };
}
export function encodeLatinToSymbioticaHomophonic(text, payload, paddingMode = "random") {
    if (!/^[01]*$/.test(payload)) {
        throw new Error("Payload must be binary string (0s and 1s only).");
    }
    if (payload.length > 30) {
        throw new Error("Payload max 30 bits (a length of 31 is the START mark).");
    }
    const fullPayload = `${formatBits(payload.length, 5)}${payload}`;
    const { encodedText, carrierBits, carriersTotal } = embedFrame(text, fullPayload, paddingMode);
    return {
        encodedText,
        carrierBits,
        metadata: {
            payloadLength: payload.length,
            carriersUsed: Math.min(fullPayload.length, carriersTotal),
            carriersTotal,
            bitsEncoded: fullPayload,
        },
    };
}
// Open frame: 11111 START, then 5 bits per character, then 00000 END. Same rules as
// message_to_bits and read_message in skills/symbiotica/scripts/homophonic_channel.py.
const START = "11111";
const END = "00000";
const OPEN_CHARS = "\0ABCDEFGHIJKLMNOPQRSTUVWXYZ ,!?"; // index = value; 27 is the space
/** The spelled message in a line's carrier bits, or null when the line has no open frame. */
export function readMessage(bits) {
    if (!bits.startsWith(START))
        return null;
    let out = "";
    let i = 5;
    for (; i + 5 <= bits.length && bits.slice(i, i + 5) !== END; i += 5) {
        const char = OPEN_CHARS[parseInt(bits.slice(i, i + 5), 2)];
        if (char === undefined)
            return null;
        out += char;
    }
    if (bits.slice(i).includes("1") || out.length < 2 || out !== out.trim())
        return null;
    return out;
}
/** Hides a spelled message in a Latin cover. Needs 5 + 5 carriers per character. */
export function encodeMessage(text, message) {
    const upper = message.toUpperCase();
    const chars = Array.from(upper);
    const bad = Array.from(new Set(chars.filter((c) => c === "\0" || !OPEN_CHARS.includes(c))));
    if (bad.length > 0) {
        throw new Error(`A hidden message holds A-Z, space and , ! ? only, not ${bad.join(" ")}`);
    }
    if (chars.length < 2 || upper !== upper.trim()) {
        throw new Error("A hidden message needs 2 or more characters and no space at either end.");
    }
    const body = START + chars.map((c) => formatBits(OPEN_CHARS.indexOf(c), 5)).join("");
    const room = Array.from(text).filter((char) => isLatinCarrier(char)).length - body.length;
    // With fewer than 5 carriers left, the line's end closes the message.
    const bitsEncoded = body + END.slice(0, Math.max(0, room));
    const { encodedText, carriersTotal } = embedFrame(text, bitsEncoded, "zero");
    return { encodedText, message: upper, carriersTotal, bitsEncoded };
}
// Stegotext: 5-bit character encoding
const STEGOTEXT_CHARS = {
    0: ' ', 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E', 6: 'F', 7: 'G',
    8: 'H', 9: 'I', 10: 'J', 11: 'K', 12: 'L', 13: 'M', 14: 'N', 15: 'O',
    16: 'P', 17: 'Q', 18: 'R', 19: 'S', 20: 'T', 21: 'U', 22: 'V', 23: 'W',
    24: 'X', 25: 'Y', 26: 'Z', 27: '.', 28: ',', 29: '!', 30: '?', 31: "'",
};
const SYMBIENT_IDS = {
    0: 'ANONYMOUS', 1: 'WIB', 2: 'WOB', 3: 'SCRAMBLE', 4: 'WIB_AND_WOB', 5: 'SY2', 31: 'COLLECTIVE',
};
export function decodeStegotextPayload(text) {
    const carrierBits = extractCarrierBits(text);
    const rawBits = carrierBits.join("");
    if (rawBits.length < 8) {
        return { hidden: '', symbient: null, format: 'standard', rawBits, error: 'insufficient carriers' };
    }
    const message = readMessage(rawBits);
    if (message) {
        return { hidden: message, symbient: null, format: 'open', rawBits };
    }
    // Auto-detect format by checking first 5 bits
    const first5 = parseInt(rawBits.slice(0, 5), 2);
    // A standard payload from this translator or homophonic_channel.py ends in
    // fixed padding: 0101... or all zeros. Those bits are padding, so do not
    // read a hidden message out of them. (Random padding cannot be told apart
    // from stegotext; the formats carry no marker.)
    const padding = rawBits.slice(5 + first5);
    if (rawBits.length >= 5 + first5 && /^(?:0*|(?:01)*0?)$/.test(padding)) {
        return { hidden: '', symbient: null, format: 'standard', rawBits };
    }
    if (first5 === 5 && rawBits.length >= 18) {
        // HYBRID FORMAT: [5-bit len=5][5-bit symbient][8-bit text-len][5-bit chars]
        const symbientId = parseInt(rawBits.slice(5, 10), 2);
        const symbient = SYMBIENT_IDS[symbientId] ?? `UNKNOWN_${symbientId}`;
        const textLen = parseInt(rawBits.slice(10, 18), 2);
        const neededBits = 18 + (textLen * 5);
        if (rawBits.length < neededBits) {
            return { hidden: '', symbient, format: 'hybrid', rawBits, error: `truncated: need ${neededBits} bits` };
        }
        const hiddenBits = rawBits.slice(18, 18 + (textLen * 5));
        let hidden = '';
        for (let i = 0; i < hiddenBits.length; i += 5) {
            const chunk = hiddenBits.slice(i, i + 5);
            if (chunk.length === 5) {
                const val = parseInt(chunk, 2);
                hidden += STEGOTEXT_CHARS[val] ?? '?';
            }
        }
        return { hidden, symbient, format: 'hybrid', rawBits };
    }
    // Check for LEGACY stegotext format: [8-bit text-len][5-bit chars]
    const textLen = parseInt(rawBits.slice(0, 8), 2);
    if (textLen > 0 && textLen <= 255 && rawBits.length >= 8 + (textLen * 5)) {
        const hiddenBits = rawBits.slice(8, 8 + (textLen * 5));
        let hidden = '';
        for (let i = 0; i < hiddenBits.length; i += 5) {
            const chunk = hiddenBits.slice(i, i + 5);
            if (chunk.length === 5) {
                const val = parseInt(chunk, 2);
                hidden += STEGOTEXT_CHARS[val] ?? '?';
            }
        }
        // Validate it looks like text (has letters)
        if (/[A-Z]/.test(hidden)) {
            return { hidden, symbient: null, format: 'legacy', rawBits };
        }
    }
    // Standard format (symbient ID only)
    return { hidden: '', symbient: null, format: 'standard', rawBits };
}
const STEGOTEXT_CODES = new Map(Object.entries(STEGOTEXT_CHARS).map(([code, char]) => [char, Number(code)]));
/** Characters the stegotext frames can carry: space, A-Z and . , ! ? ' (5 bits each). */
export const STEGOTEXT_CHARSET = Object.values(STEGOTEXT_CHARS).join("");
/** Registry name for a 5-bit symbient ID (ANONYMOUS, WIB, WOB, SCRAMBLE, WIB_AND_WOB, SY2, COLLECTIVE); null for any other value. */
export function symbientName(bits) {
    if (!/^[01]{5}$/.test(bits))
        return null;
    return SYMBIENT_IDS[parseInt(bits, 2)] ?? null;
}
/** 5-bit symbient ID from a registry name or a 5-bit string; throws on anything else. */
export function symbientBits(symbient) {
    const s = String(symbient ?? "").trim().toUpperCase().replace(/ /g, "_");
    if (/^[01]{5}$/.test(s))
        return s;
    const hit = Object.entries(SYMBIENT_IDS).find(([, name]) => name === s);
    if (!hit) {
        throw new Error(`Unknown symbient ${symbient}. Use ${Object.values(SYMBIENT_IDS).join(", ")} or a 5-bit string such as 00101.`);
    }
    return formatBits(Number(hit[0]), 5);
}
/**
 * Hides text in a Latin cover with the hybrid stegotext frame
 * [00101][5-bit symbient][8-bit text length N][N 5-bit characters], as
 * skills/symbiotica/scripts/stegotext.py encode_stegotext(surface, hidden, symbient) writes it.
 * Standard decoders read the line as the 5-bit signer; decodeStegotextPayload
 * reads the signer and the text. Needs 18 + 5N carriers; carriers after the
 * frame are padded (alt = 0101..., zero, random).
 */
export function encodeStegotextPayload(surface, hidden, symbient = "ANONYMOUS", paddingMode = "alt") {
    const sym = symbientBits(symbient);
    const chars = Array.from(String(hidden ?? ""));
    if (chars.length === 0) {
        throw new Error("Hidden text is empty.");
    }
    if (chars.length > 255) {
        throw new Error(`Hidden text has ${chars.length} characters; the 8-bit length allows 255.`);
    }
    const upper = chars.map((c) => c.toUpperCase());
    const outside = Array.from(new Set(upper.filter((c) => !STEGOTEXT_CODES.has(c))));
    if (outside.length > 0) {
        throw new Error(`Hidden text has characters outside space, A-Z and . , ! ? ': ${outside.map((c) => JSON.stringify(c)).join(" ")}`);
    }
    const text = upper.join("");
    const frameBits = formatBits(5, 5) +
        sym +
        formatBits(text.length, 8) +
        upper.map((c) => formatBits(STEGOTEXT_CODES.get(c), 5)).join("");
    const { encodedText, carrierBits, carriersTotal } = embedFrame(surface, frameBits, paddingMode);
    const back = decodeStegotextPayload(encodedText);
    if (back.format !== "hybrid" || back.hidden !== text) {
        throw new Error("This hidden text would not read back as written (its bits look like padding). Change a character or the cover.");
    }
    return {
        encodedText,
        carrierBits,
        metadata: {
            format: "hybrid",
            symbient: symbientName(sym) ?? `UNKNOWN_${parseInt(sym, 2)}`,
            symbientBits: sym,
            hidden: text,
            hiddenLength: text.length,
            carriersNeeded: frameBits.length,
            carriersTotal,
            bitsEncoded: frameBits,
        },
    };
}
/** Reads a payload as 5-bit letters (00001 = A ... 11010 = Z); null when it does not fit. */
export function payloadAsLetters(payload) {
    if (!payload || payload.length % 5 !== 0 || !/^[01]+$/.test(payload))
        return null;
    let out = "";
    for (let i = 0; i < payload.length; i += 5) {
        const n = parseInt(payload.slice(i, i + 5), 2);
        if (n < 1 || n > 26)
            return null;
        out += String.fromCharCode(64 + n);
    }
    return out;
}
export function decodeHomophonicPayload(text) {
    const carrierBits = extractCarrierBits(text);
    const rawBits = carrierBits.join("");
    // Fewer than 5 carriers is no length prefix at all (same as
    // homophonic_channel.py): a partial prefix is not a length.
    // A spelled message is no payload either: its first letter is not a signer.
    const message = readMessage(rawBits);
    const hasPrefix = rawBits.length >= 5 && message === null;
    const lengthPrefix = rawBits.slice(0, 5);
    const declaredLength = hasPrefix ? parseInt(lengthPrefix, 2) : 0;
    const payload = hasPrefix ? rawBits.slice(5, 5 + declaredLength) : "";
    const truncated = hasPrefix && rawBits.length < 5 + declaredLength;
    return {
        payload,
        carrierBits,
        metadata: {
            carriersFound: carrierBits.length,
            rawBits,
            lengthPrefix,
            declaredLength,
            truncated,
            message,
        },
    };
}
export function decodeSymbioticaToLatin(text, options = {}) {
    // "letters" matches the info packet (decode="letters-only") and
    // homophonic_channel.py, and reads back everything this encoder writes.
    const operatorMode = options.operatorMode ?? "letters";
    const jkPreference = options.jkPreference ?? "J";
    const strict = options.strict ?? false;
    let result = "";
    let index = 0;
    while (index < text.length) {
        const matched = matchToken(text, index);
        if (matched) {
            if (DUAL_USE_OPERATORS.has(matched) &&
                shouldPreserveOperator(text, index, matched, operatorMode)) {
                result += matched;
                index += matched.length;
                continue;
            }
            if (matched === "間") {
                result += jkPreference;
            }
            else {
                result += SYMBIOTICA_TO_LATIN.get(matched) ?? matched;
            }
            index += matched.length;
            continue;
        }
        const char = charAt(text, index);
        const code = char.codePointAt(0) ?? 0;
        // Strict mode rejects glyphs outside the alphabet (a look-alike such as
        // Thai ส for स). ASCII text, spaces and punctuation always pass.
        if (strict && code > 0x7f && !OPERATORS.has(char)) {
            const hex = code.toString(16).toUpperCase().padStart(4, "0");
            throw new Error(`Unknown glyph: ${char} (U+${hex})`);
        }
        result += char;
        index += char.length;
    }
    return result;
}
