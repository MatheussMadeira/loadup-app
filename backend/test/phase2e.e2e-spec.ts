import { Types } from 'mongoose';
import { addSaoPauloDays, getSaoPauloStartOfDayUtc, saoPauloDayKey } from '../src/common/utils/timezone.util';
import { migratePhase2e, formatPhase2eReport } from '../src/program/migrations/phase2e.migration';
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

  describe('itens 4 a 7: fila, ciclo, corte e semana', () => {
    const sessions = () => ctx.connection.collection('trainingsessions');
    const workout = (name: string, extra: object[] = []) => ({
      name,
      exercises: [{ exercise: 'Agachamento livre', sets: [{ reps: 5, load: 100 }] }, ...extra],
    });

    async function programUser() {
      const user = await registerUser(ctx);
      const a = api(user);
      const ids: Record<string, string> = {};
      const circuit = [
        { exercise: 'Farmer walk', muscleGroup: 'Core', groupId: 'g1', rounds: 3, sets: [{ distanceM: 30 }] },
        { exercise: 'Rosca direta', sets: [{ reps: 12 }] },
      ];
      for (const [label, extra] of [['A', []], ['B', []], ['C', circuit], ['D', []]] as const) {
        const res = await a.post('/workouts', workout(`Treino ${label}`, [...extra])).expect(201);
        ids[label] = res.body._id;
      }
      await a
        .put('/program', {
          startDate: daysAgoKey(0),
          rotation: [ids.A, ids.B, ids.C],
          optional: [ids.D],
          restRules: [{ workoutIds: [ids.A, ids.C], minHours: 48 }],
          weeklySessionTarget: 4,
        })
        .expect(200);
      return { user, a, ids };
    }

    /** Sessão concluída `hours` atrás, no dia `daysAgo` (dias distintos: um treino por dia). */
    const doneHoursAgo = (user: TestUser, workoutId: string, hours: number, extra: object = {}, daysAgo = Math.ceil(hours / 24)) => {
      const completedAt = new Date(Date.now() - hours * 3_600_000);
      return sessions().insertOne({
        userId: new Types.ObjectId(user.id),
        date: addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -daysAgo),
        dayOfWeek: 'monday',
        status: 'completed',
        completedAt,
        workoutId: new Types.ObjectId(workoutId),
        workoutName: 'x',
        records: [],
        activeSeconds: 0,
        ...extra,
      });
    };

    it('fila e próximo: C depois do A em menos de 48 h vem com aviso, sem travar', async () => {
      const { user, a, ids } = await programUser();
      const empty = await a.get('/program/queue').expect(200);
      expect(empty.body.queue.map((q: { label: string; state: string }) => [q.label, q.state])).toEqual([
        ['A', 'next'], ['B', 'pending'], ['C', 'pending'], ['D', 'optional'],
      ]);
      expect(empty.body).toMatchObject({ cycle: 1, week: 1, label: 'ciclo 1 · semana 1 · RIR 3' });

      await doneHoursAgo(user, ids.A, 40, {}, 2);
      await doneHoursAgo(user, ids.B, 26, {}, 1);
      const next = await a.get('/program/queue/next').expect(200);
      expect(next.body.workout).toMatchObject({ _id: ids.C, label: 'C' });
      expect(next.body.reason).toMatch(/^Liberado .+ · 48 h depois do A$/);
      expect(new Date(next.body.blockedUntil).getTime()).toBeGreaterThan(Date.now());

      // Começar mesmo assim continua possível (a confirmação é da tela).
      await a.post('/program/sessions', { workoutId: ids.C }).expect(201);
    });

    it('ciclo do dia pedido e corte genérico pelas notas de boxe', async () => {
      const { user, a, ids } = await programUser();
      // A semana anda pelos treinos: 22 dias depois, sem treinar, ainda é a semana 1.
      const later = await a.get(`/program/cycle?date=${saoPauloDayKey(addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), 22))}`).expect(200);
      expect(later.body).toMatchObject({ week: 1, deload: false, daysUntilDeload: null, sessionsUntilDeload: 9, weekSessionsDone: 0, label: 'ciclo 1 · semana 1 · RIR 3' });
      await a.get('/program/cycle?date=amanha').expect(400);

      expect((await a.get('/program/cut-recommendation').expect(200)).body.action).toBeNull();
      await doneHoursAgo(user, ids.A, 50, { ratings: { boxing: 4 } }, 3);
      await doneHoursAgo(user, ids.B, 26, { ratings: { boxing: 5 } }, 2);
      const cut = await a.get('/program/cut-recommendation').expect(200);
      expect(cut.body).toMatchObject({ action: 'cut_circuit', lowStreak: 2, message: '2 notas de boxe ≤ 5 seguidas: corte os circuitos (C)' });
      expect(cut.body.targets).toHaveLength(1);
      await doneHoursAgo(user, ids.C, 1, { ratings: { boxing: 3 } }, 1);
      const more = await a.get('/program/cut-recommendation').expect(200);
      expect(more.body.action).toBe('cut_accessories');
      // Só o C tem o que cortar: o circuito e a rosca (acessório); o agachamento (principal) fica.
      expect(more.body.targets).toEqual([expect.objectContaining({ label: 'C', accessoryExerciseIds: [expect.any(String)] })]);
    });

    it('semana: meta do programa, ou 3 sem programa', async () => {
      const { user, a, ids } = await programUser();
      await doneHoursAgo(user, ids.A, 0, {}, 0);
      await a.post('/activities', { type: 'boxing' }).expect(201);
      const week = await a.get('/program/week').expect(200);
      expect(week.body).toMatchObject({ target: 4, done: 1, remaining: 3, boxingDays: 1 });
      expect(week.body.days).toHaveLength(7);
      const today = week.body.days.find((d: { today: boolean }) => d.today);
      expect(today).toMatchObject({ boxing: true, free: false, sessions: [expect.objectContaining({ label: 'A' })] });

      const loner = api(await registerUser(ctx));
      expect((await loner.get('/program/week').expect(200)).body).toMatchObject({ target: 3, done: 0 });
      await loner.get('/program/queue').expect(404);
    });
  });

  describe('itens 8 e 9: progresso, volume semanal e sugestão', () => {
    const sessions = () => ctx.connection.collection('trainingsessions');
    const rec = (exerciseName: string, exerciseId: unknown, seriesType: string, seriesOrder: number, extra: object) => ({
      clientId: `${exerciseName}-${seriesType}-${seriesOrder}-${Math.random()}`,
      exerciseName,
      exerciseId,
      seriesType,
      seriesOrder,
      restTime: 90,
      ...extra,
    });

    it('progresso conta só work + failure, com e1RM e rótulo do ciclo; volume semanal por músculo; sugestão', async () => {
      const user = await registerUser(ctx);
      const a = api(user);
      const created = await a
        .post('/workouts', {
          name: 'Treino A',
          exercises: [
            { exercise: 'Agachamento livre', isMain: true, sets: [{ type: 'warmup', reps: 10 }, ...Array(3).fill({ repsMin: 4, repsMax: 6, load: 100 })] },
            { exercise: 'Búlgaro', muscleGroup: 'Perna', perSide: true, sets: [{ reps: 8 }] },
          ],
        })
        .expect(201);
      await a.put('/program', { startDate: daysAgoKey(0), rotation: [created.body._id] }).expect(200);
      const squatId = created.body.exercises[0].exerciseId;
      const oid = new Types.ObjectId(squatId);

      await sessions().insertOne({
        userId: new Types.ObjectId(user.id),
        date: getSaoPauloStartOfDayUtc(new Date()),
        dayOfWeek: 'monday',
        status: 'completed',
        completedAt: new Date(),
        workoutId: new Types.ObjectId(created.body._id),
        workoutName: 'Treino A',
        program: { cycle: 1, week: 1, rirMin: 3, rirMax: 3, volumeMultiplier: 1, deload: false },
        activeSeconds: 0,
        records: [
          rec('Agachamento livre', oid, 'warmup', 1, { weight: 140, repsCompleted: 2 }),
          rec('Agachamento livre', oid, 'work', 2, { weight: 100, repsCompleted: 6, rirActual: 3 }),
          rec('Agachamento livre', oid, 'failure', 3, { weight: 100, repsCompleted: 6 }),
          rec('Agachamento livre', oid, 'drop', 4, { weight: 80, repsCompleted: 6 }),
          rec('Agachamento livre', oid, 'work', 4, { weight: 100, repsCompleted: 6, rirActual: 4 }),
          rec('Búlgaro', null, 'work', 1, { weight: 20, repsCompleted: 8, side: 'left' }),
          rec('Búlgaro', null, 'work', 1, { weight: 20, repsCompleted: 8, side: 'right' }),
          rec('Búlgaro', null, 'adaptation', 2, { weight: 10, repsCompleted: 8 }),
        ],
      });

      const progress = await a.get(`/progress/${squatId}`).expect(200);
      const point = progress.body.sessions[0];
      expect(point).toMatchObject({ workSets: 3, bestSet: { weight: 100, reps: 6 }, cycleLabel: 'ciclo 1 · semana 1', deload: false, e1rm: 133.3 }) // maior e1RM: 100 × (1 + (6 + 4)/30);
      expect(progress.body.personalRecord).toMatchObject({ weight: 100, reps: 6 });

      const weekly = await a.get('/progress/weekly-sets').expect(200);
      expect(weekly.body.target).toEqual({ min: 10, max: 12 });
      const byGroup = Object.fromEntries(weekly.body.muscles.map((m: { muscleGroup: string; sets: number }) => [m.muscleGroup, m.sets]));
      expect(byGroup.Perna).toBe(5); // 3 trabalho + 1 drop do agachamento (catálogo, pelo id) + 1 búlgaro (sem id, pelo nome; 2 lados = 1)
      expect(weekly.body.muscles[0].status).toBe('below');
      await a.get('/progress/weekly-sets?week=ontem').expect(400);

      const suggestion = await a.get(`/suggestions/${squatId}`).expect(200);
      expect(suggestion.body).toMatchObject({
        action: 'increase',
        measureType: 'load_reps',
        isMain: true,
        increment: 2.5,
        text: 'Última vez: 100 kg × 6 · subir para 102,5',
        workout: { label: 'A' },
      });
      const other = api(await registerUser(ctx));
      expect((await other.get(`/suggestions/${squatId}`).expect(200)).body).toMatchObject({ action: 'no_history', text: null });
    });
  });

  describe('migração da 2e', () => {
    it('dry-run só conta; a real renomeia os tipos, preenche medida/lado e rótulos; rodar de novo não muda nada', async () => {
      const user = await registerUser(ctx);
      const userId = new Types.ObjectId(user.id);
      const series = (type: string, extra: object = {}) => ({ type, order: 1, perSide: false, ...extra });
      const legacyExercise = (id: string, s: object[]) => ({ _id: id, name: id, muscleGroup: 'Outro', order: 1, database: false, series: s });
      const workoutId = new Types.ObjectId();
      await ctx.connection.collection('workouts').insertOne({
        _id: workoutId,
        userId,
        name: 'Treino X',
        exercises: [
          legacyExercise('e1', [series('warm-up', { repsMin: 8 }), series('working', { repsMin: 5 })]),
          legacyExercise('e2', [series('working', { durationSec: 20, perSide: true })]),
          legacyExercise('e3', [series('adjustment', { distanceM: 30 })]),
        ],
      });
      await ctx.connection.collection('trainingsheets').insertOne({
        userId,
        version: 1,
        days: [{ dayOfWeek: 'monday', status: 'training', order: 1, exercises: [legacyExercise('s1', [series('working', { repsMin: 10 })])] }],
        snapshots: [{ label: 'v1', type: 'manual', days: [{ dayOfWeek: 'monday', status: 'training', order: 1, exercises: [legacyExercise('s1', [series('warm-up', { repsMin: 10 })])] }] }],
      });
      await ctx.connection.collection('trainingsessions').insertOne({
        userId,
        date: addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -40),
        dayOfWeek: 'monday',
        status: 'completed',
        activeSeconds: 0,
        records: [
          { exerciseName: 'e1', seriesType: 'warm-up', seriesOrder: 1, restTime: 60 },
          { exerciseName: 'e1', seriesType: 'working', seriesOrder: 2, restTime: 60 },
          { exerciseName: 'e1', seriesType: 'work', seriesOrder: 3, restTime: 60 },
        ],
      });

      const dry = await migratePhase2e(ctx.connection, { dryRun: true });
      expect(dry.seriesTypes.records['warm-up → warmup']).toBeGreaterThanOrEqual(1);
      expect(dry.seriesTypes.workoutSeries).toMatchObject({ 'warm-up → warmup': 1, 'working → work': 2, 'adjustment → adaptation': 1 });
      expect(dry.seriesTypes.snapshotSeries['warm-up → warmup']).toBeGreaterThanOrEqual(1);
      expect(dry.labels).toContainEqual({ workoutId: String(workoutId), name: 'Treino X', label: 'X' });
      expect(formatPhase2eReport(dry)).toMatch(/^DRY-RUN/);
      const untouched = await ctx.connection.collection('workouts').findOne({ _id: workoutId });
      expect(untouched!.exercises[0].series[0].type).toBe('warm-up');
      expect(untouched!.label).toBeUndefined();

      await migratePhase2e(ctx.connection, { dryRun: false });
      const w = await ctx.connection.collection('workouts').findOne({ _id: workoutId });
      expect(w!.label).toBe('X');
      expect(w!.exercises.map((e: { measureType: string; perSide: boolean }) => [e.measureType, e.perSide])).toEqual([
        ['load_reps', false],
        ['time', true],
        ['distance', false],
      ]);
      expect(w!.exercises.flatMap((e: { series: Array<{ type: string }> }) => e.series.map((x) => x.type))).toEqual(['warmup', 'work', 'work', 'adaptation']);
      const sheet = await ctx.connection.collection('trainingsheets').findOne({ userId });
      expect(sheet!.days[0].exercises[0]).toMatchObject({ measureType: 'load_reps', perSide: false, series: [{ type: 'work' }] });
      expect(sheet!.snapshots[0].days[0].exercises[0].series[0].type).toBe('warmup');
      const session = await ctx.connection.collection('trainingsessions').findOne({ userId });
      expect(session!.records.map((r: { seriesType: string }) => r.seriesType)).toEqual(['warmup', 'work', 'work']);

      const again = await migratePhase2e(ctx.connection, { dryRun: false });
      const legacyLeft = Object.values(again.seriesTypes).flatMap((r) => Object.values(r)).reduce((a, b) => a + b, 0);
      expect(legacyLeft).toBe(0);
      expect(again.measure).toMatchObject({ workoutExercises: 0, sheetExercises: 0 });
      expect(again.labels).toEqual([]);

      // A API continua lendo o treino migrado.
      await api(user).get(`/workouts/${workoutId}`).expect(200);
    });
  });
});
