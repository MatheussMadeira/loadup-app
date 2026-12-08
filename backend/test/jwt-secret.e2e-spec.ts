import * as jwt from 'jsonwebtoken';
import { bearer, closeTestApp, createTestApp, registerUser, TestContext } from './utils/test-app';

/** C2: tokens assinados com o antigo segredo padrão não abrem nada. */
describe('C2 segredo do JWT (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  it('recusa token forjado com "change_this_secret"', async () => {
    const victim = await registerUser(ctx);
    const forged = jwt.sign({ sub: victim.id, email: victim.email }, 'change_this_secret', {
      expiresIn: '1h',
    });
    await ctx.http().get('/training-sheet').set(bearer(forged)).expect(401);
  });

  it('aceita o token emitido pela própria API', async () => {
    const user = await registerUser(ctx);
    // 404 = passou do guard (o usuário ainda não tem ficha)
    await ctx.http().get('/training-sheet').set(bearer(user.token)).expect(404);
  });
});
