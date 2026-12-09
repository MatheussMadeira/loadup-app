import type {
  Cadence,
  ComboTag,
  DefenseDrill,
  FootworkDrill,
  LibraryCombo,
  PunchupLevel,
  RoundTheme,
} from './types';

/**
 * Biblioteca do PunchUp (fase P4): de onde o motor do round sorteia as
 * chamadas. Combos por nível (notação 1–6, "b" = corpo, defesas sl, sr, d,
 * roll, block), drills de footwork com nome, defesas com o contra-ataque mais
 * comum e temas de round. Fontes e critérios em docs/punchup-metodologia.md
 * (seção 12). O treinador adiciona, edita e desativa itens pelo MCP.
 *
 * videoUrl fica vazio de propósito (o dono escolhe os links a partir de
 * videoSearch). Não inventar URLs.
 */

// ─────────── Cadência das chamadas ───────────

/** Intervalo padrão entre chamadas por nível (sorteado entre min e max). */
export const CADENCE_BY_LEVEL: Record<PunchupLevel, Cadence> = {
  beginner: { minSec: 4, maxSec: 5 },
  intermediate: { minSec: 3, maxSec: 4 },
  advanced: { minSec: 2, maxSec: 3 },
};
/** Limites aceitos (treinador e configurações). */
export const CADENCE_MIN_SEC = 2;
export const CADENCE_MAX_SEC = 8;

// ─────────── Etiquetas ───────────

const DEFENSE_TAG_TOKENS = new Set(['sl', 'sr', 'd', 'slip', 'roll', 'block']);
const ANGLE_TOKENS = new Set(['pivot', 'step', 'angle']);
const PUNCH_TAG: Record<string, ComboTag> = {
  '1': 'jab',
  '2': 'direto',
  '3': 'cruzado',
  '4': 'cruzado',
  '5': 'upper',
  '6': 'upper',
};

/** Etiquetas de um combo, pelos golpes: liga o combo aos temas de round. */
export function comboTags(combo: string): ComboTag[] {
  const tags = new Set<ComboTag>();
  let punches = 0;
  for (const raw of combo.split('-')) {
    const token = raw.trim().toLowerCase();
    const m = /^(\d{1,2})(b?)$/.exec(token);
    if (m) {
      punches++;
      const tag = PUNCH_TAG[m[1]];
      if (tag) tags.add(tag);
      if (m[2]) tags.add('corpo');
    } else if (DEFENSE_TAG_TOKENS.has(token)) tags.add('defesa');
    else if (ANGLE_TOKENS.has(token)) tags.add('angulo');
    else if (token === 'feint') tags.add('finta');
  }
  if (punches >= 4) tags.add('volume');
  return [...tags];
}

// ─────────── Combinações (pelo menos 30 por nível) ───────────

const LEVEL_PREFIX: Record<PunchupLevel, string> = {
  beginner: 'beg',
  intermediate: 'int',
  advanced: 'adv',
};

function combos(level: PunchupLevel, list: Array<string | [string, string]>): LibraryCombo[] {
  return list.map((entry, i) => {
    const [combo, note] = typeof entry === 'string' ? [entry, undefined] : entry;
    return {
      id: `c-${LEVEL_PREFIX[level]}-${String(i + 1).padStart(2, '0')}`,
      level,
      combo,
      ...(note && { note }),
      videoUrl: '',
      videoSearch: `combinação ${combo.toUpperCase().replace(/-/g, ' ')} boxe shadow`,
    };
  });
}

/** Iniciante: 1 a 4 golpes, jab, direto e cruzado, primeiros golpes no corpo e defesas simples. */
const BEGINNER_COMBOS = combos('beginner', [
  '1',
  '1-1',
  '1-2',
  '2-1',
  '1-1-2',
  '1-2-1',
  '1-2-2',
  ['1-2-3', 'A combinação básica: jab, direto, cruzado.'],
  '1-3',
  '2-3',
  '3-2',
  '1-3-2',
  '2-3-2',
  '1-2-3-2',
  '1-2-1-2',
  '1-1-2-1',
  '1b',
  ['1b-2', 'Jab no corpo, direto na cabeça.'],
  '1-2b',
  '1-1b',
  '2b-3',
  '1-2-3b',
  '1b-1',
  '3b-3',
  ['1-step', 'Jab e passo lateral.'],
  '1-2-step',
  '1-2-pivot',
  '1-1-pivot',
  '1-2-3-step',
  ['block-2', 'Bloqueia o jab e responde com o direto.'],
  'block-1-2',
  'sl-2',
  'd-1-2',
  '2-3-pivot',
]);

