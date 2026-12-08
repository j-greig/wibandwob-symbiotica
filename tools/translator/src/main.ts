import {
  decodeSymbioticaToLatin,
  encodeLatinToSymbiotica,
  encodeLatinToSymbioticaHomophonic,
  decodeHomophonicPayload,
  decodeStegotextPayload,
  payloadAsLetters,
  getHomophonicBitForToken,
  splitSymbioticaTokens,
  type JkPreference,
  type OperatorMode,
} from "./translator.js";

const MAX_WORDS = 1000;

type Language = "english" | "symbiotica";

type Side = "left" | "right";

function getEl<T extends Element>(selector: string): T {
  const el = document.querySelector(selector);
  if (!el) {
    throw new Error(`Missing element: ${selector}`);
  }
  return el as T;
}

const leftText = getEl<HTMLTextAreaElement>("#leftText");
const rightText = getEl<HTMLTextAreaElement>("#rightText");
const leftLabel = getEl<HTMLSpanElement>("#leftLabel");
const rightLabel = getEl<HTMLSpanElement>("#rightLabel");
const leftCount = getEl<HTMLSpanElement>("#leftCount");
const rightCount = getEl<HTMLSpanElement>("#rightCount");
const leftMax = getEl<HTMLSpanElement>("#leftMax");
const rightMax = getEl<HTMLSpanElement>("#rightMax");
const swapButton = getEl<HTMLButtonElement>("#swapButton");
const operatorModeSelect = getEl<HTMLSelectElement>("#operatorMode");
const jkPreferenceSelect = getEl<HTMLSelectElement>("#jkPreference");
const secretModeToggle = getEl<HTMLInputElement>("#secretMode");
const payloadInput = getEl<HTMLInputElement>("#payloadInput");
const payloadOutput = getEl<HTMLInputElement>("#payloadOutput");
const payloadLetters = getEl<HTMLSpanElement>("#payloadLetters");

/** The word a payload spells, when it is 10 bits or more (5 bits is a signer ID). */
function wordOf(bits: string): string | null {
  return bits.length >= 10 ? payloadAsLetters(bits) : null;
}

function setPayloadOutput(bits: string): void {
  payloadOutput.value = bits;
  // Five bits name a signer; ten or more in fives can spell a word.
  const reading =
    bits.length === 5 ? SYMBIENT_CODES[bits] : wordOf(bits);
  payloadLetters.textContent = reading ? `= ${reading}` : "";
  payloadLetters.hidden = !reading;
}
const capacity = getEl<HTMLDivElement>("#capacity");
const payloadSummary = getEl<HTMLDivElement>("#payloadSummary");
const signerBadge = getEl<HTMLDivElement>("#signerBadge");
const stegotextResults = getEl<HTMLDivElement>("#stegotextResults");
const stegotextHidden = getEl<HTMLSpanElement>("#stegotextHidden");
const stegotextFormat = getEl<HTMLSpanElement>("#stegotextFormat");
const status = getEl<HTMLDivElement>("#status");
const copyButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>(".copy"),
);
const symbientButtons = Array.from(
  document.querySelectorAll<HTMLElement>(".code-row[role=\"button\"]"),
);
const channelPreviews = {
  left: getEl<HTMLDivElement>('.channel-preview[data-side="left"]'),
  right: getEl<HTMLDivElement>('.channel-preview[data-side="right"]'),
};

const SYMBIENT_CODES: Record<string, string> = {
  "00000": "ANONYMOUS",
  "00001": "WIB",
  "00010": "WOB",
  "00011": "SCRAMBLE",
  "00100": "WIB_AND_WOB",
  "00101": "SY2",
  "11111": "COLLECTIVE",
};

let leftLang: Language = "english";
let lastEdited: Side = "left";
let isSyncing = false;
let statusTimer: number | undefined;
let hasPayloadIntent = false;

