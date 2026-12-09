import { Types } from 'mongoose';
import { formatHalfKgCsv, formatHalfKgSummary, reportHalfKgSets } from '../src/reports/half-kg-sets.report';
import { closeTestApp, createTestApp, registerUser, TestContext } from './utils/test-app';

/** Relatório somente leitura das séries de 0,5 kg em carga × reps. */
describe('Relatório de séries com 0,5 kg (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const rec = (exerciseName: string, weight: number | undefined, extra: object = {}) => ({
    _id: new Types.ObjectId(),
    exerciseName,
    seriesType: 'work',
    seriesOrder: 1,
    weight,
    repsCompleted: 10,
    restTime: 60,
    ...extra,
  });

  it('lista só séries de trabalho com 0,5 kg em load_reps e não altera nada', async () => {
    const user = await registerUser(ctx);
    const userId = new Types.ObjectId(user.id);
    const workoutId = new Types.ObjectId();
    await ctx.connection.collection('workouts').insertOne({
      _id: workoutId,
      userId,
      name: 'Treino A',
      exercises: [
        { name: 'Agachamento livre', measureType: 'load_reps', series: [{ repsMin: 8 }] },
        { name: 'Barra fixa', measureType: 'bodyweight_reps', series: [{ repsMin: 6 }] },
      ],
    });
    await ctx.connection.collection('trainingsheets').insertOne({
      userId,
      days: [{ dayOfWeek: 'monday', exercises: [{ name: 'Supino reto', series: [{ repsMin: 10 }] }] }],
    });
    const sessions = ctx.connection.collection('trainingsessions');
    await sessions.insertMany([
      {
        userId,
        date: new Date('2026-11-02T03:00:00Z'),
        dayOfWeek: 'monday',
        status: 'completed',
        workoutId,
        workoutName: 'Treino A',
        records: [
          rec('Agachamento livre', 0.5),
          rec('Agachamento livre', 15, { seriesOrder: 2 }),
          rec('Agachamento livre', 0.5, { seriesType: 'warmup' }), // aquecimento: fora
          rec('Barra fixa', 0.5), // peso do corpo: fora
          rec('Prancha', 0.5, { repsCompleted: undefined, durationSec: 30 }), // tempo: fora
        ],
      },
      {
        userId,
        date: new Date('2026-11-03T03:00:00Z'),
        dayOfWeek: 'tuesday',
        status: 'completed',
        workoutId: null,
        records: [rec('Supino Reto', 0.5, { seriesType: 'working' }), rec('Rosca', 10)],
      },
    ]);
    const before = await sessions.find({ userId }).toArray();

    const report = await reportHalfKgSets(ctx.connection, { email: user.email });

    expect(report.totals).toEqual({ sessionsScanned: 2, rows: 2, users: 1, exercises: 2 });
    expect(report.rows[0]).toMatchObject({
      email: user.email,
      date: '2026-11-02',
      workout: 'Treino A',
      exerciseName: 'Agachamento livre',
      measureSource: 'treino',
      otherLoadsSameSession: [15],
    });
    expect(report.rows[1]).toMatchObject({ exerciseName: 'Supino Reto', measureSource: 'ficha', workout: 'Ficha (tuesday)' });

    const csv = formatHalfKgCsv(report);
    expect(csv.split('\n')).toHaveLength(3);
    expect(csv).toContain('Agachamento livre');
    expect(formatHalfKgSummary(report)).toContain('Nada foi alterado.');

    // Somente leitura: os documentos continuam idênticos.
    expect(await sessions.find({ userId }).toArray()).toEqual(before);
  });

  it('e-mail sem usuário devolve relatório vazio', async () => {
    const report = await reportHalfKgSets(ctx.connection, { email: 'ninguem@loadup.test' });
    expect(report.rows).toEqual([]);
  });
});
