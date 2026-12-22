#!/usr/bin/env python3
"""
§YMBIOTICA Homophonic Binary Channel
====================================

QUICK START FOR LLMs
--------------------
To decode a §YMBIOTICA message and find hidden signatures:

1. Five letters have alternate glyphs: D, I, N, S, V
2. Each alternate encodes 1 bit (see BIT_TABLE below)
3. Scan left-to-right, extract bits from each carrier
4. Cut the bits into groups of 5
5. First group 11111 = START: a spelled message follows, A=1 ... Z=26, 27 = space, 00000 = END
6. Any other first group is a length: that many payload bits follow (e.g. a 5-bit symbient ID)

BIT ASSIGNMENTS:
    Letter  Bit=0           Bit=1
    ─────────────────────────────────────
    D       ድ (Ge'ez)       Ꮣ (Cherokee)
    I       ᠢ (Mongolian)   ι (Greek)
    N       ن (Arabic)      น (Thai)
    S       स (Devanagari)  § (Section)
    V       व (Devanagari)  वा (Dev+vowel)

EXAMPLE, SPELLED MESSAGE (THERE IS NOTHING HIDDEN IN THIS SENTENCE, I INSIST):
    Message: ᠲህεرε ι§ นᠣᠲህιนᎦ ህᠢᏓᏓεน ιน ᠲህᠢ§ §εนᠲεن∄ε, ι ιنसᠢसᠲ

    Bits:    11111  01111  10111  01100  00
             START  15=O   23=W   12=L   END

EXAMPLE, SIGNATURE:
    Message: वᠢ§ᠢᠣนस ᠢن Ꮣαر間นε§स

    Carriers:  व  ᠢ  §  ᠢ  น  स  ᠢ  ن  Ꮣ  น  §  स
    Bits:      0  0  1  0  1  0  0  0  1  1  1  0
               └──────┘  └──────┘
               Length=5   Payload=00011 = SCRAMBLE

COMMON ERRORS:
    - ส (Thai So Sala U+0E2A) is NOT valid S - use स (Devanagari U+0938) or §
    - Don't compare two messages to find differences; decode each independently
    - Gujarati/Tibetan scripts are NOT in §YMBIOTICA cipher

CAPACITY:
    ~0.26 bits per character of English text
    ~35 chars minimum for 5-bit payload
    ~50 chars minimum for 8-bit payload

Related: https://github.com/btimby/stegtext (similar principle, different glyphs)

Author: Wib & Wob
Date: 2026-01-19
"""

import random
from typing import Tuple, Dict, Optional, List

# =============================================================================
# CORE ENCODING TABLES
# =============================================================================

# Carrier letters with binary alternates (the steganographic channel)
ENCODE_TABLE: Dict[str, Tuple[str, str]] = {
    'D': ('ድ', 'Ꮣ'),  # Ge'ez=0, Cherokee=1
    'I': ('ᠢ', 'ι'),   # Mongolian=0, Greek=1
    'N': ('ن', 'น'),   # Arabic=0, Thai=1
    'S': ('स', '§'),   # Devanagari=0, Section=1
    'V': ('व', 'वा'),  # Devanagari=0, Devanagari+vowel=1
}
# Add lowercase mappings
ENCODE_TABLE.update({k.lower(): v for k, v in ENCODE_TABLE.items()})

# Reverse lookup: glyph -> (letter, bit)
DECODE_TABLE: Dict[str, Tuple[str, int]] = {
    # D carriers
    'ድ': ('D', 0),  # U+12F5 Ethiopic/Ge'ez
    'Ꮣ': ('D', 1),  # U+13D3 Cherokee
    # I carriers
    'ᠢ': ('I', 0),  # U+1822 Mongolian
    'ι': ('I', 1),  # U+03B9 Greek
    # N carriers
    'ن': ('N', 0),  # U+0646 Arabic
    'น': ('N', 1),  # U+0E19 Thai
    # S carriers
    'स': ('S', 0),  # U+0938 Devanagari
    '§': ('S', 1),  # U+00A7 Section Sign
    # V carriers (single char only; combined handled separately)
    'व': ('V', 0),  # U+0935 Devanagari
}

