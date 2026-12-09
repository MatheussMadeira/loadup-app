import { bestSetLabel, buildSystemPrompt, hasPainWarning, historySummary, mentionsPain, PAIN_WARNING, painWarningSuffix, planSummary, seriesSummary, todaySummary } from '../src/ai/ai.context';
import { coachToolDefs, parseToolArgs, PROPOSE_REPLACE, toolLabel } from '../src/ai/ai.tools';

/** Fase 4: contexto enxuto do Coach (texto curto a partir dos dados). */
describe('Contexto do Coach', () => {
  it('resumo das séries de trabalho', () => {
    const work = (o: object) => ({ type: 'work', ...o });
    expect(seriesSummary({ name: 'Agachamento', series: [{ type: 'warmup', reps: 10 }, work({ repsMin: 4, repsMax: 6 }), work({ repsMin: 4, repsMax: 6 })] })).toBe('2×4–6');
    expect(seriesSummary({ name: 'Búlgaro', perSide: true, series: [work({ reps: 8 }), work({ reps: 8 }), work({ reps: 8 })] })).toBe('3×8 por lado');
    expect(seriesSummary({ name: 'Prancha', series: [work({ durationSec: 30 })] })).toBe('1×30 s');
    expect(seriesSummary({ name: 'Farmer', series: [work({ distanceM: 30 }), work({ distanceM: 30 })] })).toBe('2×30 m');
    expect(seriesSummary({ name: 'Circuito', groupId: 'c', rounds: 3, series: [work({ reps: 10 })] })).toBe('3×10');
    expect(seriesSummary({ name: 'Legado', series: [{ type: 'working', reps: 6 }] })).toBe('1×6');
  });

  it('melhor série: maior carga, depois reps; com RIR', () => {
    expect(bestSetLabel([{ type: 'warmup', weight: 40, reps: 10 }, { type: 'work', weight: 60, reps: 5, rirActual: 2 }, { type: 'work', weight: 60, reps: 6 }])).toBe('60×6');
    expect(bestSetLabel([{ type: 'work', weight: 22.5, reps: 8, rirActual: 1 }])).toBe('22,5×8 RIR 1');
    expect(bestSetLabel([{ type: 'work', reps: 12 }])).toBe('12 reps');
    expect(bestSetLabel([])).toBeNull();
  });

  it('14 dias: uma linha por sessão, notas e dias de boxe', () => {
    const text = historySummary({
      sessions: [
        {
          day: '2026-12-07',
          status: 'completed',
          workoutName: 'B',
          activeSeconds: 3120,
          ratings: { effort: 7, sleep: 6, boxing: 8 },
          program: { deload: false },
          exercises: [{ name: 'Supino inclinado', sets: [{ type: 'work', weight: 28, reps: 6, rirActual: 2 }] }],
        },
      ],
      activities: [
        { day: '2026-12-06', type: 'boxing' },
        { day: '2026-12-06', type: 'boxing' },
      ],
    });
    expect(text).toBe('- 2026-12-07 · B · 52 min · notas esforço 7 sono 6 boxe 8: Supino inclinado 28×6 RIR 2\n- Boxe: 2026-12-06');
    expect(historySummary({ sessions: [], activities: [] })).toMatch(/Nenhum treino/);
  });

  it('14 dias com teto de tamanho', () => {
    const sessions = Array.from({ length: 40 }, (_, i) => ({ day: `2026-11-${String(i % 28 + 1).padStart(2, '0')}`, status: 'completed', workoutName: 'Treino com nome comprido', exercises: [] }));
    const text = historySummary({ sessions, activities: [] }, 300);
    expect(text.length).toBeLessThan(360);
    expect(text).toMatch(/mais antigos omitidos/);
  });

  it('plano e treino de hoje com os ids para a proposta', () => {
    const workout = { _id: 'w1', name: 'A', label: 'A', exercises: [{ _id: 'e1', name: 'Afundo búlgaro', perSide: true, series: [{ type: 'work', reps: 8, suggestedWeight: 16 }] }] };
    expect(planSummary({ cycleLabel: 'Ciclo 2 · S1', queue: [{ name: 'A', label: 'A', state: 'next' }], workouts: [workout] })).toBe(
      'Ciclo: Ciclo 2 · S1\nFila: A (próximo)\nTreino A [id w1]: Afundo búlgaro 1×8 por lado',
    );
    expect(todaySummary({ workout, done: new Map([['Afundo búlgaro', 2]]), currentExercise: 'Afundo búlgaro' })).toBe(
      'Treino A (workoutId w1), em andamento:\n- Afundo búlgaro 1×8 por lado · 16 kg [exerciseId e1] · 2 séries feitas\nExercício atual na tela: Afundo búlgaro.',
    );
    expect(todaySummary({ workout: null, done: new Map() })).toBe('Nenhum treino em andamento hoje.');
  });

  it('prompt de sistema: português curto, dor → profissional, escrita só por proposta', () => {
    const prompt = buildSystemPrompt({ today: '2026-12-08', weekday: 'terça', plan: 'P', history: 'H', todayWorkout: 'T' });
    expect(prompt).toMatch(/português do Brasil/);
    expect(prompt).toMatch(/procurar um profissional/);
    expect(prompt).toMatch(/propose_replace_exercise/);
    expect(prompt).toMatch(/Hoje: 2026-12-08 \(terça\)/);
    expect(prompt).toMatch(/RIR 3/); // metodologia
  });
});

