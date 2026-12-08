import { Types } from 'mongoose';
import {
  addSaoPauloDays,
  getSaoPauloStartOfDayUtc,
  saoPauloDayKey,
} from '../src/common/utils/timezone.util';
import {
  bearer,
  closeTestApp,
  createSheetWithExercise,
  createTestApp,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/**
 * Lote 6 (I14–I16): datas no fuso de SP com o servidor em UTC (o setup do
 * Jest fixa TZ=UTC, como no Render).
 */
describe('datas e fuso (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    user = await registerUser(ctx);
    await createSheetWithExercise(ctx, user.token);
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const sessions = () => ctx.connection.collection('trainingsessions');
  const get = (url: string) => ctx.http().get(url).set(bearer(user.token));

  async function insertSession(fields: Record<string, unknown>) {
    const { insertedId } = await sessions().insertOne({
      userId: new Types.ObjectId(user.id),
      dayOfWeek: 'monday',
      status: 'partial',
      records: [],
      activeSeconds: 0,
      ...fields,
    });
    return insertedId.toString();
  }

  describe('I15: calendário do mês', () => {
    it('dia 1 cai no dia da semana certo e a sessão aparece no próprio dia', async () => {
      // meia-noite de SP de 01/12 e de 30/11
      await insertSession({ date: new Date('2026-12-01T03:00:00Z'), status: 'completed' });
      await insertSession({ date: new Date('2026-11-30T03:00:00Z'), status: 'completed' });

      const res = await get('/calendar?year=2026&month=12').expect(200);

      expect(res.body.monthName).toBe('December');
      expect(res.body.days).toHaveLength(31);
      expect(res.body.days[0]).toMatchObject({
        date: '2026-12-01T00:00:00-03:00',
        dayOfWeek: 'tuesday',
        sessionStatus: 'recorded',
      });
      expect(res.body.days[1].sessionStatus).toBeNull();
      expect(res.body.days[30].date).toBe('2026-12-31T00:00:00-03:00');
    });

    it('a sessão de 30/11 fica em novembro, no último dia', async () => {
      await insertSession({ date: new Date('2026-11-30T03:00:00Z'), status: 'completed' });

      const res = await get('/calendar?year=2026&month=11').expect(200);

      expect(res.body.days).toHaveLength(30);
      expect(res.body.days[0].dayOfWeek).toBe('sunday');
      expect(res.body.days[29]).toMatchObject({
        date: '2026-11-30T00:00:00-03:00',
        sessionStatus: 'recorded',
      });
    });

    it.each([['year=2026&month=13'], ['year=2026&month=0'], ['year=abc&month=5'], ['']])(
      'mês inválido (%p) é 400',
      async (query) => {
        await get(`/calendar?${query}`).expect(400);
      },
    );

    it('detalhe do dia por YYYY-MM-DD acha a sessão daquele dia', async () => {
      const id = await insertSession({ date: new Date('2026-12-01T03:00:00Z') });

      const res = await get('/calendar/2026-12-01').expect(200);

      expect(res.body.date).toBe('2026-12-01T00:00:00-03:00');
      expect(res.body.dayOfWeek).toBe('tuesday');
      expect(JSON.stringify(res.body)).toContain(id);
    });

    it('detalhe de dia inexistente é 400', async () => {
      await get('/calendar/2026-02-30').expect(400);
    });
  });

  describe('I16: criar sessão por data', () => {
    it('YYYY-MM-DD grava a meia-noite de SP daquele dia, não a véspera', async () => {
      const res = await ctx
        .http()
        .post('/training-sessions')
        .set(bearer(user.token))
        .send({ date: '2026-12-01' })
        .expect(201);

      const doc = await sessions().findOne({ _id: new Types.ObjectId(res.body._id) });
      expect((doc?.date as Date).toISOString()).toBe('2026-12-01T03:00:00.000Z');
      expect(doc?.dayOfWeek).toBe('tuesday');
    });

    it('data inexistente é 400', async () => {
      await ctx
        .http()
        .post('/training-sessions')
        .set(bearer(user.token))
        .send({ date: '2026-02-30' })
        .expect(400);
    });

    it('filtros dateFrom/dateTo da progressão usam o dia de SP', async () => {
      const record = (weight: number) => ({
        _id: new Types.ObjectId(),
        exerciseName: 'Agachamento livre',
        seriesType: 'working',
        seriesOrder: 1,
        weight,
        repsCompleted: 5,
        restTime: 120,
      });
      await insertSession({ date: new Date('2026-11-30T03:00:00Z'), records: [record(80)] });
      await insertSession({ date: new Date('2026-12-01T03:00:00Z'), records: [record(90)] });
      const url = '/progression/exercise/Agachamento%20livre';

      // antes: new Date('2026-12-01') = 21h de 30/11 em SP, e 30/11 entrava
      const from = await get(`${url}?dateFrom=2026-12-01`).expect(200);
      expect(from.body.records.map((r: { weight: number }) => r.weight)).toEqual([90]);

      const to = await get(`${url}?dateTo=2026-11-30`).expect(200);
      expect(to.body.records.map((r: { weight: number }) => r.weight)).toEqual([80]);

      await get(`${url}?dateFrom=ontem`).expect(400);
      await get(`${url}?dateTo=2026-02-30`).expect(400);
      await get(`${url}?dateFrom=2026-12-01&dateFrom=2026-12-02`).expect(400);
    });
  });

  describe('I14: treino que atravessa a meia-noite', () => {
    const today = () => getSaoPauloStartOfDayUtc(new Date());
    const yesterday = () => addSaoPauloDays(today(), -1);
    const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

    it('sessão de ontem ativa, iniciada há 40 min: /today devolve ela', async () => {
      const started = minutesAgo(40);
      const id = await insertSession({
        date: yesterday(),
        status: 'active',
        startedAt: started,
        lastResumedAt: started,
      });

      const res = await get('/training-sessions/today').expect(200);

      expect(res.body._id).toBe(id);
      expect(await sessions().countDocuments({ userId: new Types.ObjectId(user.id) })).toBe(1);
    });

    it('sessão de ontem pausada (partial com startedAt) também continua', async () => {
      const id = await insertSession({
        date: yesterday(),
        status: 'partial',
        startedAt: minutesAgo(90),
      });

      const res = await get('/training-sessions/today').expect(200);

      expect(res.body._id).toBe(id);
    });

    it('iniciada há mais de 6 h: cria a sessão de hoje', async () => {
      const old = await insertSession({
        date: yesterday(),
        status: 'active',
        startedAt: minutesAgo(6 * 60 + 5),
      });

      const res = await get('/training-sessions/today').expect(200);

      expect(res.body._id).not.toBe(old);
      expect(saoPauloDayKey(new Date(res.body.date))).toBe(saoPauloDayKey(today()));
    });

    it('sessão de ontem concluída ou nunca iniciada: cria a de hoje', async () => {
      const done = await insertSession({
        date: yesterday(),
        status: 'completed',
        startedAt: minutesAgo(60),
      });
      const notStarted = await insertSession({ date: addSaoPauloDays(today(), -2), status: 'partial' });

      const res = await get('/training-sessions/today').expect(200);

      expect([done, notStarted]).not.toContain(res.body._id);
      expect(saoPauloDayKey(new Date(res.body.date))).toBe(saoPauloDayKey(today()));
    });

    it('a de outro usuário não vaza', async () => {
      const other = await registerUser(ctx);
      const started = minutesAgo(20);
      const { insertedId } = await sessions().insertOne({
        userId: new Types.ObjectId(other.id),
        date: yesterday(),
        dayOfWeek: 'monday',
        status: 'active',
        startedAt: started,
        records: [],
        activeSeconds: 0,
      });

      const res = await get('/training-sessions/today').expect(200);

      expect(res.body._id).not.toBe(insertedId.toString());
    });
  });
});