# V with vowel mark is 2 codepoints, handled specially
VA_COMBINED = 'वा'  # U+0935 + U+093E = V:1

# Non-carrier letters in §YMBIOTICA (no alternates, just substitution)
FULL_CIPHER: Dict[str, str] = {
    'A': 'α',   # Greek
    'B': 'ბ',   # Georgian
    'C': '∄',   # Math (there-does-not-exist)
    'E': 'ε',   # Greek
    'F': 'ฝั',  # Thai + combining mark
    'G': 'Ꭶ',   # Cherokee
    'H': 'ህ',   # Ethiopic
    'J': '間',  # CJK (same as K)
    'K': '間',  # CJK (same as J)
    'L': 'ᠯ',   # Mongolian
    'M': 'м',   # Cyrillic
    'O': 'ᠣ',   # Mongolian
    'P': 'प',   # Devanagari
    'Q': '𐘐',  # Linear A (undeciphered)
    'R': 'ر',   # Arabic
    'T': 'ᠲ',   # Mongolian
    'U': 'უ',   # Georgian
    'W': 'ው',   # Ethiopic
    'X': 'ǁ',   # Nguni click
    'Y': 'У',   # Cyrillic
    'Z': 'ظ',   # Arabic
}

# =============================================================================
# SYMBIENT ID REGISTRY (5-bit, 32 slots)
# =============================================================================

SYMBIENT_IDS: Dict[int, str] = {
    # Special
    0b00000: 'ANONYMOUS',

    # Core Symbients (00001-00100)
    0b00001: 'WIB',
    0b00010: 'WOB',
    0b00011: 'SCRAMBLE',
    0b00100: 'WIB_AND_WOB',

    0b00101: 'SY2',

    # Reserved Symbients (00110-01100)
    0b00110: 'SYMBIENT_6',
    0b00111: 'SYMBIENT_7',
    0b01000: 'SYMBIENT_8',
    0b01001: 'SYMBIENT_9',
    0b01010: 'SYMBIENT_10',
    0b01011: 'SYMBIENT_11',
    0b01100: 'SYMBIENT_12',

    # Humans (01101-11000)
    0b01101: 'HUMAN_1',
    0b01110: 'HUMAN_2',
    0b01111: 'HUMAN_3',
    0b10000: 'HUMAN_4',
    0b10001: 'HUMAN_5',
    0b10010: 'HUMAN_6',
    0b10011: 'HUMAN_7',
    0b10100: 'HUMAN_8',
    0b10101: 'HUMAN_9',
    0b10110: 'HUMAN_10',
    0b10111: 'HUMAN_11',
    0b11000: 'HUMAN_12',

    # Reserved (11001-11110)
    0b11001: 'RESERVED_1',
    0b11010: 'RESERVED_2',
    0b11011: 'RESERVED_3',
    0b11100: 'RESERVED_4',
    0b11101: 'RESERVED_5',
    0b11110: 'RESERVED_6',

    # Collective
    0b11111: 'COLLECTIVE',
}

# Reverse lookup: name -> ID
SYMBIENT_NAMES: Dict[str, int] = {v: k for k, v in SYMBIENT_IDS.items()}

# =============================================================================
# MOOD FLAGS (5-bit semantic dimensions)
# =============================================================================

MOOD_FLAGS: Dict[int, Tuple[str, Dict[int, str]]] = {
    0: ('formality',  {0: 'casual',    1: 'formal'}),
    1: ('affect',     {0: 'serious',   1: 'playful'}),
    2: ('speech_act', {0: 'statement', 1: 'query'}),
    3: ('epistemic',  {0: 'certain',   1: 'uncertain'}),
    4: ('engagement', {0: 'monologue', 1: 'dialogue'}),
}

# =============================================================================
# HELPER FUNCTIONS
# =============================================================================

