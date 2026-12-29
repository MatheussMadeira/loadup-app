/**
 * Combos do PunchUp: "1-2-3b", "sl-2". Nos dados os golpes seguem por número
 * (o "b" marca o golpe no corpo); defesas por sigla (P4: sl, sr, d, roll,
 * block) ou pelos nomes antigos (slip, pivot, step, angle). P5: feint (finta)
 * e back (passo atrás). Na tela e na voz o golpe sai pelo nome (jab, direto,
 * cruzado de esquerda…), com o lado conforme a guarda.
 */

export type ComboStance = "orthodox" | "southpaw";

/** 1 a 6: nome do golpe e a mão (frente/trás). Além do 6, fica o número. */
const PUNCH_NAME: Record<number, { name: string; hand?: "lead" | "rear" }> = {
  1: { name: "jab" },
  2: { name: "direto" },
  3: { name: "cruzado", hand: "lead" },
  4: { name: "cruzado", hand: "rear" },
  5: { name: "upper", hand: "lead" },
  6: { name: "upper", hand: "rear" },
};

/** Lado do golpe: na guarda destra a mão da frente é a esquerda; na canhota, a direita. */
const sideOf = (hand: "lead" | "rear", stance: ComboStance) =>
  (hand === "lead") === (stance === "orthodox") ? "esquerda" : "direita";

/** Nome do golpe: "jab", "cruzado de esquerda", "upper de direita no corpo". */
export function punchName(n: number, body = false, stance: ComboStance = "orthodox"): string {
  const p = PUNCH_NAME[n];
  const base = p ? (p.hand ? `${p.name} de ${sideOf(p.hand, stance)}` : p.name) : `golpe ${n}`;
  return body ? `${base} no corpo` : base;
}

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
  /** Texto do bloco: "CRUZADO", "JAB", "SL". */
  label: string;
  /** Linha menor do golpe: "de esquerda" (cruzado e upper). */
  side?: string;
  /** Número do golpe nos dados ("3b" → 3). */
  number?: number;
  /** Golpe no corpo ("3b"). */
  body: boolean;
}

const tokensOf = (combo: string) =>
  combo
    .split("-")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

export function parseCombo(combo: string, stance: ComboStance = "orthodox"): ComboPart[] {
  return tokensOf(combo).map((token): ComboPart => {
    const m = /^(\d{1,2})(b?)$/.exec(token);
    if (m) {
      const n = Number(m[1]);
      const p = PUNCH_NAME[n];
      return {
        kind: "punch",
        label: p ? p.name.toUpperCase() : m[1],
        ...(p?.hand && { side: `de ${sideOf(p.hand, stance)}` }),
        number: n,
        body: m[2] === "b",
      };
    }
    return { kind: "defense", label: (DEFENSE_LABEL[token] ?? token).toUpperCase(), body: false };
  });
}

/** Golpes e defesas do combo (o tempo mínimo da chamada cresce com isso). */
export const comboLength = (combo: string) => tokensOf(combo).length;

/**
 * Frase da voz, pelo nome dos golpes: "jab, direto, cruzado de esquerda",
 * "esquiva, direto no corpo". Golpe além do 6: o número ("sete").
 */
export function comboSpeech(combo: string, stance: ComboStance = "orthodox"): string {
  return tokensOf(combo)
    .map((token) => {
      const m = /^(\d{1,2})(b?)$/.exec(token);
      if (!m) return DEFENSE_SPEECH[token] ?? token;
      const n = Number(m[1]);
      if (PUNCH_NAME[n]) return punchName(n, !!m[2], stance);
      const word = NUMBER_SPEECH[n] ?? m[1];
      return m[2] ? `${word} no corpo` : word;
    })
    .join(", ");
}

/** Texto acessível do combo ("jab, direto, cruzado de esquerda no corpo"). */
export function comboText(combo: string, stance: ComboStance = "orthodox"): string {
  return tokensOf(combo)
    .map((token) => {
      const m = /^(\d{1,2})(b?)$/.exec(token);
      if (m) return punchName(Number(m[1]), !!m[2], stance);
      return DEFENSE_TEXT[token] ?? token;
    })
    .join(", ");
}
