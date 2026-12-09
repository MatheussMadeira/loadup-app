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
  cancel(): void;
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
  function say(text: string) {
    if (!synth || !Utterance) return;
    const u = new Utterance(text);
    u.lang = "pt-BR";
    const v = voice();
    if (v) u.voice = v;
    u.rate = 1.15;
    // O combo novo substitui o anterior que ainda não terminou.
    synth.cancel();
    synth.speak(u);
  }
  return {
    available: () => !!synth && !!Utterance,
    hasPortuguese: () => !!voice(),
    sayCombo: (combo) => say(comboSpeech(combo)),
    say,
    cancel: () => synth?.cancel(),
  };
}

let sharedVoice: PunchupVoice | null = null;

export function getPunchupVoice(): PunchupVoice {
  if (!sharedVoice) sharedVoice = createPunchupVoice();
  return sharedVoice;
}
