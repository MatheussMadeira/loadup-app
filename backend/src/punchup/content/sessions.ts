import { mobilityItems, stretchItems } from './mobility';
import type { BlockItem, PunchupSessionContent, RoundSpec, SessionBlock } from './types';

/**
 * Sessões do PunchUp por nível (6–8 por nível + a prova). Fonte: o plano
 * Boxe_em_casa.html (base do Intermediário 1, sem mudanças) e a metodologia
 * em docs/punchup-metodologia.md. Progressão dentro do nível: uma mudança
 * por vez (+1 round de shadow OU −15 s de descanso), como no plano.
 */

// ─────────── Blocos reaproveitados ───────────

const warmup = (level: 'beginner' | 'intermediate' | 'advanced'): SessionBlock => ({
  kind: 'warmup',
  title: 'Aquecimento',
  items:
    level === 'beginner'
      ? [
          { exerciseId: 'ex-rope-easy', target: '2 min', durationSec: 120 },
          ...mobilityItems(),
          { exerciseId: 'ex-shadow-easy', target: '2 min', durationSec: 120 },
        ]
      : level === 'intermediate'
        ? [
            { exerciseId: 'ex-rope-easy', target: '3 min', durationSec: 180 },
            ...mobilityItems(),
            { exerciseId: 'ex-shadow-easy', target: '2 min', durationSec: 120 },
          ]
        : [
            { exerciseId: 'ex-rope-easy', target: '3 min', durationSec: 180 },
            ...mobilityItems(),
            { exerciseId: 'ex-footwork', target: '2 min', durationSec: 120 },
            { exerciseId: 'ex-shadow-easy', target: '2 min', durationSec: 120 },
          ],
});

const cooldown: SessionBlock = {
  kind: 'cooldown',
  title: 'Desaquecimento',
  items: [
    { exerciseId: 'ex-shadow-easy', target: '1 min', durationSec: 60, note: 'Shadow bem leve.' },
    ...stretchItems(15),
    { exerciseId: 'ex-breathing', target: '1 min', durationSec: 60 },
  ],
};

const ropeBeginner: SessionBlock = {
  kind: 'rope',
  title: 'Corda',
  rounds: [
    { title: 'Pulo básico', cues: 'Ritmo constante, respiração pelo nariz.', templateId: 'rope2' },
    {
      title: 'Boxer skip',
      cues: 'Aprendendo a trocar o peso de um pé para o outro. Errou, volte ao básico.',
      templateId: 'rope2',
    },
    { title: 'Pulo básico', cues: 'Solto e leve, na ponta dos pés.', templateId: 'rope2' },
  ],
  note: 'Sem corda: o mesmo ritmo com "corda imaginária".',
};

const ropeIntermediate: SessionBlock = {
  kind: 'rope',
  title: 'Corda',
  rounds: [
    { title: 'Pulo básico', cues: 'Ritmo constante, respiração pelo nariz.', templateId: 'rope3' },
    {
      title: 'Boxer skip',
      cues: 'Trocando o peso de um pé para o outro, ombros relaxados.',
      templateId: 'rope3',
    },
    {
      title: 'Variações',
      cues: 'Pés alternados (corridinha), lado a lado, frente e trás.',
      templateId: 'rope3',
    },
    {
      title: 'Intervalado',
      cues: '20 s no máximo, 10 s leve, repetido o round inteiro.',
      templateId: 'rope3-interval',
    },
  ],
  note: 'Panturrilha cansada do agachamento? Faça só 3 rounds. Sem corda: "corda imaginária".',
};

const ropeAdvanced = (finisher: 'interval' | 'tabata'): SessionBlock => ({
  kind: 'rope',
  title: 'Corda',
  rounds: [
    {
      title: 'Skip e variações',
      cues: 'Boxer skip, corridinha, lado a lado, joelho alto.',
      templateId: 'rope3-45',
    },
    {
      title: 'Duplo e cruzado',
      cues: 'Duplos e cruzados intercalados com o skip.',
      templateId: 'rope3-45',
    },
    finisher === 'tabata'
      ? { title: 'Tabata', cues: '8 × 20 s no máximo + 10 s parado.', templateId: 'tabata' }
      : {
          title: 'Intervalado',
          cues: '20 s no máximo, 10 s leve, o round inteiro.',
          templateId: 'rope3-interval',
        },
  ],
  note: 'Sem corda: "corda imaginária" (o duplo vira joelho alto rápido).',
});

const item = (exerciseId: string, target: string, extra: Partial<BlockItem> = {}): BlockItem => ({
  exerciseId,
  target,
  ...extra,
});

const circuitBeginner: SessionBlock = {
  kind: 'circuit',
  title: 'Circuito',
  laps: 2,
  restBetweenLapsSec: 60,
  items: [
    item('ex-squat-guard', '10', { withDumbbell: { exerciseId: 'ex-goblet-squat', target: '10' } }),
    item('ex-pushup', '6–8', { note: 'Joelhos apoiados, se precisar.' }),
    item('ex-fast-punches', '15 s', { durationSec: 15 }),
    item('ex-plank', '20 s', { durationSec: 20 }),
    item('ex-dead-bug', '6/lado'),
    item('ex-glute-bridge', '10'),
  ],
  note: 'Semana pesada? O circuito é a primeira coisa a cortar.',
};