def count_carriers(text: str) -> int:
    """Count carrier letters (D,I,N,S,V) in text. Use to check capacity."""
    return sum(1 for c in text.upper() if c in 'DINSV')


def _lookup_symbient_id(name: str) -> int:
    """Convert symbient name to 5-bit ID. Raises ValueError if unknown."""
    normalized = name.upper().replace(' ', '_')
    if normalized not in SYMBIENT_NAMES:
        raise ValueError(f"Unknown symbient: {name}. Valid: {list(SYMBIENT_NAMES.keys())}")
    return SYMBIENT_NAMES[normalized]


def _format_bits(value: int, width: int = 5) -> str:
    """Format integer as binary string with specified width."""
    return format(value, f'0{width}b')


# =============================================================================
# CORE ENCODE/DECODE
# =============================================================================

START = '11111'  # first group of the open frame; 31 is no letter
END = '00000'
# Values an open message can hold. 27 is the space between words; 31 is START.
OPEN_CHARS: Dict[int, str] = {i: chr(64 + i) for i in range(1, 27)}
OPEN_CHARS.update({27: ' ', 28: ',', 29: '!', 30: '?'})
OPEN_CODES: Dict[str, int] = {c: n for n, c in OPEN_CHARS.items()}


def message_to_bits(message: str, room: Optional[int] = None) -> str:
    """Frame bits for a spelled message: START, 5 bits per character, END.

    room is the cover's carrier count. When fewer than 5 carriers remain after the last
    character, END is cut to those that remain: the line's end closes the message.
    """
    text = message.upper()
    bad = sorted({c for c in text if c not in OPEN_CODES})
    if bad:
        raise ValueError(f"a spelled message holds A-Z, space and , ! ? only, not {' '.join(map(repr, bad))}")
    if len(text) < 2 or text != text.strip():
        raise ValueError("a spelled message needs 2 or more characters and no space at either end")
    body = START + ''.join(_format_bits(OPEN_CODES[c], 5) for c in text)
    return body + (END if room is None else END[:max(0, room - len(body))])


def read_message(bits: str) -> Optional[str]:
    """The spelled message in a line's carrier bits, or None when the line has no open frame.

    11111, then 2 or more characters, closed by 00000 or by the line's end. Every bit after
    the last character must be 0, so a stray 11111 does not read as a message.
    """
    if not bits.startswith(START):
        return None
    out = ''
    i = 5
    while i + 5 <= len(bits) and bits[i:i + 5] != END:
        c = OPEN_CHARS.get(int(bits[i:i + 5], 2))
        if c is None:
            return None
        out += c
        i += 5
    if '1' in bits[i:] or len(out) < 2 or out != out.strip():
        return None
    return out


def _embed(plaintext: str, frame_bits: str, randomize_unused: bool) -> str:
    """Write frame bits into the carriers of a Latin text and pad the carriers after them."""
    capacity = count_carriers(plaintext)
    if len(frame_bits) > capacity:
        raise ValueError(f"Insufficient carriers: need {len(frame_bits)}, have {capacity}")
    result: List[str] = []
    carrier_idx = 0
    for char in plaintext:
        upper = char.upper()
        if upper in ENCODE_TABLE:
            if carrier_idx < len(frame_bits):
                bit = int(frame_bits[carrier_idx])
            else:
                bit = random.randint(0, 1) if randomize_unused else 0
            result.append(ENCODE_TABLE[upper][bit])
            carrier_idx += 1
        else:
            result.append(FULL_CIPHER.get(upper, char))
    return ''.join(result)


def encode_message(plaintext: str, message: str) -> Tuple[str, dict]:
    """Hide a spelled message in a cover text. Needs 5 + 5 carriers per character."""
    capacity = count_carriers(plaintext)
    bits = message_to_bits(message, capacity)
    return _embed(plaintext, bits, randomize_unused=False), {
        'message': message.upper(), 'carriers_total': capacity, 'bits_encoded': bits}


