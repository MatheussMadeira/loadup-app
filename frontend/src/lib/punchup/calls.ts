import type {
  BlockKind,
  Cadence,
  ComboTag,
  PunchupEquipment,
  PunchupLevel,
  PunchupLibrary,
  RoundSegment,
  RoundSpec,
} from "@/types/punchup";

import { ComboStance, comboLength, comboSpeech, parseCombo } from "./combo";

/**
 * Chamadas do round (fase P4, docs/punchup-metodologia.md seção 12). Cada
 * segmento ganha a sua lista de chamadas com hora marcada, sorteadas da
 * biblioteca do nível com uma semente da sessão e do bloco: recarregar o
 * app ou voltar da tela apagada dá as mesmas chamadas, no mesmo tempo.
 *
 * - combo: combos do nível, peso 4 para os do round, 3 para os do tema,
 *   1 para o resto, nunca o mesmo duas vezes seguidas;
 * - defense: defesas com contra-ataque ("sl-2" → "esquiva, dois");
 * - footwork: o nome do drill no início e a cada 15 s;
 * - free e burst: uma chamada no início.
 * Intervalo entre chamadas: sorteado na cadência, nunca menos que o tempo
 * de soltar o combo.
 *
 * P5 (treinador): itens com fonte "treinador" pesam +3 (drills: 3 contra 1)
 * e os drills dele valem do nível deles para cima; instruction, lead e rear
 * têm uma chamada no início com a instrução grande; reminder repete uma fala
 * ("guarda alta") sem trocar o que está na tela; maxActions e cadence do
 * segmento valem sobre os do nível.
 */

export type CallKind = "combo" | "defense" | "drill" | "free" | "burst" | "rope" | "instruction" | "reminder";

export interface RoundCall {
  /** Segundos desde o início do bloco. */
  atSec: number;
  kind: CallKind;
  /** combo e defense: o que aparece nos chips. */
  combo?: string;
  /** drill, free, burst, rope, instruction: o nome grande na tela (reminder: só voz). */
  title?: string;
  /** drill: a descrição curta embaixo do nome. */
  detail?: string;
  /** O que a voz fala. */
  speech: string;
}

export interface CallContext {
  library?: PunchupLibrary;
  level: PunchupLevel;
  cadence: Cadence;
  seed: string;
  /** Equipamento da sessão (Sombra com peso: com ou sem halter). */
  equipment?: PunchupEquipment[];
  /** Guarda: o lado do cruzado e do upper na voz ("cruzado de esquerda"). */
  stance?: ComboStance;
  /** Velocidade da voz (configurações): mais lenta, mais tempo entre as chamadas. */
  speechRate?: number;
}

/** Padrão por nível, se o conteúdo não trouxer a cadência (cache antigo). */
export const DEFAULT_CADENCE: Record<PunchupLevel, Cadence> = {
  beginner: { minSec: 4, maxSec: 5 },
  intermediate: { minSec: 3, maxSec: 4 },
  advanced: { minSec: 2, maxSec: 3 },
};

/** Cadência que vale: a do usuário, senão a do nível (treinador ou padrão). */
export function effectiveCadence(
  level: PunchupLevel,
  byLevel: Record<PunchupLevel, Cadence> | undefined,
  settings?: { cadenceMinSec?: number | null; cadenceMaxSec?: number | null },
): Cadence {
  const min = settings?.cadenceMinSec;
  const max = settings?.cadenceMaxSec;
  if (typeof min === "number" && typeof max === "number" && min <= max) return { minSec: min, maxSec: max };
  return byLevel?.[level] ?? DEFAULT_CADENCE[level];
}

/** Atraso da chamada que abre o segmento (o sino ou o aviso de troca toca antes). */
export const SEGMENT_CALL_DELAY_SEC = 0.6;
/** Tempo mínimo de uma chamada: reação + cada golpe ou defesa. */
const CALL_BASE_SEC = 0.8;
const CALL_PER_ACTION_SEC = 0.6;
/**
 * Fala dos golpes pelo nome ("cruzado de esquerda" é mais longo que "três"):
 * a chamada seguinte espera a fala terminar (≈ 15 letras por segundo na
 * velocidade da chamada).
 */
const SPEECH_SEC_PER_CHAR = 0.065;
/** Velocidade em que o SPEECH_SEC_PER_CHAR foi medido. */
const SPEECH_REFERENCE_RATE = 1.35;
/** Sem chamada nova perto do fim do segmento. */
const SEGMENT_TAIL_SEC = 1.5;
/** O drill de footwork é repetido a cada tanto. */
const DRILL_REPEAT_SEC = 15;

