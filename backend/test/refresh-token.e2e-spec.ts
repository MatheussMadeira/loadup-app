import { RateLimitStore } from '../src/common/rate-limit/rate-limit.store';
import { createHash } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { bearer, closeTestApp, createTestApp, registerUser, TestContext } from './utils/test-app';

/**
 * C3: access token curto + refresh token rotativo.
 * Um treino em andamento nunca deve terminar em 401 por expiração do access.
 */
describe('C3 refresh token (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const refresh = (refreshToken: unknown) =>
    ctx.http().post('/auth/refresh').set('X-Forwarded-For', '192.0.2.10').send({ refreshToken });

  it('login e register devolvem access token, refresh token e expiresIn coerente', async () => {
    const user = await registerUser(ctx);
    const res = await ctx
      .http()
      .post('/auth/login')
      .set('X-Forwarded-For', '192.0.2.11')
      .send({ email: user.email, password: user.password })
      .expect(200);

    expect(res.body.refreshToken).toEqual(expect.any(String));
    expect(res.body.refreshToken.length).toBeGreaterThanOrEqual(40);
    const decoded = jwt.decode(res.body.token) as { exp: number; iat: number };
    expect(res.body.expiresIn).toBe(decoded.exp - decoded.iat);
  });

  it('o refresh token não é guardado em texto puro no banco', async () => {
    const user = await registerUser(ctx);
    const docs = await ctx.connection.collection('refreshtokens').find({}).toArray();
    expect(docs.length).toBeGreaterThan(0);
    const raw = JSON.stringify(docs);
    expect(raw).not.toContain(user.refreshToken);
  });

  it('POST /auth/refresh troca o par e o access novo funciona', async () => {
    const user = await registerUser(ctx);
    const res = await refresh(user.refreshToken).expect(200);

    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.refreshToken).not.toBe(user.refreshToken);
    expect(res.body.expiresIn).toBeGreaterThan(0);
    await ctx.http().get('/training-sheet').set(bearer(res.body.token)).expect(404);
  });

  it('o refresh antigo é recusado depois da rotação (fora da janela de tolerância)', async () => {
    const user = await registerUser(ctx);
    const first = await refresh(user.refreshToken).expect(200);

    // Simula o token antigo ter sido trocado há mais tempo que a tolerância.
    await ctx
      .connection.collection('refreshtokens')
      .updateMany({ rotatedAt: { $ne: null } }, { $set: { rotatedAt: new Date(Date.now() - 60_000) } });

    await refresh(user.refreshToken).expect(401);
    // Reuso detectado: a família inteira é revogada, inclusive o token novo.
    await refresh(first.body.refreshToken).expect(401);
  });

  describe('janela de 30 s depois da troca', () => {
    it('resposta perdida (token da troca nunca usado): par novo, e o órfão é revogado', async () => {
      const user = await registerUser(ctx);
      // A troca acontece no servidor, mas a resposta não chega ao cliente.
      const lost = await refresh(user.refreshToken).expect(200);

      const retry = await refresh(user.refreshToken).expect(200);
      expect(retry.body.refreshToken).not.toBe(lost.body.refreshToken);

      await refresh(retry.body.refreshToken).expect(200);
      // O par que se perdeu não serve mais.
      await refresh(lost.body.refreshToken).expect(401);
    });

    it('token da troca já usado (outra aba): 409, e a sessão da outra aba segue', async () => {
      const user = await registerUser(ctx);
      const tabA = await refresh(user.refreshToken).expect(200);
      const tabAnext = await refresh(tabA.body.refreshToken).expect(200);

      // Aba B chega atrasada com o token original.
      await refresh(user.refreshToken).expect(409);
      await refresh(tabAnext.body.refreshToken).expect(200);
    });

    it('duas retentativas simultâneas: só uma recebe par novo, a outra 409', async () => {
      const user = await registerUser(ctx);
      await refresh(user.refreshToken).expect(200);

      const [a, b] = await Promise.all([refresh(user.refreshToken), refresh(user.refreshToken)]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
    });

    it('só uma retentativa por token: a segunda, mesmo depois de a primeira terminar, recebe 409', async () => {
      const user = await registerUser(ctx);
      await refresh(user.refreshToken).expect(200);
      const first = await refresh(user.refreshToken).expect(200);
      await refresh(user.refreshToken).expect(409);
      // O par entregue à primeira retentativa continua valendo.
      await refresh(first.body.refreshToken).expect(200);
    });

    it('retentativas simultâneas, várias rodadas: sempre só uma recebe par novo', async () => {
      // O rate limit de /auth (10 cadastros/min por IP) não é o assunto aqui.
      const resetRateLimit = () =>
        (ctx.app.get(RateLimitStore) as unknown as { windows: Map<string, unknown> }).windows.clear();
      for (let round = 0; round < 20; round++) {
        resetRateLimit();
        const user = await registerUser(ctx);
        await refresh(user.refreshToken).expect(200);
        const results = await Promise.all([1, 2, 3].map(() => refresh(user.refreshToken)));
        const statuses = results.map((r) => r.status).sort();
        expect(statuses).toEqual([200, 409, 409]);
        const winner = results.find((r) => r.status === 200)!;
        await refresh(winner.body.refreshToken).expect(200);
      }
      resetRateLimit();
    });

    it('reuso depois da janela revoga a família, inclusive os pares da retentativa', async () => {
      const user = await registerUser(ctx);
      await refresh(user.refreshToken).expect(200);
      const retry = await refresh(user.refreshToken).expect(200);
      await ctx
        .connection.collection('refreshtokens')
        .updateMany({ rotatedAt: { $ne: null } }, { $set: { rotatedAt: new Date(Date.now() - 60_000) } });

      await refresh(user.refreshToken).expect(401);
      await refresh(retry.body.refreshToken).expect(401);
    });
  });

  it('refresh vencido é recusado', async () => {
    const user = await registerUser(ctx);
    await ctx
      .connection.collection('refreshtokens')
      .updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await refresh(user.refreshToken).expect(401);
  });

  it.each([
    ['ausente', undefined],
    ['vazio', ''],
    ['não-string', 123],
    ['desconhecido', 'x'.repeat(64)],
  ])('refresh %s volta 400 ou 401', async (_case, value) => {
    const res = await refresh(value);
    expect([400, 401]).toContain(res.status);
  });

  it('POST /auth/logout revoga o refresh token', async () => {
    const user = await registerUser(ctx);
    await ctx.http().post('/auth/logout').send({ refreshToken: user.refreshToken }).expect(204);
    await refresh(user.refreshToken).expect(401);
  });

  it('access token vencido volta 401 (o cliente usa o refresh)', async () => {
    const user = await registerUser(ctx);
    const expired = jwt.sign(
      { sub: user.id, email: user.email, iat: Math.floor(Date.now() / 1000) - 7200 },
      process.env.JWT_SECRET!,
      { expiresIn: '1h' },
    );
    await ctx.http().get('/training-sheet').set(bearer(expired)).expect(401);
  });

  describe('coleção refreshtokens', () => {
    const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

    it('tem índice TTL em expiresAt e índice único em tokenHash', async () => {
      // Garante que o Mongoose terminou de criar os índices do schema.
      await ctx.connection.model('RefreshToken').init();
      const indexes = await ctx.connection.collection('refreshtokens').indexes();

      const ttl = indexes.find((i) => JSON.stringify(i.key) === JSON.stringify({ expiresAt: 1 }));
      expect(ttl?.expireAfterSeconds).toBe(0);

      const hash = indexes.find((i) => JSON.stringify(i.key) === JSON.stringify({ tokenHash: 1 }));
      expect(hash?.unique).toBe(true);
    });

    it('o banco recusa dois documentos com o mesmo tokenHash', async () => {
      await ctx.connection.model('RefreshToken').init();
      const col = ctx.connection.collection('refreshtokens');
      const doc = () => ({
        userId: null,
        tokenHash: 'dup-hash-test',
        familyId: 'f',
        client: 'app',
        expiresAt: new Date(Date.now() + 60_000),
      });
      await col.insertOne(doc());
      await expect(col.insertOne(doc())).rejects.toThrow(/duplicate key/);
    });

    it('logout antecipa o expiresAt da família para o TTL apagar logo', async () => {
      const user = await registerUser(ctx);
      const before = Date.now();
      await ctx.http().post('/auth/logout').send({ refreshToken: user.refreshToken }).expect(204);

      const doc = await ctx.connection
        .collection('refreshtokens')
        .findOne({ tokenHash: sha256(user.refreshToken) });
      expect(doc?.revokedAt).toBeInstanceOf(Date);
      expect((doc?.expiresAt as Date).getTime()).toBeLessThanOrEqual(Date.now());
      expect((doc?.expiresAt as Date).getTime()).toBeGreaterThanOrEqual(before - 1000);
    });

    it('token rotacionado (não revogado) continua guardado até vencer, para detectar reuso', async () => {
      const user = await registerUser(ctx);
      await refresh(user.refreshToken).expect(200);

      const doc = await ctx.connection
        .collection('refreshtokens')
        .findOne({ tokenHash: sha256(user.refreshToken) });
      expect(doc?.rotatedAt).toBeInstanceOf(Date);
      expect(doc?.revokedAt).toBeNull();
      expect((doc?.expiresAt as Date).getTime()).toBeGreaterThan(Date.now() + 24 * 3600 * 1000);
    });
  });
});
