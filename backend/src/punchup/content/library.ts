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

export const LIBRARY_COMBOS: LibraryCombo[] = [
  ...BEGINNER_COMBOS,
  ...INTERMEDIATE_COMBOS,
  ...ADVANCED_COMBOS,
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
): FootworkDrill => ({ id, level, name, speech, description, cues, videoUrl: '', videoSearch });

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
];
