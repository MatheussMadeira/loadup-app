import { randomUUID } from 'crypto';
import { Types } from 'mongoose';
import { normalizeExerciseName } from '../src/common/utils/exercise-name.util';
import { CATALOG_ENTRIES, seedCatalog } from '../src/exercise-catalog/catalog-seed';
import { ExerciseCatalogService } from '../src/exercise-catalog/exercise-catalog.service';
import { migrateExerciseIds } from '../src/exercise-catalog/migrations/exercise-ids.migration';
import {
  bearer,
  closeTestApp,
  createTestApp,
  createTodaySession,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/** Lote 2a: catálogo com id, records por exerciseId, séries de tempo/distância, M8 e a migração. */
describe('Fase 2a (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const exercises = () => ctx.connection.collection('exercises');
  const sessions = () => ctx.connection.collection('trainingsessions');
  const sheets = () => ctx.connection.collection('trainingsheets');

  describe('catálogo', () => {
    it('é semeado no boot com os 172 exercícios, sem dono', async () => {
      expect(CATALOG_ENTRIES).toHaveLength(172);
      expect(await exercises().countDocuments({ ownerId: null })).toBe(172);
    });

    it('semear de novo não duplica nem troca ids', async () => {
      const before = await exercises().find({ ownerId: null }).sort({ normalizedName: 1 }).toArray();
      const result = await seedCatalog(ctx.connection.model('CatalogExercise'));
      expect(result.inserted).toBe(0);
      const after = await exercises().find({ ownerId: null }).sort({ normalizedName: 1 }).toArray();
      expect(after.map((d) => d._id.toString())).toEqual(before.map((d) => d._id.toString()));
    });

    it('resolveId: catálogo, depois personalizado do próprio usuário, senão null', async () => {
      const service = ctx.app.get(ExerciseCatalogService);
      const owner = new Types.ObjectId();
      const other = new Types.ObjectId();
      const catalogDoc = await exercises().findOne({ normalizedName: 'agachamento livre', ownerId: null });
      const { insertedId } = await exercises().insertOne({
        name: 'Pallof press',
        normalizedName: normalizeExerciseName('Pallof press'),
        muscleGroup: 'Core',
        measure: 'reps',
        ownerId: owner,
      });

      expect((await service.resolveId(owner.toString(), '  AGACHAMENTO   livre '))!.toString()).toBe(
        catalogDoc!._id.toString(),
      );
      expect((await service.resolveId(owner.toString(), 'pallof PRESS'))!.toString()).toBe(insertedId.toString());
      expect(await service.resolveId(other.toString(), 'Pallof press')).toBeNull();
      expect(await service.resolveId(owner.toString(), 'Exercício inventado')).toBeNull();
    });
  });

  describe('records', () => {
    let user: TestUser;
    let sessionId: string;

    beforeEach(async () => {
      user = await registerUser(ctx);
      sessionId = await createTodaySession(ctx, user.token);
    });

    const post = (body: Record<string, unknown>) =>
      ctx
        .http()
        .post(`/training-sessions/${sessionId}/records`)
        .set(bearer(user.token))
        .send({ clientId: randomUUID(), seriesType: 'working', seriesOrder: 2, restTime: 60, ...body });

    it('gravam o exerciseId do catálogo e mantêm o nome', async () => {
      const res = await post({ exerciseName: 'Agachamento livre', weight: 100, repsCompleted: 5 }).expect(201);
      const record = res.body.session.records[0];
      const catalogDoc = await exercises().findOne({ normalizedName: 'agachamento livre', ownerId: null });
      expect(record.exerciseName).toBe('Agachamento livre');
      expect(record.exerciseId).toBe(catalogDoc!._id.toString());
    });

    it('nome fora do catálogo fica com exerciseId null', async () => {
      const res = await post({ exerciseName: 'Exercício inventado', weight: 10, repsCompleted: 8 }).expect(201);
      expect(res.body.session.records[0].exerciseId).toBeNull();
      expect(res.body.session.records[0].exerciseName).toBe('Exercício inventado');
    });

    it('os exercícios da ficha também ganham exerciseId', async () => {
      const sheet = await sheets().findOne({ userId: new Types.ObjectId(user.id) });
      const ex = sheet!.days.find((d: any) => d.dayOfWeek === 'monday').exercises[0];
      expect(ex.exerciseId).toBeInstanceOf(Types.ObjectId);
    });

    it('aceitam séries de tempo, distância, peso corporal e RIR', async () => {
      const time = await post({ exerciseName: 'Prancha', durationSec: 45, rirActual: 2 }).expect(201);
      expect(time.body.session.records[0]).toMatchObject({ durationSec: 45, rirActual: 2 });
      expect(time.body.session.records[0].weight).toBeUndefined();

      const distance = await post({ exerciseName: 'Farmer walk', distanceM: 40, weight: 24 }).expect(201);
      expect(distance.body.session.records[1]).toMatchObject({ distanceM: 40, weight: 24 });

      const bodyweight = await post({ exerciseName: 'Barra fixa', weight: 0, repsCompleted: 8 }).expect(201);
      expect(bodyweight.body.session.records[2]).toMatchObject({ weight: 0, repsCompleted: 8 });
    });

    it('série sem reps, tempo nem distância é recusada', async () => {
      await post({ exerciseName: 'Prancha' }).expect(400);
      await post({ exerciseName: 'Prancha', durationSec: 0 }).expect(400);
      await post({ exerciseName: 'Prancha', durationSec: 45, rirActual: 11 }).expect(400);
    });

    it('séries de tempo não entram nas análises de carga', async () => {
      await post({ exerciseName: 'Prancha', durationSec: 45 }).expect(201);
      await post({ exerciseName: 'Agachamento livre', weight: 100, repsCompleted: 5 }).expect(201);
      await ctx
        .http()
        .patch(`/training-sessions/${sessionId}/complete`)
        .set(bearer(user.token))
        .send({ status: 'completed' })
        .expect(200);

      const prancha = await ctx.http().get('/progression/exercise/Prancha').set(bearer(user.token));
      expect(prancha.status).toBeLessThan(500);
      const summary = await ctx.http().get('/progression/summary').set(bearer(user.token)).expect(200);
      expect(JSON.stringify(summary.body)).not.toContain('NaN');
      // M5: sequência em semanas (o treino de hoje conta), sem tirar os campos antigos.
      expect(summary.body.workoutStreak).toMatchObject({ currentDays: 1, currentWeeks: 1, longestWeeks: 1 });
    });
  });

  describe('M8: sugestões gravadas por série', () => {
    let user: TestUser;
    let exerciseId: string;

    beforeEach(async () => {
      user = await registerUser(ctx);
      await createTodaySession(ctx, user.token);
      const res = await ctx
        .http()
        .get('/training-sheet/days/monday/exercises')
        .set(bearer(user.token))
        .expect(200);
      exerciseId = res.body[0]._id;
    });

    const patch = (order: number, body: Record<string, unknown>) =>
      ctx
        .http()
        .patch(`/training-sheet/days/monday/exercises/${exerciseId}/series/${order}/suggestions`)
        .set(bearer(user.token))
        .send(body);

    const seriesOf = async () => {
      const sheet = await sheets().findOne({ userId: new Types.ObjectId(user.id) });
      return sheet!.days.find((d: any) => d.dayOfWeek === 'monday').exercises[0].series;
    };

    it('atualizações simultâneas em séries diferentes não se sobrescrevem', async () => {
      await Promise.all([
        patch(1, { suggestedWeight: 40 }),
        patch(2, { suggestedWeight: 100, suggestedReps: 6 }),
        patch(3, { suggestedWeight: 102.5 }),
      ]).then((r) => r.forEach((res) => expect(res.status).toBe(200)));

      const series = await seriesOf();
      expect(series.map((s: any) => s.suggestedWeight)).toEqual([40, 100, 102.5]);
      expect(series[1].suggestedReps).toBe(6);
    });

    it('null remove a sugestão e não mexe nas outras séries nem no resto da ficha', async () => {
      await patch(2, { suggestedWeight: 100 }).expect(200);
      await patch(3, { suggestedWeight: 90 }).expect(200);
      await patch(2, { suggestedWeight: null }).expect(200);

      const series = await seriesOf();
      expect(series[1]).not.toHaveProperty('suggestedWeight');
      expect(series[2].suggestedWeight).toBe(90);
      expect(series.map((s: any) => s.repsMin)).toEqual([8, 4, 4]);
    });

    it('série inexistente continua 404', async () => {
      await patch(9, { suggestedWeight: 10 }).expect(404);
    });
  });

  describe('migração de exerciseId', () => {
    let userId: Types.ObjectId;
    let sessionDocId: Types.ObjectId;
    let sheetDocId: Types.ObjectId;
    let pallofId: Types.ObjectId;

    beforeEach(async () => {
      // Só os dados deste bloco: as sessões dos testes anteriores mudariam as contagens.
      await sessions().deleteMany({});
      await sheets().deleteMany({});
      userId = new Types.ObjectId();
      pallofId = (
        await exercises().insertOne({
          name: 'Pallof press',
          normalizedName: 'pallof press',
          muscleGroup: 'Core',
          measure: 'reps',
          ownerId: userId,
        })
      ).insertedId;
      const base = { seriesType: 'working', seriesOrder: 1, restTime: 60, weight: 50, repsCompleted: 8 };
      sessionDocId = (
        await sessions().insertOne({
          userId,
          date: new Date(),
          status: 'completed',
          records: [
            { _id: new Types.ObjectId(), exerciseName: 'Supino reto barra', ...base },
            { _id: new Types.ObjectId(), exerciseName: 'supino RETO barra', ...base },
            { _id: new Types.ObjectId(), exerciseName: 'Pallof press', ...base },
            { _id: new Types.ObjectId(), exerciseName: 'Arremesso maluco', ...base },
            { _id: new Types.ObjectId(), exerciseName: 'Arremesso maluco', ...base, exerciseId: null },
          ],
        })
      ).insertedId;
      sheetDocId = (
        await sheets().insertOne({
          userId,
          days: [
            {
              dayOfWeek: 'monday',
              status: 'training',
              exercises: [
                { _id: 'ex1', name: 'Supino Reto Barra', muscleGroup: 'Peito', order: 1, series: [] },
                { _id: 'ex2', name: 'Pescoço isométrico', muscleGroup: 'Pescoço', order: 2, series: [] },
              ],
            },
          ],
        })
      ).insertedId;
    });

    afterEach(async () => {
      await sessions().deleteOne({ _id: sessionDocId });
      await sheets().deleteOne({ _id: sheetDocId });
      await exercises().deleteOne({ _id: pallofId });
    });

    const supinoId = async () =>
      (await exercises().findOne({ ownerId: null, normalizedName: 'supino reto barra' }))!._id;

    it('dry-run conta e lista sem gravar nada', async () => {
      const before = await sessions().findOne({ _id: sessionDocId });
      const report = await migrateExerciseIds(ctx.connection, { dryRun: true });

      expect(report.dryRun).toBe(true);
      expect(report.records).toMatchObject({ pending: 5, matched: 3, unmatched: 2 });
      expect(report.unmatchedNames).toEqual([{ name: 'Arremesso maluco', records: 2, users: 1 }]);
      expect(report.sheetExercises).toMatchObject({ pending: 2, matched: 1, unmatched: 1 });
      expect(await sessions().findOne({ _id: sessionDocId })).toEqual(before);
      const sheet = await sheets().findOne({ _id: sheetDocId });
      expect(sheet!.days[0].exercises[0]).not.toHaveProperty('exerciseId');
    });

    it('a execução grava ids, deixa null quem não casou e preserva os nomes', async () => {
      const report = await migrateExerciseIds(ctx.connection, { dryRun: false });
      expect(report.records).toMatchObject({ matched: 3, unmatched: 2 });

      const { records } = (await sessions().findOne({ _id: sessionDocId }))!;
      const supino = (await supinoId()).toString();
      expect(records.map((r: any) => r.exerciseId?.toString() ?? null)).toEqual([
        supino,
        supino,
        pallofId.toString(),
        null,
        null,
      ]);
      expect(records.map((r: any) => r.exerciseName)).toEqual([
        'Supino reto barra',
        'supino RETO barra',
        'Pallof press',
        'Arremesso maluco',
        'Arremesso maluco',
      ]);
      expect(records.every((r: any) => r.weight === 50 && r.repsCompleted === 8)).toBe(true);

      const sheet = await sheets().findOne({ _id: sheetDocId });
      expect(sheet!.days[0].exercises[0].exerciseId.toString()).toBe(supino);
      expect(sheet!.days[0].exercises[1].exerciseId).toBeNull();
    });

    it('rodar de novo não muda o que já casou e só re-tenta os nulos', async () => {
      await migrateExerciseIds(ctx.connection, { dryRun: false });
      const after1 = await sessions().findOne({ _id: sessionDocId });

      const again = await migrateExerciseIds(ctx.connection, { dryRun: false });
      expect(again.records).toMatchObject({ matched: 0, unmatched: 2 });
      expect(await sessions().findOne({ _id: sessionDocId })).toEqual(after1);

      // Personalizado criado depois: a próxima execução casa os que estavam nulos.
      const late = await exercises().insertOne({
        name: 'Arremesso maluco',
        normalizedName: 'arremesso maluco',
        muscleGroup: 'Core',
        measure: 'reps',
        ownerId: userId,
      });
      const third = await migrateExerciseIds(ctx.connection, { dryRun: false });
      expect(third.records).toMatchObject({ matched: 2, unmatched: 0 });
      const { records } = (await sessions().findOne({ _id: sessionDocId }))!;
      expect(records[3].exerciseId.toString()).toBe(late.insertedId.toString());
      await exercises().deleteOne({ _id: late.insertedId });
    });
  });
});