const WEIGHT_ROUND = 4;
const WEIGHT_THEME = 3;
const WEIGHT_OTHER = 1;
/** Item do treinador: soma ao peso normal (P5). */
const WEIGHT_COACH_BONUS = 3;
const WEIGHT_COACH_DRILL = 3;
/** Lembrete não cai colado em outra chamada. */
const REMINDER_GAP_SEC = 2;
const LEVEL_ORDER: PunchupLevel[] = ["beginner", "intermediate", "advanced"];

/** Texto da tela e fala padrão dos segmentos de instrução. */
const INSTRUCTION_DEFAULT: Record<"instruction" | "lead" | "rear", { title: string; speech: string }> = {
  instruction: { title: "Instrução", speech: "" },
  lead: { title: "Só a mão da frente", speech: "só a mão da frente" },
  rear: { title: "Só a mão de trás", speech: "só a mão de trás" },
};

/**
 * Nota fixa do segmento (Sombra com peso: "Halter leve"), fora os tipos de
 * instrução, que já mostram o texto grande. Sem o equipamento, withoutText.
 */
export function segmentNote(
  segment: RoundSegment,
  equipment?: PunchupEquipment[],
): { text: string; detail?: string } | null {
  if (segment.type === "instruction" || segment.type === "lead" || segment.type === "rear") return null;
  const missing = segment.equipment && !(equipment ?? []).includes(segment.equipment);
  const text = missing ? segment.withoutText ?? segment.text : segment.text;
  if (!text && !segment.detail) return null;
  return { text: text ?? "", ...(segment.detail && { detail: segment.detail }) };
}

// ─────────── Sorteio com semente ───────────

/** Gerador pseudoaleatório com semente (mulberry32 sobre um hash FNV-1a). */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Weighted<T> {
  item: T;
  key: string;
  weight: number;
}

/** Sorteio por peso, sem repetir a última chave (se houver outra opção). */
function pickWeighted<T>(pool: Weighted<T>[], rand: () => number, last: string | null): Weighted<T> | null {
  const options = pool.length > 1 ? pool.filter((p) => p.key !== last) : pool;
  const total = options.reduce((s, p) => s + p.weight, 0);
  if (!options.length || total <= 0) return null;
  let r = rand() * total;
  for (const p of options) {
    r -= p.weight;
    if (r < 0) return p;
  }
  return options[options.length - 1];
}

// ─────────── Etiquetas e temas ───────────

const PUNCH_TAG: Record<string, ComboTag> = { "1": "jab", "2": "direto", "3": "cruzado", "4": "cruzado", "5": "upper", "6": "upper" };
const DEFENSE_TOKENS = new Set(["sl", "sr", "d", "slip", "roll", "block"]);
const ANGLE_TOKENS = new Set(["pivot", "step", "angle"]);

/** Mesma regra do backend (comboTags): liga combos aos temas. */
export function comboTags(combo: string): ComboTag[] {
  const tags = new Set<ComboTag>();
  let punches = 0;
  for (const raw of combo.split("-")) {
    const token = raw.trim().toLowerCase();
    const m = /^(\d{1,2})(b?)$/.exec(token);
    if (m) {
      punches++;
      const tag = PUNCH_TAG[m[1]];
      if (tag) tags.add(tag);
      if (m[2]) tags.add("corpo");
    } else if (DEFENSE_TOKENS.has(token)) tags.add("defesa");
    else if (ANGLE_TOKENS.has(token)) tags.add("angulo");
  }
  if (punches >= 4) tags.add("volume");
  return Array.from(tags);
}

/** Etiquetas do round: as do tema, se houver; senão, as dos combos do round. */
export function roundTags(round: RoundSpec, library?: PunchupLibrary): Set<ComboTag> {
  const theme = round.themeId ? library?.themes.find((t) => t.id === round.themeId) : undefined;
  if (theme) return new Set(theme.tags);
  return new Set((round.combos ?? []).flatMap(comboTags));
}

const hasDefense = (combo: string) => combo.split("-").some((t) => DEFENSE_TOKENS.has(t.trim().toLowerCase()));

// ─────────── Chamadas de um round ───────────

function interval(cadence: Cadence, rand: () => number, combo?: string, speech?: string, speechRate = 1.1): number {
  const span = Math.max(0, cadence.maxSec - cadence.minSec);
  const sampled = Math.round((cadence.minSec + rand() * span) * 2) / 2;
  const needed = combo ? CALL_BASE_SEC + CALL_PER_ACTION_SEC * comboLength(combo) : 0;
  const perChar = (SPEECH_SEC_PER_CHAR * SPEECH_REFERENCE_RATE) / Math.max(0.5, speechRate);
  const spoken = speech ? CALL_BASE_SEC + perChar * speech.length : 0;
  return Math.max(sampled, needed, Math.round(spoken * 2) / 2);
}