/** O circuito do plano Boxe em casa. */
const circuitIntermediateA: SessionBlock = {
  kind: 'circuit',
  title: 'Circuito de boxe',
  laps: 3,
  restBetweenLapsSec: 60,
  items: [
    item('ex-sprawl', '8', { note: 'Descer até o chão e voltar para a guarda.' }),
    item('ex-t-pushup', '6/lado'),
    item('ex-fast-punches', '20 s', { durationSec: 20, note: 'Socos curtos e rápidos.' }),
    item('ex-plank-tap', '10/lado'),
    item('ex-dead-bug', '8/lado'),
    item('ex-russian-twist', '12/lado', {
      note: 'Girando o tronco, não só os braços.',
      withDumbbell: { exerciseId: 'ex-russian-twist-db', target: '10/lado' },
    }),
  ],
  note: 'Semana pesada? Este circuito é a primeira coisa a cortar, como o circuito do treino C.',
};

const circuitIntermediateB: SessionBlock = {
  kind: 'circuit',
  title: 'Circuito de boxe',
  laps: 3,
  restBetweenLapsSec: 60,
  items: [
    item('ex-sprawl', '8'),
    item('ex-pushup', '10'),
    item('ex-fast-punches', '20 s', { durationSec: 20 }),
    item('ex-mountain-climber', '20 s', { durationSec: 20 }),
    item('ex-hollow-hold', '20 s', { durationSec: 20 }),
    item('ex-lunge', '8/lado', { withDumbbell: { exerciseId: 'ex-lunge-db', target: '8/lado' } }),
  ],
  note: 'Semana pesada? Este circuito é a primeira coisa a cortar.',
};

const circuitAdvanced: SessionBlock = {
  kind: 'circuit',
  title: 'Circuito de boxe',
  laps: 3,
  restBetweenLapsSec: 45,
  items: [
    item('ex-sprawl-12', '8'),
    item('ex-explosive-pushup', '6'),
    item('ex-fast-punches', '30 s', { durationSec: 30 }),
    item('ex-mountain-climber', '30 s', { durationSec: 30 }),
    item('ex-plank-tap', '12/lado', {
      withDumbbell: { exerciseId: 'ex-renegade-row', target: '8/lado' },
    }),
    item('ex-hollow-hold', '30 s', { durationSec: 30 }),
  ],
  note: 'Semana pesada? Este circuito é a primeira coisa a cortar.',
};

const shadow = (rounds: RoundSpec[], note?: string): SessionBlock => ({
  kind: 'shadow',
  title: 'Shadowboxing',
  rounds,
  note: note ?? 'Trabalhe com intenção, como se tivesse alguém na sua frente.',
});

const r = (title: string, cues: string, templateId: string, combos?: string[]): RoundSpec => ({
  title,
  cues,
  templateId,
  ...(combos && { combos }),
});

// ─────────── Rounds do plano Boxe em casa (Intermediário) ───────────

const BEC = {
  jab: (t = 'r3-combo') =>
    r(
      'Jab e footwork',
      'Jab simples, duplo e triplo. Entrar, sair, girar para os dois lados. Nunca cruzar os pés.',
      t,
      ['1', '1-1', '1-1-1'],
    ),
  angle: (t = 'r3-combo') =>
    r(
      '1-2 + ângulo',
      'Jab-direto e sair em ângulo (pivô ou passo lateral). Nunca sair em linha reta para trás.',
      t,
      ['1-2', '1-2-pivot', '1-2-step'],
    ),
  body: (t = 'r3-combo') =>
    r(
      'Corpo e cabeça',
      'Jab no corpo, direto na cabeça. 1-2-3 no corpo. Abaixar com as pernas, não com a cintura.',
      t,
      ['1b-2', '1-2-3b'],
    ),
  defense: (t = 'r3-combo') =>
    r(
      'Defesa e contra',
      'Slip e direto. Roll e cruzado. Bloqueio e 2-3. A cada golpe que você solta, imagine uma resposta.',
      t,
      ['slip-2', 'roll-3', 'block-2-3'],
    ),
  combos: (t = 'r3-combo') =>
    r('Combinações', 'Sequências de 4 a 6 golpes. Termine sempre saindo da linha.', t, [
      '1-2-3-2',
      '1-1-2-3-2-5',
    ]),
  pressure: (t = 'r3-pressure') =>
    r(
      'Pressão',
      '2:30 de volume alto, andando para frente. Nos últimos 30 s, golpes retos rápidos sem parar.',
      t,
      ['1-2', '1-1-2'],
    ),
};

// ─────────── Iniciante ───────────

