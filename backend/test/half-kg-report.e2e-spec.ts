import { Types } from 'mongoose';
import { fixHalfKg, formatHalfKgFix } from '../src/reports/half-kg-fix';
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

  it('correção: dry-run não grava; aplicar zera peso do corpo, converte tempo, apaga carga esquecida e marca a ficha', async () => {
    const user = await registerUser(ctx);
    const userId = new Types.ObjectId(user.id);
    await ctx.connection.collection('trainingsheets').insertOne({
      userId,
      days: [
        {
          dayOfWeek: 'tuesday',
          status: 'training',
          exercises: [
            { _id: 'e1', name: 'Hiperextensão no Banco Romano', series: [{ type: 'work', repsMin: 12, repsMax: 15, order: 1 }] },
            { _id: 'e2', name: 'Prancha', series: [{ type: 'work', repsMin: 45, repsMax: 45, order: 1, suggestedWeight: 0.5 }] },
            { _id: 'e3', name: 'Supino Inclinado Barra', series: [{ type: 'work', repsMin: 8, repsMax: 10, order: 1 }] },
          ],
        },
      ],
    });
    const sessions = ctx.connection.collection('trainingsessions');
    const { insertedId } = await sessions.insertOne({
      userId,
      date: new Date('2026-06-25T03:00:00Z'),
      dayOfWeek: 'tuesday',
      status: 'completed',
      workoutId: null,
      records: [
        rec('Hiperextensão no Banco Romano', 0.5, { repsCompleted: 15 }),
        rec('Prancha', 0.5, { repsCompleted: 45, rirActual: 2 }),
        rec('Supino Inclinado Barra', 0.5),
        rec('Supino Inclinado Barra', 1.5, { seriesOrder: 2 }),
        rec('Supino Inclinado Barra', 40, { seriesOrder: 3 }),
        rec('Hiperextensão no Banco Romano', 0.5, { seriesType: 'warmup' }), // aquecimento: intocado
      ],
    });
    const plan = {
      email: user.email,
      bodyweight: ['Hiperextensão no Banco Romano'],
      time: ['Prancha'],
      extraDeletes: [{ date: '2026-06-25', exerciseName: 'Supino Inclinado Barra', weight: 1.5 }],
    };
    const before = await sessions.findOne({ _id: insertedId });

    const dry = await fixHalfKg(ctx.connection, { ...plan, dryRun: true });
    expect(dry.actions.map((a) => a.action).sort()).toEqual(['apagar', 'apagar', 'virar tempo', 'zerar carga']);
    expect(dry.sheet).toHaveLength(2);
    expect(formatHalfKgFix(dry)).toContain('DRY-RUN');
    expect(await sessions.findOne({ _id: insertedId })).toEqual(before);

    await fixHalfKg(ctx.connection, { ...plan, dryRun: false });
    const after = (await sessions.findOne({ _id: insertedId }))!;
    const byName = (n: string) => after.records.filter((r: { exerciseName: string }) => r.exerciseName === n);
    const [hyperWork, hyperWarm] = byName('Hiperextensão no Banco Romano');
    expect(hyperWork.weight).toBe(0);
    expect(hyperWarm.weight).toBe(0.5);
    const [plank] = byName('Prancha');
    expect(plank).toMatchObject({ durationSec: 45 });
    expect(plank.weight).toBeUndefined();
    expect(plank.repsCompleted).toBeUndefined();
    expect(plank.rirActual).toBeUndefined();
    expect(byName('Supino Inclinado Barra').map((r: { weight: number }) => r.weight)).toEqual([40]);

    const sheet = (await ctx.connection.collection('trainingsheets').findOne({ userId }))!;
    const [hyper, plankEx, bench] = sheet.days[0].exercises;
    expect(hyper.measureType).toBe('bodyweight_reps');
    expect(plankEx.measureType).toBe('time');
    expect(plankEx.series[0]).toMatchObject({ durationSec: 45, type: 'work', order: 1 });
    expect(plankEx.series[0].repsMin).toBeUndefined();
    expect(plankEx.series[0].suggestedWeight).toBeUndefined();
    expect(bench.measureType).toBeUndefined();

    // Idempotente: a segunda execução não acha nada.
    const again = await fixHalfKg(ctx.connection, { ...plan, dryRun: false });
    expect(again.actions).toEqual([]);
    expect(again.sheet).toEqual([]);
  });
});