/** Chamadas de combo ou defesa ao longo do segmento (com o lembrete no meio, se houver). */
function comboCalls(
  kind: "combo" | "defense",
  pool: Weighted<string>[],
  start: number,
  end: number,
  segment: RoundSegment,
  ctx: CallContext,
  rand: () => number,
  memory: { lastCombo: string | null },
): RoundCall[] {
  const out: RoundCall[] = [];
  if (!pool.length) return out;
  const cadence = segment.cadence ?? ctx.cadence;
  const reminder = segment.reminder;
  let nextReminder = reminder ? start + reminder.everySec : Infinity;
  let t = start + SEGMENT_CALL_DELAY_SEC;
  while (t <= end - SEGMENT_TAIL_SEC) {
    if (reminder && t >= nextReminder) {
      out.push({ atSec: t, kind: "reminder", speech: reminder.speech });
      nextReminder += reminder.everySec;
      t += REMINDER_GAP_SEC;
      continue;
    }
    const pick = pickWeighted(pool, rand, memory.lastCombo);
    if (!pick) break;
    memory.lastCombo = pick.key;
    const speech = comboSpeech(pick.item, ctx.stance);
    out.push({ atSec: t, kind, combo: pick.item, speech });
    t += interval(cadence, rand, pick.item, speech, ctx.speechRate);
  }
  return out;
}

/** Lembretes num segmento sem combos: a cada everySec, fora de perto das outras chamadas. */
function withReminders(calls: RoundCall[], segment: RoundSegment, start: number, end: number): RoundCall[] {
  const reminder = segment.reminder;
  if (!reminder) return calls;
  const out = [...calls];
  for (let at = start + reminder.everySec; at <= end - SEGMENT_TAIL_SEC; at += reminder.everySec) {
    let when = at;
    while (out.some((c) => Math.abs(c.atSec - when) < REMINDER_GAP_SEC)) when += REMINDER_GAP_SEC;
    if (when <= end - SEGMENT_TAIL_SEC) out.push({ atSec: when, kind: "reminder", speech: reminder.speech });
  }
  return out.sort((a, b) => a.atSec - b.atSec);
}

const coachBonus = (source?: string | null) => (source === "treinador" ? WEIGHT_COACH_BONUS : 0);

/** Níveis cujo conteúdo vale aqui: o da sessão e os de baixo (combos curtos, drills do treinador). */
const levelsUpTo = (level: PunchupLevel) => LEVEL_ORDER.slice(0, LEVEL_ORDER.indexOf(level) + 1);

function addToPool(pool: Map<string, Weighted<string>>, combo: string, weight: number) {
  const key = combo.trim().toLowerCase();
  const current = pool.get(key);
  if (!current || current.weight < weight) pool.set(key, { item: key, key, weight });
}

/** Combos curtos de reserva (Sombra com peso sem biblioteca no cache). */
const SHORT_FALLBACK = ["1", "2", "1-2", "1-1", "3", "2-3", "1b", "5", "6", "1-3"];

/** Só golpes 1 a 6, com ou sem "b" (corpo). */
export const isPunchesOnly = (combo: string) => {
  const parts = parseCombo(combo);
  return parts.length > 0 && parts.every((p) => p.kind === "punch" && (p.number ?? 0) >= 1 && (p.number ?? 0) <= 6);
};

export function comboPool(round: RoundSpec, segment: RoundSegment, ctx: CallContext): Weighted<string>[] {
  const max = segment.maxActions;
  const fits = (combo: string) => (!max || comboLength(combo) <= max) && (!segment.punchesOnly || isPunchesOnly(combo));
  // Combos fixos no segmento (modelo de round) têm prioridade sobre o sorteio.
  if (segment.combos?.length) return segment.combos.map((c) => ({ item: c.toLowerCase(), key: c.toLowerCase(), weight: 1 }));
  const pool = new Map<string, Weighted<string>>();
  const tags = roundTags(round, ctx.library);
  // Com limite de ações, os combos curtos dos níveis de baixo também valem.
  const levels = max ? levelsUpTo(ctx.level) : [ctx.level];
  for (const c of ctx.library?.combos ?? []) {
    if (!c.active || !levels.includes(c.level) || !fits(c.combo)) continue;
    const themed = (c.tags ?? comboTags(c.combo)).some((t) => tags.has(t));
    addToPool(pool, c.combo, (themed ? WEIGHT_THEME : WEIGHT_OTHER) + coachBonus(c.source));
  }
  for (const c of round.combos ?? []) if (fits(c)) addToPool(pool, c, WEIGHT_ROUND);
  if ((max || segment.punchesOnly) && pool.size < 4) for (const c of SHORT_FALLBACK) if (fits(c)) addToPool(pool, c, WEIGHT_OTHER);
  return Array.from(pool.values());
}

