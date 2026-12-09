/**
 * Combos do PunchUp: "1-2-3b", "sl-2". Golpes por número (o "b" marca o
 * golpe no corpo); defesas por sigla (P4: sl, sr, d, roll, block) ou pelos
 * nomes antigos (slip, pivot, step, angle). P5: feint (finta) e back (passo atrás). Vira blocos do chip de combo e a
 * frase da voz.
 */

export const DEFENSE_LABEL: Record<string, string> = {
  sl: "SL",
  sr: "SR",
  d: "D",
  slip: "Slip",
  roll: "Roll",
  block: "Bloq",
  pivot: "Pivô",
  step: "Passo",
  angle: "Ângulo",
  feint: "Finta",
  back: "Atrás",
};

/** Nome por extenso (leitores de tela e legenda). */
const DEFENSE_TEXT: Record<string, string> = {
  sl: "esquiva à esquerda",
  sr: "esquiva à direita",
  d: "abaixa",
  slip: "esquiva",
  roll: "pêndulo",
  block: "bloqueio",
  pivot: "pivô",
  step: "passo",
  angle: "sai no ângulo",
  feint: "finta",
  back: "passo atrás",
};

/** O que a voz fala: curto, para caber na cadência. */
const DEFENSE_SPEECH: Record<string, string> = {
  sl: "esquiva",
  sr: "esquiva fora",
  d: "abaixa",
  slip: "esquiva",
  roll: "pêndulo",
  block: "bloqueia",
  pivot: "pivô",
  step: "passo",
  angle: "sai",
  feint: "finta",
  back: "passo atrás",
};

const NUMBER_SPEECH = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze"];

export interface ComboPart {
  kind: "punch" | "defense";
  /** Texto do bloco: "3", "SL". */
  label: string;
  /** Golpe no corpo ("3b"). */
  body: boolean;
}

const tokensOf = (combo: string) =>
  combo
    .split("-")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

export function parseCombo(combo: string): ComboPart[] {
  return tokensOf(combo).map((token): ComboPart => {
    const m = /^(\d{1,2})(b?)$/.exec(token);
    if (m) return { kind: "punch", label: m[1], body: m[2] === "b" };
    return { kind: "defense", label: (DEFENSE_LABEL[token] ?? token).toUpperCase(), body: false };
  });
}

/** Golpes e defesas do combo (o tempo mínimo da chamada cresce com isso). */
export const comboLength = (combo: string) => tokensOf(combo).length;

/**
 * Frase curta da voz: golpes seguidos ligados por hífen ("um-dois-três"),
 * defesas separadas por vírgula ("esquiva, dois"), corpo como "corpo".
 */
export function comboSpeech(combo: string): string {
  const groups: string[] = [];
  let punches: string[] = [];
  const flush = () => {
    if (punches.length) groups.push(punches.join("-"));
    punches = [];
  };
  for (const token of tokensOf(combo)) {
    const m = /^(\d{1,2})(b?)$/.exec(token);
    if (m) {
      const word = NUMBER_SPEECH[Number(m[1])] ?? m[1];
      punches.push(m[2] ? `${word} corpo` : word);
    } else {
      flush();
      groups.push(DEFENSE_SPEECH[token] ?? token);
    }
  }
  flush();
  return groups.join(", ");
}

/** Texto acessível do combo ("1, 2, 3 no corpo"). */
export function comboText(combo: string): string {
  return tokensOf(combo)
    .map((token) => {
      const m = /^(\d{1,2})(b?)$/.exec(token);
      if (m) return `${m[1]}${m[2] ? " no corpo" : ""}`;
      return DEFENSE_TEXT[token] ?? token;
    })
    .join(", ");
}
