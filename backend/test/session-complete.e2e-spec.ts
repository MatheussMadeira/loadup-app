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
