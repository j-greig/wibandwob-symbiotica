export type OperatorMode = "auto" | "letters" | "preserve";

export type JkPreference = "J" | "K";

export interface EncodeOptions {
  preserveOperators?: boolean;
}

export interface DecodeOptions {
  operatorMode?: OperatorMode;
  jkPreference?: JkPreference;
  strict?: boolean;
}

export interface HomophonicEncodeResult {
  encodedText: string;
  carrierBits: number[];
  metadata: {
    payloadLength: number;
    carriersUsed: number;
    carriersTotal: number;
    bitsEncoded: string;
  };
}

export interface HomophonicDecodeResult {
  payload: string;
  carrierBits: number[];
  metadata: {
    carriersFound: number;
    rawBits: string;
    lengthPrefix: string;
    declaredLength: number;
    truncated: boolean;
  };
}

const LATIN_TO_SYMBIOTICA: Record<string, string> = {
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

const DUAL_GLYPHS: Record<string, { "0": string; "1": string }> = {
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

const SYMBIOTICA_TO_LATIN = new Map<string, string>();

for (const [latin, glyph] of Object.entries(LATIN_TO_SYMBIOTICA)) {
  if (glyph === "間") {
    if (!SYMBIOTICA_TO_LATIN.has(glyph)) {
      SYMBIOTICA_TO_LATIN.set(glyph, latin);
    }
  } else {
    SYMBIOTICA_TO_LATIN.set(glyph, latin);
  }
}

for (const [latin, variants] of Object.entries(DUAL_GLYPHS)) {
  for (const glyph of Object.values(variants)) {
    SYMBIOTICA_TO_LATIN.set(glyph, latin);
  }
}

const SYMBIOTICA_TOKENS = Array.from(SYMBIOTICA_TO_LATIN.keys()).sort(
  (a, b) => b.length - a.length,
);

const BOUNDARY_RE = /[\s\.,;:!?()\[\]{}"'`~@#$%^&*+=|\\/<>-]/;

const HOMOPHONIC_BITS = new Map<string, 0 | 1>([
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

function isBoundary(char: string | undefined): boolean {
  if (!char) {
    return true;
  }
  return BOUNDARY_RE.test(char);
}

function shouldPreserveOperator(
  text: string,
  index: number,
  token: string,
  mode: OperatorMode,
): boolean {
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

function formatBits(value: number, width: number): string {
  return value.toString(2).padStart(width, "0");
}

export function isLatinCarrier(char: string): boolean {
  return HOMOPHONIC_CARRIERS.has(char.toUpperCase());
}

function matchToken(text: string, index: number): string | null {
  for (const token of SYMBIOTICA_TOKENS) {
    if (text.startsWith(token, index)) {
      return token;
    }
  }
  return null;
}

// One whole character at index: both halves of a surrogate pair, so an
// emoji or other astral character is never split in two.
function charAt(text: string, index: number): string {
  const code = text.codePointAt(index);
  return code === undefined ? "" : String.fromCodePoint(code);
}

export function splitSymbioticaTokens(text: string): string[] {
  const tokens: string[] = [];
  let index = 0;

  while (index < text.length) {
    const token = matchToken(text, index) ?? charAt(text, index);
    tokens.push(token);
    index += token.length;
  }

  return tokens;
}

function extractCarrierBits(text: string): number[] {
  const bits: number[] = [];
  for (const token of splitSymbioticaTokens(text)) {
    const bit = HOMOPHONIC_BITS.get(token);
    if (bit !== undefined) {
      bits.push(bit);
    }
  }
  return bits;
}

export function getHomophonicBitForToken(
  token: string,
): 0 | 1 | undefined {
  return HOMOPHONIC_BITS.get(token);
}

export function encodeLatinToSymbiotica(
  text: string,
  options: EncodeOptions = {},
): string {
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

export type PaddingMode = "random" | "zero" | "alt";

export function encodeLatinToSymbioticaHomophonic(
  text: string,
  payload: string,
  paddingMode: PaddingMode = "random",
): HomophonicEncodeResult {
  if (!/^[01]*$/.test(payload)) {
    throw new Error("Payload must be binary string (0s and 1s only).");
  }
  if (payload.length > 31) {
    throw new Error("Payload max 31 bits (5-bit length prefix limit).");
  }

  // A carrier glyph already present in the text (a typed "§", for example)
  // would be read back as a hidden bit and shift every bit after it.
  const literalCarriers = Array.from(
    new Set(
      splitSymbioticaTokens(text).filter((token) => HOMOPHONIC_BITS.has(token)),
    ),
  );
  if (literalCarriers.length > 0) {
    throw new Error(
      `Text already contains carrier glyph ${literalCarriers.join(" ")}, which would be read as hidden bits. Remove it to embed a payload.`,
    );
  }

  const fullPayload = `${formatBits(payload.length, 5)}${payload}`;
  const carriersTotal = Array.from(text).filter((char) =>
    isLatinCarrier(char),
  ).length;

  if (fullPayload.length > carriersTotal) {
    throw new Error(
      `Insufficient carriers: need ${fullPayload.length}, have ${carriersTotal}.`,
    );
  }

  let carrierIndex = 0;
  const carrierBits: number[] = [];
  let encodedText = "";

  for (const char of text) {
    const upper = char.toUpperCase();
    const dual = DUAL_GLYPHS[upper];

    if (dual) {
      let bit: number;
      if (carrierIndex < fullPayload.length) {
        bit = Number(fullPayload[carrierIndex]);
      } else if (paddingMode === "random") {
        bit = Math.round(Math.random());
      } else if (paddingMode === "alt") {
        const extraIndex = carrierIndex - fullPayload.length;
        bit = extraIndex % 2;
      } else {
        bit = 0;
      }
      carrierBits.push(bit);
      encodedText += dual[bit as 0 | 1];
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
const STEGOTEXT_CHARS: Record<number, string> = {
  0: ' ', 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E', 6: 'F', 7: 'G',
  8: 'H', 9: 'I', 10: 'J', 11: 'K', 12: 'L', 13: 'M', 14: 'N', 15: 'O',
  16: 'P', 17: 'Q', 18: 'R', 19: 'S', 20: 'T', 21: 'U', 22: 'V', 23: 'W',
  24: 'X', 25: 'Y', 26: 'Z', 27: '.', 28: ',', 29: '!', 30: '?', 31: "'",
};

const SYMBIENT_IDS: Record<number, string> = {
  0: 'ANONYMOUS', 1: 'WIB', 2: 'WOB', 3: 'SCRAMBLE', 4: 'WIB_AND_WOB', 31: 'COLLECTIVE',
};

export interface StegotextDecodeResult {
  hidden: string;
  symbient: string | null;
  format: 'hybrid' | 'legacy' | 'standard';
  rawBits: string;
  error?: string;
}

export function decodeStegotextPayload(text: string): StegotextDecodeResult {
  const carrierBits = extractCarrierBits(text);

  const rawBits = carrierBits.join("");

  if (rawBits.length < 8) {
    return { hidden: '', symbient: null, format: 'standard', rawBits, error: 'insufficient carriers' };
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

/** Reads a payload as 5-bit letters (00001 = A ... 11010 = Z); null when it does not fit. */
export function payloadAsLetters(payload: string): string | null {
  if (!payload || payload.length % 5 !== 0 || !/^[01]+$/.test(payload)) return null;
  let out = "";
  for (let i = 0; i < payload.length; i += 5) {
    const n = parseInt(payload.slice(i, i + 5), 2);
    if (n < 1 || n > 26) return null;
    out += String.fromCharCode(64 + n);
  }
  return out;
}

export function decodeHomophonicPayload(
  text: string,
): HomophonicDecodeResult {
  const carrierBits = extractCarrierBits(text);

  const rawBits = carrierBits.join("");
  // Fewer than 5 carriers is no length prefix at all (same as
  // homophonic_channel.py): a partial prefix is not a length.
  const hasPrefix = rawBits.length >= 5;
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
    },
  };
}

export function decodeSymbioticaToLatin(
  text: string,
  options: DecodeOptions = {},
): string {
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
      if (
        DUAL_USE_OPERATORS.has(matched) &&
        shouldPreserveOperator(text, index, matched, operatorMode)
      ) {
        result += matched;
        index += matched.length;
        continue;
      }

      if (matched === "間") {
        result += jkPreference;
      } else {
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