/** Intermediário: entram 4, 5 e 6, troca de nível, defesas com contra e combos de 3 a 5 golpes. */
const INTERMEDIATE_COMBOS = combos('intermediate', [
  '1-2-3-2',
  '1-2-5-2',
  '1-6-3-2',
  '3-2-3',
  '1-2-3-4',
  '5-2',
  '6-3-2',
  '1-1-2-3-2',
  '1-2-3b-3',
  '2-3b-2',
  '1b-2-3',
  '3b-3-2',
  '5-6',
  '5-6-3-2',
  '1-2-5-6',
  '2-5-2',
  '3-6-3',
  '1-2-3-6',
  '6-5-2',
  '1-6',
  ['1-2-sl-2', 'Solta o 1-2, esquiva da resposta e volta com o direto.'],
  'sl-2-3',
  'sr-3-2',
  ['d-3-2', 'Abaixa e sobe com cruzado e direto.'],
  ['roll-3-2', 'Pêndulo por baixo do cruzado e responde com cruzado.'],
  '1-2-roll-2',
  'block-2-3',
  '1-2-3-roll-3',
  'sl-2b-3',
  'd-5-2',
  '1-2-3-2-pivot',
  '1-1-2-step',
  '2-3-sl-2',
  '1-2-3b-2',
]);

/** Avançado: 4 a 6 golpes, defesas no meio da combinação, troca de nível e saída em ângulo. */
const ADVANCED_COMBOS = combos('advanced', [
  '1-1-2-3-2-5',
  '1-2-3b-3-2',
  '1-2-5-2-3-2',
  '1-2-3-sr-3-2',
  '1-2-sl-2-3-2',
  '2-3-roll-3-2',
  '1-6-3-2-roll',
  'sl-2-3b-3-2',
  'd-6-3-2',
  '1-2-roll-2-3-2',
  '3-3b-2-3',
  '1b-3-2-3',
  '5-4-5-2',
  '6-3-6-3-2',
  '1-2-3-4-5-6',
  '1-2-3-2-d-6',
  'block-2-3-2-pivot',
  '1-1-2-sl-2-3',
  '2-3-2-roll-2-3',
  '1-2-5-6-3-2',
  '4b-3',
  '2b-3-2',
  '3b-2-3',
  '1-2-3b-sl-3-2',
  'sr-2-3-2',
  ['sl-sr-2-3', 'Duas esquivas seguidas e responde.'],
  'roll-roll-3-2',
  '1-2-d-2-3',
  '1-2-3-pivot-2',
  '6-5-2-3',
  '1-6-3-sl-2',
  '3-2-3b-2',
  '1-2-1-6-3-2',
  '1b-2-3-roll-3-2',
]);

// ─────────── Combos do treinador (P5) ───────────

/**
 * Combos que o treinador pediu, por nível (fonte "Treinador", peso maior no
 * sorteio). O texto de referência dele é de Portugal, onde "cruzado" é o 2:
 * aqui vale sempre a numeração 1–6 do glossário. Os que já estavam na
 * biblioteca ganham a fonte; os que faltavam entram no fim da lista do nível.
 */
const ALL: PunchupLevel[] = ['beginner', 'intermediate', 'advanced'];
const INT_ADV: PunchupLevel[] = ['intermediate', 'advanced'];
export const COACH_COMBOS: Array<{ combo: string; levels: PunchupLevel[]; note?: string }> = [
  { combo: '1-2', levels: ALL, note: 'Jab e direto na cabeça.' },
  { combo: '1b-2', levels: ALL, note: 'Jab no corpo, direto na cabeça.' },
  { combo: '1b-2b', levels: ALL, note: 'Jab e direto no corpo.' },
  { combo: '1-1-2', levels: ALL },
  { combo: '1-2-3', levels: ALL },
  { combo: '1-2-3-2', levels: INT_ADV },
  { combo: '2-3-2', levels: INT_ADV },
  { combo: '1-2-5-2', levels: INT_ADV },
  { combo: '6-3', levels: INT_ADV },
  { combo: '5-2-3', levels: ['advanced'] },
  {
    combo: '1-back-1-2',
    levels: INT_ADV,
    note: 'Jab, passo atrás para tirar a distância e volta com o 1-2.',
  },
  {
    combo: 'sl-3-2-3',
    levels: ['advanced'],
    note: 'Esquiva para dentro do jab (SL) e responde 3-2-3.',
  },
  { combo: 'feint-2', levels: INT_ADV, note: 'Finta de jab e solta o direto.' },
  { combo: 'feint-1-2', levels: ['intermediate'], note: 'Finta, depois o 1-2 de verdade.' },
  { combo: 'feint-2-3', levels: ['advanced'], note: 'Finta e entra com direto e cruzado.' },
  { combo: '1-feint-3-2', levels: ['advanced'], note: 'Jab, finta de direto e cruzado-direto.' },
];