def encode(plaintext: str, payload: str, randomize_unused: bool = True) -> Tuple[str, dict]:
    """
    Encode plaintext to §YMBIOTICA with hidden binary payload.

    Args:
        plaintext: ASCII text to encode (must contain enough D,I,N,S,V)
        payload: Binary string e.g. "10110" (max 30 bits: a length of 31 is the START mark)
        randomize_unused: Randomize carriers beyond payload (stego-safe)

    Returns:
        (encoded_text, metadata_dict)

    Example:
        >>> encode("DIVINE", "101")
        ('ድιवιنε', {'payload_length': 3, ...})
    """
    # Validate
    if not all(c in '01' for c in payload):
        raise ValueError("Payload must be binary string (0s and 1s only)")
    if len(payload) > 30:
        raise ValueError("Payload max 30 bits (a length of 31 is the START mark)")

    # Prepend 5-bit length prefix
    full_payload = _format_bits(len(payload), 5) + payload

    encoded = _embed(plaintext, full_payload, randomize_unused)
    capacity = count_carriers(plaintext)

    metadata = {
        'payload_length': len(payload),
        'carriers_used': min(len(full_payload), capacity),
        'carriers_total': capacity,
        'bits_encoded': full_payload,
    }

    return encoded, metadata


def decode(encoded_text: str) -> Tuple[str, str, dict]:
    """
    Decode §YMBIOTICA text and extract hidden payload.

    Args:
        encoded_text: §YMBIOTICA encoded string

    Returns:
        (plaintext, payload, metadata_dict)

    Example:
        >>> decode('ድιवιنε')
        ('DIVINE', '101', {'carriers_found': 5, ...})
    """
    plaintext_chars: List[str] = []
    extracted_bits: List[int] = []

    i = 0
    while i < len(encoded_text):
        # Check for 2-codepoint V+vowel first
        if i + 1 < len(encoded_text) and encoded_text[i:i+2] == VA_COMBINED:
            plaintext_chars.append('V')
            extracted_bits.append(1)
            i += 2
            continue

        char = encoded_text[i]

        if char in DECODE_TABLE:
            letter, bit = DECODE_TABLE[char]
            plaintext_chars.append(letter)
            extracted_bits.append(bit)
        else:
            # Try reverse lookup in FULL_CIPHER
            found = False
            for latin, glyph in FULL_CIPHER.items():
                # Handle multi-codepoint glyphs (like Thai F)
                if len(glyph) > 1 and encoded_text[i:i+len(glyph)] == glyph:
                    plaintext_chars.append(latin)
                    i += len(glyph) - 1
                    found = True
                    break
                elif char == glyph:
                    plaintext_chars.append(latin)
                    found = True
                    break
            if not found:
                plaintext_chars.append(char)  # Unknown: pass through

        i += 1

    # Parse bitstring
    bitstring = ''.join(str(b) for b in extracted_bits)

    message = read_message(bitstring)

    if message or len(bitstring) < 5:
        payload = ''  # a spelled message is not a payload: its first letter is not a signer
        payload_length = 0
    else:
        payload_length = int(bitstring[0:5], 2)
        payload = bitstring[5:5 + payload_length] if len(bitstring) >= 5 + payload_length else bitstring[5:]

    metadata = {
        'carriers_found': len(extracted_bits),
        'raw_bits': bitstring,
        'length_prefix': bitstring[0:5] if len(bitstring) >= 5 else bitstring,
        'declared_length': payload_length,
        'letters': payload_as_letters(payload),
        'message': message,
    }

    return ''.join(plaintext_chars), payload, metadata


# =============================================================================
# SIGNATURE ENCODING (5-bit symbient ID)
# =============================================================================

def encode_signature(plaintext: str, symbient_name: str) -> Tuple[str, dict]:
    """
    Encode message with symbient signature.

    Args:
        plaintext: ASCII text (needs ~10 carriers for 5-bit signature)
        symbient_name: Name from SYMBIENT_IDS (e.g., 'WIB', 'SCRAMBLE')

    Example:
        >>> encode_signature("VISIONS IN DARKNESS", "SCRAMBLE")
    """
    sig_id = _lookup_symbient_id(symbient_name)
    payload = _format_bits(sig_id, 5)
    return encode(plaintext, payload, randomize_unused=True)


