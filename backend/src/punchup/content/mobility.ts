import type { BlockItem, GlossaryEntry } from './types';

/**
 * Mobilidade do aquecimento e alongamentos do desaquecimento como listas
 * explícitas (fase P4): cada item com repetições ou tempo e espaço para
 * vídeo. Segue a fase "Mobilise" do aquecimento RAMP (docs/punchup-metodologia.md,
 * F22): articulações que o boxe usa, da base para cima.
 */

const exercise = (
  id: string,
  name: string,
  description: string,
  cues: string[],
  videoSearch: string,
): GlossaryEntry => ({
  id,
  kind: 'exercise',
  equipment: 'none',
  name,
  description,
  cues,
  videoUrl: '',
  videoSearch,
});

export const MOBILITY_GLOSSARY: GlossaryEntry[] = [
  exercise(
    'mob-ankle',
    'Tornozelo',
    'Ponta do pé no chão, desenhe círculos com o tornozelo para um lado e para o outro.',
    ['Círculos grandes e lentos', 'Troque de pé na metade'],
    'mobilidade tornozelo círculos aquecimento',
  ),
  exercise(
    'mob-hip',
    'Quadril',
    'Mãos na cintura, círculos amplos com o quadril; depois, joelho para cima e abrir para o lado (abrir o portão).',
    ['Tronco parado, só o quadril gira', 'Metade para cada lado'],
    'mobilidade quadril círculos abrir portão aquecimento',
  ),
  exercise(
    'mob-trunk',
    'Tronco',
    'Em base de boxe, gire o tronco para os dois lados levando os ombros, com os braços soltos.',
    ['Pés firmes no chão', 'Gire a partir do meio das costas'],
    'rotação de tronco aquecimento boxe',
  ),
  exercise(
    'mob-shoulder',
    'Ombro',
    'Círculos de braço: metade para frente, metade para trás, crescendo de pequeno para grande.',
    ['Braços esticados e soltos', 'Sem pressa'],
    'círculos de braço mobilidade ombro aquecimento',
  ),
  exercise(
    'mob-wrist',
    'Punho e mãos',
    'Círculos com os punhos, mãos entrelaçadas, e depois abrir e fechar as mãos com força.',
    ['Punho solto nos círculos', 'Abra bem os dedos'],
    'mobilidade punho aquecimento boxe',
  ),
  exercise(
    'mob-neck',
    'Pescoço',
    'Devagar: sim (frente e trás), não (lado a lado) e orelha no ombro, para cada lado.',
    ['Movimento lento, sem forçar', 'Ombros baixos'],
    'mobilidade pescoço aquecimento lento',
  ),
  exercise(
    'str-calf',
    'Alongamento de panturrilha',
    'Mãos na parede, uma perna atrás esticada com o calcanhar no chão.',
    ['Calcanhar de trás no chão', 'Troque de perna na metade'],
    'alongamento panturrilha parede',
  ),
  exercise(
    'str-hip-flexor',
    'Alongamento do quadril (flexor)',
    'Ajoelhado em avanço, empurre o quadril para frente até sentir a frente da coxa de trás.',
    ['Tronco em pé', 'Contraia o glúteo da perna de trás'],
    'alongamento flexor do quadril ajoelhado',
  ),
  exercise(
    'str-hamstring',
    'Alongamento de posterior',
    'Uma perna esticada à frente com o calcanhar no chão; incline o tronco com as costas retas.',
    ['Costas retas', 'Sem dor, só tensão'],
    'alongamento posterior da coxa em pé',
  ),
  exercise(
    'str-chest',
    'Alongamento de peitoral e ombro',
    'Antebraço apoiado no batente da porta; gire o corpo para o outro lado até sentir o peito.',
    ['Cotovelo na altura do ombro', 'Respire fundo'],
    'alongamento peitoral na porta',
  ),
  exercise(
    'str-forearm',
    'Alongamento de antebraço',
    'Braço esticado à frente, puxe os dedos para trás com a outra mão; depois para baixo.',
    ['Cotovelo esticado', 'As duas direções'],
    'alongamento antebraço punho',
  ),
  exercise(
    'str-neck',
    'Alongamento de pescoço',
    'Orelha em direção ao ombro, com a mão do mesmo lado ajudando de leve.',
    ['Ombro do outro lado para baixo', 'Bem de leve'],
    'alongamento pescoço lateral',
  ),
];

/** Mobilidade do aquecimento. scale 0,5 = versão curta (metade das repetições). */
export function mobilityItems(scale = 1): BlockItem[] {
  const n = (reps: number) => String(Math.max(2, Math.round(reps * scale)));
  return [
    { exerciseId: 'mob-ankle', target: `${n(8)}/lado` },
    { exerciseId: 'mob-hip', target: `${n(8)}/lado` },
    { exerciseId: 'mob-trunk', target: `${n(10)}/lado` },
    { exerciseId: 'mob-shoulder', target: n(20), note: 'Metade para frente, metade para trás.' },
    {
      exerciseId: 'mob-wrist',
      target: `${Math.round(20 * scale)} s`,
      durationSec: Math.round(20 * scale),
    },
    { exerciseId: 'mob-neck', target: `${n(6)} de cada`, note: 'Sim, não e orelha no ombro.' },
  ];
}

/** Alongamentos do desaquecimento: segundos por lado. */
export function stretchItems(secPerSide = 15): BlockItem[] {
  const side = (exerciseId: string): BlockItem => ({
    exerciseId,
    target: `${secPerSide} s/lado`,
    durationSec: secPerSide * 2,
    note: `${secPerSide} s de cada lado.`,
  });
  return [
    side('str-calf'),
    side('str-hip-flexor'),
    side('str-hamstring'),
    side('str-chest'),
    side('str-forearm'),
    side('str-neck'),
  ];
}