function withCoach(level: PunchupLevel, own: LibraryCombo[]): LibraryCombo[] {
  const wanted = COACH_COMBOS.filter((c) => c.levels.includes(level));
  const out = own.map((c) => {
    const coach = wanted.find((w) => w.combo === c.combo);
    return coach
      ? { ...c, source: 'treinador' as const, ...(coach.note && !c.note && { note: coach.note }) }
      : c;
  });
  for (const w of wanted) {
    if (out.some((c) => c.combo === w.combo)) continue;
    const [item] = combos(level, [w.note ? [w.combo, w.note] : w.combo]);
    out.push({
      ...item,
      id: `c-${LEVEL_PREFIX[level]}-${String(out.length + 1).padStart(2, '0')}`,
      source: 'treinador',
    });
  }
  return out;
}

export const LIBRARY_COMBOS: LibraryCombo[] = [
  ...withCoach('beginner', BEGINNER_COMBOS),
  ...withCoach('intermediate', INTERMEDIATE_COMBOS),
  ...withCoach('advanced', ADVANCED_COMBOS),
];

// ─────────── Drills de footwork ───────────

const drill = (
  level: PunchupLevel,
  id: string,
  name: string,
  speech: string,
  description: string,
  cues: string[],
  videoSearch: string,
  source?: 'treinador',
): FootworkDrill => ({
  id,
  level,
  name,
  speech,
  description,
  cues,
  videoUrl: '',
  videoSearch,
  ...(source && { source }),
});

/**
 * Drills do treinador (P5): peso maior no sorteio e valem do nível deles
 * para cima (o Passo lateral do Iniciante também sai no Intermediário e no
 * Avançado).
 */
const COACH = 'treinador' as const;