type Drill = PunchupLibrary["drills"][number];

/** Drills do nível e os do treinador dos níveis de baixo; os do treinador pesam 3. */
export function drillPool(ctx: CallContext): Weighted<Drill>[] {
  const below = levelsUpTo(ctx.level);
  return (ctx.library?.drills ?? [])
    .filter((d) => d.active && (d.level === ctx.level || (d.source === "treinador" && below.includes(d.level))))
    .map((d) => ({ item: d, key: d.id, weight: d.source === "treinador" ? WEIGHT_COACH_DRILL : WEIGHT_OTHER }));
}

export function defensePool(round: RoundSpec, segment: RoundSegment, ctx: CallContext): Weighted<string>[] {
  if (segment.combos?.length) return segment.combos.map((c) => ({ item: c.toLowerCase(), key: c.toLowerCase(), weight: 1 }));
  const pool = new Map<string, Weighted<string>>();
  for (const d of ctx.library?.defenses ?? []) {
    if (d.active && d.level === ctx.level) addToPool(pool, d.counter, 2 + coachBonus(d.source));
  }
  for (const c of ctx.library?.combos ?? []) {
    if (c.active && c.level === ctx.level && hasDefense(c.combo))
      addToPool(pool, c.combo, WEIGHT_OTHER + coachBonus(c.source));
  }
  for (const c of round.combos ?? []) if (hasDefense(c)) addToPool(pool, c, WEIGHT_ROUND);
  // Sem biblioteca (cache antigo) e sem defesa no round: os combos do round.
  if (!pool.size) for (const c of round.combos ?? []) addToPool(pool, c, WEIGHT_OTHER);
  return Array.from(pool.values());
}

/**
 * Chamadas de um round. `startSec`: início do round no bloco. Corda: só
 * as trocas de ritmo ("rápido" / "volta ao ritmo").
 */
export function callsForRound(
  round: RoundSpec,
  segments: RoundSegment[],
  startSec: number,
  blockKind: BlockKind,
  ctx: CallContext,
  roundIndex: number,
): RoundCall[][] {
  const rand = seededRandom(`${ctx.seed}:${roundIndex}`);
  const memory = { lastCombo: null as string | null };
  const usedDrills = new Set<string>();
  let t = startSec;
  return segments.map((segment, segIndex) => {
    const start = t;
    const end = t + segment.durationSec;
    t = end;
    const at = start + SEGMENT_CALL_DELAY_SEC;
    if (blockKind === "rope") {
      if (segment.type === "burst") return [{ atSec: at, kind: "rope", title: "Rápido", speech: "rápido" }];
      if (segment.type === "free" && segIndex > 0)
        return [{ atSec: at, kind: "rope", title: "Ritmo normal", speech: "volta ao ritmo" }];
      return [];
    }
    let calls: RoundCall[];
    switch (segment.type) {
      case "combo":
        calls = comboCalls("combo", comboPool(round, segment, ctx), start, end, segment, ctx, rand, memory);
        break;
      case "defense":
        calls = comboCalls("defense", defensePool(round, segment, ctx), start, end, segment, ctx, rand, memory);
        break;
      case "footwork": {
        const drills = drillPool(ctx);
        const fresh = drills.filter((d) => !usedDrills.has(d.key));
        const choice = pickWeighted(fresh.length ? fresh : drills, rand, null)?.item;
        if (choice) usedDrills.add(choice.id);
        const title = choice?.name ?? "Footwork";
        const speech = choice?.speech ?? "footwork";
        calls = [];
        for (let a = at; a <= end - 5; a += DRILL_REPEAT_SEC) {
          calls.push({ atSec: a, kind: "drill", title, detail: choice?.description, speech });
        }
        break;
      }
      case "instruction":
      case "lead":
      case "rear": {
        const fallback = INSTRUCTION_DEFAULT[segment.type];
        const title = segment.text?.trim() || fallback.title;
        const speech = segment.speech?.trim() || fallback.speech || title.toLowerCase();
        calls = [{ atSec: at, kind: "instruction", title, ...(segment.detail && { detail: segment.detail }), speech }];
        break;
      }
      case "free":
        calls = [{ atSec: at, kind: "free", title: "Shadow livre", speech: "livre" }];
        break;
      case "burst":
        calls = [{ atSec: at, kind: "burst", title: "Explosão", speech: "explosão" }];
        break;
      default:
        calls = [];
    }
    // Nos combos, o lembrete já entrou no meio das chamadas.
    return segment.type === "combo" || segment.type === "defense" ? calls : withReminders(calls, segment, start, end);
  });
}
