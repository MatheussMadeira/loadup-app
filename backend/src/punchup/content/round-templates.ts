import type { RoundSegment, RoundTemplate } from './types';

/** Potência de tronco: um minuto por instrução, sem chamadas de combo. */
const TRUNK_SEGMENTS: RoundSegment[] = [
  {
    type: 'instruction',
    durationSec: 60,
    intensity: 2,
    text: 'Mãos para trás, gira o tronco',
    detail: 'A potência do golpe vem do quadril: gire quadril e ombros juntos, pés firmes no chão.',
    speech: 'mãos para trás, gira o tronco',
  },
  {
    type: 'lead',
    durationSec: 60,
    intensity: 2,
    text: 'Só a mão da frente',
    detail: 'Golpes livres com a mão da frente: jab, cruzado e uppercut, na cabeça e no corpo.',
    speech: 'só a mão da frente',
  },
  {
    type: 'rear',
    durationSec: 60,
    intensity: 2,
    text: 'Só a mão de trás',
    detail: 'Golpes livres com a mão de trás, girando o quadril e o pé de trás em cada golpe.',
    speech: 'só a mão de trás',
  },
];

/** Sombra com peso: golpes curtos e separados, 1 ou 2 ações, sem explosão. */
const WEIGHTED_SEGMENTS: RoundSegment[] = [
  {
    type: 'combo',
    durationSec: 180,
    intensity: 2,
    maxActions: 2,
    punchesOnly: true,
    cadence: { minSec: 4, maxSec: 5 },
    reminder: { speech: 'guarda alta', everySec: 20 },
    equipment: 'dumbbell',
    text: 'Halter leve: 0,5 a 2 kg',
    withoutText: 'Sem halter: os mesmos golpes, sem peso',
    detail:
      'Não estale o cotovelo no fim do golpe. Guarda sempre alta: é o ombro que treina resistência.',
  },
];

function coachTemplates(rest: number, suffix: string): RoundTemplate[] {
  const restLabel = rest === 60 ? '1:00' : '0:45';
  return [
    {
      id: `r3-trunk${suffix}`,
      name: `Potência de tronco · ${restLabel}`,
      note: 'Do treinador: 1:00 só girando o tronco, 1:00 só a mão da frente, 1:00 só a de trás.',
      segments: TRUNK_SEGMENTS,
      restBetweenRoundsSec: rest,
      source: 'treinador',
    },
    {
      id: `r3-weighted${suffix}`,
      name: `Sombra com peso · ${restLabel}`,
      note: 'Do treinador: halter leve (sem halter, sem peso), golpes curtos, guarda alta.',
      segments: WEIGHTED_SEGMENTS,
      restBetweenRoundsSec: rest,
      source: 'treinador',
    },
  ];
}

/**
 * Modelos de round. Os quatro "prontos" do editor (2:30 + 0:30, 30 s × 6,
 * Tabata 20/10, 3:00 livre) estão aqui, mais os formatos de cada nível.
 *
 * Fase P4: os rounds de shadow alternam blocos de 30–45 s (combo, footwork,
 * defesa e contra, shadow livre, explosão), sem nenhum round no mesmo
 * estímulo do começo ao fim; a corda troca de ritmo. As chamadas de cada
 * segmento saem da biblioteca (library.ts), sorteadas pelo motor do app;
 * combos fixos no segmento (combos) ainda valem e têm prioridade.
 */
