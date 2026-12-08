import { randomUUID } from 'crypto';
import { addSaoPauloDays, getSaoPauloStartOfDayUtc, saoPauloDayKey } from '../src/common/utils/timezone.util';
import {
  bearer,
  closeTestApp,
  createTestApp,
  createTodaySession,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/** Lote 2c (parte da API): início do treino pela fila offline, codes de erro, carga sugerida no treino. */
describe('Fase 2c, API (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const api = (user: TestUser) => ({
    get: (url: string) => ctx.http().get(url).set(bearer(user.token)),
    post: (url: string, body: object = {}) => ctx.http().post(url).set(bearer(user.token)).send(body),
    put: (url: string, body: object) => ctx.http().put(url).set(bearer(user.token)).send(body),
    patch: (url: string, body: object) => ctx.http().patch(url).set(bearer(user.token)).send(body),
  });
  const dayKey = (daysAgo: number) =>
    saoPauloDayKey(addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -daysAgo));

  async function programUser() {
    const user = await registerUser(ctx);
    const a = api(user);
    const ids: string[] = [];
    for (const name of ['A', 'B']) {
      const res = await a
        .post('/workouts', {
          name,
          exercises: [{ exercise: 'Supino Reto Barra', sets: Array(3).fill({ reps: 6, load: 80 }) }],
        })
        .expect(201);
      ids.push(res.body._id);
    }
    await a.put('/program', { startDate: dayKey(0), rotation: ids }).expect(200);
    return { a, ids };
  }

  const record = (a: ReturnType<typeof api>, sessionId: string, order = 1) =>
    a
      .post(`/training-sessions/${sessionId}/records`, {
        clientId: randomUUID(),
        exerciseName: 'Supino Reto Barra',
        seriesType: 'working',
        seriesOrder: order,
        weight: 80,
        repsCompleted: 6,
        restTime: 90,
      })
      .expect(201);

  describe('POST /program/sessions com clientId', () => {
    it('o reenvio do mesmo início devolve a mesma sessão, mesmo com séries ou concluída', async () => {
      const { a, ids } = await programUser();
      const clientId = randomUUID();
      const first = await a.post('/program/sessions', { workoutId: ids[0], clientId }).expect(201);
      const sessionId = first.body.session._id;
      await record(a, sessionId);

      const replay = await a.post('/program/sessions', { workoutId: ids[0], clientId }).expect(201);
      expect(replay.body.session._id).toBe(sessionId);
      expect(replay.body.session.records).toHaveLength(1);

      await a.patch(`/training-sessions/${sessionId}/complete`, { status: 'completed' }).expect(200);
      const afterDone = await a.post('/program/sessions', { workoutId: ids[0], clientId }).expect(201);
      expect(afterDone.body.session).toMatchObject({ _id: sessionId, status: 'completed' });

      // outro clientId continua sujeito às regras normais
      const other = await a.post('/program/sessions', { workoutId: ids[1], clientId: randomUUID() }).expect(409);
      expect(other.body.code).toBe('ALREADY_TRAINED_TODAY');
    });

    it('date: o treino fica no dia em que começou no aparelho', async () => {
      const { a, ids } = await programUser();
      const res = await a
        .post('/program/sessions', { workoutId: ids[0], clientId: randomUUID(), date: dayKey(2) })
        .expect(201);
      expect(res.body.session.date.slice(0, 10)).toBe(dayKey(2));

      const old = await a.post('/program/sessions', { workoutId: ids[0], date: dayKey(5) }).expect(400);
      expect(old.body.code).toBe('INVALID_DATE');
      const future = await a.post('/program/sessions', { workoutId: ids[0], date: dayKey(-1) }).expect(400);
      expect(future.body.code).toBe('INVALID_DATE');
      await a.post('/program/sessions', { workoutId: ids[0], clientId: 'x' }).expect(400);
    });
  });

  describe('code em todo erro', () => {
    it('domínio, validação e genéricos', async () => {
      const user = await registerUser(ctx);
      const a = api(user);
      expect((await a.get('/workouts/000000000000000000000000').expect(404)).body.code).toBe('WORKOUT_NOT_FOUND');
      expect((await a.post('/workouts', { name: '' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
      expect((await a.get('/rota-que-nao-existe').expect(404)).body.code).toBe('NOT_FOUND');
      expect((await ctx.http().get('/workouts').expect(401)).body.code).toBe('UNAUTHORIZED');

      const dup = await a.post('/catalog/exercises', { name: 'Agachamento Livre', muscleGroup: 'Pernas' }).expect(409);
      expect(dup.body).toMatchObject({ code: 'EXERCISE_EXISTS', existingId: expect.any(String) });
      const badSet = await a
        .post('/workouts', { name: 'X', exercises: [{ exercise: 'Remada', sets: [{ type: 'working' }] }] })
        .expect(400);
      expect(badSet.body.code).toBe('INVALID_SET');
      expect((await a.get('/history?from=2026-12-08&to=2026-12-01').expect(400)).body.code).toBe('INVALID_RANGE');
    });
  });

  describe('carga sugerida no treino', () => {
    it('ajusta as séries pedidas com o selo de peso novo; a conclusão tira o selo e mantém a carga', async () => {
      const { a, ids } = await programUser();
      const workout = (await a.get(`/workouts/${ids[0]}`).expect(200)).body;
      const exId = workout.exercises[0]._id;

      const updated = await a
        .patch(`/workouts/${ids[0]}/exercises/${exId}/suggested-weight`, {
          updates: [
            { seriesOrder: 2, suggestedWeight: 85 },
            { seriesOrder: 3, suggestedWeight: 85 },
            { seriesOrder: 9, suggestedWeight: 85 },
          ],
          markAsNew: true,
        })
        .expect(200);
      expect(updated.body.exercises[0].series.map((s: any) => [s.suggestedWeight, s.suggestedWeightIsNew])).toEqual([
        [80, false],
        [85, true],
        [85, true],
      ]);
      await a.patch(`/workouts/${ids[0]}/exercises/nao-existe/suggested-weight`, { updates: [] }).expect(404);
      await a
        .patch(`/workouts/${ids[0]}/exercises/${exId}/suggested-weight`, { updates: [{ seriesOrder: 1, suggestedWeight: 0.1 }] })
        .expect(400);

      const { body } = await a.post('/program/sessions', { workoutId: ids[0] }).expect(201);
      await record(a, body.session._id, 1);
      await record(a, body.session._id, 2);
      await a.patch(`/training-sessions/${body.session._id}/complete`, { status: 'completed' }).expect(200);
      await new Promise((r) => setTimeout(r, 200));

      const after = (await a.get(`/workouts/${ids[0]}`).expect(200)).body.exercises[0].series;
      expect(after.map((s: any) => [s.suggestedWeight, s.suggestedWeightIsNew])).toEqual([
        [80, false],
        [85, false],
        [85, true],
      ]);
    });
  });

  describe('PATCH de série de tempo e distância', () => {
    async function sessionWith(records: Array<Record<string, unknown>>) {
      const user = await registerUser(ctx);
      const sessionId = await createTodaySession(ctx, user.token);
      let body: { records: Array<{ _id: string; exerciseName: string }> } = { records: [] };
      for (const [i, rec] of records.entries()) {
        const res = await ctx
          .http()
          .post(`/training-sessions/${sessionId}/records`)
          .set(bearer(user.token))
          .send({ seriesType: 'working', seriesOrder: i + 1, restTime: 60, ...rec })
          .expect(201);
        body = res.body.session;
      }
      const id = (name: string) => body.records.find((r) => r.exerciseName === name)!._id;
      const patch = (name: string, data: Record<string, unknown>) =>
        ctx.http().patch(`/training-sessions/${sessionId}/records/${id(name)}`).set(bearer(user.token)).send(data);
      return { patch };
    }

    it('edita tempo, distância, carga e descanso', async () => {
      const { patch } = await sessionWith([
        { exerciseName: 'Prancha', durationSec: 30 },
        { exerciseName: 'Farmer Walk', distanceM: 30, weight: 24 },
      ]);
      const t = await patch('Prancha', { durationSec: 45, restTime: 90 }).expect(200);
      expect(t.body.records.find((r: { exerciseName: string }) => r.exerciseName === 'Prancha')).toMatchObject({
        durationSec: 45,
        restTime: 90,
      });
      const d = await patch('Farmer Walk', { distanceM: 40.5, weight: 28 }).expect(200);
      expect(d.body.records.find((r: { exerciseName: string }) => r.exerciseName === 'Farmer Walk')).toMatchObject({
        distanceM: 40.5,
        weight: 28,
      });
    });

    it('mesmos limites do POST', async () => {
      const { patch } = await sessionWith([
        { exerciseName: 'Prancha', durationSec: 30 },
        { exerciseName: 'Farmer Walk', distanceM: 30 },
      ]);
      for (const bad of [{ durationSec: 0 }, { durationSec: 3601 }, { durationSec: 10.5 }]) {
        const res = await patch('Prancha', bad).expect(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }
      for (const bad of [{ distanceM: 0 }, { distanceM: 50001 }]) {
        await patch('Farmer Walk', bad).expect(400);
      }
    });

    it('não troca o tipo da série', async () => {
      const { patch } = await sessionWith([
        { exerciseName: 'Supino', weight: 60, repsCompleted: 8 },
        { exerciseName: 'Prancha', durationSec: 30 },
      ]);
      expect((await patch('Supino', { durationSec: 30 }).expect(400)).body.code).toBe('INVALID_RECORD_UPDATE');
      expect((await patch('Prancha', { distanceM: 30 }).expect(400)).body.code).toBe('INVALID_RECORD_UPDATE');
    });
  });

  describe('PATCH de série pelo clientId (edição na fila offline)', () => {
    it('acha a série pelo clientId do aparelho; clientId desconhecido é 404', async () => {
      const user = await registerUser(ctx);
      const sessionId = await createTodaySession(ctx, user.token);
      await ctx
        .http()
        .post(`/training-sessions/${sessionId}/records`)
        .set(bearer(user.token))
        .send({
          exerciseName: 'Supino',
          seriesType: 'working',
          seriesOrder: 1,
          restTime: 60,
          weight: 60,
          repsCompleted: 8,
          clientId: 'rec-offline-0001',
        })
        .expect(201);

      const res = await ctx
        .http()
        .patch(`/training-sessions/${sessionId}/records/by-client/rec-offline-0001`)
        .set(bearer(user.token))
        .send({ weight: 62.5, repsCompleted: 10 })
        .expect(200);
      expect(res.body.records[0]).toMatchObject({ clientId: 'rec-offline-0001', weight: 62.5, repsCompleted: 10 });

      const missing = await ctx
        .http()
        .patch(`/training-sessions/${sessionId}/records/by-client/rec-nao-existe`)
        .set(bearer(user.token))
        .send({ weight: 70 })
        .expect(404);
      expect(missing.body.code).toBeDefined();
    });

    it('só na sessão do próprio usuário', async () => {
      const owner = await registerUser(ctx);
      const other = await registerUser(ctx);
      const sessionId = await createTodaySession(ctx, owner.token);
      await ctx
        .http()
        .post(`/training-sessions/${sessionId}/records`)
        .set(bearer(owner.token))
        .send({ exerciseName: 'Supino', seriesType: 'working', seriesOrder: 1, restTime: 60, weight: 60, repsCompleted: 8, clientId: 'rec-owner-0001' })
        .expect(201);
      const res = await ctx
        .http()
        .patch(`/training-sessions/${sessionId}/records/by-client/rec-owner-0001`)
        .set(bearer(other.token))
        .send({ weight: 1 });
      expect([403, 404]).toContain(res.status);
    });
  });

  describe('2e: tipos de série na transição', () => {
    it('aceita o nome antigo e o novo, e grava sempre o novo', async () => {
      const user = await registerUser(ctx);
      const sessionId = await createTodaySession(ctx, user.token);
      const post = (seriesType: string, order: number) =>
        ctx
          .http()
          .post(`/training-sessions/${sessionId}/records`)
          .set(bearer(user.token))
          .send({ exerciseName: 'Supino', seriesType, seriesOrder: order, restTime: 60, weight: 60, repsCompleted: 8 });
      await post('working', 1).expect(201);
      await post('failure', 2).expect(201);
      const last = await post('warm-up', 3).expect(201);
      expect(last.body.session.records.map((r: { seriesType: string }) => r.seriesType)).toEqual([
        'work',
        'failure',
        'warmup',
      ]);
      await post('qualquer', 4).expect(400);
    });
  });

  describe('2e: side e completedAt nas séries', () => {
    it('grava o lado e o horário do aparelho; horário futuro vira agora', async () => {
      const user = await registerUser(ctx);
      const sessionId = await createTodaySession(ctx, user.token);
      const at = new Date(Math.floor((Date.now() - 10 * 60_000) / 1000) * 1000).toISOString();
      const post = (extra: Record<string, unknown>, order: number) =>
        ctx
          .http()
          .post(`/training-sessions/${sessionId}/records`)
          .set(bearer(user.token))
          .send({ exerciseName: 'Búlgaro', seriesType: 'work', seriesOrder: order, restTime: 60, weight: 16, repsCompleted: 8, ...extra });
      await post({ side: 'left', completedAt: at }, 1).expect(201);
      const future = new Date(Date.now() + 3_600_000).toISOString();
      const res = await post({ side: 'right', completedAt: future }, 1).expect(201);
      const [left, right] = res.body.session.records;
      expect(left).toMatchObject({ side: 'left', seriesOrder: 1 });
      expect(new Date(left.completedAt).getTime()).toBe(new Date(at).getTime());
      expect(right.side).toBe('right');
      expect(new Date(right.completedAt).getTime()).toBeLessThanOrEqual(Date.now());
      await post({ side: 'meio' }, 2).expect(400);
      await post({ completedAt: 'ontem' }, 2).expect(400);
    });
  });
});
