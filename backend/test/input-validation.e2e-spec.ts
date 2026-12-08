import { randomUUID } from 'crypto';
import { NotificationsService } from '../src/notifications/notifications.service';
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
 * Lote 5: autorização, ids malformados e validação de entrada
 * (I1, I2, I3, I5, I6, I7, I8).
 */
describe('Validação e segurança (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;
  let sessionId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    user = await registerUser(ctx, { name: 'Dono Validação' });
    sessionId = await createTodaySession(ctx, user.token);
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const http = () => ctx.http();
  const auth = (token = user.token) => bearer(token);

  const validRecord = (overrides: Record<string, unknown> = {}) => ({
    clientId: randomUUID(),
    exerciseName: 'Agachamento livre',
    seriesType: 'working',
    seriesOrder: 2,
    weight: 100,
    repsCompleted: 5,
    restTime: 150,
    ...overrides,
  });

  const postRecord = (body: Record<string, unknown>) =>
    http().post(`/training-sessions/${sessionId}/records`).set(auth()).send(body);

  async function makeFriends(a: TestUser, b: TestUser) {
    const req = await http().post('/friendships').set(auth(a.token)).send({ receiverId: b.id }).expect(201);
    await http().patch(`/friendships/${req.body._id}/accept`).set(auth(b.token)).expect(200);
  }

  describe('I1: amizades sem varredura nem log do grafo social', () => {
    it('listar amigos e ver a ficha de um amigo não escreve nada no console', async () => {
      const friend = await registerUser(ctx);
      await createTodaySession(ctx, friend.token);
      await makeFriends(user, friend);
      const log = jest.spyOn(console, 'log').mockImplementation(() => {});

      const list = await http().get('/friendships').set(auth()).expect(200);
      await http().get(`/training-sheet/user/${friend.id}`).set(auth()).expect(200);

      expect(list.body.map((f: { friend: { _id: string } }) => f.friend._id)).toContain(friend.id);
      expect(log).not.toHaveBeenCalled();
      log.mockRestore();
    });

    it('friendships tem índices por requester+status e receiver+status', async () => {
      await ctx.connection.model('Friendship').init();
      const keys = (await ctx.connection.collection('friendships').indexes()).map((i) =>
        JSON.stringify(i.key),
      );
      expect(keys).toEqual(
        expect.arrayContaining([
          JSON.stringify({ requesterId: 1, status: 1 }),
          JSON.stringify({ receiverId: 1, status: 1 }),
        ]),
      );
    });

    it('ficha de usuário privado e não amigo continua bloqueada (403)', async () => {
      const stranger = await registerUser(ctx);
      await http().patch('/users/me').set(auth(stranger.token)).send({ isPublic: false }).expect(200);
      await http().get(`/training-sheet/user/${stranger.id}`).set(auth()).expect(403);
    });
  });

  describe('I2: agendamento de push', () => {
    const subscription = (endpoint: string) => ({
      endpoint,
      expirationTime: null,
      keys: { p256dh: 'BOr-chave-p256dh-de-teste', auth: 'auth-de-teste' },
    });
    const FCM = 'https://fcm.googleapis.com/fcm/send/abc123';
    const schedule = (body: object, token = user.token) =>
      http().post('/notifications/schedule').set(auth(token)).send(body);

    it.each([
      ['http://169.254.169.254/latest/meta-data'],
      ['https://evil.example.com/fcm.googleapis.com'],
      ['https://fcm.googleapis.com.evil.com/x'],
      ['http://fcm.googleapis.com/fcm/send/abc'],
      ['https://user:pass@fcm.googleapis.com/x'],
      ['https://fcm.googleapis.com:8443/x'],
      ['nao-e-url'],
    ])('recusa endpoint fora dos serviços de push: %s', async (endpoint) => {
      await schedule({ subscription: subscription(endpoint), delaySeconds: 60 }).expect(400);
    });

    it.each([
      ['https://fcm.googleapis.com/fcm/send/x'],
      ['https://web.push.apple.com/QGx'],
      ['https://updates.push.services.mozilla.com/wpush/v2/x'],
      ['https://wns2-bl2p.notify.windows.com/w/?token=x'],
    ])('aceita serviço de push conhecido: %s', async (endpoint) => {
      await schedule({ subscription: subscription(endpoint), delaySeconds: 60 }).expect(201);
      await http().post('/notifications/cancel').set(auth()).send({ endpoint }).expect(201);
    });

    it.each([[0], [3601], [1.5], ['sessenta']])('delaySeconds inválido (%p) volta 400', async (delay) => {
      await schedule({ subscription: subscription(FCM), delaySeconds: delay }).expect(400);
    });

    it('subscription sem chaves, ou corpo sem subscription, volta 400', async () => {
      await schedule({ subscription: { endpoint: FCM }, delaySeconds: 60 }).expect(400);
      await schedule({ delaySeconds: 60 }).expect(400);
    });

    it('só quem agendou consegue cancelar', async () => {
      const svc = ctx.app.get(NotificationsService);
      const other = await registerUser(ctx);
      await schedule({ subscription: subscription(FCM), delaySeconds: 3600 }).expect(201);

      await http().post('/notifications/cancel').set(auth(other.token)).send({ endpoint: FCM }).expect(201);
      expect(await svc.hasPending(FCM)).toBe(true);

      await http().post('/notifications/cancel').set(auth()).send({ endpoint: FCM }).expect(201);
      expect(await svc.hasPending(FCM)).toBe(false);
    });
  });

  describe('I3: id malformado é 400, não 500', () => {
    it.each([
      ['get', '/training-sessions/abc'],
      ['get', '/training-sessions/zzzzzzzzzzzzzzzzzzzzzzzz'],
      ['patch', '/training-sessions/abc/start'],
      ['delete', `/training-sessions/{session}/records/xyz`],
      ['patch', '/friendships/123/accept'],
      ['get', '/friendships/status/not-an-id'],
      ['patch', '/notifications/bad/read'],
      ['patch', '/plateau/alerts/bad/presented'],
      ['get', '/training-sheet/user/bad'],
      ['get', '/users/bad/profile'],
    ] as const)('%s %s', async (method, path) => {
      const res = await http()[method](path.replace('{session}', sessionId)).set(auth());
      expect(res.status).toBe(400);
    });

    it('sourceUserId malformado no corpo do copy-day volta 400', async () => {
      await http()
        .post('/training-sheet/copy-day')
        .set(auth())
        .send({ sourceUserId: 'abc', sourceDayOfWeek: 'monday', targetDayOfWeek: 'tuesday' })
        .expect(400);
    });

    it('id válido mas inexistente continua 404', async () => {
      await http().get('/training-sessions/0123456789abcdef01234567').set(auth()).expect(404);
    });
  });

  describe('I5: PATCH de série valida e só muda peso, reps e descanso', () => {
    let recordId: string;

    beforeAll(async () => {
      const res = await postRecord(validRecord({ seriesOrder: 3 })).expect(201);
      recordId = res.body.session.records.at(-1)._id;
    });

    const patch = (body: Record<string, unknown>) =>
      http().patch(`/training-sessions/${sessionId}/records/${recordId}`).set(auth()).send(body);

    it.each([[{ weight: -5 }], [{ weight: 0 }], [{ weight: 501 }], [{ repsCompleted: -1 }], [{ restTime: 3601 }], [{ weight: 'pesado' }]])(
      'recusa %p',
      async (body) => {
        await patch(body).expect(400);
      },
    );

    it('campo desconhecido volta 400', async () => {
      await patch({ weight: 90, userId: 'x' }).expect(400);
    });

    it('payload completo de versão antiga do app: muda só o permitido', async () => {
      const res = await patch({
        weight: 92.5,
        repsCompleted: 6,
        restTime: 200,
        exerciseName: 'Outro nome',
        seriesType: 'warm-up',
        seriesOrder: 9,
      }).expect(200);
      const rec = res.body.records.find((r: { _id: string }) => r._id === recordId);
      expect(rec).toMatchObject({
        weight: 92.5,
        repsCompleted: 6,
        restTime: 200,
        exerciseName: 'Agachamento livre',
        seriesType: 'working',
        seriesOrder: 3,
      });
    });
  });

  describe('I6: limites do registro alinhados com a ficha', () => {
    it('descanso de 20 min é aceito (antes: recusado acima de 10 min)', async () => {
      await postRecord(validRecord({ restTime: 1200 })).expect(201);
    });

    it('reps até o repsMax da ficha (200) são aceitas', async () => {
      await postRecord(validRecord({ repsCompleted: 150 })).expect(201);
    });

    it.each([
      [{ restTime: 3601 }],
      [{ repsCompleted: 201 }],
      [{ repsCompleted: 5.5 }],
      [{ seriesOrder: 1.5 }],
      [{ seriesOrder: 51 }],
      [{ seriesOrder: 0 }],
      [{ exerciseName: 'x'.repeat(121) }],
      [{ exerciseName: 123 }],
      [{ exerciseName: '   ' }],
    ])('recusa %p', async (override) => {
      await postRecord(validRecord(override)).expect(400);
    });

    it('ficha aceita descanso até 3600 s e recusa acima', async () => {
      const add = (restTime: number) =>
        http()
          .post('/training-sheet/days/monday/exercises')
          .set(auth())
          .send({
            name: `Remada ${restTime}`,
            muscleGroup: 'Costas',
            series: [{ type: 'working', repsMin: 8, repsMax: 10, restTime }],
          });
      await add(3600).expect(201);
      await add(3601).expect(400);
    });
  });

  describe('I7: corpos que não tinham DTO', () => {
    let exerciseId: string;
    const base = () => `/training-sheet/days/monday/exercises/${exerciseId}/series`;

    beforeAll(async () => {
      const res = await http().get('/training-sheet/days/monday/exercises').set(auth()).expect(200);
      exerciseId = res.body[0]._id;
    });

    it('suggested-weight: aceita número e null, recusa 9999, texto e ausência', async () => {
      await http().patch(`${base()}/2/suggested-weight`).set(auth()).send({ suggestedWeight: 80 }).expect(200);
      await http().patch(`${base()}/2/suggested-weight`).set(auth()).send({ suggestedWeight: null }).expect(200);
      await http().patch(`${base()}/2/suggested-weight`).set(auth()).send({ suggestedWeight: 9999 }).expect(400);
      await http().patch(`${base()}/2/suggested-weight`).set(auth()).send({ suggestedWeight: 'muito' }).expect(400);
      await http().patch(`${base()}/2/suggested-weight`).set(auth()).send({}).expect(400);
    });

    it('seriesOrder da rota não numérico volta 400', async () => {
      await http().patch(`${base()}/abc/suggested-weight`).set(auth()).send({ suggestedWeight: 80 }).expect(400);
    });

    it('suggestions: limites de peso, reps e descanso', async () => {
      const send = (body: object) => http().patch(`${base()}/2/suggestions`).set(auth()).send(body);
      await send({ suggestedWeight: 80, suggestedReps: 6, suggestedRestTime: 150 }).expect(200);
      await send({ suggestedReps: 201 }).expect(400);
      await send({ suggestedRestTime: 4000 }).expect(400);
      await send({ extra: 1 }).expect(400);
    });

    it('bulk-suggested-weight: valida cada item e o markAsNew', async () => {
      const send = (body: object) => http().patch(`${base()}/bulk-suggested-weight`).set(auth()).send(body);
      await send({ updates: [{ seriesOrder: 2, suggestedWeight: 82.5 }], markAsNew: true }).expect(200);
      await send({ updates: [{ seriesOrder: 2, suggestedWeight: 9999 }] }).expect(400);
      await send({ updates: [{ seriesOrder: 'dois', suggestedWeight: 80 }] }).expect(400);
      await send({ updates: 'tudo' }).expect(400);
      await send({ updates: [], markAsNew: 'sim' }).expect(400);
    });

    it('reorder: orderedIds precisa ser lista de strings', async () => {
      const send = (body: object) =>
        http().patch('/training-sheet/days/monday/exercises/reorder').set(auth()).send(body);
      await send({ orderedIds: 'abc' }).expect(400);
      await send({ orderedIds: [1, 2] }).expect(400);
      const current = await http().get('/training-sheet/days/monday/exercises').set(auth()).expect(200);
      const ids = current.body.map((e: { _id: string }) => e._id);
      await send({ orderedIds: [...ids].reverse() }).expect(200);
    });

    it('plateau action: peso fora do intervalo ou texto volta 400', async () => {
      const path = '/plateau/alerts/0123456789abcdef01234567/action';
      await http().patch(path).set(auth()).send({ weight: 'abc' }).expect(400);
      await http().patch(path).set(auth()).send({ weight: 9999 }).expect(400);
    });

    it('calendar mark: action fora da lista volta 400', async () => {
      await http().patch('/calendar/2026-12-07/mark').set(auth()).send({ action: 'apagar' }).expect(400);
    });

    it('copy-day: dia inválido volta 400; sem acesso volta 403', async () => {
      const stranger = await registerUser(ctx);
      await http().patch('/users/me').set(auth(stranger.token)).send({ isPublic: false }).expect(200);
      await http()
        .post('/training-sheet/copy-day')
        .set(auth())
        .send({ sourceUserId: stranger.id, sourceDayOfWeek: 'funday', targetDayOfWeek: 'monday' })
        .expect(400);
      await http()
        .post('/training-sheet/copy-day')
        .set(auth())
        .send({ sourceUserId: stranger.id, sourceDayOfWeek: 'monday', targetDayOfWeek: 'tuesday' })
        .expect(403);
    });

    it('snapshot: label com mais de 60 caracteres volta 400', async () => {
      await http().post('/training-sheet/snapshots').set(auth()).send({ label: 'x'.repeat(61) }).expect(400);
    });
  });

  describe('I8: busca de usuários por texto literal', () => {
    const search = (query: string) => http().get(`/users/search?${query}`).set(auth());

    beforeAll(async () => {
      await registerUser(ctx, { name: 'Ana Paula' });
      await registerUser(ctx, { name: 'Bruno (a.k.a) B' });
    });

    it('metacaracteres não viram regex', async () => {
      const res = await search(`name=${encodeURIComponent('.*')}`).expect(200);
      expect(res.body).toEqual([]);
    });

    it('parênteses e pontos são buscados literalmente', async () => {
      const res = await search(`name=${encodeURIComponent('(a.k.a)')}`).expect(200);
      expect(res.body.map((u: { name: string }) => u.name)).toEqual(['Bruno (a.k.a) B']);
    });

    it('padrão de ReDoS responde rápido e sem erro', async () => {
      const started = Date.now();
      await search(`name=${encodeURIComponent('(a+)+$' + 'a'.repeat(30))}`).expect(200);
      expect(Date.now() - started).toBeLessThan(2000);
    });

    it('mais de 50 caracteres volta 400', async () => {
      await search(`name=${'a'.repeat(51)}`).expect(400);
    });

    it('name repetido na query (array) não derruba a API', async () => {
      await search('name=ana&name=bru').expect(200);
    });
  });
});
