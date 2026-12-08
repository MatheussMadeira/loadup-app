import { bearer, closeTestApp, createTestApp, registerUser, TestContext } from './utils/test-app';

/**
 * I4: limite de tentativas em /auth/login e /auth/register.
 * O app confia em 1 proxy (Render), então o IP do cliente vem do
 * X-Forwarded-For; os testes usam isso para simular IPs diferentes.
 */
describe('I4 rate limit em /auth (e2e)', () => {
  let ctx: TestContext;
  let ipSeq = 0;
  const nextIp = () => `203.0.113.${++ipSeq}`;

  beforeEach(async () => {
    ctx = await createTestApp();
  });

  afterEach(async () => {
    await closeTestApp(ctx);
  });

  const login = (email: string, ip: string, password = 'senha-errada') =>
    ctx.http().post('/auth/login').set('X-Forwarded-For', ip).send({ email, password });

  it('login: 10 tentativas por minuto por IP, a 11ª volta 429 com Retry-After', async () => {
    const ip = nextIp();
    // e-mails diferentes para isolar o limite por IP do limite por conta
    for (let i = 0; i < 10; i++) {
      await login(`ninguem${i}@loadup.test`, ip).expect(401);
    }
    const res = await login('ninguem-final@loadup.test', ip).expect(429);
    expect(res.body.message).toMatch(/Muitas tentativas/);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);

    // outro IP segue liberado
    await login('outro@loadup.test', nextIp()).expect(401);
  });

  it('trust proxy está ligado com 1 salto (Render)', () => {
    expect(ctx.app.getHttpAdapter().getInstance().get('trust proxy')).toBe(1);
  });

  it('o IP do limite é o que o proxy acrescentou, não um forjado à esquerda', async () => {
    // O Render acrescenta o IP real ao final do X-Forwarded-For. Um cliente
    // pode mandar qualquer coisa antes, e isso não pode zerar o contador.
    const realIp = nextIp();
    for (let i = 0; i < 10; i++) {
      await login(`spoof${i}@loadup.test`, `10.0.0.${i}, ${realIp}`).expect(401);
    }
    await login('spoof-final@loadup.test', `10.9.9.9, ${realIp}`).expect(429);
  });

  it('sem trust proxy todos dividiriam um contador: IPs reais diferentes contam separado', async () => {
    const a = nextIp();
    const b = nextIp();
    for (let i = 0; i < 10; i++) {
      await login(`a${i}@loadup.test`, a).expect(401);
    }
    await login('a-final@loadup.test', a).expect(429);
    await login('b@loadup.test', b).expect(401);
  });

  it('login: 5 tentativas por minuto por conta, mesmo trocando de IP', async () => {
    const user = await registerUser(ctx);
    for (let i = 0; i < 5; i++) {
      await login(user.email, nextIp()).expect(401);
    }
    // a senha certa também é bloqueada até a janela passar
    await login(user.email, nextIp(), user.password).expect(429);
    // e-mail em maiúsculas conta como a mesma conta
    await login(user.email.toUpperCase(), nextIp()).expect(429);
  });

  it('login dentro do limite funciona normalmente', async () => {
    const user = await registerUser(ctx);
    await login(user.email, nextIp(), user.password).expect(200);
  });

  it('register: 10 por minuto por IP', async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i++) {
      await ctx
        .http()
        .post('/auth/register')
        .set('X-Forwarded-For', ip)
        .send({ name: `R${i}`, email: `reg${i}_${Date.now()}@loadup.test`, password: 'senha-forte-123' })
        .expect(201);
    }
    await ctx
      .http()
      .post('/auth/register')
      .set('X-Forwarded-For', ip)
      .send({ name: 'R', email: `reg-final_${Date.now()}@loadup.test`, password: 'senha-forte-123' })
      .expect(429);
  });

  it('não limita as rotas de treino', async () => {
    const user = await registerUser(ctx);
    const ip = nextIp();
    for (let i = 0; i < 15; i++) {
      // 404 = passou do guard (sem ficha criada); nunca 429
      await ctx
        .http()
        .get('/training-sheet')
        .set('X-Forwarded-For', ip)
        .set(bearer(user.token))
        .expect(404);
    }
  });
});