export const FOOTWORK_DRILLS: FootworkDrill[] = [
  drill(
    'beginner',
    'fw-in-out',
    'Entra e sai',
    'entra e sai',
    'Um passo curto para frente e um para trás, sempre na base, como quem entra e sai da distância.',
    ['Pé da frente anda primeiro para entrar, o de trás para sair', 'Nunca juntar os pés'],
    'footwork entrar e sair boxe base',
  ),
  drill(
    'beginner',
    'fw-lateral',
    'Passo lateral',
    'passo lateral',
    'Dois passos para a esquerda, dois para a direita, sem cruzar os pés.',
    ['Para a esquerda, o pé esquerdo anda primeiro', 'Mesma largura de base o tempo todo'],
    'passo lateral boxe footwork sem cruzar os pés',
    COACH,
  ),
  drill(
    'beginner',
    'fw-pivot',
    'Pivô',
    'pivô',
    'Gire sobre a ponta do pé da frente, levando o pé de trás em arco, um quarto de volta por vez.',
    ['Calcanhar da frente solto', 'Guarda alta no giro'],
    'pivô boxe footwork girar pé da frente',
  ),
  drill(
    'beginner',
    'fw-box',
    'Caixa',
    'caixa',
    'Desenhe um quadrado: frente, lado, trás, outro lado, um passo de cada vez.',
    ['Passos curtos', 'Volte sempre à base'],
    'box step footwork boxe quadrado',
  ),
  drill(
    'beginner',
    'fw-bounce',
    'Base viva',
    'base viva',
    'Na base, pequenos saltos na ponta dos pés, relaxado, trocando o peso de leve.',
    ['Calcanhar quase sem tocar', 'Ombros soltos'],
    'bounce boxe base ponta dos pés',
  ),
  drill(
    'beginner',
    'fw-step-jab',
    'Jab andando',
    'jab andando',
    'Jab junto com o passo à frente; o pé de trás acompanha. Depois, jab e passo atrás.',
    ['A mão sai junto com o pé da frente', 'Volte à guarda a cada jab'],
    'jab com passo boxe footwork',
  ),
  drill(
    'intermediate',
    'fw-angle-out',
    'Sai no ângulo',
    'sai no ângulo',
    'Solte um 1-2 imaginário e saia para o lado com passo lateral ou pivô, nunca reto para trás.',
    ['Termine de frente para o alvo', 'Troque o lado da saída'],
    'sair em ângulo boxe depois da combinação',
  ),
  drill(
    'intermediate',
    'fw-pendulum',
    'Pêndulo de pés',
    'pêndulo',
    'Balanço ritmado para frente e para trás na base, entrando com o jab no momento certo.',
    ['Ritmo constante', 'Entre e saia na mesma batida'],
    'pendulum step boxe footwork',
  ),
  drill(
    'intermediate',
    'fw-v-step',
    'Passo em V',
    'passo em V',
    'Passo à frente na diagonal para um lado, volta, diagonal para o outro: um V no chão.',
    ['Cabeça sai da linha junto com o pé', 'Guarda alta'],
    'v step boxe footwork',
  ),
  drill(
    'intermediate',
    'fw-cut',
    'Corta o ringue',
    'corta o ringue',
    'Passos laterais curtos em diagonal, como quem fecha a saída de um adversário que gira.',
    ['Passos pequenos', 'Pé da frente aponta o centro'],
    'cortar o ringue boxe footwork',
  ),
  drill(
    'intermediate',
    'fw-pivot-2',
    'Pivô e direto',
    'pivô e direto',
    'Pivô de um quarto de volta e, assim que firmar, solte o direto.',
    ['Firme antes de golpear', 'Gire o pé de trás no direto'],
    'pivô e direto boxe',
  ),
  drill(
    'intermediate',
    'fw-lateral-jab',
    'Lateral com jab',
    'lateral com jab',
    'Passo lateral para os dois lados soltando o jab a cada parada.',
    ['Jab só com a base montada', 'Não cruzar os pés'],
    'jab com movimento lateral boxe',
  ),
  drill(
    'advanced',
    'fw-switch',
    'Troca de base',
    'troca de base',
    'Troque de guarda com um pulo curto e volte, mantendo as mãos no lugar.',
    ['Pulo pequeno', 'Guarda não abaixa na troca'],
    'troca de base boxe switch stance',
  ),
  drill(
    'advanced',
    'fw-l-step',
    'Passo em L',
    'passo em L',
    'Recue em diagonal e gire em pivô, saindo em L da linha do ataque.',
    ['Recuo curto', 'Termine em ângulo, pronto para golpear'],
    'l step boxe footwork',
    COACH,
  ),
  drill(
    'advanced',
    'fw-shift',
    'Shift',
    'shift',
    'Direto com o pé de trás passando à frente; termine na guarda trocada e volte.',
    ['O pé passa junto com o golpe', 'Equilíbrio no fim'],
    'shift boxe footwork',
  ),
  drill(
    'advanced',
    'fw-pull-counter',
    'Recua e responde',
    'recua e responde',
    'Tire o tronco para trás do golpe imaginário (pull) e volte com o direto.',
    ['Peso vai para o pé de trás e volta', 'Queixo protegido'],
    'pull counter boxe',
  ),
  drill(
    'advanced',
    'fw-ropes',
    'Sai das cordas',
    'sai das cordas',
    'De costas para a parede imaginária, pivô ou passo lateral para voltar ao centro.',
    ['Nunca recuar reto', 'Proteja a cabeça na saída'],
    'sair das cordas boxe footwork',
  ),
  drill(
    'advanced',
    'fw-in-angle',
    'Entra e ângulo',
    'entra e ângulo',
    'Entre com o jab, solte 2 ou 3 golpes e saia em ângulo para o lado contrário.',
    ['Entrada rápida', 'Saída antes da resposta'],
    'entrar e sair em ângulo boxe',
  ),
  // ── Do treinador (P5) ──
  drill(
    'intermediate',
    'fw-pivot-in-out',
    'Pivô entrando e saindo',
    'pivô entrando e saindo',
    'Entra com um passo curto e golpeia; gira sobre o pé da frente (pivô) para sair do ângulo e volta à base. Alterna o lado do pivô.',
    ['Pivô na ponta do pé da frente', 'Entra e sai sem cruzar os pés', 'Guarda alta no giro'],
    'pivô entrando e saindo boxe footwork',
    COACH,
  ),
  drill(
    'intermediate',
    'fw-monkey',
    'Macaco',
    'macaco',
    'O pé de trás pisa para fora (para o lado dele) e o corpo gira junto, abrindo um ângulo novo; o pé da frente acompanha e a base volta igual. Repete no ritmo, dos dois lados.',
    [
      'Pisa para fora com o pé de trás',
      'O tronco gira junto com o passo',
      'Base do mesmo tamanho no fim',
    ],
    'footwork boxe pé de trás para fora ângulo',
    COACH,
  ),
  drill(
    'advanced',
    'fw-z-step',
    'Z-step',
    'passo em Z',
    'Desenha um Z no chão: passo lateral para um lado, passo em diagonal para trás pelo centro (sem cruzar os pés) e outro passo lateral no mesmo sentido do primeiro. Muda de direção sem perder a base.',
    ['Três passos curtos', 'Nunca cruzar os pés', 'Olhos e guarda no adversário'],
    'z step boxe footwork',
    COACH,
  ),
];

