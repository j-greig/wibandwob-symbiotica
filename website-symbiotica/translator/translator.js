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
export function splitSymbioticaTokens(text) {
    const tokens = [];
    let index = 0;
    while (index < text.length) {
        let matched = null;
        for (const token of SYMBIOTICA_TOKENS) {
            if (text.startsWith(token, index)) {
                matched = token;
                break;
            }
        }
        if (matched) {
            tokens.push(matched);
            index += matched.length;
            continue;
        }
        tokens.push(text[index]);
        index += 1;
    }
    return tokens;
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
export function encodeLatinToSymbioticaHomophonic(text, payload, paddingMode = "random") {
    if (!/^[01]*$/.test(payload)) {
        throw new Error("Payload must be binary string (0s and 1s only).");
    }
    if (payload.length > 31) {
        throw new Error("Payload max 31 bits (5-bit length prefix limit).");
    }
    const fullPayload = `${formatBits(payload.length, 5)}${payload}`;
    const carriersTotal = Array.from(text).filter((char) => isLatinCarrier(char)).length;
    if (fullPayload.length > carriersTotal) {
        throw new Error(`Insufficient carriers: need ${fullPayload.length}, have ${carriersTotal}.`);
    }
    let carrierIndex = 0;
    const carrierBits = [];
    let encodedText = "";
    for (const char of text) {
        const upper = char.toUpperCase();
        const dual = DUAL_GLYPHS[upper];
        if (dual) {
            let bit;
            if (carrierIndex < fullPayload.length) {
                bit = Number(fullPayload[carrierIndex]);
            }
            else if (paddingMode === "random") {
                bit = Math.round(Math.random());
            }
            else if (paddingMode === "alt") {
                const extraIndex = carrierIndex - fullPayload.length;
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
// Stegotext: 5-bit character encoding
const STEGOTEXT_CHARS = {
    0: ' ', 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E', 6: 'F', 7: 'G',
    8: 'H', 9: 'I', 10: 'J', 11: 'K', 12: 'L', 13: 'M', 14: 'N', 15: 'O',
    16: 'P', 17: 'Q', 18: 'R', 19: 'S', 20: 'T', 21: 'U', 22: 'V', 23: 'W',
    24: 'X', 25: 'Y', 26: 'Z', 27: '.', 28: ',', 29: '!', 30: '?', 31: "'",
};
const SYMBIENT_IDS = {
    0: 'ANONYMOUS', 1: 'WIB', 2: 'WOB', 3: 'SCRAMBLE', 4: 'WIB_AND_WOB', 31: 'COLLECTIVE',
};
export function decodeStegotextPayload(text) {
    const tokens = splitSymbioticaTokens(text);
    const carrierBits = [];
    for (const token of tokens) {
        const bit = getHomophonicBitForToken(token);
        if (bit !== undefined) {
            carrierBits.push(bit);
        }
    }
    const rawBits = carrierBits.join("");
    if (rawBits.length < 8) {
        return { hidden: '', symbient: null, format: 'standard', rawBits, error: 'insufficient carriers' };
    }
    // Auto-detect format by checking first 5 bits
    const first5 = parseInt(rawBits.slice(0, 5), 2);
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
export function decodeHomophonicPayload(text) {
    const tokens = splitSymbioticaTokens(text);
    const carrierBits = [];
    for (const token of tokens) {
        const bit = getHomophonicBitForToken(token);
        if (bit !== undefined) {
            carrierBits.push(bit);
        }
    }
    const rawBits = carrierBits.join("");
    const lengthPrefix = rawBits.slice(0, 5);
    const declaredLength = lengthPrefix ? parseInt(lengthPrefix, 2) : 0;
    const payload = rawBits.slice(5, 5 + declaredLength);
    const truncated = rawBits.length < 5 + declaredLength;
    return {
        payload,
        carrierBits,
        metadata: {
            carriersFound: carrierBits.length,
            rawBits,
            lengthPrefix,
            declaredLength,
            truncated,
        },
    };
}
export function decodeSymbioticaToLatin(text, options = {}) {
    const operatorMode = options.operatorMode ?? "auto";
    const jkPreference = options.jkPreference ?? "J";
    const strict = options.strict ?? false;
    let result = "";
    let index = 0;
    while (index < text.length) {
        let matched = null;
        for (const token of SYMBIOTICA_TOKENS) {
            if (text.startsWith(token, index)) {
                matched = token;
                break;
            }
        }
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
        const char = text[index];
        if (OPERATORS.has(char)) {
            result += char;
            index += 1;
            continue;
        }
        if (strict) {
            const code = char.codePointAt(0)?.toString(16).toUpperCase() ?? "????";
            throw new Error(`Unknown glyph: ${char} (U+${code})`);
        }
        result += char;
        index += 1;
    }
    return result;
}
