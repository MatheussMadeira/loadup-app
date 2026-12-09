import type {
  BlockItem,
  GlossaryEntry,
  PunchupContent,
  PunchupEquipment,
  PunchupLevel,
  PunchupSessionContent,
  RoundTemplate,
  SessionBlock,
} from "@/types/punchup";

/**
 * A sessão como vai ser feita, igual ao backend (punchup.logic resolveBlocks):
 * versão curta (o backend manda pronta em shortBlocks) e equipamento. Com
 * halter, os itens com `withDumbbell` trocam; sem corda, a corda vira
 * "corda imaginária".
 */
export function resolveBlocks(
  session: Pick<PunchupSessionContent, "blocks" | "shortBlocks">,
  options: { short?: boolean; equipment?: readonly PunchupEquipment[] } = {},
): SessionBlock[] {
  const equipment = options.equipment ?? ["rope"];
  const dumbbell = equipment.includes("dumbbell");
  const rope = equipment.includes("rope");
  const blocks = options.short ? session.shortBlocks : session.blocks;
  return blocks.map((block) => {
    const items = block.items?.map((item): BlockItem => {
      if (!dumbbell || !item.withDumbbell) {
        const rest: BlockItem = { ...item };
        delete rest.withDumbbell;
        return rest;
      }
      return { ...item.withDumbbell };
    });
    const out: SessionBlock = { ...block, ...(items && { items }) };
    if (block.kind === "rope" && !rope) {
      out.title = `${block.title} (corda imaginária)`;
      out.note = 'Sem corda: o mesmo ritmo com a "corda imaginária"; o duplo vira joelho alto rápido.';
    }
    return out;
  });
}

const SECONDS_PER_REP = 2;
const ITEM_TRANSITION_SEC = 10;
export const BLOCK_TRANSITION_SEC = 45;

/** "8", "6–8", "6/lado", "20 s", "3 min" → segundos (o mesmo cálculo do backend). */
export function itemSeconds(item: Pick<BlockItem, "target" | "durationSec">): number {
  if (item.durationSec) return item.durationSec;
  const perSide = /\/lado/.test(item.target);
  const reps = item.target.match(/(\d+)(?:[–-](\d+))?/);
  if (!reps) return 30;
  const n = Number(reps[2] ?? reps[1]);
  return n * SECONDS_PER_REP * (perSide ? 2 : 1);
}

export type TemplateMap = Map<string, RoundTemplate>;

export function templateMap(templates: readonly RoundTemplate[]): TemplateMap {
  return new Map(templates.map((t) => [t.id, t] as const));
}

export const roundDurationSec = (t: RoundTemplate) => t.segments.reduce((sum, s) => sum + s.durationSec, 0);
export const roundWorkSec = (t: RoundTemplate) =>
  t.segments.filter((s) => s.type !== "rest").reduce((sum, s) => sum + s.durationSec, 0);

/** Duração do bloco em segundos (para a linha do tempo proporcional do "Antes do treino"). */
export function blockSeconds(block: SessionBlock, templates: TemplateMap): number {
  if (block.rounds) {
    return block.rounds.reduce((sum, round, i) => {
      const t = templates.get(round.templateId);
      if (!t) return sum;
      return sum + roundDurationSec(t) + (i < block.rounds!.length - 1 ? t.restBetweenRoundsSec : 0);
    }, 0);
  }
  const items = block.items ?? [];
  const once = items.reduce((s, it) => s + itemSeconds(it), 0) + Math.max(0, items.length - 1) * ITEM_TRANSITION_SEC;
  const laps = block.kind === "circuit" ? (block.laps ?? 1) : 1;
  return once * laps + (laps - 1) * (block.restBetweenLapsSec ?? 0);
}

/** Trabalho (base do XP) de um bloco de itens: só o circuito conta, por volta feita. */
export function checklistWorkSec(block: SessionBlock, lapsDone: number): number {
  if (block.kind !== "circuit") return 0;
  const once = (block.items ?? []).reduce((s, it) => s + itemSeconds(it), 0);
  return once * lapsDone;
}

/** XP estimado no aparelho (offline), com a mesma regra do backend. */
export function estimateXp(
  rules: PunchupContent["xpRules"],
  input: { level: PunchupLevel; workSec: number; completedAll: boolean; short: boolean },
): number {
  const base = rules.sessionBase[input.level];
  const factor = !input.completedAll ? rules.partialFactor : input.short ? rules.shortFactor : 1;
  const work = Math.floor(Math.max(0, input.workSec) / 60) * rules.perWorkMinute;
  return Math.round(base * factor) + work;
}

export function glossaryName(glossary: readonly GlossaryEntry[], id: string): string {
  return glossary.find((g) => g.id === id)?.name ?? id;
}

export const BLOCK_LABEL: Record<SessionBlock["kind"], string> = {
  warmup: "Aquecimento",
  rope: "Corda",
  shadow: "Shadow",
  circuit: "Circuito",
  cooldown: "Desaquecimento",
};

export const LEVEL_LABEL: Record<PunchupLevel, string> = {
  beginner: "Iniciante",
  intermediate: "Intermediário",
  advanced: "Avançado",
};