// ─────────── Defesas e contra-ataques ───────────

const defense = (
  level: PunchupLevel,
  id: string,
  name: string,
  against: string,
  counter: string,
  description: string,
  videoSearch: string,
): DefenseDrill => ({ id, level, name, against, counter, description, videoUrl: '', videoSearch });

export const DEFENSE_DRILLS: DefenseDrill[] = [
  defense(
    'beginner',
    'dc-block-2',
    'Bloqueio e direto',
    'jab',
    'block-2',
    'Luva de trás para o jab no rosto e responde com o direto.',
    'bloqueio do jab e direto boxe',
  ),
  defense(
    'beginner',
    'dc-block-1-2',
    'Bloqueio e 1-2',
    'jab',
    'block-1-2',
    'Bloqueia o jab e devolve jab e direto.',
    'bloquear e contra atacar boxe iniciante',
  ),
  defense(
    'beginner',
    'dc-sl-2',
    'Esquiva e direto',
    'jab',
    'sl-2',
    'Esquiva para dentro do jab (SL) e responde com o direto.',
    'slip and counter right hand boxe',
  ),
  defense(
    'beginner',
    'dc-step-1',
    'Passo atrás e jab',
    'jab',
    'step-1',
    'Passo curto para trás tirando a distância e volta com o jab.',
    'passo atrás e jab contra ataque boxe',
  ),
  defense(
    'intermediate',
    'dc-sl-2b',
    'Esquiva e direto no corpo',
    'jab',
    'sl-2b',
    'Esquiva para dentro (SL), desce com as pernas e direto no corpo.',
    'slip jab right hand body counter',
  ),
  defense(
    'intermediate',
    'dc-sr-3',
    'Esquiva e cruzado',
    'direto',
    'sr-3',
    'Esquiva por fora do direto (SR) e responde com o cruzado da frente.',
    'slip right left hook counter boxe',
  ),
  defense(
    'intermediate',
    'dc-roll-3',
    'Pêndulo e cruzado',
    'cruzado',
    'roll-3',
    'Pêndulo por baixo do cruzado e volta com o cruzado do mesmo lado.',
    'roll under hook counter hook boxe',
  ),
  defense(
    'intermediate',
    'dc-d-3b',
    'Abaixa e cruzado no corpo',
    'cruzado ou direto alto',
    'd-3b',
    'Abaixa com as pernas e responde com o cruzado no corpo.',
    'duck and body hook counter boxe',
  ),
  defense(
    'intermediate',
    'dc-block-3',
    'Bloqueio e cruzado',
    'cruzado',
    'block-3',
    'Cotovelo e luva colados na cabeça para o cruzado; responde com o cruzado.',
    'block hook counter hook boxe',
  ),
  defense(
    'intermediate',
    'dc-block-2-3',
    'Bloqueio e 2-3',
    'jab',
    'block-2-3',
    'Bloqueia o jab e responde com direto e cruzado.',
    'bloqueio e 2-3 contra ataque boxe',
  ),
  defense(
    'advanced',
    'dc-sl-2-3',
    'Esquiva, direto e cruzado',
    'jab',
    'sl-2-3',
    'Esquiva para dentro e responde com duas mãos.',
    'slip counter right hand left hook combination',
  ),
  defense(
    'advanced',
    'dc-sr-3-2',
    'Esquiva, cruzado e direto',
    'direto',
    'sr-3-2',
    'Esquiva por fora do direto, cruzado e direto.',
    'slip outside cross counter hook cross',
  ),
  defense(
    'advanced',
    'dc-roll-3-2',
    'Pêndulo, cruzado e direto',
    'cruzado',
    'roll-3-2',
    'Pêndulo por baixo e volta com cruzado e direto.',
    'roll counter hook cross boxe',
  ),
  defense(
    'advanced',
    'dc-d-6-3',
    'Abaixa e sobe com uppercut',
    'cruzado',
    'd-6-3',
    'Abaixa e sobe com uppercut de trás e cruzado.',
    'duck uppercut counter boxe',
  ),
  defense(
    'advanced',
    'dc-sl-sr-2',
    'Duas esquivas e direto',
    'jab e direto',
    'sl-sr-2',
    'Esquiva dos dois golpes retos e responde com o direto.',
    'double slip counter boxe',
  ),
  defense(
    'advanced',
    'dc-pull-2',
    'Recua e direto',
    'jab',
    'step-2',
    'Tira o tronco ou dá meio passo para trás e volta com o direto.',
    'pull counter right hand boxe',
  ),
];

