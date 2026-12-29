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
  /** Chamada do round (P4), na velocidade escolhida nas configurações. */
  sayCall(text: string): void;
  /** Velocidade das chamadas (configurações do PunchUp). */
  setCallRate(rate: number | null | undefined): void;
  cancel(): void;
}

/** Fala normal ("Bom treino"); nunca mais rápida que a chamada escolhida. */
export const SPEECH_RATE = 1.15;
/** Velocidade padrão das chamadas (até 28/12 era 1,35: rápida demais). */
export const CALL_RATE = 1.1;
export const MIN_CALL_RATE = 0.7;
export const MAX_CALL_RATE = 1.6;

/** Opções da tela de configurações. */
export const CALL_RATE_OPTIONS = [
  { value: 0.85, label: "Devagar" },
  { value: 1.0, label: "Calma" },
  { value: 1.1, label: "Normal" },
  { value: 1.25, label: "Rápida" },
] as const;

export function clampCallRate(rate: number | null | undefined): number {
  if (typeof rate !== "number" || !Number.isFinite(rate)) return CALL_RATE;
  return Math.min(MAX_CALL_RATE, Math.max(MIN_CALL_RATE, rate));
}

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
  let callRate = CALL_RATE;
  function say(text: string, rate = Math.min(SPEECH_RATE, callRate)) {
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
    sayCombo: (combo) => say(comboSpeech(combo), callRate),
    say: (text) => say(text),
    sayCall: (text) => say(text, callRate),
    setCallRate: (rate) => {
      callRate = clampCallRate(rate);
    },
    cancel: () => synth?.cancel(),
  };
}

let sharedVoice: PunchupVoice | null = null;

export function getPunchupVoice(): PunchupVoice {
  if (!sharedVoice) sharedVoice = createPunchupVoice();
  return sharedVoice;
}