describe('Coach: PunchUp no contexto (só leitura)', () => {
  it('resume nível, XP, semana de boxe e as últimas sessões com feedback e dor', () => {
    const { punchupSummary } = jest.requireActual('../src/ai/ai.context');
    expect(punchupSummary(null, null)).toBe('Não usa o PunchUp.');
    const text = punchupSummary(
      { levelLabel: 'Intermediário', totalXp: 900, levelXp: 300, levelXpTarget: 1200, testUnlocked: false, week: { boxingDays: 2, target: 3 }, next: { title: 'Ângulos', slug: 'int-3' } },
      {
        sessions: [{ day: '2026-12-08', title: 'Ataque ao corpo', status: 'completed', short: true, shadowRounds: '4/4', workMinutes: 15, feedback: { completedAll: true, breath: 6, technique: 7, effort: 8 }, pain: { outcome: 'discomfort', note: 'punho' } },
          { day: '2026-12-06', title: 'Ângulos', status: 'completed', short: false, shadowRounds: '4/6', workMinutes: 20, skippedRounds: [{ kind: 'rope', round: 4 }, { kind: 'shadow', round: 6, title: 'Potência de tronco' }], endedEarly: false, feedback: { completedAll: false, breath: 5, technique: 6, effort: 9 }, pain: null }],
        boxingDays: [{ day: '2026-12-07', sources: ['gym'], gym: { durationMin: 90 } }],
      },
    );
    expect(text).toMatch(/Intermediário · 300\/1200 XP/);
    expect(text).toMatch(/boxe na semana 2\/3/);
    expect(text).toMatch(/Ataque ao corpo \(curta\)/);
    expect(text).toMatch(/DOR \(desconforto\): punho/);
    expect(text).toMatch(/2026-12-07 \(90 min\)/);
    expect(text).toMatch(/pulou corda 4, shadow 6 \(Potência de tronco\)/);
    expect(text).not.toMatch(/encerrou antes/);
  });
});

describe('Ferramentas do Coach', () => {
  it('só leitura do MCP mais a proposta de troca', () => {
    const names = coachToolDefs().map((t) => t.name);
    expect(names).toEqual(['get_training_plan', 'get_workout', 'get_history', 'get_progress', 'list_exercises', 'get_suggestion', 'get_punchup_progress', 'get_punchup_history', 'list_punchup_sessions', 'get_punchup_session', PROPOSE_REPLACE]);
    for (const t of coachToolDefs()) expect(t.parameters).toMatchObject({ type: 'object' });
  });

  it('rótulos da leitura e argumentos', () => {
    expect(toolLabel('get_history', { from: '2026-11-25', to: '2026-12-08' })).toBe('leu seu histórico de 14 dias');
    expect(toolLabel('get_progress')).toBe('leu a evolução do exercício');
    expect(parseToolArgs('')).toEqual({});
    expect(parseToolArgs('{"a":1}')).toEqual({ a: 1 });
    expect(parseToolArgs('[1]')).toBeNull();
    expect(parseToolArgs('{quebrado')).toBeNull();
  });
});

describe('Aviso de dor garantido', () => {
  it('reconhece dor e lesão, com e sem acento, sem falso positivo', () => {
    for (const q of ['Sinto dor no joelho', 'Tá doendo o ombro', 'Machuquei a lombar', 'acho que é lesão', 'dói quando agacho', 'senti uma pontada', 'TORCI o tornozelo'])
      expect(mentionsPain(q)).toBe(true);
    for (const q of ['Posso subir a carga?', 'Quanto de doritos posso comer', 'condor', 'Vou dormir cedo', 'adorei o treino'])
      expect(mentionsPain(q)).toBe(false);
  });

  it('acrescenta o aviso só quando falta', () => {
    expect(painWarningSuffix('Dor no joelho', 'Reduza a carga.')).toBe(`\n\n${PAIN_WARNING}`);
    expect(painWarningSuffix('Dor no joelho', '')).toBe(PAIN_WARNING);
    expect(painWarningSuffix('Dor no joelho', 'Reduza.\n\nAtenção: pare e procure um fisioterapeuta.')).toBe('');
    expect(painWarningSuffix('Dor no joelho', 'Reduza.\n\n**Atenção:** pare.')).toBe('');
    expect(painWarningSuffix('Posso subir a carga?', 'Sim.')).toBe('');
    expect(hasPainWarning('Sem atenção: aqui no meio')).toBe(false);
  });
});
