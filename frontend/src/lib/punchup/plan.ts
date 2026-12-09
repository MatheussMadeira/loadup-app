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
  input: { level: PunchupLevel; workSec: number; completedAll: boolean; short: boolean; partial?: boolean },
): number {
  const base = rules.sessionBase[input.level];
  // Igual ao backend: round pulado não é parcial; o fator cai só para quem encerra antes.
  const partial = input.partial ?? !input.completedAll;
  const factor = partial ? rules.partialFactor : input.short ? rules.shortFactor : 1;
  const work = Math.floor(Math.max(0, input.workSec) / 60) * rules.perWorkMinute;
  return Math.round(base * factor) + work;
}

/** XP do boxe na academia, igual ao backend: 1/min, mínimo 30, +15 se mais intenso, até 120 por dia. */
export function gymXp(durationMin: number, moreIntense: boolean): number {
  return Math.min(120, Math.max(30, durationMin) + (moreIntense ? 15 : 0));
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

/** Editor de round: aplica o modelo aos rounds de..até (índices) do bloco; o resto fica igual. */
export function applyTemplateToRounds(
  blocks: readonly SessionBlock[],
  blockIndex: number,
  from: number,
  to: number,
  templateId: string,
): SessionBlock[] {
  return blocks.map((b, i) =>
    i !== blockIndex || !b.rounds
      ? b
      : { ...b, rounds: b.rounds.map((r, k) => (k >= from && k <= to ? { ...r, templateId } : r)) },
  );
}

/** Id do modelo criado no editor (aceito pelo backend: a-z, 0-9 e hífen, até 40). */
export function editorTemplateId(slug: string, from: number, to: number): string {
  return `app-${slug}-${from + 1}-${to + 1}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40);
}

export const EDITOR_PRESETS: Array<{ id: string; label: string; segments: RoundTemplate["segments"]; rest: number }> = [
  // P4: blocos de 30–45 s alternando tipos; nenhum round no mesmo estímulo do começo ao fim.
  {
    id: "p-230",
    label: "2:30 + 0:30",
    segments: [
      { type: "combo", durationSec: 40, intensity: 2 },
      { type: "footwork", durationSec: 30, intensity: 2 },
      { type: "combo", durationSec: 40, intensity: 2 },
      { type: "defense", durationSec: 40, intensity: 2 },
      { type: "burst", durationSec: 30, intensity: 3 },
    ],
    rest: 60,
  },
  {
    id: "p-30x6",
    label: "30 s × 6",
    segments: Array.from({ length: 6 }, (_, i) => ({
      type: i % 2 ? ("burst" as const) : ("combo" as const),
      durationSec: 30,
      intensity: i % 2 ? (3 as const) : (2 as const),
    })),
    rest: 60,
  },
  {
    id: "p-tabata",
    label: "Tabata 20/10",
    segments: Array.from({ length: 16 }, (_, i) =>
      i % 2
        ? { type: "rest" as const, durationSec: 10, intensity: 1 as const }
        : { type: "burst" as const, durationSec: 20, intensity: 3 as const },
    ),
    rest: 60,
  },
  {
    id: "p-3free",
    label: "3:00 livre",
    segments: [
      { type: "free", durationSec: 45, intensity: 2 },
      { type: "footwork", durationSec: 45, intensity: 2 },
      { type: "free", durationSec: 45, intensity: 2 },
      { type: "footwork", durationSec: 45, intensity: 2 },
    ],
    rest: 60,
  },
  // P5 (treinador): mesmos segmentos dos modelos r3-trunk e r3-weighted do conteúdo.
  {
    id: "p-trunk",
    label: "Potência de tronco",
    segments: [
      {
        type: "instruction",
        durationSec: 60,
        intensity: 2,
        text: "Mãos para trás, gira o tronco",
        detail: "A potência do golpe vem do quadril: gire quadril e ombros juntos, pés firmes no chão.",
        speech: "mãos para trás, gira o tronco",
      },
      { type: "lead", durationSec: 60, intensity: 2, text: "Só a mão da frente", speech: "só a mão da frente" },
      { type: "rear", durationSec: 60, intensity: 2, text: "Só a mão de trás", speech: "só a mão de trás" },
    ],
    rest: 60,
  },
  {
    id: "p-weighted",
    label: "Sombra com peso",
    segments: [
      {
        type: "combo",
        durationSec: 180,
        intensity: 2,
        maxActions: 2,
        punchesOnly: true,
        cadence: { minSec: 4, maxSec: 5 },
        reminder: { speech: "guarda alta", everySec: 20 },
        equipment: "dumbbell",
        text: "Halter leve: 0,5 a 2 kg",
        withoutText: "Sem halter: os mesmos golpes, sem peso",
        detail: "Não estale o cotovelo no fim do golpe. Guarda sempre alta: é o ombro que treina resistência.",
      },
    ],
    rest: 60,
  },
];
