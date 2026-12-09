import { PUNCHUP_SESSIONS, ROUND_TEMPLATES } from '../src/punchup/content';
import {
  achievementProgress,
  achievementStats,
  boxingDaysInWeekBefore,
  comboTokenValid,
  DoneSession,
  gymDayXp,
  isHeavyLegWorkout,
  isYoutubeUrl,
  mergeSessions,
  mergeTemplates,
  punchupWarnings,
  resolveBlocks,
  sessionBlockErrors,
  shortErrors,
  templateErrors,
  xpTotals,
} from '../src/punchup/punchup.logic';

const TEMPLATE_IDS = new Set(ROUND_TEMPLATES.map((t) => t.id));
const int1 = PUNCHUP_SESSIONS.find((s) => s.slug === 'int-1')!;

describe('PunchUp: regras (P1)', () => {
  it('vídeos: só YouTube em https (youtube.com, subdomínios e youtu.be)', () => {
    expect(isYoutubeUrl('https://www.youtube.com/watch?v=abc')).toBe(true);
    expect(isYoutubeUrl('https://youtu.be/abc')).toBe(true);
    expect(isYoutubeUrl('https://m.youtube.com/shorts/abc')).toBe(true);
    expect(isYoutubeUrl('http://youtu.be/abc')).toBe(false);
    expect(isYoutubeUrl('https://youtube.com.evil.com/x')).toBe(false);
    expect(isYoutubeUrl('https://vimeo.com/1')).toBe(false);
    expect(isYoutubeUrl('https://user:pw@youtu.be/abc')).toBe(false);
    expect(isYoutubeUrl('javascript:alert(1)')).toBe(false);
  });

  it('combos: 1–6 com "b", defesas por nome; além do 6 só se o treinador definiu', () => {
    expect(comboTokenValid('3b')).toBe(true);
    expect(comboTokenValid('slip')).toBe(true);
    expect(comboTokenValid('7')).toBe(false);
    expect(comboTokenValid('7', [7])).toBe(true);
    expect(comboTokenValid('0')).toBe(false);
    expect(comboTokenValid('jab')).toBe(false);
  });

  it('modelo de round: valida tipo, duração, intensidade, combos e teto de 10 min', () => {
    expect(templateErrors(ROUND_TEMPLATES[0])).toEqual([]);
    const errors = templateErrors({
      segments: [
        { type: 'x', durationSec: 3, intensity: 4, combos: ['1-9'] },
        { type: 'free', durationSec: 600, intensity: 1 },
      ],
      restBetweenRoundsSec: 60,
    });
    expect(errors.join(' ')).toMatch(/type/);
    expect(errors.join(' ')).toMatch(/durationSec/);
    expect(errors.join(' ')).toMatch(/intensity/);
    expect(errors.join(' ')).toMatch(/desconhecido \(9\)/);
    expect(templateErrors({ segments: [{ type: 'free', durationSec: 400, intensity: 2 }, { type: 'burst', durationSec: 300, intensity: 3 }], restBetweenRoundsSec: 60 })).toContain('o round passa de 10 min');
  });

  it('sessão editada: aquecimento primeiro, desaquecimento por último, modelos e exercícios existentes', () => {
    expect(sessionBlockErrors(int1.blocks, TEMPLATE_IDS)).toEqual([]);
    const reversed = [...int1.blocks].reverse();
    const errors = sessionBlockErrors(reversed, TEMPLATE_IDS);
    expect(errors).toContain('o aquecimento é sempre o primeiro bloco');
    expect(errors).toContain('o desaquecimento é sempre o último bloco');
    const badRound = int1.blocks.map((b) =>
      b.kind === 'shadow' ? { ...b, rounds: [{ title: 'X', cues: '', templateId: 'nao-existe', combos: ['1-2'] }] } : b,
    );
    expect(sessionBlockErrors(badRound, TEMPLATE_IDS).join(' ')).toMatch(/modelo inexistente/);
    expect(shortErrors({ ropeRounds: 9, shadowRoundIndexes: [0, 0] }, int1.blocks)).toHaveLength(2);
    expect(shortErrors(int1.short, int1.blocks)).toEqual([]);
  });

  it('ajustes por cima do conteúdo base: modelo do usuário substitui pelo id; nota do treinador marcada', () => {
    const at = new Date('2026-12-09T12:00:00Z');
    const templates = mergeTemplates([{ templateId: 'r3-60', name: 'Meu 3:00', segments: [{ type: 'free', durationSec: 180, intensity: 2 }], restBetweenRoundsSec: 30 }]);
    expect(templates.find((t) => t.id === 'r3-60')).toMatchObject({ name: 'Meu 3:00', custom: true, restBetweenRoundsSec: 30 });
    expect(templates).toHaveLength(ROUND_TEMPLATES.length + (ROUND_TEMPLATES.some((t) => t.id === 'r3-60') ? 0 : 1));
    const sessions = mergeSessions([{ slug: 'int-1', coachNote: { text: 'Guarda alta!', author: 'coach', via: 'claude', createdAt: at } }]);
    const s = sessions.find((x) => x.slug === 'int-1')!;
    expect(s.coachNote).toBe('Guarda alta!');
    expect(s.coachNoteBy).toEqual({ via: 'claude', createdAt: at });
    expect(s.blocks).toBe(int1.blocks);
  });

  it('equipamento: halter troca os itens com variação; sem corda vira corda imaginária; curta sem circuito', () => {
    const withDb = resolveBlocks(int1, { equipment: ['rope', 'dumbbell'] });
    const plain = resolveBlocks(int1, { equipment: ['rope'] });
    const circuitDb = withDb.find((b) => b.kind === 'circuit')!.items!.map((i) => i.exerciseId);
    const circuit = plain.find((b) => b.kind === 'circuit')!.items!.map((i) => i.exerciseId);
    expect(circuitDb).not.toEqual(circuit);
    expect(plain.flatMap((b) => b.items ?? []).every((i) => !('withDumbbell' in i))).toBe(true);
    const noRope = resolveBlocks(int1, { equipment: [] });
    expect(noRope.find((b) => b.kind === 'rope')!.title).toMatch(/corda imaginária/);
    expect(resolveBlocks(int1, { short: true }).some((b) => b.kind === 'circuit')).toBe(false);
  });

  it('avisos: mais de 4 dias de boxe, véspera de perna pesada (Avançado ou Intermediário completo), duas no dia', () => {
    const none = punchupWarnings({ level: 'intermediate', short: false, boxingDaysThisWeekBeforeToday: 2, punchupSessionsToday: 0, heavyLegsNext: null });
    expect(none).toEqual({ warnings: [], suggestShort: false });

    const fifth = punchupWarnings({ level: 'beginner', short: false, boxingDaysThisWeekBeforeToday: 4, punchupSessionsToday: 0, heavyLegsNext: null });
    expect(fifth.warnings.map((w) => w.code)).toEqual(['boxing_days_over_4']);
    expect(fifth.warnings[0].message).toMatch(/substitui um boxe perdido/);
    expect(fifth.suggestShort).toBe(true);

    const legs = { name: 'o treino A', when: 'next' as const };
    expect(punchupWarnings({ level: 'intermediate', short: false, boxingDaysThisWeekBeforeToday: 0, punchupSessionsToday: 0, heavyLegsNext: legs }).warnings.map((w) => w.code)).toEqual(['heavy_legs_tomorrow']);
    // Intermediário na versão curta: sem aviso de perna. Avançado: avisa mesmo na curta (sem sugerir de novo).
    expect(punchupWarnings({ level: 'intermediate', short: true, boxingDaysThisWeekBeforeToday: 0, punchupSessionsToday: 0, heavyLegsNext: legs }).warnings).toEqual([]);
    expect(punchupWarnings({ level: 'beginner', short: false, boxingDaysThisWeekBeforeToday: 0, punchupSessionsToday: 0, heavyLegsNext: legs }).warnings).toEqual([]);
    const advShort = punchupWarnings({ level: 'advanced', short: true, boxingDaysThisWeekBeforeToday: 0, punchupSessionsToday: 0, heavyLegsNext: legs });
    expect(advShort.warnings).toHaveLength(1);
    expect(advShort.suggestShort).toBe(false);

    const twice = punchupWarnings({ level: 'beginner', short: false, boxingDaysThisWeekBeforeToday: 0, punchupSessionsToday: 1, heavyLegsNext: null });
    expect(twice.warnings.map((w) => w.code)).toEqual(['punchup_twice_today']);
  });

  it('perna pesada: exercício principal de perna ou glúteo', () => {
    expect(isHeavyLegWorkout([{ isMain: true, muscleGroup: 'Perna' }])).toBe(true);
    expect(isHeavyLegWorkout([{ isMain: true, muscleGroup: 'Glúteo' }])).toBe(true);
    expect(isHeavyLegWorkout([{ isMain: false, muscleGroup: 'Perna' }, { isMain: true, muscleGroup: 'Peito' }])).toBe(false);
  });

  it('semana de boxe: dias distintos da semana (seg–dom, SP), sem contar hoje', () => {
    // 2026-12-09 é quarta: seg 07 e ter 08 contam; dom 06 é da semana anterior.
    const day = (d: string) => new Date(`${d}T03:00:00Z`);
    const today = day('2026-12-09');
    expect(boxingDaysInWeekBefore([day('2026-12-06'), day('2026-12-07'), day('2026-12-08'), day('2026-12-08'), today], today)).toBe(2);
  });

  it('XP da academia por dia (limite 120) e XP do nível desde o começo do nível', () => {
    const d = new Date('2026-12-01T03:00:00Z');
    expect(gymDayXp({ date: d })).toBe(30); // dado antigo, sem origem: academia
    expect(gymDayXp({ date: d, sources: ['punchup'] })).toBe(0);
    expect(gymDayXp({ date: d, sources: ['gym'], gym: { durationMin: 90, moreIntense: true } })).toBe(105);
    expect(gymDayXp({ date: d, sources: ['gym', 'punchup'], gym: { durationMin: 200, moreIntense: true } })).toBe(120);

    const session = (completedAt: string, xp: number): DoneSession => ({
      slug: 'beg-1', level: 'beginner', isTest: false, short: false, completedAt: new Date(completedAt), date: new Date(completedAt),
      shadowRoundsDone: 4, xp: { total: xp }, feedback: { completedAll: true, breath: 7, technique: 7 }, testPassed: null,
    });
    const totals = xpTotals(
      [session('2026-12-02T12:00:00Z', 100), session('2026-12-05T12:00:00Z', 110)],
      [{ date: new Date('2026-12-03T03:00:00Z') }, { date: new Date('2026-12-06T03:00:00Z') }],
      new Date('2026-12-04T12:00:00Z'),
    );
    expect(totals).toEqual({ totalXp: 270, levelXp: 140 });
  });

  it('conquistas: sessões, rounds, completas seguidas, academia e sequência de semanas', () => {
    const s = (day: string, extra: Partial<DoneSession> = {}): DoneSession => ({
      slug: 'beg-1', level: 'beginner', isTest: false, short: false, completedAt: new Date(`${day}T12:00:00Z`), date: new Date(`${day}T03:00:00Z`),
      shadowRoundsDone: 5, xp: { total: 100 }, feedback: { completedAll: true, breath: 7, technique: 7 }, testPassed: null, ...extra,
    });
    const sessions = [s('2026-11-16'), s('2026-11-23'), s('2026-11-30', { short: true }), s('2026-12-07')];
    const gym = [{ date: new Date('2026-11-10T03:00:00Z'), sources: ['gym'], gym: { durationMin: 60 } }];
    const stats = achievementStats(sessions, gym, [], new Date('2026-12-09T12:00:00Z'));
    expect(stats).toMatchObject({ sessions: 4, shadowRounds: 20, shortSessions: 1, fullInRow: 2, gymLogs: 1, gymMinutesBestMonth: 60, longestWeekStreak: 5 });
    const done = achievementProgress(stats).filter((a) => a.done).map((a) => a.id);
    expect(done).toEqual(expect.arrayContaining(['streak-2', 'streak-4']));
    expect(done).not.toContain('streak-8');
  });
});