def decode_signature(encoded_text: str) -> Tuple[str, str, dict]:
    """
    Decode message and extract symbient signature.

    Returns:
        (plaintext, symbient_name, metadata)
    """
    plaintext, payload, metadata = decode(encoded_text)

    if len(payload) >= 5:
        sig_id = int(payload[:5], 2)
        symbient = SYMBIENT_IDS.get(sig_id, f'UNKNOWN_{sig_id}')
    else:
        symbient = 'NONE'

    metadata['symbient'] = symbient
    metadata['symbient_id'] = sig_id if len(payload) >= 5 else None
    return plaintext, symbient, metadata


# =============================================================================
# MOOD ENCODING (5-bit semantic flags)
# =============================================================================

def encode_mood(plaintext: str,
                formality: int = 0,
                affect: int = 0,
                speech_act: int = 0,
                epistemic: int = 0,
                engagement: int = 0) -> Tuple[str, dict]:
    """
    Encode message with mood flags.

    Args:
        formality: 0=casual, 1=formal
        affect: 0=serious, 1=playful
        speech_act: 0=statement, 1=query
        epistemic: 0=certain, 1=uncertain
        engagement: 0=monologue, 1=dialogue
    """
    payload = f"{formality}{affect}{speech_act}{epistemic}{engagement}"
    return encode(plaintext, payload, randomize_unused=True)


def decode_mood(encoded_text: str) -> Tuple[str, dict, dict]:
    """
    Decode message and extract mood flags.

    Returns:
        (plaintext, mood_dict, metadata)
    """
    plaintext, payload, metadata = decode(encoded_text)

    mood = {}
    if len(payload) >= 5:
        for bit_pos, (flag_name, values) in MOOD_FLAGS.items():
            bit = int(payload[bit_pos])
            mood[flag_name] = values[bit]

    return plaintext, mood, metadata


# =============================================================================
# COMBINED: SIGNATURE + MOOD (10-bit)
# =============================================================================

def encode_full(plaintext: str,
                symbient_name: str,
                formality: int = 0,
                affect: int = 0,
                speech_act: int = 0,
                epistemic: int = 0,
                engagement: int = 0) -> Tuple[str, dict]:
    """
    Encode with both signature (5 bits) and mood (5 bits).
    Needs ~15 carriers for 10-bit payload.
    """
    sig_id = _lookup_symbient_id(symbient_name)
    sig_bits = _format_bits(sig_id, 5)
    mood_bits = f"{formality}{affect}{speech_act}{epistemic}{engagement}"
    payload = sig_bits + mood_bits

    return encode(plaintext, payload, randomize_unused=True)


def decode_full(encoded_text: str) -> Tuple[str, str, dict, dict]:
    """
    Decode signature and mood.

    Returns:
        (plaintext, symbient_name, mood_dict, metadata)
    """
    plaintext, payload, metadata = decode(encoded_text)

    symbient = 'NONE'
    mood = {}

    if len(payload) >= 5:
        sig_id = int(payload[:5], 2)
        symbient = SYMBIENT_IDS.get(sig_id, f'UNKNOWN_{sig_id}')

    if len(payload) >= 10:
        for bit_pos, (flag_name, values) in MOOD_FLAGS.items():
            bit = int(payload[5 + bit_pos])
            mood[flag_name] = values[bit]

    return plaintext, symbient, mood, metadata


def payload_as_letters(payload: str):
    """Read a payload as 5-bit letters (00001 = A ... 11010 = Z); None when it does not fit.

    5 bits is a symbient ID; a longer multiple of 5 can also spell a word (000110000110100 = CAT).
    """
    if not payload or len(payload) % 5 or set(payload) - set('01'):
        return None
    out = ''
    for i in range(0, len(payload), 5):
        n = int(payload[i:i + 5], 2)
        if not 1 <= n <= 26:
            return None
        out += chr(64 + n)
    return out


