import { Types } from 'mongoose';
import { getDayOfWeek, getSaoPauloStartOfDayUtc, saoPauloDayKey } from '../src/common/utils/timezone.util';
import { callTool } from '../src/mcp/mcp.tools';
import { estimateSession, PUNCHUP_SESSIONS, sessionXp } from '../src/punchup/content';
import { setupPunchup } from '../src/punchup/punchup.setup';
import { TrainingDomainService } from '../src/training-domain/training-domain.service';
import { bearer, closeTestApp, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** PunchUp (fase P1): trilha, sessões pela fila offline, XP, prova, academia, avisos, MCP e setup. */
describe('PunchUp (e2e)', () => {
  let ctx: TestContext;
  let seq = 0;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const http = () => ctx.http();
  const clientId = () => `cid-${Date.now()}-${++seq}`;
  const plan = (slug: string) => estimateSession(PUNCHUP_SESSIONS.find((s) => s.slug === slug)!);

  const complete = (user: TestUser, slug: string, extra: Record<string, unknown> = {}, id = clientId()) =>
    http()
      .post(`/punchup/sessions/${id}/complete`)
      .set(bearer(user.token))
      .send({
        slug,
        workSec: plan(slug).workSec,
        durationSec: plan(slug).totalSec,
        shadowRoundsDone: plan(slug).shadowRounds,
        completedAll: true,
        breath: 7,
        technique: 7,
        effort: 7,
        ...extra,
      });

  it('primeiro acesso: perfil Iniciante, próxima beg-1, conteúdo completo com vídeos vazios', async () => {
    const user = await registerUser(ctx);
    const progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    expect(progress.body).toMatchObject({ level: 'beginner', totalXp: 0, levelXp: 0, levelXpTarget: 700, testUnlocked: false, next: { slug: 'beg-1' } });
    expect(progress.body.week).toMatchObject({ boxingDays: 0, target: 3 });
    expect(progress.body.track[0].sessions[0].state).toBe('next');
    expect(progress.body.track[0].sessions[1].state).toBe('locked');

    const content = await http().get('/punchup/content').set(bearer(user.token)).expect(200);
    expect(content.body.sessions).toHaveLength(PUNCHUP_SESSIONS.length);
    expect(content.body.sessions[0].estimates.full.minutes).toBeGreaterThan(30);
    const kinds = content.body.sessions[0].shortBlocks.map((b: { kind: string }) => b.kind);
    expect(kinds).not.toContain('circuit');
    expect(kinds[0]).toBe('warmup');
    expect(content.body.glossary.every((g: { videoUrl: string }) => g.videoUrl === '')).toBe(true);
    expect(content.body.achievements.length).toBeGreaterThan(10);
  });

  it('início e conclusão idempotentes por clientId; conclusão cria o dia de boxe e dá o XP', async () => {
    const user = await registerUser(ctx);
    const id = clientId();
    const start = { clientId: id, slug: 'beg-1', equipment: ['rope'] };
    const a = await http().post('/punchup/sessions').set(bearer(user.token)).send(start).expect(201);
    const b = await http().post('/punchup/sessions').set(bearer(user.token)).send(start).expect(201);
    expect(b.body._id).toBe(a.body._id);
    expect(a.body).toMatchObject({ status: 'in_progress', level: 'beginner', shadowRoundsPlanned: plan('beg-1').shadowRounds });

    const done = await complete(user, 'beg-1', {}, id).expect(201);
    const expected = sessionXp({ level: 'beginner', workSec: plan('beg-1').workSec, completedAll: true, short: false });
    expect(done.body.xp.total).toBe(expected);
    expect(done.body.newAchievements.map((x: { id: string }) => x.id)).toContain('sessions-1');
    expect(done.body.progress).toMatchObject({ totalXp: expected, next: { slug: 'beg-2' } });
    const again = await complete(user, 'beg-1', { breath: 1 }, id).expect(201);
    expect(again.body.xp.total).toBe(expected);
    expect(again.body.session.feedback.breath).toBe(7);

    const activity = await ctx.connection.collection('activities').findOne({ userId: new Types.ObjectId(user.id) });
    expect(activity).toMatchObject({ type: 'boxing', sources: ['punchup'] });
    const week = await http().get('/program/week').set(bearer(user.token)).expect(200);
    expect(JSON.stringify(week.body)).toContain(saoPauloDayKey(new Date()));
  });

  it('tempo de trabalho acima do planejado é limitado; dor com "encerrar" vira parcial', async () => {
    const user = await registerUser(ctx);
    const id = clientId();
    await http().post('/punchup/sessions').set(bearer(user.token)).send({ clientId: id, slug: 'beg-2' }).expect(201);
    await http().post(`/punchup/sessions/${id}/pain`).set(bearer(user.token)).send({ outcome: 'stopped', note: 'ombro' }).expect(201);
    const done = await complete(user, 'beg-2', { workSec: 99999 > 4 * 3600 ? 4 * 3600 : 99999 }, id).expect(201);
    const cap = Math.round(plan('beg-2').workSec * 1.15);
    expect(done.body.session.workSec).toBe(cap);
    expect(done.body.session.feedback.completedAll).toBe(false);
    expect(done.body.session.pain).toMatchObject({ outcome: 'stopped', note: 'ombro' });
    expect(done.body.xp.total).toBe(sessionXp({ level: 'beginner', workSec: cap, completedAll: false, short: false }));
    // Parcial não conta como sessão completa: a trilha continua na beg-2.
    const progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    expect(progress.body.next.slug).toBe('beg-1');
  });

  it('pular round: registra os rounds, tira só o trabalho deles e não vira parcial; encerrar antes vira', async () => {
    const user = await registerUser(ctx);
    const full = plan('beg-3');
    const less = full.workSec - 2 * 180;
    const skippedRounds = [
      { blockIndex: 2, kind: 'shadow', round: 3, title: 'Shadow livre' },
      { blockIndex: 2, kind: 'shadow', round: 4 },
      { blockIndex: 2, kind: 'shadow', round: 4 },
    ];
    const done = await complete(user, 'beg-3', {
      workSec: less,
      shadowRoundsDone: full.shadowRounds - 2,
      completedAll: true,
      endedEarly: false,
      skippedRounds,
    }).expect(201);
    expect(done.body.session.feedback.completedAll).toBe(false);
    expect(done.body.session.endedEarly).toBe(false);
    expect(done.body.session.skippedRounds).toEqual([
      { blockIndex: 2, kind: 'shadow', round: 3, title: 'Shadow livre' },
      { blockIndex: 2, kind: 'shadow', round: 4 },
    ]);
    const fullBase = sessionXp({ level: 'beginner', workSec: less, completedAll: true, short: false });
    expect(done.body.xp.total).toBe(fullBase);

    const early = await complete(user, 'beg-4', { workSec: 600, completedAll: false, endedEarly: true }).expect(201);
    expect(early.body.xp.total).toBe(sessionXp({ level: 'beginner', workSec: 600, completedAll: false, short: false }));

    const history = await callTool(ctx.app.get(TrainingDomainService), user.id, 'get_punchup_history', {});
    const text = JSON.stringify(JSON.parse(history!.content[0].text));
    expect(text).toContain('"skippedRounds":[{"kind":"shadow","round":4,"title":"Shadow livre"},{"kind":"shadow","round":5}]');
    expect(text).toContain('"endedEarly":true');

    const bad = await complete(user, 'beg-1', { skippedRounds: [{ blockIndex: 1, kind: 'warmup', round: 0 }] }).expect(400);
    expect(bad.body.message).toBeTruthy();
  });

  it('trilha: com round pulado conta como feita se fez 75% dos rounds e não encerrou antes', async () => {
    const user = await registerUser(ctx);
    const roundsOf = (slug: string) =>
      PUNCHUP_SESSIONS.find((s) => s.slug === slug)!
        .blocks.map((b, blockIndex) => ({ b, blockIndex }))
        .filter(({ b }) => b.kind === 'rope' || b.kind === 'shadow')
        .flatMap(({ b, blockIndex }) => b.rounds!.map((_, round) => ({ blockIndex, kind: b.kind, round })));
    const next = async () => (await http().get('/punchup/progress').set(bearer(user.token)).expect(200)).body.next.slug;

    // beg-1: pula 25% (arredondado para baixo) → conta.
    const r1 = roundsOf('beg-1');
    const ok = await complete(user, 'beg-1', { completedAll: false, endedEarly: false, skippedRounds: r1.slice(0, Math.floor(r1.length * 0.25)) }).expect(201);
    expect(ok.body.session.trackDone).toBe(true);
    expect(ok.body.session.feedback.completedAll).toBe(false);
    expect(await next()).toBe('beg-2');

    // beg-2: pula mais de 25% → não conta, mas o XP entra com a base cheia.
    const r2 = roundsOf('beg-2');
    const many = r2.slice(0, Math.floor(r2.length * 0.25) + 1);
    const low = await complete(user, 'beg-2', { workSec: 600, completedAll: false, endedEarly: false, skippedRounds: many }).expect(201);
    expect(low.body.session.trackDone).toBe(false);
    expect(low.body.xp.total).toBe(sessionXp({ level: 'beginner', workSec: 600, completedAll: true, short: false }));
    expect(await next()).toBe('beg-2');

    // Um round pulado, mas encerrou antes do fim → não conta.
    const early = await complete(user, 'beg-2', { completedAll: false, endedEarly: true, skippedRounds: r2.slice(0, 1) }).expect(201);
    expect(early.body.session.trackDone).toBe(false);
    expect(await next()).toBe('beg-2');

    // App antigo (sem os campos novos): vale o "completei todos", como antes.
    const old = await complete(user, 'beg-2').expect(201);
    expect(old.body.session.trackDone).toBe(true);
    expect(await next()).toBe('beg-3');
  });

  it('conclusão offline sem o início chegar; data até 3 dias atrás', async () => {
    const user = await registerUser(ctx);
    const old = saoPauloDayKey(new Date(Date.now() - 5 * 86_400_000));
    const bad = await complete(user, 'beg-1', { date: old }).expect(400);
    expect(bad.body.code).toBe('INVALID_DATE');
    const yesterday = saoPauloDayKey(new Date(Date.now() - 86_400_000));
    const ok = await complete(user, 'beg-1', { date: yesterday }).expect(201);
    expect(saoPauloDayKey(new Date(ok.body.session.date))).toBe(yesterday);
  });

  it('boxe na academia: toque rápido 30 XP, formulário completa o mesmo dia, limite de 120; desfazer mantém o PunchUp', async () => {
    const user = await registerUser(ctx);
    await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    await http().post('/activities').set(bearer(user.token)).send({ type: 'boxing' }).expect(201);
    let progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    expect(progress.body.totalXp).toBe(30);

    const form = await http()
      .post('/punchup/gym')
      .set(bearer(user.token))
      .send({ durationMin: 90, activities: ['pads', 'bag'], moreIntense: true, progress: true, notes: 'Manopla boa' })
      .expect(201);
    expect(form.body.xp).toBe(105);
    expect(form.body.activity.gym.progress).toBe('yes');
    const some = await http().post('/punchup/gym').set(bearer(user.token)).send({ durationMin: 90, moreIntense: true, progress: 'some' }).expect(201);
    expect(some.body.activity.gym.progress).toBe('some');
    await http().post('/punchup/gym').set(bearer(user.token)).send({ progress: 'maybe' }).expect(400);
    expect(form.body.newAchievements.map((a: { id: string }) => a.id)).toContain('gym-1');
    const big = await http().post('/punchup/gym').set(bearer(user.token)).send({ durationMin: 200, moreIntense: true }).expect(201);
    expect(big.body.xp).toBe(120);
    const all = await ctx.connection.collection('activities').find({ userId: new Types.ObjectId(user.id) }).toArray();
    expect(all).toHaveLength(1);
    expect(all[0].sources).toEqual(['gym']);

    await complete(user, 'beg-1').expect(201);
    const day = await ctx.connection.collection('activities').findOne({ userId: new Types.ObjectId(user.id) });
    expect(day!.sources).toEqual(['gym', 'punchup']);
    const removed = await http().delete(`/activities/${String(day!._id)}`).set(bearer(user.token)).expect(200);
    expect(removed.body).toMatchObject({ deleted: true, keptPunchup: true });
    const kept = await ctx.connection.collection('activities').findOne({ userId: new Types.ObjectId(user.id) });
    expect(kept).toMatchObject({ sources: ['punchup'] });
    expect(kept!.gym).toBeUndefined();
    progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    expect(progress.body.week.boxingDays).toBe(1);
  });

  it('avisos do "Antes do treino": duas no mesmo dia e véspera de perna pesada (ficha semanal)', async () => {
    const user = await registerUser(ctx);
    const first = await http().get('/punchup/precheck').query({ slug: 'int-1' }).set(bearer(user.token)).expect(200);
    expect(first.body).toMatchObject({ warnings: [], suggestShort: false });

    const tomorrow = getDayOfWeek(new Date(Date.now() + 86_400_000));
    await ctx.connection.collection('trainingsheets').insertOne({
      userId: new Types.ObjectId(user.id),
      days: [{ dayOfWeek: tomorrow, status: 'training', order: 1, exercises: [{ _id: 'e1', name: 'Agachamento livre', muscleGroup: 'Perna', isMain: true, series: [], order: 1, database: true }] }],
      snapshots: [],
      version: 1,
    });
    await complete(user, 'beg-1').expect(201);
    const second = await http().get('/punchup/precheck').query({ slug: 'int-1' }).set(bearer(user.token)).expect(200);
    expect(second.body.warnings.map((w: { code: string }) => w.code)).toEqual(['heavy_legs_tomorrow', 'punchup_twice_today']);
    expect(second.body.suggestShort).toBe(true);
    const short = await http().get('/punchup/precheck').query({ slug: 'int-1', short: 'true' }).set(bearer(user.token)).expect(200);
    expect(short.body.warnings.map((w: { code: string }) => w.code)).toEqual(['punchup_twice_today']);
    expect(short.body.suggestShort).toBe(false);
  });

  it('subida de nível: 6 sessões completas + XP + feedback liberam a prova; aprovada sobe para o Intermediário', async () => {
    const user = await registerUser(ctx);
    for (const slug of ['beg-1', 'beg-2', 'beg-3', 'beg-4', 'beg-5', 'beg-6']) await complete(user, slug).expect(201);
    let progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    if (progress.body.levelXp < 700) {
      expect(progress.body.testUnlocked).toBe(false);
      expect(progress.body.testMissing.join(' ')).toMatch(/XP/);
      await http().post('/punchup/gym').set(bearer(user.token)).send({ durationMin: 60 }).expect(201);
      progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    }
    expect(progress.body).toMatchObject({ testUnlocked: true, next: { slug: 'beg-test', isTest: true } });

    // Pulou um round: reprova mesmo marcando "completei" e notas boas.
    const skip = await complete(user, 'beg-test', {
      technique: 9,
      breath: 9,
      skippedRounds: [{ blockIndex: 2, kind: 'shadow', round: 1 }],
    }).expect(201);
    expect(skip.body).toMatchObject({ testPassed: false, levelUp: null });
    // Reprovada (técnica 5): sem bônus, sem subir.
    const fail = await complete(user, 'beg-test', { technique: 5 }).expect(201);
    expect(fail.body).toMatchObject({ testPassed: false, levelUp: null });
    const pass = await complete(user, 'beg-test', { technique: 6, breath: 5 }).expect(201);
    expect(pass.body.testPassed).toBe(true);
    expect(pass.body.xp.bonus).toBe(100);
    expect(pass.body.levelUp).toEqual({ from: 'beginner', to: 'intermediate' });
    expect(pass.body.newAchievements.map((a: { id: string }) => a.id)).toEqual(expect.arrayContaining(['test-1', 'level-beginner']));
    expect(pass.body.progress).toMatchObject({ level: 'intermediate', levelXp: 0, levelXpTarget: 1200, next: { slug: 'int-1' }, testsPassed: ['beginner'] });
  });

  it('prova antes de liberar conta como sessão normal (sem bônus nem subida)', async () => {
    const user = await registerUser(ctx);
    const res = await complete(user, 'beg-test', { technique: 9, breath: 9 }).expect(201);
    expect(res.body).toMatchObject({ testPassed: false, levelUp: null });
    expect(res.body.xp.bonus).toBe(0);
  });

  it('configurações: nível escolhido nos primeiros passos, meta de boxe, guarda, voz', async () => {
    const user = await registerUser(ctx);
    const res = await http()
      .patch('/punchup/settings')
      .set(bearer(user.token))
      .send({ level: 'intermediate', weeklyBoxingTarget: 4, stance: 'southpaw', voiceEverySec: 4, onboardingDone: true, equipment: ['rope', 'dumbbell'] })
      .expect(200);
    expect(res.body).toMatchObject({ level: 'intermediate', next: { slug: 'int-1' }, week: { target: 4 } });
    expect(res.body.settings).toMatchObject({ stance: 'southpaw', voiceEverySec: 4, onboardingDone: true, equipment: ['rope', 'dumbbell'] });
    await http().patch('/punchup/settings').set(bearer(user.token)).send({ voiceEverySec: 5 }).expect(400);
    const cadence = await http().patch('/punchup/settings').set(bearer(user.token)).send({ cadenceMinSec: 3, cadenceMaxSec: 5 }).expect(200);
    expect(cadence.body.settings).toMatchObject({ cadenceMinSec: 3, cadenceMaxSec: 5 });
    await http().patch('/punchup/settings').set(bearer(user.token)).send({ cadenceMinSec: 6, cadenceMaxSec: 5 }).expect(400);
    await http().patch('/punchup/settings').set(bearer(user.token)).send({ cadenceMinSec: 1, cadenceMaxSec: 5 }).expect(400);
    const back = await http().patch('/punchup/settings').set(bearer(user.token)).send({ cadenceMinSec: null, cadenceMaxSec: null }).expect(200);
    expect(back.body.settings).toMatchObject({ cadenceMinSec: null, cadenceMaxSec: null });
    // Velocidade da voz: padrão 1,1; aceita 0,7–1,6.
    expect(back.body.settings.voiceRate).toBe(1.1);
    const slow = await http().patch('/punchup/settings').set(bearer(user.token)).send({ voiceRate: 0.9 }).expect(200);
    expect(slow.body.settings.voiceRate).toBe(0.9);
    await http().patch('/punchup/settings').set(bearer(user.token)).send({ voiceRate: 2 }).expect(400);
    await http().patch('/punchup/settings').set(bearer(user.token)).send({ voiceRate: 0.5 }).expect(400);
  });

  describe('MCP (treinador via Claude)', () => {
    const tool = async (user: TestUser, name: string, args: Record<string, unknown> = {}) => {
      const result = await callTool(ctx.app.get(TrainingDomainService), user.id, name, args);
      const text = result!.content[0].text;
      return { error: result!.isError ? text : null, body: result!.isError ? null : JSON.parse(text) };
    };

    it('lê sessões, sessão, glossário, progresso e histórico', async () => {
      const user = await registerUser(ctx);
      const list = await tool(user, 'list_punchup_sessions', { level: 'intermediate' });
      expect(list.body.map((s: { slug: string }) => s.slug)).toContain('int-1');
      const session = await tool(user, 'get_punchup_session', { slug: 'int-1' });
      expect(session.body.title).toBe('Boxe em casa');
      expect(session.body.templates.length).toBeGreaterThan(0);
      expect((await tool(user, 'get_punchup_session', { slug: 'nao-existe' })).error).toMatch(/PUNCHUP_SESSION_NOT_FOUND/);
      expect((await tool(user, 'get_punchup_glossary')).body.items.length).toBeGreaterThan(20);
      expect((await tool(user, 'get_punchup_methodology')).body.methodology).toMatch(/substitui um boxe de academia perdido/i);
      await complete(user, 'beg-1').expect(201);
      expect((await tool(user, 'get_punchup_history')).body.sessions[0]).toMatchObject({ slug: 'beg-1', status: 'completed' });
      expect((await tool(user, 'get_punchup_progress')).body.totalXp).toBeGreaterThan(0);
    });

    it('biblioteca (P4): lista por nível, adiciona, edita, desativa, vídeo e cadência por nível', async () => {
      const user = await registerUser(ctx);
      const lib = (await tool(user, 'list_punchup_library', { level: 'beginner' })).body;
      expect(lib.combos.length).toBeGreaterThanOrEqual(30);
      expect(lib.combos.every((c: { level: string }) => c.level === 'beginner')).toBe(true);
      expect(lib.drills.length).toBeGreaterThan(0);
      expect(lib.cadence.beginner).toEqual({ minSec: 4, maxSec: 5 });

      const created = await tool(user, 'upsert_punchup_library_item', { kind: 'combo', level: 'beginner', combo: 'SL-2-3' });
      expect(created.body).toMatchObject({ combo: 'sl-2-3', custom: true, active: true, level: 'beginner' });
      const bad = await tool(user, 'upsert_punchup_library_item', { kind: 'combo', level: 'beginner', combo: '1-9' });
      expect(bad.error).toMatch(/INVALID_LIBRARY_ITEM/);
      const counter = await tool(user, 'upsert_punchup_library_item', { kind: 'defense', id: 'dc-sr-3', counter: '2-3' });
      expect(counter.error).toMatch(/comece pela defesa/);

      const edited = await tool(user, 'upsert_punchup_library_item', { kind: 'drill', id: 'fw-in-out', speech: 'entra, sai' });
      expect(edited.body).toMatchObject({ id: 'fw-in-out', speech: 'entra, sai', name: 'Entra e sai', custom: false });
      expect((await tool(user, 'upsert_punchup_library_item', { kind: 'drill', id: 'fw-nao-existe', speech: 'x' })).error).toMatch(/LIBRARY_ITEM_NOT_FOUND/);
      // P5: fonte "treinador" pelo MCP (peso maior no sorteio); "none" tira a marca.
      const marked = await tool(user, 'upsert_punchup_library_item', { kind: 'combo', level: 'beginner', combo: 'feint-1', source: 'treinador' });
      expect(marked.body).toMatchObject({ combo: 'feint-1', source: 'treinador', tags: expect.arrayContaining(['finta']) });
      const unmarked = await tool(user, 'upsert_punchup_library_item', { kind: 'drill', id: 'fw-lateral', source: 'none' });
      expect(unmarked.body.source).toBeNull();

      expect((await tool(user, 'set_punchup_library_item_active', { kind: 'combo', id: 'c-beg-01', active: false })).body).toEqual({ kind: 'combo', id: 'c-beg-01', active: false });
      expect((await tool(user, 'set_glossary_video', { itemId: 'fw-in-out', url: 'https://youtu.be/fw1' })).body.videoUrl).toBe('https://youtu.be/fw1');

      expect((await tool(user, 'set_punchup_cadence', { level: 'advanced', minSec: 1, maxSec: 3 })).error).toMatch(/INVALID_CADENCE/);
      expect((await tool(user, 'set_punchup_cadence', { level: 'advanced', minSec: 3, maxSec: 4 })).body.cadence.advanced).toEqual({ minSec: 3, maxSec: 4 });

      const content = await http().get('/punchup/content?v=2').set(bearer(user.token)).expect(200);
      expect(content.body.cadence.advanced).toEqual({ minSec: 3, maxSec: 4 });
      expect(content.body.library.combos.find((c: { id: string }) => c.id === 'c-beg-01').active).toBe(false);
      expect(content.body.library.combos.some((c: { combo: string }) => c.combo === 'sl-2-3')).toBe(true);
      expect(content.body.library.drills.find((d: { id: string }) => d.id === 'fw-in-out')).toMatchObject({ speech: 'entra, sai', videoUrl: 'https://youtu.be/fw1' });

      expect((await tool(user, 'set_punchup_cadence', { level: 'advanced', minSec: null, maxSec: null })).body.cadence.advanced).toEqual({ minSec: 2, maxSec: 3 });
    });

    it('conteúdo v1 (app da P2) sem tipos novos nem biblioteca; v2 com footwork e defense', async () => {
      const user = await registerUser(ctx);
      const v1 = await http().get('/punchup/content').set(bearer(user.token)).expect(200);
      const types1 = new Set(v1.body.templates.flatMap((t: { segments: Array<{ type: string }> }) => t.segments.map((s) => s.type)));
      expect(types1.has('footwork') || types1.has('defense')).toBe(false);
      expect(v1.body.library).toBeUndefined();
      // O app da P2 recebe os modelos e o aquecimento de antes (nada muda na produção até o merge).
      const r3 = v1.body.templates.find((t: { id: string }) => t.id === 'r3-combo');
      expect(r3.segments.map((x: { type: string }) => x.type)).toEqual(['free', 'combo']);
      const warm1 = v1.body.sessions[0].blocks[0].items.map((i: { exerciseId: string }) => i.exerciseId);
      expect(warm1).toEqual(['ex-rope-easy', 'ex-mobility', 'ex-shadow-easy']);
      const cool1 = v1.body.sessions[0].shortBlocks.at(-1).items.map((i: { exerciseId: string }) => i.exerciseId);
      expect(cool1).toEqual(['ex-stretch', 'ex-breathing']);
      const v2 = await http().get('/punchup/content?v=2').set(bearer(user.token)).expect(200);
      const types2 = new Set(v2.body.templates.flatMap((t: { segments: Array<{ type: string }> }) => t.segments.map((s) => s.type)));
      expect(types2.has('footwork') && types2.has('defense')).toBe(true);
      expect(v2.body.library.themes.length).toBeGreaterThan(10);
      // P5: rounds do treinador só no v2; o v1 recebe o round que eles substituíram.
      expect(['instruction', 'lead', 'rear'].some((t) => types1.has(t))).toBe(false);
      const shadowOf = (body: { sessions: Array<{ slug: string; blocks: Array<{ kind: string; rounds?: Array<Record<string, unknown>> }> }> }) =>
        body.sessions.find((s) => s.slug === 'int-3')!.blocks.find((b) => b.kind === 'shadow')!.rounds!;
      expect(shadowOf(v1.body)[0]).toMatchObject({ title: 'Jab e footwork', templateId: 'r3-combo' });
      expect(shadowOf(v2.body)[0]).toMatchObject({ title: 'Potência de tronco', templateId: 'r3-trunk' });
      expect(shadowOf(v2.body)[0].replaces).toBeUndefined();
      expect(shadowOf(v2.body)[1].themeId).toBe('th-int-angle');
    });

    it('set_glossary_video aceita só YouTube; vazio tira o vídeo', async () => {
      const user = await registerUser(ctx);
      const glossary = (await tool(user, 'get_punchup_glossary')).body.items;
      const itemId = glossary.find((g: { kind: string }) => g.kind === 'exercise').id;
      expect((await tool(user, 'set_glossary_video', { itemId, url: 'https://vimeo.com/1' })).error).toMatch(/INVALID_VIDEO_URL/);
      expect((await tool(user, 'set_glossary_video', { itemId: 'nao-existe', url: 'https://youtu.be/x' })).error).toMatch(/GLOSSARY_ITEM_NOT_FOUND/);
      expect((await tool(user, 'set_glossary_video', { itemId, url: 'https://youtu.be/abc123' })).body).toEqual({ itemId, videoUrl: 'https://youtu.be/abc123' });
      const content = await http().get('/punchup/content').set(bearer(user.token)).expect(200);
      expect(content.body.glossary.find((g: { id: string }) => g.id === itemId).videoUrl).toBe('https://youtu.be/abc123');
      await tool(user, 'set_glossary_video', { itemId, url: '' });
      const after = await http().get('/punchup/content').set(bearer(user.token)).expect(200);
      expect(after.body.glossary.find((g: { id: string }) => g.id === itemId).videoUrl).toBe('');
    });

    it('golpe 7 só entra em combo depois de definido; modelo de round novo e sessão ajustada', async () => {
      const user = await registerUser(ctx);
      const template = {
        templateId: 'r3-coach-1',
        name: '3:00 do treinador',
        segments: [
          { type: 'combo', durationSec: 150, intensity: 2, combos: ['1-2-7'] },
          { type: 'burst', durationSec: 30, intensity: 3 },
        ],
        restBetweenRoundsSec: 60,
      };
      expect((await tool(user, 'upsert_round_template', template)).error).toMatch(/desconhecido \(7\)/);
      await tool(user, 'set_extra_punch', { number: 7, name: 'Cruzado trocando o nível' });
      const created = await tool(user, 'upsert_round_template', template);
      expect(created.body).toMatchObject({ id: 'r3-coach-1', custom: true, updatedBy: { via: 'claude' } });
      expect((await tool(user, 'set_extra_punch', { number: 7 })).error).toMatch(/PUNCH_IN_USE/);
      // P5: tipos novos e campos do segmento (instrução, lembrete, combos curtos) passam pelo MCP e ficam salvos.
      const coach = await tool(user, 'upsert_round_template', {
        templateId: 'r3-coach-2',
        name: 'Tronco e peso',
        segments: [
          { type: 'instruction', durationSec: 60, intensity: 2, text: 'Gira o tronco', speech: 'gira o tronco' },
          { type: 'lead', durationSec: 60, intensity: 2 },
          { type: 'combo', durationSec: 60, intensity: 2, maxActions: 2, cadence: { minSec: 4, maxSec: 5 }, reminder: { speech: 'guarda alta', everySec: 20 } },
        ],
        restBetweenRoundsSec: 60,
      });
      expect(coach.error).toBeNull();
      expect(coach.body.segments[0]).toMatchObject({ type: 'instruction', text: 'Gira o tronco', speech: 'gira o tronco' });
      expect(coach.body.segments[2]).toMatchObject({ maxActions: 2, reminder: { speech: 'guarda alta', everySec: 20 } });
      const noText = await tool(user, 'upsert_round_template', { templateId: 'r3-coach-3', name: 'X', segments: [{ type: 'instruction', durationSec: 60, intensity: 1 }], restBetweenRoundsSec: 60 });
      expect(noText.error).toMatch(/text/);

      const session = (await tool(user, 'get_punchup_session', { slug: 'int-2' })).body;
      const blocks = session.blocks.map((b: { kind: string; rounds?: Array<Record<string, unknown>> }) =>
        b.kind === 'shadow' ? { ...b, rounds: b.rounds!.map((r) => ({ ...r, templateId: 'r3-coach-1' })) } : b,
      );
      const updated = await tool(user, 'update_punchup_session', { slug: 'int-2', blocks, coachNote: 'Explosão no fim de cada round.' });
      expect(updated.error).toBeNull();
      expect(updated.body.coachNote).toBe('Explosão no fim de cada round.');
      expect(updated.body.coachNoteBy.via).toBe('claude');
      expect(updated.body.templates.map((t: { id: string }) => t.id)).toContain('r3-coach-1');

      const reversed = [...blocks].reverse();
      expect((await tool(user, 'update_punchup_session', { slug: 'int-2', blocks: reversed })).error).toMatch(/aquecimento é sempre o primeiro/);
      // Outro usuário não vê os ajustes.
      const other = await registerUser(ctx);
      expect((await tool(other, 'get_punchup_session', { slug: 'int-2' })).body.coachNoteBy).toBeNull();
      const reset = await tool(user, 'update_punchup_session', { slug: 'int-2', reset: true });
      expect(reset.body.edited).toBeNull();
    });

    it('log_gym_boxing e set_coach_note', async () => {
      const user = await registerUser(ctx);
      const gym = await tool(user, 'log_gym_boxing', { durationMin: 45, activities: ['technique'] });
      expect(gym.body.xp).toBe(45);
      const note = await tool(user, 'set_coach_note', { slug: 'beg-1', text: 'Guarda alta.' });
      expect(note.body.coachNote).toBe('Guarda alta.');
      const progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
      expect(progress.body.next.coachNote).toBe('Guarda alta.');
    });

    it('ferramentas de escrita que substituem pedem confirmação (destructiveHint)', async () => {
      const { MCP_TOOLS } = await import('../src/mcp/mcp.tools');
      const hint = (n: string) => MCP_TOOLS.find((t) => t.name === n)!.annotations.destructiveHint;
      expect(hint('upsert_round_template')).toBe(true);
      expect(hint('update_punchup_session')).toBe(true);
      expect(hint('set_coach_note')).toBe(false);
      expect(hint('get_punchup_progress')).toBe(false);
    });
  });

  it('setup (migração + seed): dry-run não grava; depois cria o progresso no nível e marca os dias antigos', async () => {
    const user = await registerUser(ctx);
    const userId = new Types.ObjectId(user.id);
    const today = getSaoPauloStartOfDayUtc(new Date());
    await ctx.connection.collection('activities').insertMany([
      { userId, type: 'boxing', date: new Date(today.getTime() - 2 * 86_400_000) },
      { userId, type: 'boxing', date: new Date(today.getTime() - 20 * 86_400_000) },
    ]);
    const since = saoPauloDayKey(new Date(today.getTime() - 7 * 86_400_000));
    const dry = await setupPunchup(ctx.connection, { email: user.email, dryRun: true, level: 'intermediate', since });
    expect(dry).toMatchObject({ found: true, activitiesBackfilled: 2, profile: 'created', level: 'intermediate', gymDaysSince: 1, gymXpSince: 30 });
    expect(await ctx.connection.collection('punchup_progress').countDocuments({ userId })).toBe(0);

    const real = await setupPunchup(ctx.connection, { email: user.email, dryRun: false, level: 'intermediate', since });
    expect(real.profile).toBe('created');
    expect(await ctx.connection.collection('activities').countDocuments({ userId, sources: ['gym'] })).toBe(2);
    const progress = await http().get('/punchup/progress').set(bearer(user.token)).expect(200);
    expect(progress.body).toMatchObject({ level: 'intermediate', totalXp: 30, next: { slug: 'int-1' } });
    const again = await setupPunchup(ctx.connection, { email: user.email, dryRun: false, level: 'intermediate', since });
    expect(again).toMatchObject({ activitiesBackfilled: 0, profile: 'unchanged' });
    expect((await setupPunchup(ctx.connection, { email: 'ninguem@loadup.test', dryRun: true })).found).toBe(false);
  });
});