function otherLang(lang: Language): Language {
  return lang === "english" ? "symbiotica" : "english";
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

function updateCounts(): void {
  leftCount.textContent = String(countWords(leftText.value));
  rightCount.textContent = String(countWords(rightText.value));
}

function setStatus(
  message: string | null,
  tone: "info" | "error" = "info",
  ttlMs?: number,
): void {
  if (statusTimer) {
    window.clearTimeout(statusTimer);
    statusTimer = undefined;
  }

  if (message) {
    status.textContent = message;
    status.hidden = false;
    status.classList.toggle("error", tone === "error");
    if (ttlMs) {
      statusTimer = window.setTimeout(() => setStatus(null), ttlMs);
    }
    return;
  }
  status.textContent = "";
  status.hidden = true;
  status.classList.remove("error");
}

function updateLabels(): void {
  const rightLang = otherLang(leftLang);
  leftLabel.textContent = leftLang;
  rightLabel.textContent = rightLang;

  leftText.placeholder =
    leftLang === "english" ? "type english here" : "type symbiotica here";
  rightText.placeholder =
    rightLang === "english" ? "type english here" : "type symbiotica here";
}

function setSecretMode(enabled: boolean): void {
  document.body.dataset.secret = enabled ? "on" : "off";
  payloadInput.disabled = !enabled;
  payloadOutput.disabled = !enabled;
  if (!enabled) {
    hasPayloadIntent = false;
    capacity.textContent = "carriers: 0 | bits: 0";
    clearChannelReadouts();
  }
}

function symbioticaSide(): Side {
  return leftLang === "symbiotica" ? "left" : "right";
}

function hideStegotext(): void {
  stegotextResults.hidden = true;
  stegotextHidden.textContent = "";
  stegotextFormat.textContent = "";
}

function clearChannelReadouts(): void {
  setPayloadOutput("");
  signerBadge.textContent = "";
  payloadSummary.replaceChildren();
  channelPreviews.left.replaceChildren();
  channelPreviews.right.replaceChildren();
  hideStegotext();
}

function countCarriers(symbiotica: string): number {
  return splitSymbioticaTokens(symbiotica).filter(
    (token) => getHomophonicBitForToken(token) !== undefined,
  ).length;
}

function normalizePayload(raw: string): { bits: string; hadInvalid: boolean } {
  const cleaned = raw.replace(/\s+/g, "");
  const stripped = cleaned.replace(/[^01]/g, "");
  return { bits: stripped, hadInvalid: cleaned !== stripped };
}

function buildSymbioticaPreviewTokens(
  text: string,
): Array<{ glyph: string; bit?: number }> {
  return splitSymbioticaTokens(text).map((token) => {
    const bit = getHomophonicBitForToken(token);
    if (bit === undefined) {
      return { glyph: token };
    }
    return { glyph: token, bit };
  });
}

function renderChannelPreview(
  tokens: Array<{ glyph: string; bit?: number }>,
  endIndex?: number,
  declaredLength?: number,
): void {
  // Draw under the pane that holds the Symbiotica text, whichever side that is.
  const side = symbioticaSide();
  const container = channelPreviews[side];
  channelPreviews[side === "left" ? "right" : "left"].replaceChildren();

  let carrierIndex = 0;
  const cells = tokens.map(({ glyph, bit }) => {
    const cell = document.createElement("span");
    cell.className = "channel-cell";

    const end = document.createElement("span");
    end.className = "channel-end";
    if (bit !== undefined && endIndex === carrierIndex) {
      end.textContent = "END";
    } else {
      end.classList.add("empty");
      end.textContent = "";
    }

    const key = document.createElement("span");
    key.className = "channel-key";
    if (bit === undefined) {
      key.classList.add("empty");
      key.textContent = "";
    } else {
      key.textContent = String(bit);
      if (carrierIndex < 5) {
        key.classList.add("bit-prefix");
      } else if (
        declaredLength !== undefined &&
        carrierIndex < 5 + declaredLength
      ) {
        key.classList.add("bit-payload");
      } else {
        key.classList.add("bit-padding");
      }
    }

    const glyphSpan = document.createElement("span");
    glyphSpan.className = "channel-glyph";
    glyphSpan.textContent = glyph;

    if (bit !== undefined) {
      carrierIndex += 1;
    }

    cell.append(end, key, glyphSpan);
    return cell;
  });

  container.replaceChildren(...cells);
}

/** Badge over the Symbiotica pane: who signed, or the word a longer payload spells. */
function badgeLabel(payload: string, signer?: string): string {
  const letters = wordOf(payload);
  if (!signer && letters) {
    return `word: ${letters}`;
  }
  return `signer: ${signer ?? signerLabel(payload)}`;
}

function signerLabel(payload: string): string {
  if (payload.length === 5) {
    return SYMBIENT_CODES[payload] ?? "UNKNOWN";
  }
  return "NONE";
}

function renderPayloadSummary(
  rawBits: string,
  lengthPrefix: string,
  payload: string,
  declaredLength: number,
  truncated: boolean,
  noteText: string,
): void {
  const signer = signerLabel(payload);
  const consumed =
    lengthPrefix.length === 5 ? `${5 + declaredLength} bits` : "0 bits";

  const legend = document.createElement("div");
  legend.className = "payload-legend";
  legend.innerHTML = `
    <span class="legend-item"><span class="legend-swatch bit-prefix"></span>prefix</span>
    <span class="legend-item"><span class="legend-swatch bit-payload"></span>payload</span>
    <span class="legend-item"><span class="legend-swatch bit-padding"></span>padding</span>
  `;

  const rows = [
    { label: "raw bits", value: rawBits || "-----" },
    { label: "length prefix", value: lengthPrefix || "-----" },
    { label: "payload", value: payload || "-----" },
    ...(wordOf(payload) ? [{ label: "as letters", value: wordOf(payload) as string }] : []),
    { label: "signer", value: signer },
    { label: "consumed", value: consumed },
  ].map(({ label, value }) => {
    const row = document.createElement("div");
    row.className = "payload-row";

    const labelSpan = document.createElement("span");
    labelSpan.className = "payload-label";
    labelSpan.textContent = label;

    const valueSpan = document.createElement("span");
    valueSpan.className = "payload-value";
    valueSpan.textContent = value;

    row.append(labelSpan, valueSpan);
    return row;
  });

  const note = document.createElement("div");
  note.className = "payload-note";
  note.textContent = truncated
    ? "payload truncated; declared length exceeds available bits."
    : noteText;

  payloadSummary.replaceChildren(legend, ...rows, note);
}

function translateFrom(side: Side): void {
  if (isSyncing) {
    return;
  }

  const source = side === "left" ? leftText : rightText;
  const target = side === "left" ? rightText : leftText;
  const sourceLang = side === "left" ? leftLang : otherLang(leftLang);

  updateCounts();

  const sourceCount = countWords(source.value);
  if (sourceCount > MAX_WORDS) {
    setStatus(`Word limit is ${MAX_WORDS}. Trim input to translate.`, "error");
    return;
  }

  setStatus(null);

  let output = "";
  const secretEnabled = secretModeToggle.checked;

  if (secretEnabled) {
    const { bits, hadInvalid } = normalizePayload(payloadInput.value);
    hasPayloadIntent = bits.length > 0;
    if (hadInvalid) {
      payloadInput.value = bits;
      setStatus(
        "Payload accepts only 0 or 1. Invalid characters removed.",
        "error",
        1800,
      );
    }

    if (sourceLang === "english") {
      // No payload, or a payload that cannot be embedded: show the plain
      // encoding with empty readouts, never the previous result.
      const showPlain = (): void => {
        output = encodeLatinToSymbiotica(source.value);
        clearChannelReadouts();
        capacity.textContent = `carriers: ${countCarriers(output)} | bits: 0`;
      };

      if (!hasPayloadIntent) {
        showPlain();
      } else {
      try {
        const encoded = encodeLatinToSymbioticaHomophonic(
          source.value,
          bits,
          "alt",
        );
        output = encoded.encodedText;
        setPayloadOutput(bits);
        capacity.textContent = `carriers: ${encoded.metadata.carriersTotal} | bits: ${encoded.metadata.bitsEncoded.length}`;
        signerBadge.textContent = badgeLabel(bits);
        hideStegotext();

        renderChannelPreview(
          buildSymbioticaPreviewTokens(output),
          encoded.metadata.bitsEncoded.length > 0
            ? encoded.metadata.bitsEncoded.length - 1
            : undefined,
          bits.length,
        );
        renderPayloadSummary(
          encoded.metadata.bitsEncoded,
          encoded.metadata.bitsEncoded.slice(0, 5),
          bits,
          bits.length,
          false,
          "padding uses 010101 after payload.",
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Secret channel failed.";
        showPlain();
        setStatus(`${message} Shown without a payload.`, "error");
      }
      }
    } else {
      const decoded = decodeHomophonicPayload(source.value);
      const stegoResult = decodeStegotextPayload(source.value);
      output = decodeSymbioticaToLatin(source.value, {
        operatorMode: operatorModeSelect.value as OperatorMode,
        jkPreference: jkPreferenceSelect.value as JkPreference,
        strict: false,
      });
      setPayloadOutput(decoded.payload);
      capacity.textContent = `carriers: ${decoded.metadata.carriersFound} | bits: ${decoded.metadata.declaredLength}`;

      // Use stegotext symbient if available (hybrid format), else standard signer
      signerBadge.textContent = badgeLabel(decoded.payload, stegoResult.symbient ?? undefined);

      if (decoded.metadata.truncated) {
        setStatus(
          "Payload truncated; declared length exceeds available bits.",
          "error",
        );
      }

      // Display stegotext results if hidden text found
      if (stegoResult.hidden) {
        stegotextResults.hidden = false;
        stegotextHidden.textContent = stegoResult.hidden;
        stegotextFormat.textContent = stegoResult.format;
      } else {
        hideStegotext();
      }

      renderChannelPreview(
        buildSymbioticaPreviewTokens(source.value),
        decoded.metadata.truncated
          ? undefined
          : decoded.metadata.declaredLength > 0
            ? 5 + decoded.metadata.declaredLength - 1
            : 4,
        decoded.metadata.declaredLength,
      );
      renderPayloadSummary(
        decoded.metadata.rawBits,
        decoded.metadata.lengthPrefix,
        decoded.payload,
        decoded.metadata.declaredLength,
        decoded.metadata.truncated,
        stegoResult.hidden
          ? `stegotext: ${stegoResult.format} format detected.`
          : decoded.metadata.rawBits.length < 5
            ? "fewer than 5 carrier glyphs: no length prefix, no payload."
            : "payload ends after length prefix plus declared length.",
      );
    }
  } else {
    if (sourceLang === "english") {
      output = encodeLatinToSymbiotica(source.value);
    } else {
      const operatorMode = operatorModeSelect.value as OperatorMode;
      const jkPreference = jkPreferenceSelect.value as JkPreference;
      output = decodeSymbioticaToLatin(source.value, {
        operatorMode,
        jkPreference,
        strict: false,
      });
    }
  }

  isSyncing = true;
  target.value = output;
  isSyncing = false;
  updateCounts();
}

leftText.addEventListener("input", () => {
  lastEdited = "left";
  translateFrom("left");
});

rightText.addEventListener("input", () => {
  lastEdited = "right";
  translateFrom("right");
});

swapButton.addEventListener("click", () => {
  leftLang = otherLang(leftLang);
  const leftValue = leftText.value;
  leftText.value = rightText.value;
  rightText.value = leftValue;
  updateLabels();
  // The text the user typed moved to the other pane. Translate from it, so
  // it stays as typed and only the derived pane is rewritten.
  lastEdited = lastEdited === "left" ? "right" : "left";
  translateFrom(lastEdited);
});

operatorModeSelect.addEventListener("change", () => {
  translateFrom(lastEdited);
});

jkPreferenceSelect.addEventListener("change", () => {
  translateFrom(lastEdited);
});

secretModeToggle.addEventListener("change", () => {
  setSecretMode(secretModeToggle.checked);
  translateFrom(lastEdited);
});

payloadInput.addEventListener("input", () => {
  // A payload is embedded while encoding, so encode from the English pane
  // even if the Symbiotica pane was edited last.
  const englishText = leftLang === "english" ? leftText : rightText;
  if (normalizePayload(payloadInput.value).bits && englishText.value.trim()) {
    lastEdited = leftLang === "english" ? "left" : "right";
  }
  translateFrom(lastEdited);
});


async function copyToClipboard(side: Side): Promise<void> {
  const source = side === "left" ? leftText : rightText;
  const label = side === "left" ? leftLabel.textContent : rightLabel.textContent;

  try {
    await navigator.clipboard.writeText(source.value);
    setStatus(`${label ?? "text"} copied`, "info", 1600);
  } catch (err) {
    source.select();
    const ok = document.execCommand("copy");
    source.setSelectionRange(0, 0);
    setStatus(
      ok ? `${label ?? "text"} copied` : "Copy failed",
      ok ? "info" : "error",
      1600,
    );
  }
}

copyButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const side = (button.dataset.side ?? "left") as Side;
    copyToClipboard(side);
  });
});

function applySymbientCode(bits: string): void {
  secretModeToggle.checked = true;
  setSecretMode(true);
  payloadInput.value = bits;
  payloadInput.dispatchEvent(new Event("input", { bubbles: true }));
  payloadInput.focus();
}

symbientButtons.forEach((button) => {
  const bits = button.dataset.bits;
  if (!bits) {
    return;
  }

  button.addEventListener("click", () => applySymbientCode(bits));
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      applySymbientCode(bits);
    }
  });
});

updateLabels();
updateCounts();
leftMax.textContent = String(MAX_WORDS);
rightMax.textContent = String(MAX_WORDS);
setSecretMode(false);
translateFrom("left");
