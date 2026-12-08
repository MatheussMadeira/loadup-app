import { randomUUID } from 'crypto';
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
 * C4: o cliente gera um clientId por série. Reenviar a mesma série (fila
 * offline, retry depois de resposta perdida) não pode duplicar o registro.
 */
describe('C4 registro de série idempotente (e2e)', () => {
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

  const record = (overrides: Record<string, unknown> = {}) => ({
    clientId: randomUUID(),
    exerciseName: 'Agachamento livre',
    seriesType: 'working',
    seriesOrder: 2,
    weight: 100,
    repsCompleted: 5,
    restTime: 150,
    ...overrides,
  });

  const post = (body: Record<string, unknown>, token = user.token) =>
    ctx.http().post(`/training-sessions/${sessionId}/records`).set(bearer(token)).send(body);

  it('o mesmo clientId enviado duas vezes gera um registro só', async () => {
    const body = record();
    const first = await post(body).expect(201);
    const second = await post(body).expect(200);

    expect(first.body.session.records).toHaveLength(1);
    expect(second.body.session.records).toHaveLength(1);
    expect(second.body.session.records[0].clientId).toBe(body.clientId);
    expect(second.body.duplicate).toBe(true);
  });

  it('reenvios em paralelo do mesmo clientId também não duplicam', async () => {
    const body = record();
    const results = await Promise.all([post(body), post(body), post(body)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);

    const session = await ctx
      .http()
      .get(`/training-sessions/${sessionId}`)
      .set(bearer(user.token))
      .expect(200);
    expect(session.body.records).toHaveLength(1);
  });

  it('clientIds diferentes geram registros diferentes', async () => {
    await post(record({ seriesOrder: 2 })).expect(201);
    const res = await post(record({ seriesOrder: 3 })).expect(201);
    expect(res.body.session.records).toHaveLength(2);
  });

  it('registro sem clientId continua aceito (clientes antigos)', async () => {
    const { clientId: _omit, ...legacy } = record();
    const res = await post(legacy).expect(201);
    expect(res.body.session.records).toHaveLength(1);
  });

  it.each([
    ['curto demais', 'abc'],
    ['com caracteres inválidos', 'id com espaço e $'],
    ['não-string', 42],
  ])('clientId %s volta 400', async (_case, clientId) => {
    await post(record({ clientId })).expect(400);
  });

  it('o mesmo clientId de outro usuário não vaza nem bloqueia', async () => {
    const other = await registerUser(ctx);
    const body = record();
    await post(body).expect(201);
    // outro usuário não acessa a sessão alheia
    await post(body, other.token).expect(404);
  });

  it('não grava em sessão pulada', async () => {
    await ctx
      .http()
      .patch(`/training-sessions/${sessionId}/complete`)
      .set(bearer(user.token))
      .send({ status: 'skipped' })
      .expect(200);
    await post(record()).expect(409);
  });
});
