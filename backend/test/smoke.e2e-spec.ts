import { bearer, closeTestApp, createTestApp, registerUser, TestContext } from './utils/test-app';

describe('smoke (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  it('GET /health responde 200 sem token', async () => {
    const res = await ctx.http().get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.coach).toMatchObject({
      configured: expect.any(Boolean),
      provider: expect.any(String),
      model: expect.any(String),
      keyEnv: expect.any(String),
    });
  });

  it('rota protegida sem token responde 401', async () => {
    await ctx.http().get('/training-sheet').expect(401);
  });

  it('register + login devolvem um token que abre rota protegida', async () => {
    const user = await registerUser(ctx);
    const login = await ctx
      .http()
      .post('/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    expect(login.body.token).toEqual(expect.any(String));

    // Sem ficha criada ainda: 404 prova que passou do guard com o token.
    await ctx.http().get('/training-sheet').set(bearer(login.body.token)).expect(404);
  });
});
