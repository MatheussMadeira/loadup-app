import {
  CADENCE_BY_LEVEL,
  comboTags,
  DEFENSE_DRILLS,
  FOOTWORK_DRILLS,
  GLOSSARY,
  LEVELS,
  LIBRARY_COMBOS,
  PUNCHUP_SESSIONS,
  ROUND_TEMPLATES,
  ROUND_THEMES,
  estimateSession,
} from '../src/punchup/content';
import {
  cadenceByLevel,
  cadenceErrors,
  comboErrors,
  legacyTemplates,
  libraryItemErrors,
  mergeLibrary,
  normalizeCombo,
  sessionBlockErrors,
  templateErrors,
} from '../src/punchup/punchup.logic';

/** Biblioteca do PunchUp (fase P4): conteúdo, variedade dos rounds, ajustes do treinador e cadência. */
describe('PunchUp: biblioteca (P4)', () => {
  it('pelo menos 30 combos por nível, todos válidos, ids únicos, vídeo vazio e busca sugerida', () => {
    for (const level of LEVELS) {
      const own = LIBRARY_COMBOS.filter((c) => c.level === level);
      expect(own.length).toBeGreaterThanOrEqual(30);
      expect(new Set(own.map((c) => c.combo)).size).toBe(own.length);
    }
    const ids = [...LIBRARY_COMBOS, ...FOOTWORK_DRILLS, ...DEFENSE_DRILLS].map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of [...LIBRARY_COMBOS, ...FOOTWORK_DRILLS, ...DEFENSE_DRILLS]) {
      expect(item.videoUrl).toBe('');
      expect(item.videoSearch.length).toBeGreaterThan(5);
    }
    expect(comboErrors(LIBRARY_COMBOS.map((c) => c.combo).slice(0, 12), [], 'x')).toEqual([]);
    for (const c of LIBRARY_COMBOS) expect(comboErrors([c.combo], [], c.id)).toEqual([]);
  });

  it('a notação cobre 1–6, corpo de 1b a 6b e as defesas sl, sr, d, roll e block', () => {
    const tokens = new Set(LIBRARY_COMBOS.flatMap((c) => c.combo.split('-')));
    for (const t of ['1', '2', '3', '4', '5', '6', '1b', '2b', '3b', '4b', 'sl', 'sr', 'd', 'roll', 'block'])
      expect(tokens).toContain(t);
    const defenseTokens = GLOSSARY.filter((g) => g.kind === 'defense').map((g) => g.token);
    expect(defenseTokens).toEqual(expect.arrayContaining(['sl', 'sr', 'd', 'roll', 'block']));
  });

  it('drills e defesas por nível; cada defesa começa pela defesa e tem contra-ataque', () => {
    for (const level of LEVELS) {
      expect(FOOTWORK_DRILLS.filter((d) => d.level === level).length).toBeGreaterThanOrEqual(6);
      expect(DEFENSE_DRILLS.filter((d) => d.level === level).length).toBeGreaterThanOrEqual(4);
      expect(ROUND_THEMES.filter((t) => t.level === level).length).toBeGreaterThanOrEqual(6);
    }
    for (const d of DEFENSE_DRILLS) {
      expect(libraryItemErrors('defense', d as never, true)).toEqual([]);
      expect(d.counter.split('-').length).toBeGreaterThanOrEqual(2);
    }
    for (const d of FOOTWORK_DRILLS) {
      expect(libraryItemErrors('drill', d as never, true)).toEqual([]);
      expect(d.speech.length).toBeLessThanOrEqual(30);
    }
  });

  it('etiquetas dos combos ligam aos temas', () => {
    expect(comboTags('1-2-3b')).toEqual(expect.arrayContaining(['jab', 'direto', 'cruzado', 'corpo']));
    expect(comboTags('sl-2')).toEqual(expect.arrayContaining(['defesa', 'direto']));
    expect(comboTags('1-2-pivot')).toContain('angulo');
    expect(comboTags('1-2-3-2')).toContain('volume');
    expect(comboTags('5-6')).toEqual(['upper']);
  });

  it('nenhum round de shadow fica no mesmo estímulo: blocos de até 45 s alternando tipos', () => {
    const shadowIds = new Set(
      PUNCHUP_SESSIONS.flatMap((s) => s.blocks.filter((b) => b.kind === 'shadow').flatMap((b) => b.rounds!.map((r) => r.templateId))),
    );
    for (const id of shadowIds) {
      const t = ROUND_TEMPLATES.find((x) => x.id === id)!;
      expect(templateErrors(t)).toEqual([]);
      // Os rounds do treinador (P5) seguem o desenho dele: minutos inteiros ou um bloco só.
      if (t.source === 'treinador') continue;
      for (const seg of t.segments) expect(seg.durationSec).toBeLessThanOrEqual(45);
      t.segments.forEach((seg, i) => {
        if (i > 0) expect(seg.type).not.toBe(t.segments[i - 1].type);
      });
      if (id !== 'sprint-30x6') expect(new Set(t.segments.map((s) => s.type)).size).toBeGreaterThanOrEqual(2);
    }
    // Corda também troca de ritmo.
    for (const id of ['rope2', 'rope3', 'rope3-45']) {
      const t = ROUND_TEMPLATES.find((x) => x.id === id)!;
      expect(new Set(t.segments.map((s) => s.type))).toEqual(new Set(['free', 'burst']));
    }
  });

  it('aquecimento e desaquecimento com mobilidade e alongamentos explícitos, sessões válidas', () => {
    const ids = new Set(PUNCHUP_SESSIONS[0].blocks[0].items!.map((i) => i.exerciseId));
    for (const id of ['mob-ankle', 'mob-hip', 'mob-trunk', 'mob-shoulder', 'mob-wrist', 'mob-neck'])
      expect(ids).toContain(id);
    const cool = PUNCHUP_SESSIONS[0].blocks.at(-1)!.items!.map((i) => i.exerciseId);
    expect(cool).toEqual(expect.arrayContaining(['str-calf', 'str-hip-flexor', 'str-hamstring', 'str-chest', 'str-forearm', 'str-neck']));
    const templateIds = new Set(ROUND_TEMPLATES.map((t) => t.id));
    for (const s of PUNCHUP_SESSIONS) {
      expect(sessionBlockErrors(s.blocks, templateIds)).toEqual([]);
      expect(estimateSession(s).totalSec / 60).toBeLessThan(80);
    }
  });

  it('mergeLibrary: edição por cima do base, item novo, desativado e vídeo do mapa', () => {
    const at = new Date('2026-12-09T12:00:00Z');
    const lib = mergeLibrary(
      [
        { kind: 'combo', itemId: 'c-beg-01', data: { note: 'Do treinador' }, active: true, custom: false, updatedBy: { via: 'claude', at } },
        { kind: 'combo', itemId: 'c-beg-02', data: {}, active: false, custom: false },
        { kind: 'drill', itemId: 'fw-x-sombra', data: { level: 'beginner', name: 'Sombra', speech: 'sombra', description: 'x', cues: [] }, active: true, custom: true },
      ],
      { 'fw-in-out': 'https://youtu.be/abc' },
    );
    expect(lib.combos.find((c) => c.id === 'c-beg-01')).toMatchObject({ note: 'Do treinador', active: true, updatedBy: { via: 'claude' } });
    expect(lib.combos.find((c) => c.id === 'c-beg-02')!.active).toBe(false);
    expect(lib.drills.find((d) => d.id === 'fw-x-sombra')).toMatchObject({ custom: true, name: 'Sombra', videoUrl: '' });
    expect(lib.drills.find((d) => d.id === 'fw-in-out')!.videoUrl).toBe('https://youtu.be/abc');
    expect(lib.defenses[0].tags).toContain('defesa');
  });

  it('validação do que o treinador manda; combos em minúsculas', () => {
    expect(normalizeCombo(' SL - 2 - 3B ')).toBe('sl-2-3b');
    expect(libraryItemErrors('combo', { level: 'advanced', combo: '1-2-9' }, true)).not.toEqual([]);
    expect(libraryItemErrors('combo', { level: 'advanced', combo: 'sl-2' }, true)).toEqual([]);
    expect(libraryItemErrors('defense', { counter: '2-3' }, false)[0]).toMatch(/comece pela defesa/);
    expect(libraryItemErrors('drill', { level: 'beginner', name: 'X' }, true).length).toBeGreaterThan(0);
    expect(libraryItemErrors('drill', { speech: 'ok' }, false)).toEqual([]);
  });

  it('cadência: padrão por nível, a do treinador por cima, limites 2–8', () => {
    expect(CADENCE_BY_LEVEL).toEqual({
      beginner: { minSec: 4, maxSec: 5 },
      intermediate: { minSec: 3, maxSec: 4 },
      advanced: { minSec: 2, maxSec: 3 },
    });
    expect(cadenceByLevel({ advanced: { minSec: 3, maxSec: 3 } }).advanced).toEqual({ minSec: 3, maxSec: 3 });
    expect(cadenceByLevel(undefined).beginner).toEqual({ minSec: 4, maxSec: 5 });
    expect(cadenceErrors(1, 3)).not.toEqual([]);
    expect(cadenceErrors(5, 4)).not.toEqual([]);
    expect(cadenceErrors(2, 8)).toEqual([]);
  });

  it('app antigo: footwork vira free e defense vira combo, mesmo tempo', () => {
    const t = ROUND_TEMPLATES.find((x) => x.id === 'r3-combo')!;
    const [old] = legacyTemplates([t]);
    expect(old.segments.map((s) => s.type)).toEqual(['combo', 'free', 'combo', 'combo', 'free']);
    expect(old.segments.map((s) => s.durationSec)).toEqual(t.segments.map((s) => s.durationSec));
  });
});
