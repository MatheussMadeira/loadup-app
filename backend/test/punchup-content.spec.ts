import {
  ACHIEVEMENTS,
  estimateSession,
  estimateShort,
  GLOSSARY,
  GYM_DAILY_CAP_XP,
  gymXpCapped,
  gymXpRaw,
  LEVEL_XP_TARGET,
  LEVELS,
  nextLevel,
  PUNCHUP_SESSIONS,
  roundDurationSec,
  ROUND_TEMPLATES,
  sessionXp,
  shortBlocks,
  templateOf,
  testPassed,
  testUnlocked,
  trackDone,
} from '../src/punchup/content';

const DEFENSES = new Set(GLOSSARY.filter((g) => g.kind === 'defense').map((g) => g.token));
const EXERCISES = new Set(GLOSSARY.filter((g) => g.kind === 'exercise').map((g) => g.id));
const validToken = (t: string) => /^[1-6]b?$/.test(t) || DEFENSES.has(t as never);

describe('PunchUp: conteúdo (P0)', () => {
  it('glossário: golpes 1–6, as 6 defesas do SPEC e vídeos sem URL inventada', () => {
    const punches = GLOSSARY.filter((g) => g.kind === 'punch').map((g) => g.token);
    expect(punches).toEqual(['1', '2', '3', '4', '5', '6']);
    expect([...DEFENSES].sort()).toEqual(['angle', 'back', 'block', 'd', 'feint', 'pivot', 'roll', 'sl', 'slip', 'sr', 'step']); // P4: sl, sr, d · P5: feint, back
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) {
      expect(g.videoUrl).toBe('');
      expect(g.videoSearch.length).toBeGreaterThan(5);
    }
  });

  it('modelos de round: ids únicos, os 4 prontos do editor e segmentos válidos', () => {
    expect(new Set(ROUND_TEMPLATES.map((t) => t.id)).size).toBe(ROUND_TEMPLATES.length);
    expect(roundDurationSec(templateOf('r3-pressure'))).toBe(180); // 2:30 + 0:30
    expect(roundDurationSec(templateOf('sprint-30x6'))).toBe(360); // 30 s × 6
    expect(roundDurationSec(templateOf('tabata'))).toBe(240); // Tabata 20/10
    expect(roundDurationSec(templateOf('r3-free'))).toBe(180); // 3:00 livre
    for (const t of ROUND_TEMPLATES) {
      for (const s of t.segments) {
        expect(s.durationSec).toBeGreaterThan(0);
        expect([1, 2, 3]).toContain(s.intensity);
      }
    }
  });

  it('6 a 8 sessões por nível mais uma prova, slugs únicos, ordem contínua', () => {
    expect(new Set(PUNCHUP_SESSIONS.map((s) => s.slug)).size).toBe(PUNCHUP_SESSIONS.length);
    for (const level of LEVELS) {
      const list = PUNCHUP_SESSIONS.filter((s) => s.level === level).sort((a, b) => a.order - b.order);
      const regular = list.filter((s) => !s.isTest);
      expect(regular.length).toBeGreaterThanOrEqual(6);
      expect(regular.length).toBeLessThanOrEqual(8);
      expect(list.filter((s) => s.isTest)).toHaveLength(1);
      expect(list[list.length - 1].isTest).toBe(true);
      expect(list.map((s) => s.order)).toEqual(list.map((_, i) => i + 1));
    }
  });

  it('toda sessão: aquecimento primeiro, desaquecimento por último, referências válidas', () => {
    for (const s of PUNCHUP_SESSIONS) {
      expect(s.blocks[0].kind).toBe('warmup');
      expect(s.blocks[s.blocks.length - 1].kind).toBe('cooldown');
      for (const b of s.blocks) {
        for (const it of b.items ?? []) {
          expect(EXERCISES.has(it.exerciseId)).toBe(true);
          if (it.withDumbbell) expect(EXERCISES.has(it.withDumbbell.exerciseId)).toBe(true);
        }
        for (const round of b.rounds ?? []) {
          expect(() => templateOf(round.templateId)).not.toThrow();
          for (const combo of round.combos ?? []) {
            for (const token of combo.split('-')) expect(validToken(token)).toBe(true);
          }
        }
      }
      const shadow = s.blocks.find((b) => b.kind === 'shadow')!;
      for (const i of s.short.shadowRoundIndexes) expect(shadow.rounds![i]).toBeDefined();
    }
  });

  it('Intermediário 1 é o plano Boxe em casa: 4 rounds de corda 3:00, 6 de shadow, circuito de 3 voltas', () => {
    const s = PUNCHUP_SESSIONS.find((x) => x.slug === 'int-1')!;
    const rope = s.blocks.find((b) => b.kind === 'rope')!;
    const shadow = s.blocks.find((b) => b.kind === 'shadow')!;
    const circuit = s.blocks.find((b) => b.kind === 'circuit')!;
    expect(rope.rounds!.map((r) => r.title)).toEqual(['Pulo básico', 'Boxer skip', 'Variações', 'Intervalado']);
    expect(shadow.rounds!.map((r) => r.title)).toEqual([
      'Jab e footwork',
      '1-2 + ângulo',
      'Corpo e cabeça',
      'Defesa e contra',
      'Combinações',
      'Pressão',
    ]);
    expect(circuit.laps).toBe(3);
    expect(circuit.items!.map((i) => i.exerciseId)).toEqual([
      'ex-sprawl',
      'ex-t-pushup',
      'ex-fast-punches',
      'ex-plank-tap',
      'ex-dead-bug',
      'ex-russian-twist',
    ]);
  });

  it('versão curta: sem circuito e entre 20 e 30 min; sessão completa mais longa por nível', () => {
    const avg = (level: string) => {
      const list = PUNCHUP_SESSIONS.filter((s) => s.level === level);
      return list.reduce((sum, s) => sum + estimateSession(s).totalSec, 0) / list.length;
    };
    expect(avg('beginner')).toBeLessThan(avg('intermediate'));
    expect(avg('intermediate')).toBeLessThan(avg('advanced'));
    for (const s of PUNCHUP_SESSIONS) {
      expect(shortBlocks(s).some((b) => b.kind === 'circuit')).toBe(false);
      const min = estimateShort(s).totalSec / 60;
      expect(min).toBeGreaterThanOrEqual(20);
      expect(min).toBeLessThanOrEqual(30);
    }
  });

  it('progressão dentro do nível: rounds de shadow nunca diminuem', () => {
    for (const level of LEVELS) {
      const rounds = PUNCHUP_SESSIONS.filter((s) => s.level === level)
        .sort((a, b) => a.order - b.order)
        .map((s) => estimateSession(s).shadowRounds);
      rounds.slice(1).forEach((n, i) => expect(n).toBeGreaterThanOrEqual(rounds[i]));
    }
  });

  it('Avançado: no máximo 8 rounds de shadow nas sessões normais; 9 só na prova', () => {
    const adv = PUNCHUP_SESSIONS.filter((s) => s.level === 'advanced');
    for (const s of adv.filter((x) => !x.isTest)) expect(estimateSession(s).shadowRounds).toBeLessThanOrEqual(8);
    expect(estimateSession(adv.find((x) => x.isTest)!).shadowRounds).toBe(9);
  });

  it('XP: completa, curta, parcial e prova; a meta do nível pede ~6–7 sessões', () => {
    expect(sessionXp({ level: 'intermediate', workSec: 36 * 60, completedAll: true, short: false })).toBe(172);
    expect(sessionXp({ level: 'intermediate', workSec: 16 * 60, completedAll: true, short: true })).toBe(92);
    expect(sessionXp({ level: 'intermediate', workSec: 10 * 60, completedAll: false, short: false })).toBe(70);
    expect(sessionXp({ level: 'beginner', workSec: 20 * 60, completedAll: true, short: false, testPassed: true })).toBe(220);
    // Trilha: completa, ou ≥ 75% dos rounds sem encerrar antes.
    expect(trackDone({ completedAll: true, partial: false, skippedRounds: 0, plannedRounds: 6 })).toBe(true);
    expect(trackDone({ completedAll: false, partial: false, skippedRounds: 2, plannedRounds: 8 })).toBe(true);
    expect(trackDone({ completedAll: false, partial: false, skippedRounds: 2, plannedRounds: 6 })).toBe(false);
    expect(trackDone({ completedAll: false, partial: false, skippedRounds: 1, plannedRounds: 6 })).toBe(true);
    expect(trackDone({ completedAll: false, partial: true, skippedRounds: 1, plannedRounds: 8 })).toBe(false);
    expect(trackDone({ completedAll: false, partial: false, skippedRounds: 0, plannedRounds: 6 })).toBe(false);
    // Round pulado: não completou, mas não é parcial (base cheia, só o trabalho cai).
    expect(sessionXp({ level: 'intermediate', workSec: 30 * 60, completedAll: false, partial: false, short: false })).toBe(160);
    expect(sessionXp({ level: 'intermediate', workSec: 30 * 60, completedAll: true, partial: true, short: false })).toBe(110);
    for (const level of LEVELS) {
      const list = PUNCHUP_SESSIONS.filter((s) => s.level === level && !s.isTest);
      const total = list.reduce(
        (sum, s) => sum + sessionXp({ level, workSec: estimateSession(s).workSec, completedAll: true, short: false }),
        0,
      );
      // Fazer cada sessão uma vez chega perto da meta; a academia ou uma repetição completa.
      expect(total).toBeGreaterThanOrEqual(LEVEL_XP_TARGET[level] * 0.8);
      expect(total).toBeLessThanOrEqual(LEVEL_XP_TARGET[level] * 1.3);
    }
  });

  it('XP da academia: toque rápido, por minuto, bônus e limite diário', () => {
    expect(gymXpRaw({})).toBe(30);
    expect(gymXpRaw({ durationMin: 60 })).toBe(60);
    expect(gymXpRaw({ durationMin: 20 })).toBe(30);
    expect(gymXpRaw({ durationMin: 300, moreIntense: true })).toBe(135);
    expect(gymXpCapped({ durationMin: 90 }, 0)).toBe(90);
    expect(gymXpCapped({ durationMin: 90 }, 90)).toBe(GYM_DAILY_CAP_XP - 90);
    expect(gymXpCapped({ durationMin: 90 }, 200)).toBe(0);
  });

  it('subida: prova liberada só com sessões, XP e feedback; aprovação exige tudo', () => {
    const base = {
      level: 'beginner' as const,
      levelXp: 800,
      levelSlugs: ['a', 'b'],
      completedSlugs: ['a', 'b'],
      recentFeedback: [
        { breath: 6, technique: 7 },
        { breath: 6, technique: 6 },
        { breath: 7, technique: 6 },
      ],
    };
    expect(testUnlocked(base).unlocked).toBe(true);
    expect(testUnlocked({ ...base, completedSlugs: ['a'] }).missing[0]).toMatch(/1 sessão/);
    expect(testUnlocked({ ...base, levelXp: 100 }).unlocked).toBe(false);
    expect(testUnlocked({ ...base, recentFeedback: base.recentFeedback.slice(0, 2) }).unlocked).toBe(false);
    expect(testPassed({ completedAll: true, pain: false, technique: 6, breath: 5 })).toBe(true);
    expect(testPassed({ completedAll: true, pain: true, technique: 9, breath: 9 })).toBe(false);
    expect(nextLevel('beginner')).toBe('intermediate');
    expect(nextLevel('advanced')).toBeNull();
  });

  it('conquistas: ids únicos, as 4 categorias do SPEC e homenagens só em texto', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(ACHIEVEMENTS.map((a) => a.category))).toEqual(new Set(['streak', 'rounds', 'levels', 'gym']));
    for (const a of ACHIEVEMENTS) if (a.homage) expect(a.homage).toMatch(/^Homenagem a /);
  });

  // Tabela usada no relatório e no documento de metodologia.
  it('imprime a tabela de sessões quando PRINT_PUNCHUP=1', () => {
    if (!process.env.PRINT_PUNCHUP) return;
    const rows = PUNCHUP_SESSIONS.map((s) => {
      const full = estimateSession(s);
      const short = estimateShort(s);
      return [
        s.slug,
        s.title,
        full.shadowRounds,
        Math.round(full.totalSec / 60),
        Math.round(short.totalSec / 60),
        Math.round(full.workSec / 60),
        sessionXp({ level: s.level, workSec: full.workSec, completedAll: true, short: false }),
      ].join(' | ');
    });
    console.log(rows.join('\n'));
  });
});