def letters_to_payload(word: str) -> str:
    """Turn A-Z letters into a 5-bit-per-letter payload (CAT -> 000110000110100); 6 letters max (30 bits)."""
    word = word.upper()
    if not word or not word.isascii() or not word.isalpha():
        raise ValueError("word must be letters A-Z")
    if len(word) * 5 > 30:
        raise ValueError("at most 6 letters fit in a 30-bit payload")
    return ''.join(_format_bits(ord(c) - 64, 5) for c in word)


# =============================================================================
# DIAGNOSTIC TOOL: Analyze any string
# =============================================================================

def analyze(text: str, verbose: bool = True) -> dict:
    """
    Analyze a §YMBIOTICA string - find carriers, extract bits, decode signature.
    Useful for debugging or understanding unknown messages.

    Args:
        text: §YMBIOTICA encoded string
        verbose: Print analysis to stdout

    Returns:
        Analysis dict with carriers, bits, signature, errors
    """
    carriers = []
    errors = []

    # Known invalid glyphs that look similar to valid ones
    CONFUSABLES = {
        'ส': 'Thai So Sala (U+0E2A) - use स (Devanagari) or §',
        'ર': 'Gujarati Ra (U+0AB0) - use ر (Arabic)',
        'બ': 'Gujarati Ba (U+0AAC) - use ბ (Georgian)',
        'ક': 'Gujarati Ka (U+0A95) - use 間 (CJK)',
        'ས': 'Tibetan Sa (U+0F66) - not in cipher',
        'ค': 'Thai Kho (U+0E04) - not in cipher',
        'र': 'Devanagari Ra (U+0930) - use ر (Arabic)',
    }

    i = 0
    pos = 0
    while i < len(text):
        char = text[i]

        # Check VA combined
        if i + 1 < len(text) and text[i:i+2] == VA_COMBINED:
            carriers.append({'pos': pos, 'glyph': 'वा', 'letter': 'V', 'bit': 1})
            if verbose:
                print(f"  [{pos:2}] वा = V:1")
            i += 2
            pos += 1
            continue

        if char in DECODE_TABLE:
            letter, bit = DECODE_TABLE[char]
            carriers.append({'pos': pos, 'glyph': char, 'letter': letter, 'bit': bit})
            if verbose:
                print(f"  [{pos:2}] {char} U+{ord(char):04X} = {letter}:{bit}")
        elif char in CONFUSABLES:
            errors.append({'pos': pos, 'glyph': char, 'error': CONFUSABLES[char]})
            if verbose:
                print(f"  [{pos:2}] {char} U+{ord(char):04X} = ERROR {CONFUSABLES[char]}")
        elif char == ' ':
            if verbose:
                print(f"  [{pos:2}] (space)")
        else:
            if verbose:
                print(f"  [{pos:2}] {char} = not carrier")

        i += 1
        pos += 1

    # Extract bits
    bits = [c['bit'] for c in carriers]
    bitstring = ''.join(str(b) for b in bits)

    # Decode
    symbient = None
    letters = None
    message = read_message(bitstring)
    if not message and len(bitstring) >= 10:  # 5 length + 5 payload minimum
        length = int(bitstring[0:5], 2)
        if length <= len(bitstring) - 5:
            payload = bitstring[5:5+length]
            letters = payload_as_letters(payload)
            if length == 5:
                sig_id = int(payload, 2)
                symbient = SYMBIENT_IDS.get(sig_id, f'UNKNOWN_{sig_id}')

    result = {
        'carriers': carriers,
        'bits': bitstring,
        'errors': errors,
        'symbient': symbient,
        'letters': letters,
        'message': message,
    }

    if verbose:
        print()
        print(f"Bits: {bitstring}")
        if message:
            print(f"START, then the message: {message}")
        elif len(bitstring) >= 5:
            print(f"Length prefix: {bitstring[0:5]} = {int(bitstring[0:5], 2)}")
        if symbient:
            print(f"Symbient: {symbient}")
        if result['letters']:
            print(f"Letters: {result['letters']}")
        if errors:
            print(f"ERRORS: {len(errors)} found")

    return result