const BEGINNER: PunchupSessionContent[] = [
  {
    slug: 'beg-1',
    level: 'beginner',
    order: 1,
    isTest: false,
    title: 'Guarda e jab',
    theme: 'Base, guarda e o jab',
    coachNote:
      'Hoje é só base: pés na largura dos ombros, mãos no queixo e o jab voltando pelo mesmo caminho. Devagar e certo.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('Base e footwork', 'Entrar, sair e girar sem cruzar os pés. Guarda alta.', 'r2-free'),
        r('Jab parado', 'Jab simples e duplo, voltando à guarda.', 'r2-combo', ['1', '1-1']),
        r('Jab andando', 'Jab entrando e passo lateral. Nunca cruzar os pés.', 'r2-combo', [
          '1',
          '1-1',
          'step-1',
        ]),
        r('Livre leve', 'Jab e movimento à vontade, a 60%.', 'r2-free'),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 2, 3], keepCircuit: false },
  },
  {
    slug: 'beg-2',
    level: 'beginner',
    order: 2,
    isTest: false,
    title: 'O direto',
    theme: 'Jab-direto e a força do chão',
    coachNote: 'O direto nasce no pé de trás: gire o pé e o quadril. Depois do 1-2, saia da linha.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('Jab e footwork', 'Jab simples e duplo, entrando e saindo.', 'r2-combo', ['1', '1-1']),
        r('1-2 parado', 'Gire o pé de trás no direto. Mãos voltam ao queixo.', 'r2-combo', [
          '1-2',
          '1-1-2',
        ]),
        r('1-2 e sair', 'Jab-direto e sair em ângulo ou com passo lateral.', 'r2-combo', [
          '1-2-angle',
          '1-2-step',
        ]),
        r('Livre', 'Jab, direto e movimento, a 60–70%.', 'r2-free'),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 2, 3], keepCircuit: false },
  },
  {
    slug: 'beg-3',
    level: 'beginner',
    order: 3,
    isTest: false,
    title: 'O cruzado',
    theme: 'Cruzado da frente e o primeiro golpe no corpo',
    coachNote: 'Mais um round hoje. No cruzado, cotovelo na altura do punho e o pé da frente gira.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('Jab e direto', 'Revisão: 1 e 1-2 com a guarda alta.', 'r2-combo', ['1', '1-2']),
        r('Cruzado', 'Cruzado curto, cotovelo alto, pé da frente gira.', 'r2-combo', ['3', '1-3']),
        r('1-2-3', 'Os três primeiros golpes em sequência.', 'r2-combo', ['1-2-3', '2-3']),
        r(
          'Corpo e cabeça',
          'Abaixar com as pernas para o golpe no corpo, não com a cintura.',
          'r2-combo',
          ['1b-2', '1-2-3b'],
        ),
        r('Livre', 'Use o que aprendeu, a 70%.', 'r2-free'),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 2, 3], keepCircuit: false },
  },
  {
    slug: 'beg-4',
    level: 'beginner',
    order: 4,
    isTest: false,
    title: 'Defesa básica',
    theme: 'Bloqueio, slip e passo lateral',
    coachNote:
      'Boxe é bater sem apanhar. A cada golpe que você solta, imagine a resposta e defenda.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('Bloqueio', 'Bloqueie com a luva colada na cabeça e responda.', 'r2-combo', [
          'block-2',
          'block-1-2',
        ]),
        r('Slip', 'Esquiva curta, só o suficiente para o golpe passar.', 'r2-combo', [
          'slip',
          'slip-2',
        ]),
        r('Slip e contra', 'Golpeie, esquive e contra-ataque.', 'r2-combo', [
          '1-slip-2',
          'slip-2-3',
        ]),
        r('Passo lateral', 'Sair da linha sem cruzar os pés.', 'r2-combo', [
          '1-2-step',
          'step-1-2',
        ]),
        r('Livre com defesa', 'Ataque e defesa misturados, a 70%.', 'r2-free'),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 2, 3], keepCircuit: false },
  },
  {
    slug: 'beg-5',
    level: 'beginner',
    order: 5,
    isTest: false,
    title: 'Uppercuts',
    theme: 'Uppercuts e a curta distância',
    coachNote: 'Descanso de 45 s a partir de hoje. Uppercut curto, subindo com as pernas.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('Revisão 1-2-3', 'Jab, direto e cruzado com a guarda alta.', 'r2-combo-45', [
          '1-2-3',
          '1-2',
        ]),
        r('Uppercut', 'Flexione as pernas e suba com elas.', 'r2-combo-45', ['5', '6', '5-2']),
        r('Curta distância', 'Golpes curtos, cotovelos perto do corpo.', 'r2-combo-45', [
          '6-3',
          '5-6',
        ]),
        r('Do longe ao perto', 'Entre com o jab, termine na curta.', 'r2-combo-45', [
          '1-2-5-2',
          '1-6-3',
        ]),
        r('Livre', 'Todos os golpes, a 70%.', 'r2-free'),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 2, 3], keepCircuit: false },
  },
  {
    slug: 'beg-6',
    level: 'beginner',
    order: 6,
    isTest: false,
    title: 'Juntando tudo',
    theme: 'Combinações, roll e o primeiro final forte',
    coachNote:
      'Último antes da prova. No round final, 20 s de retos rápidos: mantenha a guarda mesmo cansado.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('1-2-3-2', 'Quatro golpes, saindo da linha no fim.', 'r2-combo-45', ['1-2-3-2', '1-1-2']),
        r('Defesa e contra', 'Slip e bloqueio com resposta.', 'r2-combo-45', [
          'slip-2-3',
          'block-3-2',
        ]),
        r('Roll', 'Passe por baixo do cruzado imaginário, dobrando os joelhos.', 'r2-combo-45', [
          'roll',
          '3-roll-3',
        ]),
        r('Combinações', 'Varie as sequências e termine em ângulo.', 'r2-combo-45', [
          '1-2-3-2',
          '1-6-3-2',
          '1-2-5-2',
        ]),
        r('Último round', '1:40 de combos e 20 s finais de retos rápidos.', 'r2-finish', [
          '1-2',
          '1-2-3',
        ]),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 3, 4], keepCircuit: false },
  },
  {
    slug: 'beg-test',
    level: 'beginner',
    order: 7,
    isTest: true,
    title: 'Prova do Iniciante',
    theme: 'Todos os temas do nível, sem parar',
    coachNote:
      'Para passar: completar todos os rounds, sem dor, com técnica 6 ou mais na sua avaliação.',
    blocks: [
      warmup('beginner'),
      ropeBeginner,
      shadow([
        r('Jab e footwork', 'Jab simples, duplo e passo lateral.', 'r2-combo-45', [
          '1',
          '1-1',
          'step-1',
        ]),
        r('1-2 e ângulo', 'Jab-direto e sair da linha.', 'r2-combo-45', ['1-2', '1-2-angle']),
        r('Corpo e cabeça', '1-2-3 com golpes no corpo.', 'r2-combo-45', [
          '1-2-3',
          '1b-2',
          '1-2-3b',
        ]),
        r('Defesa e contra', 'Bloqueio, slip e roll com resposta.', 'r2-combo-45', [
          'block-2',
          'slip-2-3',
          'roll-3',
        ]),
        r('Final', 'Combinações e 20 s finais de retos rápidos.', 'r2-finish', [
          '1-2-3-2',
          '1-2-5-2',
        ]),
      ]),
      circuitBeginner,
      cooldown,
    ],
    short: { ropeRounds: 2, shadowRoundIndexes: [0, 1, 2, 3], keepCircuit: false },
  },
];

