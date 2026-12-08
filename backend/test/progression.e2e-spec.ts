import { Types } from 'mongoose';
import { PlateauService } from '../src/plateau/plateau.service';
import {
  bearer,
  closeTestApp,
  createSheetWithExercise,
  createTestApp,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

type SeriesType = 'warm-up' | 'adjustment' | 'working';

/** Lote 7: I18, I19, M4, M6. */
describe('progressão e platô (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    user = await registerUser(ctx);
    await createSheetWithExercise(ctx, user.token); // "Agachamento livre", grupo "Pernas"
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const sessions = () => ctx.connection.collection('trainingsessions');
  const get = (url: string) => ctx.http().get(url).set(bearer(user.token));
  const SQUAT = 'Agachamento livre';

  const rec = (seriesType: SeriesType, weight: number, reps: number, exerciseName = SQUAT) => ({
    _id: new Types.ObjectId(),
    exerciseName,
    seriesType,
    seriesOrder: 1,
    weight,
    repsCompleted: reps,
    restTime: 120,
  });

  /** Sessão concluída no dia `n` de novembro de 2026 (meia-noite de SP). */
  async function sessionOn(n: number, records: ReturnType<typeof rec>[]) {
    await sessions().insertOne({
      userId: new Types.ObjectId(user.id),
      date: new Date(Date.UTC(2026, 10, n, 3)),
      dayOfWeek: 'monday',
      status: 'completed',
      records,
      activeSeconds: 0,
    });
  }

  describe('I18: platô por sessão', () => {
    it('uma sessão com 4 séries iguais não gera alerta', async () => {
      await sessionOn(2, [1, 2, 3, 4].map(() => rec('working', 100, 5)));

      await ctx.app.get(PlateauService).runDetectionForUser(user.id);

      const alert = await ctx.connection
        .collection('plateau_alerts')
        .findOne({ userId: new Types.ObjectId(user.id), exerciseName: SQUAT });
      expect(alert?.active).toBe(false);
      expect(alert?.sessionCount).toBe(1);
    });

    it('4 sessões com a mesma melhor série geram alerta com sessionCount 4', async () => {
      for (const n of [2, 4, 6, 8]) {
        await sessionOn(n, [rec('warm-up', 40, 10), rec('working', 100, 5), rec('working', 100, 5)]);
      }

      await ctx.app.get(PlateauService).runDetectionForUser(user.id);

      const res = await get('/plateau/alerts').expect(200);
      const alert = res.body.data.find((a: { exerciseName: string }) => a.exerciseName === SQUAT);
      expect(alert).toMatchObject({ active: true, sessionCount: 4 });
    });
  });

  describe('M4: tendência por tipo e por sessão', () => {
    it('não compara aquecimento com trabalho nem séries do mesmo treino', async () => {
      await sessionOn(2, [rec('warm-up', 40, 10), rec('working', 100, 5), rec('working', 100, 4)]);
      await sessionOn(4, [rec('warm-up', 40, 10), rec('working', 100, 6), rec('working', 95, 6)]);

      const res = await get(`/progression/exercise/${encodeURIComponent(SQUAT)}`).expect(200);
      const trends = res.body.records.map(
        (r: { seriesType: string; weight: number; repsCompleted: number; trend: string | null }) =>
          `${r.seriesType} ${r.weight}x${r.repsCompleted} ${r.trend}`,
      );

      // mais recente primeiro; cada série contra a melhor do mesmo tipo da sessão anterior (100x5)
      expect(trends).toEqual([
        'working 95x6 decline',
        'working 100x6 improvement',
        'warm-up 40x10 maintained',
        'working 100x4 null',
        'working 100x5 null',
        'warm-up 40x10 null',
      ]);
    });
  });

  describe('M6: limit do gráfico conta só as sessões do exercício', () => {
    it('exercício antigo aparece mesmo com muitas sessões de outro exercício depois', async () => {
      await sessionOn(1, [rec('working', 100, 5)]);
      for (let n = 2; n <= 30; n++) {
        await sessionOn(n, [rec('working', 50, 10, 'Supino reto')]);
      }

      const res = await get(`/progression/chart/${encodeURIComponent(SQUAT)}?limit=5`).expect(200);
      expect(res.body.chartData).toHaveLength(1);
      expect(res.body.chartData[0].weight).toBe(100);
    });

    it('limit e seriesType filtram na consulta', async () => {
      for (const n of [1, 2, 3]) await sessionOn(n, [rec('working', 90 + n, 5)]);
      await sessionOn(4, [rec('warm-up', 40, 10)]);

      const res = await get(
        `/progression/chart/${encodeURIComponent(SQUAT)}?seriesType=working&limit=2`,
      ).expect(200);
      expect(res.body.chartData.map((p: { weight: number }) => p.weight)).toEqual([92, 93]);
    });

    it('nome com caixa e espaços diferentes também entra', async () => {
      await sessionOn(1, [rec('working', 100, 5, '  agachamento LIVRE ')]);
      await get(`/progression/chart/${encodeURIComponent(SQUAT)}`).expect(200);
    });

    it.each([['0'], ['abc'], ['1.5'], ['1000']])('limit=%s é 400', async (limit) => {
      await get(`/progression/chart/${encodeURIComponent(SQUAT)}?limit=${limit}`).expect(400);
    });
  });

  describe('I19: progressão por grupo muscular', () => {
    it('conta sessões distintas, soma só trabalho e usa a sessão mais recente', async () => {
      // inseridas fora de ordem de propósito
      await sessionOn(9, [rec('warm-up', 40, 10), rec('working', 110, 5), rec('working', 105, 5)]);
      await sessionOn(2, [rec('warm-up', 40, 10), rec('working', 100, 5), rec('working', 100, 5)]);
      await sessionOn(5, [rec('adjustment', 120, 1), rec('working', 102.5, 5)]);

      const res = await get('/progression/body-part/Pernas').expect(200);
      const squat = res.body.exercises.find((e: { name: string }) => e.name === SQUAT);

      expect(squat).toEqual({
        name: SQUAT,
        sessionCount: 3,
        totalVolume: (110 + 105 + 100 + 100 + 102.5) * 5,
        maxWeight: 110,
        currentWeight: 110,
        lastRecorded: '2026-11-09T00:00:00-03:00',
      });
      expect(res.body.totalVolume.value).toBe((110 + 105 + 100 + 100 + 102.5) * 5);
    });
  });
});
