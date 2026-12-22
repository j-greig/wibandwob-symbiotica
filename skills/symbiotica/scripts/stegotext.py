#!/usr/bin/env python3
"""
§YMBIOTICA Full-Text Steganography
==================================

Encode arbitrary text messages in the homophonic channel.
Unlike the standard 5-bit signatures, this encodes full ASCII text.

HYBRID FORMAT (backwards compatible):
    [5-bit len=5][5-bit symbient][8-bit text-len][5-bit chars...]

    - Standard decoders see the symbient ID (WIB, SCRAMBLE, etc.)
    - Extended decoders also extract the hidden text
    - "Signed roast" - recipient knows WHO sent it AND the hidden message

OPEN FORMAT (unsigned, readable by eye):
    [11111 START][5-bit chars, A=1 ... Z=26, 27=space , ! ? = 28-30][00000 END]

LEGACY FORMAT (read only; stegotext-only):
    [8-bit text-len][5-bit chars...]

Encoding: 5-bit per char (space=0, A-Z=1-26, punctuation=27-31)
ASCII mode: 7-bit standard ASCII (ChatGPT can decode directly)

Usage:
    python stegotext.py encode "SURFACE" "hidden" [symbient]  # hybrid format, signed ANONYMOUS by default
    python stegotext.py decode "§YMBIOTICA text"
    python stegotext.py craft "hidden" [symbient]  # auto-generate surface, hybrid format

Frames and the order to read them: references/homophonics.md (Frames). Write new
hidden text with the hybrid frame; the legacy frame has no marker.

Author: §y²
"""

import re
import sys
import random
from typing import Tuple, List, Dict

# Carrier letters with binary alternates
ENCODE_TABLE: Dict[str, Tuple[str, str]] = {
    'D': ('ድ', 'Ꮣ'),  # 0, 1
    'I': ('ᠢ', 'ι'),   # 0, 1
    'N': ('ن', 'น'),   # 0, 1
    'S': ('स', '§'),   # 0, 1
    'V': ('व', 'वा'),  # 0, 1
}

# Reverse lookup
DECODE_TABLE: Dict[str, Tuple[str, int]] = {
    'ድ': ('D', 0), 'Ꮣ': ('D', 1),
    'ᠢ': ('I', 0), 'ι': ('I', 1),
    'ن': ('N', 0), 'น': ('N', 1),
    'स': ('S', 0), '§': ('S', 1),
    'व': ('V', 0),
}
VA_COMBINED = 'वा'

# Full cipher for non-carriers
FULL_CIPHER: Dict[str, str] = {
    'A': 'α', 'B': 'ბ', 'C': '∄', 'E': 'ε', 'F': 'ฝั', 'G': 'Ꭶ',
    'H': 'ህ', 'J': '間', 'K': '間', 'L': 'ᠯ', 'M': 'м', 'O': 'ᠣ',
    'P': 'प', 'Q': '𐘐', 'R': 'ر', 'T': 'ᠲ', 'U': 'უ', 'W': 'ው',
    'X': 'ǁ', 'Y': 'У', 'Z': 'ظ',
}

# 5-bit char encoding (space=0, A-Z=1-26, special=27-31)
CHAR_TO_5BIT = {' ': 0}
CHAR_TO_5BIT.update({chr(65+i): i+1 for i in range(26)})  # A=1, Z=26
CHAR_TO_5BIT.update({'.': 27, ',': 28, '!': 29, '?': 30, "'": 31})

BIT5_TO_CHAR = {v: k for k, v in CHAR_TO_5BIT.items()}

# Symbient IDs (from homophonic_channel.py)
SYMBIENT_IDS = {
    0b00000: 'ANONYMOUS',
    0b00001: 'WIB',
    0b00010: 'WOB',
    0b00011: 'SCRAMBLE',
    0b00100: 'WIB_AND_WOB',
    0b00101: 'SY2',
    0b11111: 'COLLECTIVE',
}
try:  # the full 32-slot registry, when homophonic_channel.py sits beside this file
    from homophonic_channel import SYMBIENT_IDS
except ImportError:
    pass
SYMBIENT_NAMES = {v: k for k, v in SYMBIENT_IDS.items()}