export const ROUND_TEMPLATES: RoundTemplate[] = [
  // ── Iniciante: rounds de 2 min (formato das categorias de base) ──
  {
    id: 'r2-free',
    name: '2:00 livre · 1:00',
    note: 'Shadow livre com um bloco de footwork no meio.',
    segments: [
      { type: 'free', durationSec: 40, intensity: 1 },
      { type: 'footwork', durationSec: 40, intensity: 1 },
      { type: 'free', durationSec: 40, intensity: 1 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'r2-combo',
    name: '2:00 com combos · 1:00',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'footwork', durationSec: 40, intensity: 1 },
      { type: 'combo', durationSec: 40, intensity: 2 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'r2-combo-45',
    name: '2:00 com combos · 0:45',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'footwork', durationSec: 40, intensity: 1 },
      { type: 'combo', durationSec: 40, intensity: 2 },
    ],
    restBetweenRoundsSec: 45,
  },
  {
    id: 'r2-finish',
    name: '2:00 com 20 s finais rápidos · 1:00',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'footwork', durationSec: 30, intensity: 1 },
      { type: 'combo', durationSec: 30, intensity: 2 },
      { type: 'burst', durationSec: 20, intensity: 3 },
    ],
    restBetweenRoundsSec: 60,
  },
  // ── Corda ──
  {
    id: 'rope2',
    name: 'Corda 2:00 com trocas de ritmo · 1:00',
    note: '40 s no ritmo do round, 20 s rápido.',
    segments: [
      { type: 'free', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 20, intensity: 3 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'rope3',
    name: 'Corda 3:00 com trocas de ritmo · 1:00',
    note: '45 s no ritmo do round, 15 s rápido.',
    segments: [
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'burst', durationSec: 15, intensity: 3 },
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'burst', durationSec: 15, intensity: 3 },
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'burst', durationSec: 15, intensity: 3 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'rope3-45',
    name: 'Corda 3:00 com trocas de ritmo · 0:45',
    segments: [
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'burst', durationSec: 15, intensity: 3 },
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'burst', durationSec: 15, intensity: 3 },
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'burst', durationSec: 15, intensity: 3 },
    ],
    restBetweenRoundsSec: 45,
  },
  {
    id: 'rope3-interval',
    name: 'Corda intervalada 20/10 · 1:00',
    note: '20 s no máximo, 10 s leve, o round inteiro (plano Boxe em casa, round 4).',
    segments: [
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 10, intensity: 1 },
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 10, intensity: 1 },
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 10, intensity: 1 },
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 10, intensity: 1 },
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 10, intensity: 1 },
      { type: 'burst', durationSec: 20, intensity: 3 },
      { type: 'free', durationSec: 10, intensity: 1 },
    ],
    restBetweenRoundsSec: 60,
  },
  // ── Intermediário: 3 min (formato olímpico) ──
  {
    id: 'r3-free',
    name: '3:00 livre · 1:00',
    note: 'Shadow livre alternando com footwork.',
    segments: [
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'footwork', durationSec: 45, intensity: 2 },
      { type: 'free', durationSec: 45, intensity: 2 },
      { type: 'footwork', durationSec: 45, intensity: 2 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'r3-combo',
    name: '3:00 com combos · 1:00',
    segments: [
      { type: 'combo', durationSec: 45, intensity: 2 },
      { type: 'footwork', durationSec: 30, intensity: 2 },
      { type: 'defense', durationSec: 45, intensity: 2 },
      { type: 'combo', durationSec: 30, intensity: 2 },
      { type: 'free', durationSec: 30, intensity: 2 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'r3-combo-45',
    name: '3:00 com combos · 0:45',
    segments: [
      { type: 'combo', durationSec: 45, intensity: 2 },
      { type: 'footwork', durationSec: 30, intensity: 2 },
      { type: 'defense', durationSec: 45, intensity: 2 },
      { type: 'combo', durationSec: 30, intensity: 2 },
      { type: 'free', durationSec: 30, intensity: 2 },
    ],
    restBetweenRoundsSec: 45,
  },
  {
    id: 'r3-pressure',
    name: '2:30 + 0:30 explosão · 1:00',
    note: 'Pronto do editor. Plano Boxe em casa, round 6: volume alto e 30 s finais de retos rápidos.',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'footwork', durationSec: 30, intensity: 2 },
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'defense', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 30, intensity: 3 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'r3-pressure-45',
    name: '2:30 + 0:30 explosão · 0:45',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'footwork', durationSec: 30, intensity: 2 },
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'defense', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 30, intensity: 3 },
    ],
    restBetweenRoundsSec: 45,
  },
  // ── Avançado: mais densidade dentro do round ──
  {
    id: 'r3-3bursts',
    name: '3:00 com 3 explosões de 10 s · 1:00',
    note: 'Três explosões de 10 s entre combo, defesa e footwork: imita as trocas intensas de um round real.',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 10, intensity: 3 },
      { type: 'defense', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 10, intensity: 3 },
      { type: 'footwork', durationSec: 30, intensity: 2 },
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 10, intensity: 3 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'r3-3bursts-45',
    name: '3:00 com 3 explosões de 10 s · 0:45',
    segments: [
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 10, intensity: 3 },
      { type: 'defense', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 10, intensity: 3 },
      { type: 'footwork', durationSec: 30, intensity: 2 },
      { type: 'combo', durationSec: 40, intensity: 2 },
      { type: 'burst', durationSec: 10, intensity: 3 },
    ],
    restBetweenRoundsSec: 45,
  },
  // ── Do treinador (P5): no máximo um de cada por sessão, no Intermediário e no Avançado ──
  ...coachTemplates(60, ''),
  ...coachTemplates(45, '-45'),
  {
    id: 'sprint-30x6',
    name: '30 s × 6',
    note: 'Pronto do editor. 30 s forte, 30 s leve, 6 vezes: um "round" de 6 min no fim do shadow.',
    segments: [
      { type: 'burst', durationSec: 30, intensity: 3 },
      { type: 'free', durationSec: 30, intensity: 1 },
      { type: 'burst', durationSec: 30, intensity: 3 },
      { type: 'free', durationSec: 30, intensity: 1 },
      { type: 'burst', durationSec: 30, intensity: 3 },
      { type: 'free', durationSec: 30, intensity: 1 },
      { type: 'burst', durationSec: 30, intensity: 3 },
      { type: 'free', durationSec: 30, intensity: 1 },
      { type: 'burst', durationSec: 30, intensity: 3 },
      { type: 'free', durationSec: 30, intensity: 1 },
      { type: 'burst', durationSec: 30, intensity: 3 },
      { type: 'free', durationSec: 30, intensity: 1 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: 'tabata',
    name: 'Tabata 20/10',
    note: 'Pronto do editor. 8 × (20 s máximo + 10 s parado) = 4 min. Só no Avançado, na corda.',
    segments: Array.from({ length: 8 }, () => [
      { type: 'burst' as const, durationSec: 20, intensity: 3 as const },
      { type: 'rest' as const, durationSec: 10, intensity: 1 as const },
    ]).flat(),
    restBetweenRoundsSec: 60,
  },
];
