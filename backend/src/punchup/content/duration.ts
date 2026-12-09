import { ROUND_TEMPLATES } from './round-templates';
import type {
  BlockItem,
  PunchupSessionContent,
  RoundSpec,
  RoundTemplate,
  SessionBlock,
} from './types';

/**
 * Duração estimada das sessões e tempo de trabalho (base do XP). Rounds
 * somam os segmentos e os descansos entre eles; o descanso depois do
 * último round de um bloco não conta. Itens por repetição: 2 s por rep
 * (dobra quando é por lado), mais 10 s de troca entre itens.
 */

const SECONDS_PER_REP = 2;
const ITEM_TRANSITION_SEC = 10;
/** Troca entre blocos (posicionar o celular, pegar a corda). */
const BLOCK_TRANSITION_SEC = 30;

const templateById = new Map(ROUND_TEMPLATES.map((t) => [t.id, t] as const));

/** Busca de modelo de round: o padrão é o conteúdo base; o serviço passa a do usuário (com os ajustes). */
export type TemplateLookup = (id: string) => RoundTemplate;

export function templateOf(id: string): RoundTemplate {
  const t = templateById.get(id);
  if (!t) throw new Error(`Modelo de round inexistente: ${id}`);
  return t;
}

export const roundDurationSec = (t: RoundTemplate) =>
  t.segments.reduce((sum, s) => sum + s.durationSec, 0);

/** Segundos de trabalho do round: tudo menos os segmentos "rest" (Tabata). */
export const roundWorkSec = (t: RoundTemplate) =>
  t.segments.filter((s) => s.type !== 'rest').reduce((sum, s) => sum + s.durationSec, 0);

/** "8", "6–8", "6/lado", "20 s", "3 min" → segundos estimados. */
export function itemSeconds(item: Pick<BlockItem, 'target' | 'durationSec'>): number {
  if (item.durationSec) return item.durationSec;
  const perSide = /\/lado/.test(item.target);
  const reps = item.target.match(/(\d+)(?:[–-](\d+))?/);
  if (!reps) return 30;
  const n = Number(reps[2] ?? reps[1]);
  return n * SECONDS_PER_REP * (perSide ? 2 : 1);
}

function roundsSeconds(rounds: RoundSpec[], lookup: TemplateLookup) {
  let total = 0;
  let work = 0;
  rounds.forEach((round, i) => {
    const t = lookup(round.templateId);
    total += roundDurationSec(t);
    work += roundWorkSec(t);
    if (i < rounds.length - 1) total += t.restBetweenRoundsSec;
  });
  return { total, work };
}

function itemsSeconds(items: BlockItem[]) {
  const work = items.reduce((sum, it) => sum + itemSeconds(it), 0);
  return { total: work + Math.max(0, items.length - 1) * ITEM_TRANSITION_SEC, work };
}

export function blockSeconds(
  block: SessionBlock,
  lookup: TemplateLookup = templateOf,
): { total: number; work: number } {
  if (block.rounds) return roundsSeconds(block.rounds, lookup);
  const once = itemsSeconds(block.items ?? []);
  if (block.kind !== 'circuit') {
    // Aquecimento e desaquecimento: contam como duração, não como trabalho.
    return { total: once.total, work: 0 };
  }
  const laps = block.laps ?? 1;
  return {
    total: once.total * laps + (laps - 1) * (block.restBetweenLapsSec ?? 0),
    work: once.work * laps,
  };
}

/** Aquecimento e desaquecimento da versão curta (5 + 3 min). */
export const SHORT_WARMUP: SessionBlock = {
  kind: 'warmup',
  title: 'Aquecimento',
  items: [
    { exerciseId: 'ex-rope-easy', target: '2 min', durationSec: 120 },
    { exerciseId: 'ex-mobility', target: '2 min', durationSec: 120 },
    { exerciseId: 'ex-shadow-easy', target: '1 min', durationSec: 60 },
  ],
};
export const SHORT_COOLDOWN: SessionBlock = {
  kind: 'cooldown',
  title: 'Desaquecimento',
  items: [
    { exerciseId: 'ex-stretch', target: '2 min', durationSec: 120 },
    { exerciseId: 'ex-breathing', target: '1 min', durationSec: 60 },
  ],
};

/** Blocos da versão curta: aquecimento curto, N rounds de corda, rounds escolhidos de shadow, sem circuito. */
export function shortBlocks(session: PunchupSessionContent): SessionBlock[] {
  const rope = session.blocks.find((b) => b.kind === 'rope');
  const shadow = session.blocks.find((b) => b.kind === 'shadow');
  const blocks: SessionBlock[] = [SHORT_WARMUP];
  if (rope?.rounds && session.short.ropeRounds > 0) {
    blocks.push({ ...rope, rounds: rope.rounds.slice(0, session.short.ropeRounds) });
  }
  if (shadow?.rounds) {
    blocks.push({
      ...shadow,
      rounds: session.short.shadowRoundIndexes.map((i) => shadow.rounds![i]),
    });
  }
  blocks.push(SHORT_COOLDOWN);
  return blocks;
}

export interface SessionEstimate {
  totalSec: number;
  workSec: number;
  shadowRounds: number;
}

export function estimateBlocks(
  blocks: SessionBlock[],
  lookup: TemplateLookup = templateOf,
): SessionEstimate {
  let totalSec = 0;
  let workSec = 0;
  for (const b of blocks) {
    const s = blockSeconds(b, lookup);
    totalSec += s.total;
    workSec += s.work;
  }
  totalSec += Math.max(0, blocks.length - 1) * BLOCK_TRANSITION_SEC;
  const shadowRounds = blocks
    .filter((b) => b.kind === 'shadow')
    .reduce((n, b) => n + (b.rounds?.length ?? 0), 0);
  return { totalSec, workSec, shadowRounds };
}

export const estimateSession = (session: PunchupSessionContent, lookup?: TemplateLookup) =>
  estimateBlocks(session.blocks, lookup);
export const estimateShort = (session: PunchupSessionContent, lookup?: TemplateLookup) =>
  estimateBlocks(shortBlocks(session), lookup);