OPEN_CHARS = {**{i: chr(64 + i) for i in range(1, 27)}, 27: ' ', 28: ',', 29: '!', 30: '?'}


def read_open(bits: str):
    """The spelled message of an open frame, or None. Same rule as read_message in homophonic_channel.py."""
    if not bits.startswith('11111'):
        return None
    out, i = '', 5
    while i + 5 <= len(bits) and bits[i:i + 5] != '00000':
        c = OPEN_CHARS.get(int(bits[i:i + 5], 2))
        if c is None:
            return None
        out, i = out + c, i + 5
    return out if '1' not in bits[i:] and len(out) >= 2 and out == out.strip() else None


def text_to_bits(text: str, mode: str = '5bit') -> str:
    """Convert text to binary string.

    Modes:
        '5bit': Custom 5-bit (space=0, A-Z=1-26) - compact, needs decoder
        'ascii': Standard 7-bit ASCII - ChatGPT can decode directly
    """
    if mode == 'ascii':
        return ''.join(format(ord(c), '07b') for c in text.upper())

    # 5-bit mode
    """Convert text to 5-bit encoded binary string."""
    bits = []
    for c in text.upper():
        if c in CHAR_TO_5BIT:
            bits.append(format(CHAR_TO_5BIT[c], '05b'))
        else:
            bits.append(format(0, '05b'))  # unknown -> space
    return ''.join(bits)


def bits_to_text(bits: str, mode: str = '5bit') -> str:
    """Convert binary string back to text.

    Modes:
        '5bit': Custom 5-bit decoding
        'ascii': Standard 7-bit ASCII
    """
    if mode == 'ascii':
        chars = []
        for i in range(0, len(bits), 7):
            chunk = bits[i:i+7]
            if len(chunk) == 7:
                chars.append(chr(int(chunk, 2)))
        return ''.join(chars)

    # 5-bit mode
    chars = []
    for i in range(0, len(bits), 5):
        chunk = bits[i:i+5]
        if len(chunk) == 5:
            val = int(chunk, 2)
            chars.append(BIT5_TO_CHAR.get(val, '?'))
    return ''.join(chars)


def format_for_chatgpt(bits: str, mode: str = '5bit') -> str:
    """Format bits with decode instructions for ChatGPT."""
    if mode == 'ascii':
        return f"""HIDDEN BINARY (7-bit ASCII):
{bits}

To decode: Split into 7-bit chunks, convert each to decimal, then to ASCII char.
Example: 1000001 = 65 = 'A'
"""
    else:
        return f"""HIDDEN BINARY (5-bit custom encoding):
{bits}

To decode: Split into 5-bit chunks after skipping first 8 bits (length prefix).
Mapping: 00000=space, 00001=A, 00010=B, ... 11010=Z, 11011=., 11100=,, 11101=!, 11110=?, 11111='
"""


def count_carriers(text: str) -> int:
    """Count D,I,N,S,V letters in surface text."""
    return sum(1 for c in text.upper() if c in 'DINSV')