// ─────────── Temas de round ───────────

const theme = (
  level: PunchupLevel,
  id: string,
  name: string,
  focus: string,
  tags: ComboTag[],
): RoundTheme => ({ id, level, name, focus, tags });

export const ROUND_THEMES: RoundTheme[] = [
  theme('beginner', 'th-beg-jab', 'Guarda e jab', 'O jab voltando pelo mesmo caminho.', ['jab']),
  theme('beginner', 'th-beg-12', 'Jab-direto', 'O 1-2 com o pé de trás girando.', [
    'jab',
    'direto',
  ]),
  theme('beginner', 'th-beg-hook', 'Cruzado', 'Cruzado curto, cotovelo alto.', ['cruzado']),
  theme('beginner', 'th-beg-body', 'Corpo e cabeça', 'Abaixar com as pernas para o corpo.', [
    'corpo',
  ]),
  theme('beginner', 'th-beg-angle', 'Sair da linha', 'Golpear e sair em ângulo.', ['angulo']),
  theme('beginner', 'th-beg-def', 'Bloqueio e resposta', 'Defender e responder na hora.', [
    'defesa',
  ]),
  theme('beginner', 'th-beg-upper', 'Uppercut', 'Uppercut curto, subindo com as pernas.', [
    'upper',
    'cruzado',
  ]),
  theme('intermediate', 'th-int-upper', 'Uppercut e curta distância', 'Subir com as pernas.', [
    'upper',
    'cruzado',
  ]),
  theme('intermediate', 'th-int-def', 'Defesa e contra', 'Cada defesa termina em golpe.', [
    'defesa',
  ]),
  theme('intermediate', 'th-int-volume', 'Combinações longas', '4 a 5 golpes e sair.', ['volume']),
  theme('intermediate', 'th-int-pressure', 'Pressão', 'Andar para frente com volume de retos.', [
    'jab',
    'direto',
    'volume',
  ]),
  theme('intermediate', 'th-int-body', 'Corpo', 'Troca de nível: corpo e cabeça.', ['corpo']),
  theme('intermediate', 'th-int-angle', 'Ângulos', 'Combinar e sair da linha.', ['angulo']),
  theme('intermediate', 'th-int-jab', 'Jab e ritmo', 'Jab mudando o tempo, com fintas.', [
    'jab',
    'finta',
  ]),
  theme('advanced', 'th-adv-counter', 'Contra-ataque', 'Defesa no meio da combinação.', ['defesa']),
  theme('advanced', 'th-adv-levels', 'Troca de nível', 'Corpo e cabeça na mesma sequência.', [
    'corpo',
    'upper',
  ]),
  theme('advanced', 'th-adv-volume', 'Volume', '5 e 6 golpes sem perder a guarda.', ['volume']),
  theme('advanced', 'th-adv-inside', 'Curta distância', 'Cruzados e uppercuts colados.', [
    'upper',
    'cruzado',
  ]),
  theme('advanced', 'th-adv-angle', 'Ângulos e saída', 'Entrar, golpear e sair em ângulo.', [
    'angulo',
    'jab',
  ]),
  theme('advanced', 'th-adv-pressure', 'Pressão', 'Ritmo alto do começo ao fim.', [
    'volume',
    'direto',
  ]),
  theme('advanced', 'th-adv-rhythm', 'Ritmo e fintas', 'Finta, muda o tempo e ataca.', [
    'jab',
    'finta',
  ]),
];
