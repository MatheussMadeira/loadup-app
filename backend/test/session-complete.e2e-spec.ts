import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import {
  bearer,
  closeTestApp,
  createTestApp,
  createTodaySession,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/**
 * Conclusão do treino vinda da fila offline: pode chegar repetida e horas
 * depois de o usuário ter concluído.
 */
describe('PATCH /training-sessions/:id/complete (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;
  let sessionId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    user = await registerUser(ctx);
    sessionId = await createTodaySession(ctx, user.token);
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const complete = (body: Record<string, unknown>) =>
    ctx.http().patch(`/training-sessions/${sessionId}/complete`).set(bearer(user.token)).send(body);

  const sessions = () => ctx.connection.collection('trainingsessions');

  /** Coloca a sessão como ativa, retomada `minutesAgo` minutos atrás. */
  async function activeSince(minutesAgo: number) {
    const resumed = new Date(Date.now() - minutesAgo * 60_000);
    await sessions().updateOne(
      { _id: new Types.ObjectId(sessionId) },
      { $set: { status: 'active', startedAt: resumed, lastResumedAt: resumed, activeSeconds: 0 } },
    );
    return resumed;
  }

  it('concluir duas vezes não reprocessa nem emite session.completed de novo', async () => {
    await activeSince(30);
    const emit = jest.spyOn(ctx.app.get(EventEmitter2), 'emit');

    const first = await complete({ status: 'completed' }).expect(200);
    const second = await complete({ status: 'completed' }).expect(200);

    const completedEvents = emit.mock.calls.filter(([name]) => name === 'session.completed');
    expect(completedEvents).toHaveLength(1);
    expect(second.body.session.status).toBe('completed');
    expect(second.body.repRangeAlerts).toEqual([]);
    expect(second.body.session.activeSeconds).toBe(first.body.session.activeSeconds);
    emit.mockRestore();
  });

  it('alerta de faixa também vira notificação do app (não se perde se a conclusão veio da fila)', async () => {
    const today = await sessions().findOne({ _id: new Types.ObjectId(sessionId) });
    const atTop = (order: number) => ({
      exerciseName: 'Agachamento livre',
      seriesType: 'working',
      seriesOrder: order,
      weight: 100,
      repsCompleted: 6,
      restTime: 150,
    });
    // Treino anterior do mesmo dia da ficha, com todas as séries no topo da faixa (4–6).
    await sessions().insertOne({
      userId: today!.userId,
      date: new Date(today!.date.getTime() - 7 * 86_400_000),
      dayOfWeek: today!.dayOfWeek,
      status: 'completed',
      workoutId: null,
      records: [atTop(2), atTop(3)],
      activeSeconds: 0,
    });
    for (const order of [2, 3]) {
      await ctx
        .http()
        .post(`/training-sessions/${sessionId}/records`)
        .set(bearer(user.token))
        .send(atTop(order))
        .expect(201);
    }

    const done = await complete({ status: 'completed' }).expect(200);
    const [alert] = done.body.repRangeAlerts;
    expect(alert).toMatchObject({ alertType: 'exceeded', exerciseName: 'Agachamento livre', repsMax: 6 });
    expect(alert.notificationId).toEqual(expect.any(String));

    // Front antigo (sem include): não recebe o tipo novo, nem na contagem.
    expect((await ctx.http().get('/notifications').set(bearer(user.token)).expect(200)).body).toEqual([]);
    expect(
      (await ctx.http().get('/notifications/unread-count').set(bearer(user.token)).expect(200)).body.count,
    ).toBe(0);

    const list = await ctx.http().get('/notifications?include=rep_range').set(bearer(user.token)).expect(200);
    expect(list.body[0]).toMatchObject({
      _id: alert.notificationId,
      type: 'rep_range',
      read: false,
      repRange: { alertType: 'exceeded', exerciseName: 'Agachamento livre', repsMin: 4, repsMax: 6, sessionId },
    });

    // Visto na tela: o front marca como lido.
    await ctx.http().patch(`/notifications/${alert.notificationId}/read`).set(bearer(user.token)).expect(200);
    const unread = await ctx
      .http()
      .get('/notifications/unread-count?include=rep_range')
      .set(bearer(user.token))
      .expect(200);
    expect(unread.body.count).toBe(0);
  });

  it('usa o completedAt do aparelho para o tempo ativo', async () => {
    const resumed = await activeSince(120);
    const doneAt = new Date(resumed.getTime() + 45 * 60_000);

    await complete({ status: 'completed', completedAt: doneAt.toISOString() }).expect(200);

    const doc = await sessions().findOne({ _id: new Types.ObjectId(sessionId) });
    expect(doc?.activeSeconds).toBe(45 * 60);
    expect((doc?.completedAt as Date).toISOString()).toBe(doneAt.toISOString());
  });

  it('completedAt no futuro é limitado a agora', async () => {
    await activeSince(10);
    const future = new Date(Date.now() + 3 * 3600_000);

    await complete({ status: 'completed', completedAt: future.toISOString() }).expect(200);

    const doc = await sessions().findOne({ _id: new Types.ObjectId(sessionId) });
    expect((doc?.completedAt as Date).getTime()).toBeLessThanOrEqual(Date.now());
    expect(doc?.activeSeconds).toBeLessThanOrEqual(10 * 60 + 5);
  });

  it('completedAt antes do último resume não gera tempo negativo', async () => {
    const resumed = await activeSince(10);
    const before = new Date(resumed.getTime() - 3600_000);

    await complete({ status: 'completed', completedAt: before.toISOString() }).expect(200);

    const doc = await sessions().findOne({ _id: new Types.ObjectId(sessionId) });
    expect(doc?.activeSeconds).toBe(0);
    expect((doc?.completedAt as Date).toISOString()).toBe(resumed.toISOString());
  });

  it.each([['ontem'], [12345], ['2026-13-40T00:00:00Z']])(
    'completedAt inválido (%p) volta 400',
    async (value) => {
      await complete({ status: 'completed', completedAt: value }).expect(400);
    },
  );
});