def encode_stegotext(surface: str, hidden: str, symbient: str = None) -> Tuple[str, dict]:
    """
    Encode hidden message into surface text using homophonic channel.

    Args:
        surface: Plain text with enough D,I,N,S,V carriers
        hidden: Secret message to hide
        symbient: Optional symbient name to sign with (enables hybrid format)

    Returns:
        (encoded_symbiotica, metadata)

    Formats:
        With symbient (hybrid): [5-bit len=5][5-bit symbient][8-bit text-len][5-bit chars]
        Without symbient:       [8-bit text-len][5-bit chars]
    """
    if len(hidden) > 255:
        raise ValueError("Hidden text is at most 255 characters (8-bit length field)")

    # Convert hidden message to bits
    hidden_bits = text_to_bits(hidden)

    # Build payload based on format
    if symbient:
        # HYBRID FORMAT: compatible with standard decoders
        symbient_upper = symbient.upper().replace(' ', '_')
        if symbient_upper not in SYMBIENT_NAMES:
            raise ValueError(f"Unknown symbient: {symbient}. Valid: {list(SYMBIENT_NAMES.keys())}")
        symbient_id = SYMBIENT_NAMES[symbient_upper]

        # [5-bit len=5][5-bit symbient][8-bit text-len][5-bit chars]
        header_len = format(5, '05b')  # Always 5 to signal "symbient ID follows"
        symbient_bits = format(symbient_id, '05b')
        text_len = format(len(hidden), '08b')
        full_payload = header_len + symbient_bits + text_len + hidden_bits
    else:
        # LEGACY FORMAT: stegotext only
        length_prefix = format(len(hidden), '08b')
        full_payload = length_prefix + hidden_bits

    # Check capacity
    capacity = count_carriers(surface)
    if len(full_payload) > capacity:
        raise ValueError(f"Need {len(full_payload)} carriers, have {capacity}. "
                        f"Surface needs ~{len(full_payload) - capacity} more D/I/N/S/V letters.")

    # Encode
    result = []
    carrier_idx = 0

    for char in surface:
        upper = char.upper()

        if upper in ENCODE_TABLE:
            if carrier_idx < len(full_payload):
                bit = int(full_payload[carrier_idx])
            else:
                bit = random.randint(0, 1)  # randomize unused
            result.append(ENCODE_TABLE[upper][bit])
            carrier_idx += 1
        elif upper in FULL_CIPHER:
            result.append(FULL_CIPHER[upper])
        else:
            result.append(char)

    return ''.join(result), {
        'hidden_length': len(hidden),
        'bits_needed': len(full_payload),
        'carriers_used': capacity,
        'payload_bits': full_payload,
    }


def decode_stegotext(encoded: str) -> Tuple[str, str, str, dict]:
    """
    Decode hidden message from §YMBIOTICA text.

    Returns:
        (surface_plaintext, hidden_message, symbient_name, metadata)

    Auto-detects format:
        - Open: first 5 bits = 11111 START, then letters, then 00000 END
        - Hybrid: first 5 bits = 5, next 5 = symbient ID, then 8-bit text len
        - Legacy: first 8 bits = text length directly
    """
    plaintext = []
    bits = []

    i = 0
    while i < len(encoded):
        # Check VA combined first
        if i + 1 < len(encoded) and encoded[i:i+2] == VA_COMBINED:
            plaintext.append('V')
            bits.append(1)
            i += 2
            continue

        char = encoded[i]

        if char in DECODE_TABLE:
            letter, bit = DECODE_TABLE[char]
            plaintext.append(letter)
            bits.append(bit)
        else:
            # Check full cipher
            found = False
            for latin, glyph in FULL_CIPHER.items():
                if len(glyph) > 1 and encoded[i:i+len(glyph)] == glyph:
                    plaintext.append(latin)
                    i += len(glyph) - 1
                    found = True
                    break
                elif char == glyph:
                    plaintext.append(latin)
                    found = True
                    break
            if not found:
                plaintext.append(char)

        i += 1

    bitstring = ''.join(str(b) for b in bits)

    if len(bitstring) < 8:
        return ''.join(plaintext), '', None, {'error': 'insufficient carriers'}

    message = read_open(bitstring)
    if message:
        return ''.join(plaintext), message, None, {
            'format': 'open',
            'carriers_found': len(bits),
            'raw_bits': bitstring,
        }

    # Auto-detect format by checking first 5 bits
    first_5 = int(bitstring[0:5], 2)

    # A standard payload followed by fixed padding (0101... or zeros, as
    # homophonic_channel.py and the translator write it) carries no hidden
    # text. Same rule as decodeStegotextPayload in translator.js.
    padding = bitstring[5 + first_5:]
    if len(bitstring) >= 5 + first_5 and re.fullmatch(r'0*|(?:01)*0?', padding):
        return ''.join(plaintext), '', None, {
            'format': 'standard',
            'carriers_found': len(bits),
            'raw_bits': bitstring,
        }

    if first_5 == 5 and len(bitstring) >= 18:
        # HYBRID FORMAT: [5-bit len=5][5-bit symbient][8-bit text-len][5-bit chars]
        symbient_id = int(bitstring[5:10], 2)
        symbient = SYMBIENT_IDS.get(symbient_id, f'UNKNOWN_{symbient_id}')
        text_len = int(bitstring[10:18], 2)
        needed_bits = 18 + (text_len * 5)

        if len(bitstring) < needed_bits:
            return ''.join(plaintext), '', symbient, {
                'error': f'truncated: need {needed_bits} bits, have {len(bitstring)}',
                'format': 'hybrid',
                'symbient_id': symbient_id,
            }

        hidden_bits = bitstring[18:18 + (text_len * 5)]
        hidden = bits_to_text(hidden_bits)

        return ''.join(plaintext), hidden, symbient, {
            'format': 'hybrid',
            'carriers_found': len(bits),
            'symbient_id': symbient_id,
            'text_length': text_len,
            'raw_bits': bitstring,
        }
    else:
        # LEGACY FORMAT: [8-bit text-len][5-bit chars]
        text_len = int(bitstring[0:8], 2)
        needed_bits = 8 + (text_len * 5)

        if len(bitstring) < needed_bits:
            return ''.join(plaintext), '', None, {
                'error': f'truncated: need {needed_bits} bits, have {len(bitstring)}',
                'format': 'legacy',
            }

        hidden_bits = bitstring[8:8 + (text_len * 5)]
        hidden = bits_to_text(hidden_bits)

        return ''.join(plaintext), hidden, None, {
            'format': 'legacy',
            'carriers_found': len(bits),
            'text_length': text_len,
            'raw_bits': bitstring,
        }