// ─────────── Intermediário (base: Boxe em casa) ───────────

const INTERMEDIATE: PunchupSessionContent[] = [
  {
    slug: 'int-1',
    level: 'intermediate',
    order: 1,
    isTest: false,
    title: 'Boxe em casa',
    theme: 'O plano base: 6 rounds de 3 min',
    coachNote:
      'Guarda: a mão volta pelo mesmo caminho por onde saiu, queixo baixo. Solte o ar curto a cada golpe ("tss").',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([BEC.jab(), BEC.angle(), BEC.body(), BEC.defense(), BEC.combos(), BEC.pressure()]),
      circuitIntermediateA,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 4], keepCircuit: false },
  },
  {
    slug: 'int-2',
    level: 'intermediate',
    order: 2,
    isTest: false,
    title: 'Ataque ao corpo',
    theme: 'Mudança de nível e golpes no corpo',
    coachNote:
      'No corpo, abaixe com as pernas e volte com a guarda alta. Cabeça fora da linha ao subir.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        BEC.jab(),
        r('Corpo e cabeça', 'Desça com as pernas, suba com o golpe na cabeça.', 'r3-combo', [
          '1b-2',
          '2b-3',
          '1-2-3b-2',
        ]),
        r('Ataque ao corpo', 'Cruzado no corpo e na cabeça, sem baixar a guarda.', 'r3-combo', [
          '3b-3',
          '1-2b-3',
        ]),
        r('Defesa e contra no corpo', 'Esquive e responda no corpo.', 'r3-combo', [
          'slip-2b',
          'roll-3b-3',
        ]),
        r('Combinações', 'Misture cabeça e corpo. Termine saindo da linha.', 'r3-combo', [
          '1-2-3b-3-2',
          '1-1-2b-3',
        ]),
        BEC.pressure(),
      ]),
      circuitIntermediateB,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 4], keepCircuit: false },
  },
  {
    slug: 'int-3',
    level: 'intermediate',
    order: 3,
    isTest: false,
    title: 'Ângulos',
    theme: 'Pivô, passo lateral e sair da linha',
    coachNote: 'Nunca recue em linha reta. Golpeie e saia para o lado.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        BEC.jab(),
        r('1-2 + pivô', 'Jab-direto e pivô sobre o pé da frente.', 'r3-combo', [
          '1-2-pivot',
          '1-2-3-pivot',
        ]),
        r('Passo lateral e golpe', 'Saia para o lado e ataque do novo ângulo.', 'r3-combo', [
          'step-1-2',
          'step-3-2',
        ]),
        r('Defesa e saída', 'Defenda e saia da linha.', 'r3-combo', [
          'slip-2-angle',
          'roll-3-step',
        ]),
        r('Combinações com ângulo', 'Sequências longas terminando em ângulo.', 'r3-combo', [
          '1-2-3-2-angle',
          '1-6-3-2-pivot',
        ]),
        BEC.pressure(),
      ]),
      circuitIntermediateA,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 4], keepCircuit: false },
  },
  {
    slug: 'int-4',
    level: 'intermediate',
    order: 4,
    isTest: false,
    title: 'Contra-ataque',
    theme: '7 rounds: defesa que vira ataque',
    coachNote: 'Mais um round de shadow (7). Cada defesa termina em golpe.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        BEC.jab(),
        BEC.angle(),
        r('Slip e contra', 'Esquiva curta e resposta imediata.', 'r3-combo', [
          'slip-2-3',
          'slip-slip-2',
        ]),
        r('Roll e contra', 'Passe por baixo e responda do outro lado.', 'r3-combo', [
          'roll-3-2',
          '3-roll-3-2',
        ]),
        r('Bloqueio e contra', 'Bloqueie e responda com dois golpes.', 'r3-combo', [
          'block-2-3',
          'block-3-6-3',
        ]),
        BEC.combos(),
        BEC.pressure(),
      ]),
      circuitIntermediateB,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 2, 5], keepCircuit: false },
  },
  {
    slug: 'int-5',
    level: 'intermediate',
    order: 5,
    isTest: false,
    title: 'Ritmo',
    theme: 'Mudar o ritmo e combinações longas',
    coachNote:
      'Varie a velocidade: dois golpes lentos, um rápido. O adversário não pode adivinhar o tempo.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        r('Ritmo no jab', 'Jab duplo e triplo mudando a velocidade.', 'r3-combo', [
          '1-1',
          '1-1-1',
          '1-1-2',
        ]),
        r('Mudança de nível', 'Cabeça e corpo trocando a altura.', 'r3-combo', ['1-2b', '1b-2-3']),
        BEC.angle(),
        BEC.defense(),
        r('Combinações longas', '5 a 6 golpes, terminando fora da linha.', 'r3-combo', [
          '1-2-3-2-5-2',
          '1-1-2-3-4',
        ]),
        BEC.body(),
        BEC.pressure(),
      ]),
      circuitIntermediateA,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 2, 3, 4], keepCircuit: false },
  },
  {
    slug: 'int-6',
    level: 'intermediate',
    order: 6,
    isTest: false,
    title: 'Descanso curto',
    theme: '7 rounds com 45 s de descanso',
    coachNote:
      'Descanso de 45 s a partir de hoje. Respire pelo nariz no descanso e recomece com a guarda alta.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        BEC.jab('r3-combo-45'),
        BEC.angle('r3-combo-45'),
        BEC.body('r3-combo-45'),
        BEC.defense('r3-combo-45'),
        BEC.combos('r3-combo-45'),
        r('Contra em ângulo', 'Defenda, responda e saia para o lado.', 'r3-combo-45', [
          'slip-2-pivot',
          'roll-3-2-step',
        ]),
        BEC.pressure('r3-pressure-45'),
      ]),
      circuitIntermediateB,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 4], keepCircuit: false },
  },
  {
    slug: 'int-7',
    level: 'intermediate',
    order: 7,
    isTest: false,
    title: 'Rounds de campeonato',
    theme: '8 rounds com 45 s',
    coachNote:
      'Oito rounds: o volume da prova. Distribua o esforço e guarde energia para o último.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        BEC.jab('r3-combo-45'),
        BEC.angle('r3-combo-45'),
        BEC.body('r3-combo-45'),
        BEC.defense('r3-combo-45'),
        r('Contra-ataque', 'Toda defesa termina em golpe.', 'r3-combo-45', [
          'slip-2-3',
          'roll-3-2',
          'block-2-3',
        ]),
        BEC.combos('r3-combo-45'),
        r('Ritmo', 'Mude a velocidade das sequências.', 'r3-combo-45', ['1-1-2', '1-2-3b-2']),
        BEC.pressure('r3-pressure-45'),
      ]),
      circuitIntermediateA,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 5], keepCircuit: false },
  },
  {
    slug: 'int-test',
    level: 'intermediate',
    order: 8,
    isTest: true,
    title: 'Prova do Intermediário',
    theme: '8 × 3:00 com 45 s e o circuito completo',
    coachNote:
      'Para passar: todos os rounds e as 3 voltas do circuito, sem dor, técnica 6 ou mais e fôlego 5 ou mais.',
    blocks: [
      warmup('intermediate'),
      ropeIntermediate,
      shadow([
        BEC.jab('r3-combo-45'),
        BEC.angle('r3-combo-45'),
        BEC.body('r3-combo-45'),
        BEC.defense('r3-combo-45'),
        r('Contra-ataque', 'Toda defesa termina em golpe.', 'r3-combo-45', [
          'slip-2-3',
          'roll-3-2',
        ]),
        BEC.combos('r3-combo-45'),
        r('Combinações longas', '5 a 6 golpes, terminando fora da linha.', 'r3-combo-45', [
          '1-2-3-2-5-2',
          '1-1-2-3-4',
        ]),
        BEC.pressure('r3-pressure-45'),
      ]),
      circuitIntermediateA,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 5], keepCircuit: false },
  },
];

