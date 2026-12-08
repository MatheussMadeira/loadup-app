import { EventEmitter2 } from '@nestjs/event-emitter';
import { Types } from 'mongoose';
import { formatSaoPauloDate } from '../src/common/utils/timezone.util';
import {
  bearer,
  closeTestApp,
  createSheetWithExercise,
  createTestApp,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/** Lote 10: M1, M7, M9, M10, M12 (M11 está em users-me.e2e-spec). */
describe('melhorias M (e2e)', () => {
  let ctx: TestContext;
  let user: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    user = await registerUser(ctx);
    await createSheetWithExercise(ctx, user.token);
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const http = () => ctx.http();
  const sessions = () => ctx.connection.collection('trainingsessions');
  const series = (repsMin: number, repsMax: number) => ({ type: 'working', repsMin, repsMax, restTime: 90 });
  const addExercise = (body: object) =>
    http().post('/training-sheet/days/monday/exercises').set(bearer(user.token)).send(body);

  describe('M1: erros de validação legíveis', () => {
    it('message é texto (o primeiro erro) e errors traz a lista', async () => {
      const res = await addExercise({ name: '', muscleGroup: 'Pernas', series: [series(0, 300)] }).expect(400);

      expect(typeof res.body.message).toBe('string');
      expect(res.body.message.startsWith('[')).toBe(false);
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThan(1);
      expect(res.body.errors[0]).toBe(res.body.message);
    });
  });

  describe('M10: repsMin ≤ repsMax', () => {
    it('faixa invertida é 400 ao criar', async () => {
      const res = await addExercise({ name: 'Supino', muscleGroup: 'Peito', series: [series(10, 6)] }).expect(400);
      expect(res.body.message).toBe('series.0.repsMax deve ser maior ou igual a repsMin');
    });

    it('faixa invertida é 400 ao editar', async () => {
      await http()
        .patch('/training-sheet/days/monday/exercises/qualquer')
        .set(bearer(user.token))
        .send({ series: [series(12, 8)] })
        .expect(400);
    });

    it('faixa de um número só (min = max) é aceita', async () => {
      await addExercise({ name: 'Supino', muscleGroup: 'Peito', series: [series(8, 8)] }).expect(201);
    });
  });

  describe('M7: concluir pelo calendário = concluir pelo treino', () => {
    const mark = (date: string, action: string) =>
      http().patch(`/calendar/${date}/mark`).set(bearer(user.token)).send({ action });

    it('grava completedAt e emite session.completed uma vez só', async () => {
      const emit = jest.spyOn(ctx.app.get(EventEmitter2), 'emit');

      await mark('2026-12-01', 'completed').expect(200);
      await mark('2026-12-01', 'completed').expect(200);

      const doc = await sessions().findOne({ userId: new Types.ObjectId(user.id) });
      expect(doc?.status).toBe('completed');
      expect(doc?.completedAt).toBeInstanceOf(Date);
      expect(emit.mock.calls.filter(([name]) => name === 'session.completed')).toHaveLength(1);
      emit.mockRestore();
    });

    it('sessão já existente também passa pela conclusão', async () => {
      await sessions().insertOne({
        userId: new Types.ObjectId(user.id),
        date: new Date('2026-12-02T03:00:00Z'),
        dayOfWeek: 'wednesday',
        status: 'partial',
        records: [],
        activeSeconds: 0,
      });

      const res = await mark('2026-12-02', 'completed').expect(200);

      expect(res.body.sessionStatus).toBe('completed');
      expect(await sessions().countDocuments({ userId: new Types.ObjectId(user.id) })).toBe(1);
    });

    it('reset volta a pendente e limpa completedAt', async () => {
      await mark('2026-12-01', 'completed').expect(200);
      const res = await mark('2026-12-01', 'reset').expect(200);

      expect(res.body.sessionStatus).toBe('pending');
      const doc = await sessions().findOne({ userId: new Types.ObjectId(user.id) });
      expect(doc?.completedAt).toBeUndefined();
    });
  });

  describe('M9: ficha do amigo só com dias e exercícios', () => {
    it('sem snapshots nem pesos sugeridos', async () => {
      const owner = await registerUser(ctx);
      await createSheetWithExercise(ctx, owner.token);
      await http().patch('/users/me').set(bearer(owner.token)).send({ isPublic: true }).expect(200);
      await http().post('/training-sheet/snapshots').set(bearer(owner.token)).send({}).expect(201);
      await ctx.connection
        .collection('trainingsheets')
        .updateOne(
          { userId: new Types.ObjectId(owner.id) },
          { $set: { 'days.0.exercises.0.series.0.suggestedWeight': 120 } },
        );

      const res = await http().get(`/training-sheet/user/${owner.id}`).set(bearer(user.token)).expect(200);
      const text = JSON.stringify(res.body);

      expect(res.body).not.toHaveProperty('snapshots');
      expect(text).not.toContain('suggested');
      expect(res.body.days).toHaveLength(7);
      expect(res.body.days[0].exercises[0]).toMatchObject({
        name: 'Agachamento livre',
        muscleGroup: 'Pernas',
        series: expect.arrayContaining([expect.objectContaining({ type: 'working', repsMin: 4, repsMax: 6 })]),
      });
    });
  });

  describe('M12: rótulo do snapshot no dia de SP', () => {
    it('snapshot automático leva a data de SP', async () => {
      await http().post('/training-sheet/snapshots').set(bearer(user.token)).send({}).expect(201);

      const sheet = await ctx.connection
        .collection('trainingsheets')
        .findOne({ userId: new Types.ObjectId(user.id) });
      expect(sheet?.snapshots.at(-1).label).toBe(`Versão ${formatSaoPauloDate()}`);
    });

    it('às 23h30 de SP (já dia seguinte em UTC) o rótulo é o dia de SP', () => {
      expect(formatSaoPauloDate(new Date('2026-12-09T02:30:00Z'))).toBe('08/12/2026');
    });
  });
});
