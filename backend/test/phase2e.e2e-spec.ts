import { addSaoPauloDays, getSaoPauloStartOfDayUtc, saoPauloDayKey } from '../src/common/utils/timezone.util';
import { bearer, closeTestApp, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** Fase 2e: medida, circuito, rótulo, programa genérico e as funções novas do domínio. */
describe('Fase 2e (e2e)', () => {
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
  const daysAgoKey = (n: number) => saoPauloDayKey(addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -n));

  describe('itens 1, 3 e 12: exercício e treino', () => {
    it('grava measureType/perSide (deduzidos ou enviados), descanso entre voltas e rótulo', async () => {
      const a = api(await registerUser(ctx));
      const res = await a
        .post('/workouts', {
          name: 'Treino A',
          exercises: [
            { exercise: 'Barra fixa', measureType: 'bodyweight_reps', isMain: true, sets: [{ reps: 6, load: 5 }] },
            { exercise: 'Búlgaro', sets: [{ reps: 8, perSide: true }] },
            { exercise: 'Pescoço isométrico', muscleGroup: 'Pescoço', sets: [{ durationSec: 20 }] },
            { exercise: 'Farmer walk', muscleGroup: 'Core', sets: [{ distanceM: 30, load: 24 }], groupId: 'c1', rounds: 3, restBetweenRoundsSec: 90 },
            { exercise: 'Agachamento livre', increment: 5, sets: [{ reps: 5 }] },
          ],
        })
        .expect(201);
      expect(res.body.label).toBe('A');
      const [pull, bulgarian, neck, farmer, squat] = res.body.exercises;
      expect(pull).toMatchObject({ measureType: 'bodyweight_reps', isMain: true, perSide: false });
      expect(bulgarian).toMatchObject({ measureType: 'load_reps', perSide: true });
      expect(neck.measureType).toBe('time');
      expect(farmer).toMatchObject({ measureType: 'distance', restBetweenRoundsSec: 90, rounds: 3 });
      expect(squat).toMatchObject({ measureType: 'load_reps', increment: 5 });

      const updated = await a
        .patch(`/workouts/${res.body._id}/exercises/${squat._id}`, { perSide: true, restBetweenRoundsSec: 60 })
        .expect(200);
      expect(updated.body.exercises[4]).toMatchObject({ perSide: true, restBetweenRoundsSec: 60 });

      const renamed = await a.patch(`/workouts/${res.body._id}`, { label: 'Inf' }).expect(200);
      expect(renamed.body.label).toBe('Inf');
      await a.patch(`/workouts/${res.body._id}`, { label: 'longo' }).expect(400);
      await a.post('/workouts', { name: 'X', exercises: [{ exercise: 'Y', measureType: 'peso', sets: [{ reps: 5 }] }] }).expect(400);
    });

    it('programa com qualquer quantidade de treinos, opcionais à vontade e sem regra de descanso', async () => {
      const a = api(await registerUser(ctx));
      const ids: string[] = [];
      for (let i = 1; i <= 10; i++) {
        const res = await a.post('/workouts', { name: `Sessão ${i}`, exercises: [{ exercise: 'Supino Reto Barra', sets: [{ reps: 8 }] }] }).expect(201);
        ids.push(res.body._id);
      }
      await a.put('/program', { startDate: daysAgoKey(0), rotation: ids.slice(0, 8), optional: ids.slice(8) }).expect(200);
      const next = await a.get('/program/next').expect(200);
      expect(next.body.options).toHaveLength(10);
      expect(next.body.next).toMatchObject({ name: 'Sessão 1', label: '1' });
    });
  });
});
