import { bearer, closeTestApp, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** C1: PATCH /users/me só aceita name e isPublic, e nenhuma resposta vaza passwordHash. */
describe('C1 PATCH /users/me (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    user = await registerUser(ctx);
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const users = () => ctx.connection.collection('users');

  it('exige token', async () => {
    await ctx.http().patch('/users/me').send({ name: 'X' }).expect(401);
  });

  it('atualiza name e isPublic e não devolve passwordHash', async () => {
    const res = await ctx
      .http()
      .patch('/users/me')
      .set(bearer(user.token))
      .send({ name: '  Novo Nome  ', isPublic: true })
      .expect(200);

    expect(res.body).toMatchObject({ _id: user.id, name: 'Novo Nome', isPublic: true });
    expect(res.body.createdAt).toEqual(expect.any(String));
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(res.body)).not.toMatch(/\$2[aby]\$/); // nenhum hash bcrypt
  });

  it('guarda a aparência no perfil e devolve só ao próprio usuário', async () => {
    const me0 = await ctx.http().get('/users/me').set(bearer(user.token)).expect(200);
    expect(me0.body).toMatchObject({ _id: user.id, email: user.email, themePreference: 'dark' });
    expect(me0.body).not.toHaveProperty('passwordHash');

    const res = await ctx
      .http()
      .patch('/users/me')
      .set(bearer(user.token))
      .send({ themePreference: 'light' })
      .expect(200);
    expect(res.body.themePreference).toBe('light');

    const me = await ctx.http().get('/users/me').set(bearer(user.token)).expect(200);
    expect(me.body.themePreference).toBe('light');

    const other = await registerUser(ctx);
    const pub = await ctx.http().get(`/users/${user.id}/profile`).set(bearer(other.token)).expect(200);
    expect(pub.body).not.toHaveProperty('themePreference');
    expect(pub.body).not.toHaveProperty('email');
  });

  it('GET /users/me exige token', async () => {
    await ctx.http().get('/users/me').expect(401);
  });

  it.each([
    ['email', { email: 'hacker@evil.com' }],
    ['passwordHash', { passwordHash: '$2b$12$abcdefghijklmnopqrstuv' }],
    ['timezone', { timezone: 'UTC' }],
  ])('recusa %s com 400 e não altera o banco', async (_field, body) => {
    const before = await users().findOne({ email: user.email });

    await ctx.http().patch('/users/me').set(bearer(user.token)).send(body).expect(400);

    const after = await users().findOne({ _id: before!._id });
    expect(after!.email).toBe(before!.email);
    expect(after!.passwordHash).toBe(before!.passwordHash);
    expect(after!.timezone).toBe(before!.timezone);
  });

  it.each([
    ['name vazio', { name: '   ' }],
    ['name longo demais', { name: 'x'.repeat(61) }],
    ['name não-string', { name: 123 }],
    ['isPublic não-boolean', { isPublic: 'sim' }],
    ['tema desconhecido', { themePreference: 'ocean' }],
  ])('valida %s com 400', async (_case, body) => {
    await ctx.http().patch('/users/me').set(bearer(user.token)).send(body).expect(400);
  });

  it('o login continua funcionando com a senha original', async () => {
    await ctx
      .http()
      .post('/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
  });

  it('busca de usuários e perfil público não vazam passwordHash', async () => {
    const other = await registerUser(ctx, { name: 'Fulano Buscavel' });

    const search = await ctx
      .http()
      .get('/users/search?name=Fulano')
      .set(bearer(user.token))
      .expect(200);
    expect(search.body.length).toBeGreaterThan(0);
    search.body.forEach((u: Record<string, unknown>) => expect(u).not.toHaveProperty('passwordHash'));

    const profile = await ctx
      .http()
      .get(`/users/${other.id}/profile`)
      .set(bearer(user.token))
      .expect(200);
    expect(profile.body).not.toHaveProperty('passwordHash');
  });

  it('perfil exige login (M11)', async () => {
    const other = await registerUser(ctx);
    await ctx.http().get(`/users/${other.id}/profile`).expect(401);
  });
});
