/**
 * Combos do PunchUp: "1-2-3b", "slip-2". Golpes por número (o "b" marca o
 * golpe no corpo); defesas por nome. Vira blocos do chip de combo e a frase
 * da voz.
 */

export const DEFENSE_LABEL: Record<string, string> = {
  slip: "Slip",
  roll: "Roll",
  block: "Bloqueio",
  pivot: "Pivô",
  step: "Passo",
  angle: "Ângulo",
};

const DEFENSE_SPEECH: Record<string, string> = {
  slip: "slip",
  roll: "rol",
  block: "bloqueia",
  pivot: "pivô",
  step: "passo",
  angle: "sai no ângulo",
};

const NUMBER_SPEECH = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze"];

export interface ComboPart {
  kind: "punch" | "defense";
  /** Texto do bloco: "3", "SLIP". */
  label: string;
  /** Golpe no corpo ("3b"). */
  body: boolean;
}

export function parseCombo(combo: string): ComboPart[] {
  return combo
    .split("-")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((token): ComboPart => {
      const m = /^(\d{1,2})(b?)$/.exec(token);
      if (m) return { kind: "punch", label: m[1], body: m[2] === "b" };
      return { kind: "defense", label: (DEFENSE_LABEL[token] ?? token).toUpperCase(), body: false };
    });
}

/** "1-2-3b" → "um, dois, três no corpo". */
export function comboSpeech(combo: string): string {
  return combo
    .split("-")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((token) => {
      const m = /^(\d{1,2})(b?)$/.exec(token);
      if (m) {
        const n = Number(m[1]);
        const word = NUMBER_SPEECH[n] ?? String(n);
        return m[2] ? `${word} no corpo` : word;
      }
      return DEFENSE_SPEECH[token] ?? token;
    })
    .join(", ");
}

/** Texto acessível do combo ("1, 2, 3 no corpo"). */
export function comboText(combo: string): string {
  return parseCombo(combo)
    .map((p) => (p.kind === "punch" ? `${p.label}${p.body ? " no corpo" : ""}` : p.label.toLowerCase()))
    .join(", ");
}