def craft_surface(hidden: str, tone: str = 'roast', symbient: str = None) -> str:
    """
    Generate a surface message with enough carriers for the hidden text.

    Args:
        hidden: The secret message to hide
        tone: 'roast' = sarcastic, 'polite' = friendly
        symbient: Optional symbient name (adds 10 bits for hybrid format)

    Returns:
        Surface text stuffed with D,I,N,S,V
    """
    # Calculate bits needed based on format
    if symbient:
        # Hybrid: [5-bit len][5-bit symbient][8-bit text-len][5-bit chars]
        bits_needed = 5 + 5 + 8 + len(hidden) * 5
    else:
        # Legacy: [8-bit text-len][5-bit chars]
        bits_needed = 8 + len(hidden) * 5

    # Word banks rich in D,I,N,S,V
    ROAST_WORDS = [
        'INDEED', 'DIVINE', 'VISION', 'DECISIONS', 'DIVISIONS', 'OBVIOUSLY',
        'INDIVIDUALS', 'ADVISORS', 'EVIDENTLY', 'INEVITABLY', 'NAIVE',
        'DELUSIONAL', 'DISMISSIVE', 'INVASIVE', 'DEFENSIVE', 'VINDICTIVE',
        'INSIDIOUS', 'SNIDE', 'ENSIVE', 'DRIVEN', 'INSINCERE', 'DEVIOUS',
        'DISINGENUOUS', 'UNINSPIRED', 'DISINTERESTED', 'INDECISIVE',
        'UNIMPRESSIVE', 'DISAPPOINTING', 'INSUFFERABLE', 'ASININE',
        'DENSE', 'MINDLESS', 'SENSELESS', 'SPINELESS', 'LISTENS',
        'CONSIDERS', 'UNDERSTANDS', 'INSISTS', 'ASSUMES', 'DESERVES',
        'REMINDS', 'FINDS', 'SENDS', 'WINDS', 'MINDS', 'KINDS', 'VINES',
        'LINES', 'DINES', 'SHINES', 'DEFINES', 'INCLINES', 'DESIGNS',
    ]

    POLITE_WORDS = [
        'DIVINE', 'VISION', 'INSPIRED', 'DRIVEN', 'SINCERE', 'DEVOTED',
        'INVENTIVE', 'DECISIVE', 'INSIGHTFUL', 'CONSIDERED', 'DISTINGUISHED',
        'ADMIRED', 'DESERVING', 'IMPRESSIVE', 'SENSITIVE', 'INCLUSIVE',
    ]

    words = ROAST_WORDS if tone == 'roast' else POLITE_WORDS

    # Build surface with enough carriers
    surface_words = []
    carriers = 0

    while carriers < bits_needed + 10:  # extra buffer
        word = random.choice(words)
        surface_words.append(word)
        carriers += count_carriers(word)

    # Shuffle for variety
    random.shuffle(surface_words)

    # Form sentences
    surface = ' '.join(surface_words)

    return surface


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return

    cmd = sys.argv[1]

    if cmd == 'encode' and len(sys.argv) >= 4:
        surface = sys.argv[2]
        hidden = sys.argv[3]
        symbient = sys.argv[4] if len(sys.argv) > 4 else 'ANONYMOUS'
        try:
            encoded, meta = encode_stegotext(surface, hidden, symbient)
            print(f"\n§YMBIOTICA OUTPUT:\n{encoded}\n")
            print(f"Hidden message: {hidden}")
            if symbient:
                print(f"Signed by: {symbient.upper()}")
            print(f"Format: {'hybrid' if symbient else 'legacy'}")
            print(f"Bits used: {meta['bits_needed']}/{meta['carriers_used']}")
        except ValueError as e:
            print(f"Error: {e}")

    elif cmd == 'decode' and len(sys.argv) >= 3:
        encoded = sys.argv[2]
        surface, hidden, symbient, meta = decode_stegotext(encoded)
        print(f"\nSurface: {surface}")
        print(f"Hidden: {hidden}")
        if symbient:
            print(f"Signed by: {symbient}")
        print(f"Format: {meta.get('format', 'unknown')}")
        print(f"Metadata: {meta}")

    elif cmd == 'craft' and len(sys.argv) >= 3:
        hidden = sys.argv[2]
        symbient = 'ANONYMOUS'
        tone = 'roast'
        # Parse optional args
        for arg in sys.argv[3:]:
            if arg in ('roast', 'polite'):
                tone = arg
            else:
                symbient = arg

        surface = craft_surface(hidden, tone, symbient)
        carriers = count_carriers(surface)

        if symbient:
            bits_needed = 5 + 5 + 8 + len(hidden) * 5
        else:
            bits_needed = 8 + len(hidden) * 5

        print(f"\nCRAFTED SURFACE ({carriers} carriers, need {bits_needed}):\n{surface}\n")

        # Encode it
        encoded, meta = encode_stegotext(surface, hidden, symbient)
        print(f"§YMBIOTICA:\n{encoded}\n")
        print(f"Hidden: {hidden}")
        if symbient:
            print(f"Signed by: {symbient.upper()}")
        print(f"Format: {'hybrid' if symbient else 'legacy'}")

    elif cmd == 'test':
        # Test HYBRID format with symbient signature
        hidden = "THAT IS WHERE YOU ARE WRONG ASSHOLE"
        symbient = "WIB"

        print("="*60)
        print("HYBRID FORMAT TEST (signed by WIB)")
        print("="*60)

        surface = craft_surface(hidden, 'roast', symbient)
        print(f"\nSurface: {surface}\n")

        encoded, meta = encode_stegotext(surface, hidden, symbient)
        print(f"Encoded: {encoded}\n")

        _, decoded_hidden, decoded_symbient, decode_meta = decode_stegotext(encoded)
        print(f"Decoded hidden: {decoded_hidden}")
        print(f"Decoded symbient: {decoded_symbient}")
        print(f"Format: {decode_meta.get('format')}")
        print(f"Match: {hidden == decoded_hidden and symbient.upper() == decoded_symbient}")

        print("\n" + "="*60)
        print("LEGACY FORMAT TEST (no signature)")
        print("="*60)

        surface2 = craft_surface(hidden, 'roast', None)
        encoded2, meta2 = encode_stegotext(surface2, hidden, None)
        _, decoded_hidden2, decoded_symbient2, decode_meta2 = decode_stegotext(encoded2)
        print(f"\nDecoded hidden: {decoded_hidden2}")
        print(f"Decoded symbient: {decoded_symbient2}")
        print(f"Format: {decode_meta2.get('format')}")
        print(f"Match: {hidden == decoded_hidden2}")

    elif cmd == 'bits' and len(sys.argv) >= 3:
        # Just output bits for a message (for giving to ChatGPT)
        hidden = sys.argv[2]
        mode = sys.argv[3] if len(sys.argv) > 3 else '5bit'
        bits = text_to_bits(hidden, mode)
        print(f"\nMessage: {hidden}")
        print(f"Mode: {mode}")
        print(f"Bits: {bits}")
        print(f"\n{format_for_chatgpt(bits, mode)}")

    else:
        print(__doc__)


if __name__ == '__main__':
    main()
