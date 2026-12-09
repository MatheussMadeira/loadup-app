import type {
  BlockKind,
  Cadence,
  ComboTag,
  PunchupLevel,
  PunchupLibrary,
  RoundSegment,
  RoundSpec,
} from "@/types/punchup";

import { comboLength, comboSpeech } from "./combo";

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
 */

export type CallKind = "combo" | "defense" | "drill" | "free" | "burst" | "rope";

export interface RoundCall {
  /** Segundos desde o início do bloco. */
  atSec: number;
  kind: CallKind;
  /** combo e defense: o que aparece nos chips. */
  combo?: string;
  /** drill, free, burst, rope: o nome grande na tela. */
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
/** Sem chamada nova perto do fim do segmento. */
const SEGMENT_TAIL_SEC = 1.5;
/** O drill de footwork é repetido a cada tanto. */
const DRILL_REPEAT_SEC = 15;

const WEIGHT_ROUND = 4;
const WEIGHT_THEME = 3;
const WEIGHT_OTHER = 1;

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

function interval(cadence: Cadence, rand: () => number, combo?: string): number {
  const span = Math.max(0, cadence.maxSec - cadence.minSec);
  const sampled = Math.round((cadence.minSec + rand() * span) * 2) / 2;
  const needed = combo ? CALL_BASE_SEC + CALL_PER_ACTION_SEC * comboLength(combo) : 0;
  return Math.max(sampled, needed);
}

/** Chamadas de combo ou defesa ao longo do segmento. */
function comboCalls(
  kind: "combo" | "defense",
  pool: Weighted<string>[],
  start: number,
  end: number,
  ctx: CallContext,
  rand: () => number,
  memory: { lastCombo: string | null },
): RoundCall[] {
  const out: RoundCall[] = [];
  if (!pool.length) return out;
  let t = start + SEGMENT_CALL_DELAY_SEC;
  while (t <= end - SEGMENT_TAIL_SEC) {
    const pick = pickWeighted(pool, rand, memory.lastCombo);
    if (!pick) break;
    memory.lastCombo = pick.key;
    out.push({ atSec: t, kind, combo: pick.item, speech: comboSpeech(pick.item) });
    t += interval(ctx.cadence, rand, pick.item);
  }
  return out;
}

function addToPool(pool: Map<string, Weighted<string>>, combo: string, weight: number) {
  const key = combo.trim().toLowerCase();
  const current = pool.get(key);
  if (!current || current.weight < weight) pool.set(key, { item: key, key, weight });
}

export function comboPool(round: RoundSpec, segment: RoundSegment, ctx: CallContext): Weighted<string>[] {
  // Combos fixos no segmento (modelo de round) têm prioridade sobre o sorteio.
  if (segment.combos?.length) return segment.combos.map((c) => ({ item: c.toLowerCase(), key: c.toLowerCase(), weight: 1 }));
  const pool = new Map<string, Weighted<string>>();
  const tags = roundTags(round, ctx.library);
  for (const c of ctx.library?.combos ?? []) {
    if (!c.active || c.level !== ctx.level) continue;
    const themed = (c.tags ?? comboTags(c.combo)).some((t) => tags.has(t));
    addToPool(pool, c.combo, themed ? WEIGHT_THEME : WEIGHT_OTHER);
  }
  for (const c of round.combos ?? []) addToPool(pool, c, WEIGHT_ROUND);
  return Array.from(pool.values());
}

export function defensePool(round: RoundSpec, segment: RoundSegment, ctx: CallContext): Weighted<string>[] {
  if (segment.combos?.length) return segment.combos.map((c) => ({ item: c.toLowerCase(), key: c.toLowerCase(), weight: 1 }));
  const pool = new Map<string, Weighted<string>>();
  for (const d of ctx.library?.defenses ?? []) {
    if (d.active && d.level === ctx.level) addToPool(pool, d.counter, 2);
  }
  for (const c of ctx.library?.combos ?? []) {
    if (c.active && c.level === ctx.level && hasDefense(c.combo)) addToPool(pool, c.combo, WEIGHT_OTHER);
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
    switch (segment.type) {
      case "combo":
        return comboCalls("combo", comboPool(round, segment, ctx), start, end, ctx, rand, memory);
      case "defense":
        return comboCalls("defense", defensePool(round, segment, ctx), start, end, ctx, rand, memory);
      case "footwork": {
        const drills = (ctx.library?.drills ?? []).filter((d) => d.active && d.level === ctx.level);
        const fresh = drills.filter((d) => !usedDrills.has(d.id));
        const choice = pickWeighted(
          (fresh.length ? fresh : drills).map((d) => ({ item: d, key: d.id, weight: 1 })),
          rand,
          null,
        )?.item;
        if (choice) usedDrills.add(choice.id);
        const title = choice?.name ?? "Footwork";
        const speech = choice?.speech ?? "footwork";
        const out: RoundCall[] = [];
        for (let a = at; a <= end - 5; a += DRILL_REPEAT_SEC) {
          out.push({ atSec: a, kind: "drill", title, detail: choice?.description, speech });
        }
        return out;
      }
      case "free":
        return [{ atSec: at, kind: "free", title: "Shadow livre", speech: "livre" }];
      case "burst":
        return [{ atSec: at, kind: "burst", title: "Explosão", speech: "explosão" }];
      default:
        return [];
    }
  });
}