// ─────────── Avançado: densidade ───────────

const ADV = {
  jab: (t: string) =>
    r('Jab e pressão de pernas', 'Jab em todas as distâncias, pressionando com os pés.', t, [
      '1',
      '1-1',
      '1-1-2',
    ]),
  angle: (t: string) =>
    r('Ângulos', 'Ataque e saia: pivô ou passo lateral em toda sequência.', t, [
      '1-2-pivot',
      'step-1-2-3',
      '1-2-3-angle',
    ]),
  body: (t: string) =>
    r('Corpo e cabeça', 'Troque de nível sem avisar.', t, ['1-2b-3', '3b-3-2', '1b-2-3b-2']),
  counter: (t: string) =>
    r('Contra-ataque', 'Defesa e resposta de 2 a 3 golpes.', t, [
      'slip-2-3-2',
      'roll-3-2-3',
      'block-2-3b-3',
    ]),
  long: (t: string) =>
    r('Combinações longas', '5 a 6 golpes, misturando cabeça e corpo.', t, [
      '1-2-3b-3-2-5',
      '1-1-2-3-4-angle',
    ]),
  rhythm: (t: string) =>
    r('Ritmo e fintas', 'Finta de jab, mude o tempo, ataque.', t, ['1-1-2', '1-2-5-2-3']),
  inside: (t: string) =>
    r('Curta distância', 'Uppercuts e cruzados curtos, cabeça fora da linha.', t, [
      '5-6-3',
      '6-3-2',
      '3b-5-6',
    ]),
  pressure: (t: string) =>
    r('Pressão', 'Volume alto andando para frente, explosão nos segmentos fortes.', t, [
      '1-2',
      '1-1-2',
      '1-2-3-2',
    ]),
  champ: (t: string) =>
    r(
      'Round de campeonato',
      'Livre: o que você faria numa luta. Explosões quando o celular pedir.',
      t,
      ['1-2-3-2', 'slip-2-3', '1-2b-3'],
    ),
};

