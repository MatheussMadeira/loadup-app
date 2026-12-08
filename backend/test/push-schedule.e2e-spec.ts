import { Types } from 'mongoose';
import * as webpush from 'web-push';
import { NotificationsService, STALE_AFTER_MS } from '../src/notifications/notifications.service';

jest.mock('web-push', () => ({
  ...jest.requireActual('web-push'),
  sendNotification: jest.fn(),
}));

import {
  bearer,
  closeTestApp,
  createTestApp,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/** I12: push de fim de descanso persistido no Mongo. */
describe('agendamento de push persistido (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;
  let svc: NotificationsService;
  const send = webpush.sendNotification as jest.MockedFunction<typeof webpush.sendNotification>;
  let seq = 0;
  let endpoint: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    svc = ctx.app.get(NotificationsService);
  });

  beforeEach(async () => {
    user = await registerUser(ctx);
    seq += 1;
    endpoint = `https://fcm.googleapis.com/fcm/send/device-${seq}`;
    send.mockReset();
    send.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const jobs = () => ctx.connection.collection('push_jobs');
  const schedule = (delaySeconds: number, token = user.token) =>
    ctx
      .http()
      .post('/notifications/schedule')
      .set(bearer(token))
      .send({
        subscription: { endpoint, expirationTime: null, keys: { p256dh: 'p256dh-teste', auth: 'auth-teste' } },
        delaySeconds,
      })
      .expect(201);
  const cancel = (token = user.token) =>
    ctx.http().post('/notifications/cancel').set(bearer(token)).send({ endpoint }).expect(201);

  /** Simula um push vencido há `msAgo` (como se o timer tivesse se perdido num restart). */
  async function insertDue(msAgo: number) {
    await jobs().insertOne({
      endpoint,
      userId: new Types.ObjectId(user.id),
      p256dh: 'p256dh-teste',
      auth: 'auth-teste',
      fireAt: new Date(Date.now() - msAgo),
      sent: false,
    });
  }

  it('agendar grava no Mongo e arma o timer local', async () => {
    await schedule(600);

    const doc = await jobs().findOne({ endpoint });
    expect(doc).toMatchObject({ sent: false, userId: new Types.ObjectId(user.id) });
    expect((doc?.fireAt as Date).getTime()).toBeGreaterThan(Date.now() + 590_000);
    expect(svc.hasTimer(endpoint)).toBe(true);
    await cancel();
  });

  it('agendar de novo no mesmo aparelho substitui, não duplica', async () => {
    await schedule(600);
    await schedule(90);

    expect(await jobs().countDocuments({ endpoint })).toBe(1);
    const doc = await jobs().findOne({ endpoint });
    expect((doc?.fireAt as Date).getTime()).toBeLessThan(Date.now() + 91_000);
    await cancel();
  });

  it('o timer envia uma vez só, mesmo com a varredura rodando junto', async () => {
    await schedule(1);
    await new Promise((r) => setTimeout(r, 1_600));
    await svc.sweep();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toEqual({ endpoint, keys: { p256dh: 'p256dh-teste', auth: 'auth-teste' } });
    expect(await svc.hasPending(endpoint)).toBe(false);
  });

  it('a varredura envia o que o timer perdeu (restart) e não repete', async () => {
    await insertDue(5_000);

    expect(await svc.sweep()).toBe(1);
    expect(await svc.sweep()).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('varreduras simultâneas (duas instâncias) enviam uma vez só', async () => {
    await insertDue(1_000);

    await Promise.all([svc.sweep(), svc.sweep(), svc.sweep()]);

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('push atrasado demais é descartado sem enviar', async () => {
    await insertDue(STALE_AFTER_MS + 30_000);

    expect(await svc.sweep()).toBe(1);
    expect(send).not.toHaveBeenCalled();
    expect(await svc.hasPending(endpoint)).toBe(false);
  });

  it('no boot, os pendentes do banco ganham timer de novo', async () => {
    await jobs().insertOne({
      endpoint,
      userId: new Types.ObjectId(user.id),
      p256dh: 'p256dh-teste',
      auth: 'auth-teste',
      fireAt: new Date(Date.now() + 600_000),
      sent: false,
    });
    expect(svc.hasTimer(endpoint)).toBe(false);

    await svc.onApplicationBootstrap();

    expect(svc.hasTimer(endpoint)).toBe(true);
    await cancel();
    expect(svc.hasTimer(endpoint)).toBe(false);
  });

  it('cancelar apaga o job e o timer; outro usuário não cancela', async () => {
    const other = await registerUser(ctx);
    await schedule(600);

    await cancel(other.token);
    expect(await svc.hasPending(endpoint)).toBe(true);

    await cancel();
    expect(await svc.hasPending(endpoint)).toBe(false);
    expect(svc.hasTimer(endpoint)).toBe(false);
  });

  it('cancelado não sai nem pela varredura', async () => {
    await insertDue(1_000);
    await cancel();

    expect(await svc.sweep()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});