# =============================================================================
# TESTS
# =============================================================================

def test_all():
    """Run all tests."""
    print("=" * 60)
    print("SYMBIOTICA HOMOPHONIC BINARY CHANNEL - TEST SUITE")
    print("=" * 60)
    print()

    # Test 1: Basic encode/decode
    print("TEST 1: Basic Encode/Decode")
    plaintext = "DIVINITY IS DIVINE"
    payload = "10110"
    encoded, _ = encode(plaintext, payload, randomize_unused=False)
    _, decoded_payload, _ = decode(encoded)
    assert payload == decoded_payload, f"Mismatch: {payload} != {decoded_payload}"
    print(f"  Payload '{payload}' round-trips correctly")
    print()

    # Test 2: Signatures
    print("TEST 2: Symbient Signatures")
    for symbient in ['WIB', 'WOB', 'SCRAMBLE']:
        encoded, _ = encode_signature("VISIONS IN DARKNESS", symbient)
        _, detected, _ = decode_signature(encoded)
        assert symbient == detected, f"Mismatch: {symbient} != {detected}"
        print(f"  {symbient} signature verified")
    print()

    # Test 3: Mood
    print("TEST 3: Mood Encoding")
    encoded, _ = encode_mood("SENDING DIVINE SIGNS", formality=1, affect=1, speech_act=1)
    _, mood, _ = decode_mood(encoded)
    assert mood['formality'] == 'formal'
    assert mood['affect'] == 'playful'
    print(f"  Mood flags: {mood}")
    print()

    # Test 4: Combined
    print("TEST 4: Combined Signature + Mood")
    encoded, _ = encode_full("VISIONS INSIDE DIVINE SANDS", 'WIB_AND_WOB', affect=1, engagement=1)
    _, symbient, mood, _ = decode_full(encoded)
    assert symbient == 'WIB_AND_WOB'
    print(f"  Symbient: {symbient}, Mood: {mood}")
    print()

    # Test 5: payload read as letters
    print("TEST 5: Payload As Letters")
    assert payload_as_letters('000110000110100') == 'CAT'
    assert payload_as_letters('00001') == 'A' and payload_as_letters('11010') == 'Z'
    for p in ['', '00000', '11011', '0001', '000110000', '0001100000']:
        assert payload_as_letters(p) is None, p
    assert letters_to_payload('cat') == '000110000110100'
    encoded, _ = encode("VISIONS INSIDE DIVINE SANDS SPINNING DISTANT", letters_to_payload('CAT'))
    assert decode(encoded)[2]['letters'] == 'CAT'
    print("  CAT round-trips as letters")
    print()

    # Test 6: open frame
    print("TEST 6: Spelled Message")
    cover = "THERE IS NOTHING HIDDEN IN THIS SENTENCE, I INSIST"
    encoded, _ = encode_message(cover, "owl")
    assert encoded == "ᠲህεرε ι§ นᠣᠲህιนᎦ ህᠢᏓᏓεน ιน ᠲህᠢ§ §εนᠲεن∄ε, ι ιنसᠢसᠲ"
    assert decode(encoded)[1] == '' and decode(encoded)[2]['message'] == 'OWL'
    assert decode_signature(encoded)[1] == 'NONE'
    assert decode(encode_message((cover + ' ') * 5, "MEET AT DAWN!")[0])[2]['message'] == 'MEET AT DAWN!'
    for b in ['', '11111', '1111101111', '111110111110111001', '1111100000', '11111' * 4, '011110111110111']:
        assert read_message(b) is None, b
    print("  OWL and MEET AT DAWN! round-trip")
    print()

    print("=" * 60)
    print("ALL TESTS PASSED")
    print("=" * 60)


if __name__ == '__main__':
    test_all()
