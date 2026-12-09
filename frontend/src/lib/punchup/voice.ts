import { comboSpeech } from "./combo";

/**
 * Voz dos combos (speechSynthesis, pt-BR). Opcional: sem voz em português no
 * aparelho, a tela avisa e o chip do combo segue valendo.
 */

type Synth = Pick<SpeechSynthesis, "speak" | "cancel" | "getVoices">;

export interface PunchupVoice {
  available(): boolean;
  /** Tem voz em português instalada? */
  hasPortuguese(): boolean;
  sayCombo(combo: string): void;
  say(text: string): void;
  /** Chamada do round (P4): mais rápida, para caber na cadência. */
  sayCall(text: string): void;
  cancel(): void;
}

/** Fala normal ("Bom treino") e chamada do round, mais rápida. */
export const SPEECH_RATE = 1.15;
export const CALL_RATE = 1.35;

export function pickPortugueseVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return (
    voices.find((v) => v.lang?.toLowerCase() === "pt-br") ??
    voices.find((v) => v.lang?.toLowerCase().startsWith("pt")) ??
    null
  );
}

function browserSynth(): Synth | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

function browserUtterance(): typeof SpeechSynthesisUtterance | null {
  return typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null;
}

export function createPunchupVoice(
  synth: Synth | null = browserSynth(),
  Utterance: typeof SpeechSynthesisUtterance | null = browserUtterance(),
): PunchupVoice {
  const voice = () => (synth ? pickPortugueseVoice(synth.getVoices()) : null);
  function say(text: string, rate = SPEECH_RATE) {
    if (!synth || !Utterance) return;
    const u = new Utterance(text);
    u.lang = "pt-BR";
    const v = voice();
    if (v) u.voice = v;
    u.rate = rate;
    // O combo novo substitui o anterior que ainda não terminou.
    synth.cancel();
    synth.speak(u);
  }
  return {
    available: () => !!synth && !!Utterance,
    hasPortuguese: () => !!voice(),
    sayCombo: (combo) => say(comboSpeech(combo), CALL_RATE),
    say: (text) => say(text),
    sayCall: (text) => say(text, CALL_RATE),
    cancel: () => synth?.cancel(),
  };
}

let sharedVoice: PunchupVoice | null = null;

export function getPunchupVoice(): PunchupVoice {
  if (!sharedVoice) sharedVoice = createPunchupVoice();
  return sharedVoice;
}
