import {
  COACH_COMBOS,
  COACH_ROUND_SWAPS,
  FOOTWORK_DRILLS,
  LIBRARY_COMBOS,
  PUNCHUP_SESSIONS,
  ROUND_TEMPLATES,
  ROUND_THEMES,
  comboTags,
  legacyBlocks,
  withoutReplaced,
} from '../src/punchup/content';
import {
  cleanSegment,
  comboErrors,
  legacyTemplates,
  libraryItemErrors,
  mergeLibrary,
  templateErrors,
} from '../src/punchup/punchup.logic';

const template = (id: string) => ROUND_TEMPLATES.find((t) => t.id === id)!;
const roundSec = (id: string) => template(id).segments.reduce((s, x) => s + x.durationSec, 0);

/** Conteúdo do treinador (fase P5): combos, footwork, rounds novos e temas ligados. */
describe('PunchUp: conteúdo do treinador (P5)', () => {
  it('combos do treinador estão em cada nível indicado, com a fonte "treinador" e sem duplicar', () => {
    for (const { combo, levels } of COACH_COMBOS) {
      for (const level of levels) {
        const found = LIBRARY_COMBOS.filter((c) => c.level === level && c.combo === combo);
        expect(found).toHaveLength(1);
        expect(found[0].source).toBe('treinador');
      }
    }
    const coachOf = (level: string) =>
      LIBRARY_COMBOS.filter((c) => c.level === level && c.source === 'treinador').map((c) => c.combo);
    expect(coachOf('beginner')).toEqual(expect.arrayContaining(['1-2', '1b-2', '1-1-2', '1-2-3']));
    expect(coachOf('beginner')).not.toContain('1-2-3-2');
    expect(coachOf('intermediate')).toEqual(
      expect.arrayContaining(['1-2-3-2', '2-3-2', '1-2-5-2', '6-3', '1-back-1-2', 'feint-2']),
    );
    expect(coachOf('advanced')).toEqual(
      expect.arrayContaining(['5-2-3', 'sl-3-2-3', '1-back-1-2', 'feint-2-3']),
    );
    expect(coachOf('intermediate')).not.toContain('5-2-3');
    // Notação: finta e passo atrás são válidos; ids continuam únicos.
    expect(comboErrors(['feint-2', '1-back-1-2'], [], 'x')).toEqual([]);
    expect(comboTags('feint-2')).toContain('finta');
    const ids = LIBRARY_COMBOS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('footwork do treinador: os 5 drills marcados, os novos com descrição', () => {
    const coach = FOOTWORK_DRILLS.filter((d) => d.source === 'treinador').map((d) => d.id);
    expect(coach.sort()).toEqual(['fw-l-step', 'fw-lateral', 'fw-monkey', 'fw-pivot-in-out', 'fw-z-step']);
    for (const id of ['fw-monkey', 'fw-z-step', 'fw-pivot-in-out']) {
      const d = FOOTWORK_DRILLS.find((x) => x.id === id)!;
      expect(d.description.length).toBeGreaterThan(40);
      expect(libraryItemErrors('drill', d as never, true)).toEqual([]);
    }
    // Os outros drills continuam.
    expect(FOOTWORK_DRILLS.filter((d) => !d.source).length).toBeGreaterThanOrEqual(15);
  });

  it('Potência de tronco: 3 × 1:00 com instrução, mão da frente e mão de trás; Sombra com peso: combos curtos, 4–5 s, lembrete a cada 20 s', () => {
    for (const suffix of ['', '-45']) {
      const trunk = template(`r3-trunk${suffix}`);
      expect(trunk.source).toBe('treinador');
      expect(trunk.segments.map((s) => [s.type, s.durationSec])).toEqual([
        ['instruction', 60],
        ['lead', 60],
        ['rear', 60],
      ]);
      expect(trunk.segments.map((s) => s.speech)).toEqual([
        'mãos para trás, gira o tronco',
        'só a mão da frente',
        'só a mão de trás',
      ]);
      expect(templateErrors(trunk)).toEqual([]);
      const weighted = template(`r3-weighted${suffix}`);
      expect(weighted.segments).toHaveLength(1);
      expect(weighted.segments[0]).toMatchObject({
        type: 'combo',
        durationSec: 180,
        maxActions: 2,
        punchesOnly: true,
        cadence: { minSec: 4, maxSec: 5 },
        reminder: { speech: 'guarda alta', everySec: 20 },
        equipment: 'dumbbell',
      });
      expect(weighted.segments.some((s) => s.type === 'burst')).toBe(false);
      expect(templateErrors(weighted)).toEqual([]);
    }
    expect(template('r3-trunk').restBetweenRoundsSec).toBe(60);
    expect(template('r3-weighted-45').restBetweenRoundsSec).toBe(45);
  });

  it('rounds do treinador: só no Intermediário e no Avançado, no máximo um de cada por sessão, mesmo tempo do round substituído', () => {
    for (const session of PUNCHUP_SESSIONS) {
      const rounds = session.blocks.flatMap((b) => (b.kind === 'shadow' ? b.rounds! : []));
      const trunk = rounds.filter((r) => r.templateId.startsWith('r3-trunk'));
      const weighted = rounds.filter((r) => r.templateId.startsWith('r3-weighted'));
      expect(trunk.length).toBeLessThanOrEqual(1);
      expect(weighted.length).toBeLessThanOrEqual(1);
      if (session.level === 'beginner' || session.isTest) expect(trunk.length + weighted.length).toBe(0);
      for (const r of [...trunk, ...weighted]) {
        expect(r.replaces).toBeDefined();
        expect(roundSec(r.templateId)).toBe(roundSec(r.replaces!.templateId));
        expect(template(r.templateId).restBetweenRoundsSec).toBe(
          template(r.replaces!.templateId).restBetweenRoundsSec,
        );
      }
    }
    const used = (prefix: string) =>
      PUNCHUP_SESSIONS.filter((s) =>
        s.blocks.some((b) => b.rounds?.some((r) => r.templateId.startsWith(prefix))),
      ).map((s) => s.level);
    expect(new Set(used('r3-trunk'))).toEqual(new Set(['intermediate', 'advanced']));
    expect(new Set(used('r3-weighted'))).toEqual(new Set(['intermediate', 'advanced']));
    expect(COACH_ROUND_SWAPS).toHaveLength(8);
  });

  it('app antigo (v1) recebe o round de antes; v2 sai sem o campo replaces', () => {
    const session = PUNCHUP_SESSIONS.find((s) => s.slug === 'int-3')!;
    const shadow = (blocks: typeof session.blocks) => blocks.find((b) => b.kind === 'shadow')!.rounds!;
    expect(shadow(session.blocks)[0].title).toBe('Potência de tronco');
    const v1 = shadow(legacyBlocks(session.blocks, () => 30));
    expect(v1[0]).toMatchObject({ title: 'Jab e footwork', templateId: 'r3-combo' });
    const v2 = shadow(withoutReplaced(session.blocks));
    expect(v2[0].templateId).toBe('r3-trunk');
    expect(v2[0]).not.toHaveProperty('replaces');
    // Os tipos novos viram livre para o app antigo, com o mesmo tempo.
    const [old] = legacyTemplates([template('r3-trunk')]);
    expect(old.segments.map((s) => s.type)).toEqual(['free', 'free', 'free']);
  });

  it('temas ligados a todos os rounds de shadow das sessões (fora os do treinador), do mesmo nível', () => {
    for (const session of PUNCHUP_SESSIONS) {
      for (const round of session.blocks.flatMap((b) => (b.kind === 'shadow' ? b.rounds! : []))) {
        if (template(round.templateId).source === 'treinador') continue;
        const theme = ROUND_THEMES.find((t) => t.id === round.themeId);
        expect({ slug: session.slug, title: round.title, ok: !!theme }).toEqual({
          slug: session.slug,
          title: round.title,
          ok: true,
        });
        expect(theme!.level).toBe(session.level);
      }
    }
  });

  it('validação dos campos novos do segmento e da fonte', () => {
    const base = { durationSec: 60, intensity: 2, restBetweenRoundsSec: 60 };
    const errorsOf = (seg: Record<string, unknown>) =>
      templateErrors({ segments: [{ ...base, ...seg }], restBetweenRoundsSec: 60 });
    expect(errorsOf({ type: 'instruction' })[0]).toMatch(/text/);
    expect(errorsOf({ type: 'instruction', text: 'Gira o tronco' })).toEqual([]);
    expect(errorsOf({ type: 'lead' })).toEqual([]);
    expect(errorsOf({ type: 'free', reminder: { speech: 'guarda alta', everySec: 5 } })[0]).toMatch(/reminder/);
    expect(errorsOf({ type: 'combo', maxActions: 7 })[0]).toMatch(/maxActions/);
    expect(errorsOf({ type: 'combo', cadence: { minSec: 6, maxSec: 4 } })[0]).toMatch(/cadência/);
    expect(errorsOf({ type: 'combo', equipment: 'rope' })[0]).toMatch(/equipment/);
    expect(
      cleanSegment({ type: 'free', durationSec: 60, intensity: 1, reminder: { speech: ' guarda alta ', everySec: 20, x: 1 }, junk: true }),
    ).toEqual({ type: 'free', durationSec: 60, intensity: 1, reminder: { speech: 'guarda alta', everySec: 20 } });
    expect(libraryItemErrors('combo', { source: 'outro' }, false)[0]).toMatch(/source/);
    expect(libraryItemErrors('combo', { source: null }, false)).toEqual([]);
    // O treinador tira a marca de um item pelo MCP (source null).
    const coachItem = LIBRARY_COMBOS.find((c) => c.source === 'treinador')!;
    const lib = mergeLibrary([
      { kind: 'combo', itemId: coachItem.id, data: { source: null }, active: true, custom: false },
    ]);
    expect(lib.combos.find((c) => c.id === coachItem.id)!.source).toBeNull();
  });
});