const sprintFinisher: RoundSpec = r(
  'Sprint 30 × 6',
  '30 s de retos rápidos no máximo, 30 s de footwork leve.',
  'sprint-30x6',
  ['1-2', '1-2-1-2'],
);

const ADVANCED: PunchupSessionContent[] = [
  {
    slug: 'adv-1',
    level: 'advanced',
    order: 1,
    isTest: false,
    title: 'Densidade',
    theme: '8 rounds com explosão final de 30 s',
    coachNote:
      'Todo round termina com 30 s de explosão. Segure a técnica quando cansar: guarda alta, base firme.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('interval'),
      shadow([
        ADV.jab('r3-pressure'),
        ADV.angle('r3-pressure'),
        ADV.body('r3-pressure'),
        ADV.counter('r3-pressure'),
        ADV.long('r3-pressure'),
        ADV.inside('r3-pressure'),
        ADV.rhythm('r3-pressure'),
        ADV.pressure('r3-pressure'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 3, 4, 7], keepCircuit: false },
  },
  {
    slug: 'adv-2',
    level: 'advanced',
    order: 2,
    isTest: false,
    title: 'Trocas',
    theme: 'Alternando explosão final e três explosões curtas',
    coachNote:
      'Nos rounds com três explosões, cada uma é uma troca de golpes: entre, exploda e saia.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('interval'),
      shadow([
        ADV.jab('r3-pressure'),
        ADV.angle('r3-3bursts'),
        ADV.body('r3-pressure'),
        ADV.counter('r3-3bursts'),
        ADV.long('r3-pressure'),
        ADV.inside('r3-3bursts'),
        ADV.rhythm('r3-pressure'),
        ADV.champ('r3-3bursts'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 1, 3, 7], keepCircuit: false },
  },
  {
    slug: 'adv-3',
    level: 'advanced',
    order: 3,
    isTest: false,
    title: 'Três explosões',
    theme: '8 rounds com explosões aos 0:50, 1:50 e 2:50',
    coachNote:
      'Três explosões em todos os rounds. A recuperação acontece dentro do round, no ritmo moderado.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('interval'),
      shadow([
        ADV.jab('r3-3bursts'),
        ADV.angle('r3-3bursts'),
        ADV.body('r3-3bursts'),
        ADV.counter('r3-3bursts'),
        ADV.long('r3-3bursts'),
        ADV.inside('r3-3bursts'),
        ADV.rhythm('r3-3bursts'),
        ADV.champ('r3-3bursts'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 3, 4, 7], keepCircuit: false },
  },
  {
    slug: 'adv-4',
    level: 'advanced',
    order: 4,
    isTest: false,
    title: 'Sprint',
    theme: '7 rounds + sprint 30 × 6 (8 no total) e Tabata na corda',
    coachNote:
      'Novidade: Tabata na corda e um sprint de 30 × 6 como oitavo round do shadow. Só retos rápidos no sprint.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('tabata'),
      shadow([
        ADV.jab('r3-3bursts'),
        ADV.angle('r3-3bursts'),
        ADV.body('r3-3bursts'),
        ADV.counter('r3-3bursts'),
        ADV.long('r3-3bursts'),
        ADV.inside('r3-3bursts'),
        ADV.champ('r3-3bursts'),
        sprintFinisher,
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 3, 4, 6], keepCircuit: false },
  },
  {
    slug: 'adv-5',
    level: 'advanced',
    order: 5,
    isTest: false,
    title: 'Pressão',
    theme: '8 rounds com três explosões, fechando em pressão',
    coachNote: 'Sem o sprint hoje: o último round é de pressão, volume alto andando para frente.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('tabata'),
      shadow([
        ADV.jab('r3-3bursts'),
        ADV.angle('r3-3bursts'),
        ADV.body('r3-3bursts'),
        ADV.counter('r3-3bursts'),
        ADV.long('r3-3bursts'),
        ADV.inside('r3-3bursts'),
        ADV.pressure('r3-3bursts'),
        ADV.champ('r3-3bursts'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 3, 4, 7], keepCircuit: false },
  },
  {
    slug: 'adv-6',
    level: 'advanced',
    order: 6,
    isTest: false,
    title: 'Descanso de 45 s',
    theme: '8 rounds com 45 s de descanso',
    coachNote:
      'Descanso de 45 s. Se a técnica cair nos últimos rounds, volte ao descanso de 1 min na próxima.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('tabata'),
      shadow([
        ADV.jab('r3-3bursts-45'),
        ADV.angle('r3-3bursts-45'),
        ADV.body('r3-3bursts-45'),
        ADV.counter('r3-3bursts-45'),
        ADV.long('r3-3bursts-45'),
        ADV.inside('r3-3bursts-45'),
        ADV.pressure('r3-3bursts-45'),
        ADV.champ('r3-3bursts-45'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 3, 4, 7], keepCircuit: false },
  },
  {
    slug: 'adv-7',
    level: 'advanced',
    order: 7,
    isTest: false,
    title: 'Ensaio da prova',
    theme: '8 × 3:00 com 45 s, combinações de prova',
    coachNote: 'Um round a menos que a prova. Use este treino para acertar o ritmo de cada round.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('tabata'),
      shadow([
        ADV.jab('r3-3bursts-45'),
        ADV.angle('r3-3bursts-45'),
        ADV.counter('r3-3bursts-45'),
        ADV.body('r3-3bursts-45'),
        ADV.inside('r3-3bursts-45'),
        ADV.long('r3-3bursts-45'),
        ADV.champ('r3-3bursts-45'),
        ADV.pressure('r3-pressure-45'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 2, 5, 7], keepCircuit: false },
  },
  {
    slug: 'adv-test',
    level: 'advanced',
    order: 8,
    isTest: true,
    title: 'Prova do Avançado',
    theme: '9 × 3:00 com três explosões, 45 s, e Tabata na corda',
    coachNote:
      'Para passar: todos os rounds, sem dor, técnica 6 ou mais e fôlego 5 ou mais. Depois disso, a trilha fica livre para repetir.',
    blocks: [
      warmup('advanced'),
      ropeAdvanced('tabata'),
      shadow([
        ADV.jab('r3-3bursts-45'),
        ADV.angle('r3-3bursts-45'),
        ADV.body('r3-3bursts-45'),
        ADV.counter('r3-3bursts-45'),
        ADV.long('r3-3bursts-45'),
        ADV.inside('r3-3bursts-45'),
        ADV.rhythm('r3-3bursts-45'),
        ADV.champ('r3-3bursts-45'),
        ADV.pressure('r3-pressure-45'),
      ]),
      circuitAdvanced,
      cooldown,
    ],
    short: { ropeRounds: 1, shadowRoundIndexes: [0, 3, 4, 8], keepCircuit: false },
  },
];

// ─────────── Rounds do treinador (P5) ───────────

const COACH_ROUNDS = {
  trunk: (rest: 60 | 45): RoundSpec => ({
    title: 'Potência de tronco',
    cues: 'A potência vem do quadril. 1:00 só girando o tronco, 1:00 só a mão da frente, 1:00 só a de trás.',
    templateId: rest === 60 ? 'r3-trunk' : 'r3-trunk-45',
  }),
  weighted: (rest: 60 | 45): RoundSpec => ({
    title: 'Sombra com peso',
    cues: 'Halter leve (0,5 a 2 kg), golpes curtos e separados. Sem estalar o cotovelo, guarda sempre alta.',
    templateId: rest === 60 ? 'r3-weighted' : 'r3-weighted-45',
  }),
};

/**
 * Onde entram os rounds do treinador: no máximo um de cada por sessão, no
 * lugar de um round de shadow de mesma duração e mesmo descanso (tempo total,
 * tempo de trabalho e XP não mudam). O round de antes fica em `replaces` para
 * o app antigo (conteúdo v1).
 */
export const COACH_ROUND_SWAPS: Array<{ slug: string; index: number; kind: 'trunk' | 'weighted' }> =
  [
    { slug: 'int-3', index: 0, kind: 'trunk' },
    { slug: 'int-4', index: 5, kind: 'weighted' },
    { slug: 'int-6', index: 0, kind: 'trunk' },
    { slug: 'int-7', index: 6, kind: 'weighted' },
    { slug: 'adv-2', index: 0, kind: 'trunk' },
    { slug: 'adv-3', index: 5, kind: 'weighted' },
    { slug: 'adv-5', index: 0, kind: 'trunk' },
    { slug: 'adv-6', index: 6, kind: 'weighted' },
  ];

const REST_OF: Record<string, 60 | 45> = {
  'r3-combo': 60,
  'r3-pressure': 60,
  'r3-3bursts': 60,
  'r3-combo-45': 45,
  'r3-pressure-45': 45,
  'r3-3bursts-45': 45,
};

function applyCoachRounds(sessions: PunchupSessionContent[]): PunchupSessionContent[] {
  return sessions.map((session) => {
    const swaps = COACH_ROUND_SWAPS.filter((w) => w.slug === session.slug);
    if (!swaps.length) return session;
    return {
      ...session,
      blocks: session.blocks.map((block) => {
        if (block.kind !== 'shadow' || !block.rounds) return block;
        const rounds = block.rounds.map((round, i) => {
          const swap = swaps.find((w) => w.index === i);
          if (!swap) return round;
          const rest = REST_OF[round.templateId];
          if (!rest) throw new Error(`Round do treinador sem par de descanso: ${round.templateId}`);
          return { ...COACH_ROUNDS[swap.kind](rest), replaces: round };
        });
        return { ...block, rounds };
      }),
    };
  });
}

// ─────────── Temas dos rounds (P5) ───────────

/**
 * Tema de cada round de shadow pelo título (e, nos títulos genéricos, pelos
 * combos). O tema dá peso 3 aos combos da biblioteca com as mesmas etiquetas.
 * O treinador troca pelo MCP (themeId no round).
 */
export const ROUND_THEME_BY_TITLE: Record<string, string> = {
  // Iniciante
  'beginner|Base e footwork': 'th-beg-angle',
  'beginner|Jab parado': 'th-beg-jab',
  'beginner|Jab andando': 'th-beg-jab',
  'beginner|Jab e footwork': 'th-beg-jab',
  'beginner|Livre leve': 'th-beg-jab',
  'beginner|Livre': 'th-beg-12',
  'beginner|1-2 parado': 'th-beg-12',
  'beginner|Jab e direto': 'th-beg-12',
  'beginner|Revisão 1-2-3': 'th-beg-12',
  'beginner|Último round': 'th-beg-12',
  'beginner|1-2 e sair': 'th-beg-angle',
  'beginner|1-2 e ângulo': 'th-beg-angle',
  'beginner|Passo lateral': 'th-beg-angle',
  'beginner|Cruzado': 'th-beg-hook',
  'beginner|1-2-3': 'th-beg-hook',
  'beginner|1-2-3-2': 'th-beg-hook',
  'beginner|Combinações': 'th-beg-hook',
  'beginner|Final': 'th-beg-hook',
  'beginner|Corpo e cabeça': 'th-beg-body',
  'beginner|Bloqueio': 'th-beg-def',
  'beginner|Slip': 'th-beg-def',
  'beginner|Slip e contra': 'th-beg-def',
  'beginner|Roll': 'th-beg-def',
  'beginner|Defesa e contra': 'th-beg-def',
  'beginner|Livre com defesa': 'th-beg-def',
  'beginner|Uppercut': 'th-beg-upper',
  'beginner|Curta distância': 'th-beg-upper',
  'beginner|Do longe ao perto': 'th-beg-upper',
  // Intermediário
  'intermediate|Jab e footwork': 'th-int-jab',
  'intermediate|Ritmo no jab': 'th-int-jab',
  'intermediate|Ritmo': 'th-int-jab',
  'intermediate|1-2 + ângulo': 'th-int-angle',
  'intermediate|1-2 + pivô': 'th-int-angle',
  'intermediate|Passo lateral e golpe': 'th-int-angle',
  'intermediate|Combinações com ângulo': 'th-int-angle',
  'intermediate|Defesa e saída': 'th-int-angle',
  'intermediate|Corpo e cabeça': 'th-int-body',
  'intermediate|Ataque ao corpo': 'th-int-body',
  'intermediate|Mudança de nível': 'th-int-body',
  'intermediate|Defesa e contra': 'th-int-def',
  'intermediate|Defesa e contra no corpo': 'th-int-def',
  'intermediate|Slip e contra': 'th-int-def',
  'intermediate|Roll e contra': 'th-int-def',
  'intermediate|Bloqueio e contra': 'th-int-def',
  'intermediate|Contra em ângulo': 'th-int-def',
  'intermediate|Contra-ataque': 'th-int-def',
  'intermediate|Combinações': 'th-int-volume',
  'intermediate|Combinações longas': 'th-int-volume',
  'intermediate|Pressão': 'th-int-pressure',
  // Avançado
  'advanced|Jab e pressão de pernas': 'th-adv-angle',
  'advanced|Ângulos': 'th-adv-angle',
  'advanced|Corpo e cabeça': 'th-adv-levels',
  'advanced|Contra-ataque': 'th-adv-counter',
  'advanced|Combinações longas': 'th-adv-volume',
  'advanced|Round de campeonato': 'th-adv-volume',
  'advanced|Curta distância': 'th-adv-inside',
  'advanced|Ritmo e fintas': 'th-adv-rhythm',
  'advanced|Pressão': 'th-adv-pressure',
  'advanced|Sprint 30 × 6': 'th-adv-pressure',
};

function applyThemes(sessions: PunchupSessionContent[]): PunchupSessionContent[] {
  return sessions.map((session) => ({
    ...session,
    blocks: session.blocks.map((block) =>
      block.kind !== 'shadow' || !block.rounds
        ? block
        : {
            ...block,
            rounds: block.rounds.map((round) => {
              const themeId = ROUND_THEME_BY_TITLE[`${session.level}|${round.title}`];
              return themeId && !round.themeId ? { ...round, themeId } : round;
            }),
          },
    ),
  }));
}

export const PUNCHUP_SESSIONS: PunchupSessionContent[] = applyCoachRounds(
  applyThemes([...BEGINNER, ...INTERMEDIATE, ...ADVANCED]),
);
