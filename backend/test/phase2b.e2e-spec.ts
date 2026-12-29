import { randomUUID } from 'crypto';
import { Types } from 'mongoose';
import {
  addSaoPauloDays,
  getSaoPauloStartOfDayUtc,
  saoPauloDayKey,
} from '../src/common/utils/timezone.util';
import { TrainingDomainService } from '../src/training-domain/training-domain.service';
import {
  bearer,
  closeTestApp,
  createSheetWithExercise,
  createTestApp,
  registerUser,
  TestContext,
  TestUser,
} from './utils/test-app';

/** Lote 2b: Workout, Program, Activity, notas, histórico e progresso (só API). */
describe('Fase 2b (e2e)', () => {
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
    del: (url: string) => ctx.http().delete(url).set(bearer(user.token)),
  });

  const sessions = () => ctx.connection.collection('trainingsessions');
  const todayKey = () => saoPauloDayKey(new Date());
  const daysAgoKey = (n: number) => saoPauloDayKey(addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -n));

  const workoutA = {
    name: 'A',
    exercises: [
      { exercise: 'Agachamento livre', sets: [{ type: 'warmup', reps: 8 }, ...Array(4).fill({ repsMin: 4, repsMax: 6, rir: 2, restSec: 150, load: 100 })] },
      { exercise: 'Pallof press', muscleGroup: 'Core', sets: Array(3).fill({ reps: 10, perSide: true }) },
      { exercise: 'Pescoço isométrico', muscleGroup: 'Pescoço', sets: Array(2).fill({ durationSec: 20 }) },
    ],
  };
  const simple = (name: string) => ({ name, exercises: [{ exercise: 'Supino Reto Barra', sets: Array(3).fill({ reps: 8 }) }] });

  /** Usuário com A, B, C (fila) e D (opcional), regra de 48 h entre A e C. */
  async function programUser(startDaysAgo = 0) {
    const user = await registerUser(ctx);
    const a = api(user);
    const ids: Record<string, string> = {};
    for (const w of [workoutA, simple('B'), simple('C'), simple('D')]) {
      const res = await a.post('/workouts', w).expect(201);
      ids[w.name] = res.body._id;
    }
    await a
      .put('/program', {
        startDate: daysAgoKey(startDaysAgo),
        rotation: [ids.A, ids.B, ids.C],
        optional: [ids.D],
        restRules: [{ workoutIds: [ids.A, ids.C], minHours: 48 }],
      })
      .expect(200);
    return { user, a, ids };
  }

  /** Sessão concluída num dia passado, direto no banco. */
  async function pastSession(user: TestUser, workoutId: string, daysAgo: number, extra: object = {}) {
    const date = addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -daysAgo);
    await sessions().insertOne({
      userId: new Types.ObjectId(user.id),
      date,
      dayOfWeek: 'monday',
      status: 'completed',
      completedAt: new Date(date.getTime() + 20 * 3_600_000),
      workoutId: new Types.ObjectId(workoutId),
      records: [],
      activeSeconds: 0,
      ...extra,
    });
  }

  describe('catálogo', () => {
    it('lista catálogo e personalizados do dono, busca sem acento', async () => {
      const user = await registerUser(ctx);
      const other = await registerUser(ctx);
      await api(user).post('/catalog/exercises', { name: 'Landmine press', muscleGroup: 'Ombro' }).expect(201);

      const mine = await api(user).get('/catalog/exercises?q=LANDMINE').expect(200);
      expect(mine.body).toEqual([expect.objectContaining({ name: 'Landmine press', custom: true })]);
      const theirs = await api(other).get('/catalog/exercises?q=landmine').expect(200);
      expect(theirs.body).toEqual([]);

      const elevacao = await api(user).get('/catalog/exercises?q=elevacao lateral').expect(200);
      expect(elevacao.body.length).toBeGreaterThan(0);
      expect(elevacao.body.every((e: any) => !e.custom)).toBe(true);
    });

    it('nome que já existe (no catálogo ou nos dele) é 409; personalizado de outro é 404', async () => {
      const user = await registerUser(ctx);
      const other = await registerUser(ctx);
      await api(user).post('/catalog/exercises', { name: 'agachamento LIVRE', muscleGroup: 'Pernas' }).expect(409);
      const created = await api(user).post('/catalog/exercises', { name: 'Pallof press', muscleGroup: 'Core' }).expect(201);
      await api(user).post('/catalog/exercises', { name: 'pallof  press', muscleGroup: 'Core' }).expect(409);
      await api(other).get(`/catalog/exercises/${created.body._id}`).expect(404);
      await api(user).post('/catalog/exercises', { name: '', muscleGroup: 'Core' }).expect(400);
    });
  });

  describe('treinos', () => {
    it('cria no formato do brief; nome fora do catálogo vira personalizado com a medida certa', async () => {
      const user = await registerUser(ctx);
      const res = await api(user).post('/workouts', workoutA).expect(201);
      const [agachamento, pallof, pescoco] = res.body.exercises;

      expect(agachamento).toMatchObject({ name: 'Agachamento Livre', database: true, order: 1 });
      expect(agachamento.series).toHaveLength(5);
      expect(agachamento.series[1]).toMatchObject({
        type: 'work',
        order: 2,
        repsMin: 4,
        repsMax: 6,
        rirTarget: 2,
        restTime: 150,
        suggestedWeight: 100,
      });
      expect(pallof).toMatchObject({ name: 'Pallof press', muscleGroup: 'Core', database: false });
      expect(pallof.series[0]).toMatchObject({ repsMin: 10, repsMax: 10, perSide: true });
      expect(pescoco.series[0]).toMatchObject({ durationSec: 20 });
      expect(pescoco.series[0].repsMin).toBeUndefined();

      const customs = await api(user).get('/catalog/exercises?q=pescoco').expect(200);
      expect(customs.body).toEqual([expect.objectContaining({ _id: pescoco.exerciseId, measure: 'time', custom: true })]);
      const catalogId = (await api(user).get('/catalog/exercises?q=agachamento livre').expect(200)).body.find(
        (e: any) => e.name === 'Agachamento Livre',
      )._id;
      expect(agachamento.exerciseId).toBe(catalogId);
    });

    it('valida séries e nomes', async () => {
      const user = await registerUser(ctx);
      const a = api(user);
      await a.post('/workouts', { name: 'X', exercises: [{ exercise: 'Remada', sets: [{ type: 'work' }] }] }).expect(400);
      await a.post('/workouts', { name: 'X', exercises: [{ exercise: 'Remada', sets: [{ repsMin: 8, repsMax: 6 }] }] }).expect(400);
      await a.post('/workouts', { name: 'X', exercises: [{ sets: [{ reps: 8 }] }] }).expect(400);
      await a.post('/workouts', { name: 'X', exercises: [{ exercise: 'Remada', sets: [] }] }).expect(400);
      await a.post('/workouts', { name: 'X', exercises: [{ exercise: 'Remada', sets: [{ reps: 8, rir: 11 }] }] }).expect(400);
      await a.post('/workouts', { name: 'X', exercises: [{ exerciseId: new Types.ObjectId().toHexString(), sets: [{ reps: 8 }] }] }).expect(404);
      await a.post('/workouts', simple('B')).expect(201);
      await a.post('/workouts', simple('B')).expect(409);
    });

    it('edita, reordena, acrescenta e tira exercícios; outro usuário não vê', async () => {
      const user = await registerUser(ctx);
      const other = await registerUser(ctx);
      const a = api(user);
      const created = await a.post('/workouts', workoutA).expect(201);
      const id = created.body._id;
      const [first, second, third] = created.body.exercises.map((e: any) => e._id);

      await api(other).get(`/workouts/${id}`).expect(404);
      await api(other).patch(`/workouts/${id}`, { name: 'roubado' }).expect(404);
      await a.get('/workouts/nao-e-id').expect(404);

      const reordered = await a.patch(`/workouts/${id}`, { exerciseOrder: [third, first, second] }).expect(200);
      expect(reordered.body.exercises.map((e: any) => [e._id, e.order])).toEqual([[third, 1], [first, 2], [second, 3]]);
      await a.patch(`/workouts/${id}`, { exerciseOrder: [first, second] }).expect(400);

      const added = await a
        .post(`/workouts/${id}/exercises`, { exercise: 'Barra fixa', sets: Array(4).fill({ repsMin: 5, repsMax: 6 }) })
        .expect(201);
      expect(added.body.exercise).toMatchObject({ name: 'Barra fixa', order: 4 });
      expect(added.body.workout.exercises).toHaveLength(4);

      const edited = await a
        .patch(`/workouts/${id}/exercises/${second}`, { sets: [{ reps: 12 }], groupId: 'c1', rounds: 3 })
        .expect(200);
      expect(edited.body.exercises.find((e: any) => e._id === second)).toMatchObject({ groupId: 'c1', rounds: 3 });

      const removed = await a.del(`/workouts/${id}/exercises/${third}`).expect(200);
      expect(removed.body.exercises.map((e: any) => e.order)).toEqual([1, 2, 3]);
      await a.del(`/workouts/${id}/exercises/${third}`).expect(404);

      await a.post('/workouts', simple('Outro')).expect(201);
      await a.patch(`/workouts/${id}`, { name: 'Outro' }).expect(409);
      const listed = await a.get('/workouts').expect(200);
      expect(listed.body.map((w: any) => w.name)).toEqual(['A', 'Outro']);
    });
  });

  describe('programa', () => {
    it('é opt-in: sem programa, GET /program devolve null e /program/next é 404', async () => {
      const user = await registerUser(ctx);
      expect((await api(user).get('/program').expect(200)).body).toEqual({ program: null });
      const next = await api(user).get('/program/next').expect(404);
      expect(next.body.code).toBe('PROGRAM_NOT_ACTIVE');
    });

    it('valida a fila: treino de outro usuário, repetido, semanas incompletas', async () => {
      const { a, ids } = await programUser();
      const other = await registerUser(ctx);
      const foreign = (await api(other).post('/workouts', simple('Z')).expect(201)).body._id;
      await a.put('/program', { startDate: todayKey(), rotation: [ids.A, foreign] }).expect(404);
      await a.put('/program', { startDate: todayKey(), rotation: [ids.A, ids.A] }).expect(400);
      await a.put('/program', { startDate: todayKey(), rotation: [ids.A], optional: [ids.A] }).expect(400);
      await a
        .put('/program', { startDate: todayKey(), rotation: [ids.A], cycleWeeks: 3, weeks: [{ week: 1, volumeMultiplier: 1 }] })
        .expect(400);
      await a.put('/program', { startDate: '08/12/2026', rotation: [ids.A] }).expect(400);
    });

    it('próximo da fila: A, depois B, C e volta para A; D não entra na fila', async () => {
      const { user, a, ids } = await programUser();
      const first = await a.get('/program/next').expect(200);
      expect(first.body).toMatchObject({ cycle: 1, week: 1, label: 'ciclo 1 · semana 1 · RIR 3', deload: false });
      expect(first.body.next).toMatchObject({ workoutId: ids.A, name: 'A' });
      expect(first.body.options.map((o: any) => [o.name, o.optional, o.isNext])).toEqual([
        ['A', false, true],
        ['B', false, false],
        ['C', false, false],
        ['D', true, false],
      ]);

      await pastSession(user, ids.A, 6);
      expect((await a.get('/program/next').expect(200)).body.next.name).toBe('B');
      await pastSession(user, ids.D, 5);
      expect((await a.get('/program/next').expect(200)).body.next.name).toBe('B');
      await pastSession(user, ids.B, 4);
      await pastSession(user, ids.C, 2);
      expect((await a.get('/program/next').expect(200)).body.next.name).toBe('A');
    });

    /** Programa que começou há 60 dias com `count` treinos da fila (A, B, C) feitos. */
    async function withRotationDone(count: number) {
      const u = await programUser(60);
      const order = [u.ids.A, u.ids.B, u.ids.C];
      for (let i = 0; i < count; i++) await pastSession(u.user, order[i % 3], 50 - i);
      return u;
    }

    it('a semana anda pelos treinos: dias sem treinar não pulam semana; opcional não conta', async () => {
      const idle = await programUser(20);
      expect((await idle.a.get('/program/next').expect(200)).body).toMatchObject({ cycle: 1, week: 1, weekSessionsDone: 0, weekSessions: 3 });

      const two = await withRotationDone(2);
      await pastSession(two.user, two.ids.D, 30);
      expect((await two.a.get('/program/next').expect(200)).body).toMatchObject({ week: 1, weekSessionsDone: 2 });
      const cycle = (await two.a.get('/program/cycle').expect(200)).body;
      expect(cycle).toMatchObject({ week: 1, weekSessionsDone: 2, weekSessions: 3, sessionsUntilDeload: 7 });

      const three = await withRotationDone(3);
      expect((await three.a.get('/program/next').expect(200)).body).toMatchObject({ week: 2, weekSessionsDone: 0 });
    });

    it('semana 3: RIR 1–2; semana 4: deload com séries e voltas reduzidas', async () => {
      const week3 = await withRotationDone(6);
      const w3 = (await week3.a.get('/program/next').expect(200)).body;
      expect(w3).toMatchObject({ week: 3, rirMin: 1, rirMax: 2, label: 'ciclo 1 · semana 3 · RIR 1–2' });

      const week4 = await withRotationDone(9);
      const w4 = (await week4.a.get('/program/next').expect(200)).body;
      expect(w4).toMatchObject({ week: 4, deload: true, volumeMultiplier: 0.6, label: 'ciclo 1 · semana 4 · deload' });
      const [agachamento, pallof, pescoco] = w4.next.exercises;
      expect(agachamento.series.map((s: any) => s.type)).toEqual(['warmup', 'work', 'work', 'work']);
      expect(agachamento).toMatchObject({ plannedWorkingSets: 3, originalWorkingSets: 4 });
      expect(pallof.series).toHaveLength(2);
      expect(pescoco.series).toHaveLength(2);

      const cycle2 = await withRotationDone(15);
      expect((await cycle2.a.get('/program/next').expect(200)).body).toMatchObject({ cycle: 2, week: 2 });
    });

    it('avisos: 48 h entre A e C, boxe hoje, já treinou hoje, notas de boxe baixas', async () => {
      const { user, a, ids } = await programUser();
      await pastSession(user, ids.A, 1, { ratings: { boxing: 4 } });
      await pastSession(user, ids.B, 2, { ratings: { boxing: 5 } });
      const before = (await a.get('/program/next').expect(200)).body;
      const c = before.options.find((o: any) => o.name === 'C');
      expect(c.warnings).toEqual([expect.objectContaining({ code: 'min_gap', otherWorkoutName: 'A', minHours: 48 })]);
      expect(before.options.find((o: any) => o.name === 'B').warnings).toEqual([]);
      expect(before.warnings).toEqual([expect.objectContaining({ code: 'boxing_low_ratings', level: 1 })]);

      const boxe = await a.post('/activities', { type: 'boxing' }).expect(201);
      const again = await a.post('/activities', { type: 'boxing' }).expect(201);
      expect(again.body._id).toBe(boxe.body._id);
      await a.post('/activities', { type: 'corrida' }).expect(400);
      await a.post('/activities', { type: 'boxing', date: '2099-01-01' }).expect(400);

      const started = await a.post('/program/sessions', { workoutId: ids.C }).expect(201);
      await a
        .patch(`/training-sessions/${started.body.session._id}/complete`, {
          status: 'completed',
          ratings: { effort: 8, sleep: 6, boxing: 3 },
        })
        .expect(200);

      const after = (await a.get('/program/next').expect(200)).body;
      expect(after.warnings.map((w: any) => w.code)).toEqual(['already_trained_today', 'boxing_today', 'boxing_low_ratings']);
      expect(after.warnings[2]).toMatchObject({ level: 2, count: 3 });

      await a.del(`/activities/${boxe.body._id}`).expect(200);
      await a.del(`/activities/${boxe.body._id}`).expect(404);
      const activities = await a.get(`/activities?from=${daysAgoKey(7)}&to=${todayKey()}`).expect(200);
      expect(activities.body).toEqual([]);
    });

    it('sessão do programa: troca de treino sem séries, 409 com séries ou já concluída', async () => {
      const { a, ids } = await programUser();
      const s1 = await a.post('/program/sessions', { workoutId: ids.A }).expect(201);
      expect(s1.body.session).toMatchObject({ workoutId: ids.A, workoutName: 'A', status: 'partial' });
      expect(s1.body.session.program).toMatchObject({ cycle: 1, week: 1, rirMin: 3, deload: false });
      expect(s1.body.label).toBe('ciclo 1 · semana 1 · RIR 3');

      const s2 = await a.post('/program/sessions', { workoutId: ids.B }).expect(201);
      expect(s2.body.session._id).toBe(s1.body.session._id);
      expect(s2.body.session.workoutName).toBe('B');

      await a
        .post(`/training-sessions/${s2.body.session._id}/records`, {
          clientId: randomUUID(),
          exerciseName: 'Supino Reto Barra',
          seriesType: 'work',
          seriesOrder: 1,
          weight: 60,
          repsCompleted: 8,
          restTime: 90,
        })
        .expect(201);
      const busy = await a.post('/program/sessions', { workoutId: ids.C }).expect(409);
      expect(busy.body.code).toBe('SESSION_IN_PROGRESS');
      const same = await a.post('/program/sessions', { workoutId: ids.B }).expect(201);
      expect(same.body.session.records).toHaveLength(1);

      await a.patch(`/training-sessions/${s2.body.session._id}/complete`, { status: 'completed' }).expect(200);
      const done = await a.post('/program/sessions', { workoutId: ids.C }).expect(409);
      expect(done.body.code).toBe('ALREADY_TRAINED_TODAY');

      const outsider = (await a.post('/workouts', simple('Fora')).expect(201)).body._id;
      await a.post('/program/sessions', { workoutId: outsider }).expect(400);
    });

    it('não precisa da ficha semanal; desligar volta para a ficha sem apagar nada', async () => {
      const { a, ids } = await programUser();
      await a.post('/program/sessions', { workoutId: ids.A }).expect(201);
      await a.patch('/program/active', { active: false }).expect(200);
      expect((await a.get('/program/next').expect(404)).body.code).toBe('PROGRAM_NOT_ACTIVE');
      expect((await a.get('/program').expect(200)).body.program).toMatchObject({ active: false });
      await a.del(`/workouts/${ids.A}`).expect(409);
      await a.patch('/program/active', { active: true }).expect(200);
      await a.get('/program/next').expect(200);
    });

    it('apagar treino que está no programa é 409; fora dele, apaga', async () => {
      const { a, ids } = await programUser();
      expect((await a.del(`/workouts/${ids.D}`).expect(409)).body.message).toContain('programa');
      await a.put('/program', { startDate: todayKey(), rotation: [ids.A, ids.B, ids.C] }).expect(200);
      await a.del(`/workouts/${ids.D}`).expect(200);
      await a.get(`/workouts/${ids.D}`).expect(404);
    });

    it('alerta de faixa usa o treino; sugestões vão para o treino e a ficha fica intacta', async () => {
      const { user, a, ids } = await programUser();
      await createSheetWithExercise(ctx, user.token);
      const { body } = await a.post('/program/sessions', { workoutId: ids.A }).expect(201);
      const sessionId = body.session._id;
      const record = (order: number, reps: number) =>
        a
          .post(`/training-sessions/${sessionId}/records`, {
            clientId: randomUUID(),
            exerciseName: 'Agachamento Livre',
            seriesType: 'work',
            seriesOrder: order,
            weight: 110,
            repsCompleted: reps,
            restTime: 150,
          })
          .expect(201);
      await record(2, 9);
      const second = await record(3, 9);
      expect(second.body.repRangeAlert).toMatchObject({ alertType: 'exceeded', repsMin: 4, repsMax: 6 });

      await a.patch(`/training-sessions/${sessionId}/complete`, { status: 'completed' }).expect(200);
      await new Promise((r) => setTimeout(r, 200));

      const workout = (await a.get(`/workouts/${ids.A}`).expect(200)).body;
      const agachamento = workout.exercises[0];
      expect(agachamento.series[1]).toMatchObject({ suggestedWeight: 110, suggestedReps: 9, suggestedRestTime: 150 });
      expect(agachamento.series[3].suggestedWeight).toBe(100);

      // o dia da ficha em que a sessão caiu (a ficha semanal sincronizaria este)
      const sheet = await a.get(`/training-sheet/days/${body.session.dayOfWeek}/exercises`).expect(200);
      expect(sheet.body[0].series.every((s: any) => s.suggestedWeight === undefined)).toBe(true);
    });
  });

  describe('notas da sessão', () => {
    it('ao concluir e depois, com validação de 0 a 10', async () => {
      const { a, ids } = await programUser();
      const { body } = await a.post('/program/sessions', { workoutId: ids.B }).expect(201);
      const id = body.session._id;
      await a.patch(`/training-sessions/${id}/complete`, { status: 'completed', ratings: { effort: 11 } }).expect(400);
      await a.patch(`/training-sessions/${id}/complete`, { status: 'completed', ratings: { effort: 7 } }).expect(200);
      // reenvio da conclusão com as notas que faltavam (fila offline)
      const resent = await a
        .patch(`/training-sessions/${id}/complete`, { status: 'completed', ratings: { sleep: 6 } })
        .expect(200);
      expect(resent.body.session.ratings).toEqual({ effort: 7, sleep: 6 });
      const patched = await a.patch(`/training-sessions/${id}/ratings`, { boxing: 9 }).expect(200);
      expect(patched.body.ratings).toEqual({ effort: 7, sleep: 6, boxing: 9 });
      await a.patch(`/training-sessions/${id}/ratings`, { boxing: -1 }).expect(400);
      await a.patch(`/training-sessions/${id}/ratings`, { mood: 3 }).expect(400);
    });
  });

  describe('histórico e progresso', () => {
    it('getHistory: sessões no intervalo, séries por exercício, volume e boxe', async () => {
      const { user, a, ids } = await programUser();
      const { body } = await a.post('/program/sessions', { workoutId: ids.A }).expect(201);
      const post = (rec: object) =>
        a
          .post(`/training-sessions/${body.session._id}/records`, {
            clientId: randomUUID(),
            seriesType: 'work',
            restTime: 60,
            ...rec,
          })
          .expect(201);
      await post({ exerciseName: 'Agachamento Livre', seriesOrder: 2, weight: 100, repsCompleted: 5 });
      await post({ exerciseName: 'Agachamento Livre', seriesOrder: 3, weight: 100, repsCompleted: 4 });
      await post({ exerciseName: 'Pescoço isométrico', seriesOrder: 1, durationSec: 20 });
      await a.post('/activities', { type: 'boxing', date: daysAgoKey(1) }).expect(201);
      await pastSession(user, ids.B, 40);

      const history = (await a.get('/history').expect(200)).body;
      expect(history.to).toBe(todayKey());
      expect(history.totals).toEqual({ sessions: 1, sets: 3, volume: 900 });
      const [session] = history.sessions;
      expect(session).toMatchObject({ workoutName: 'A', status: 'partial', totalVolume: 900, day: todayKey() });
      expect(session.exercises.map((e: any) => [e.name, e.sets.length, e.volume])).toEqual([
        ['Agachamento Livre', 2, 900],
        ['Pescoço isométrico', 1, 0],
      ]);
      expect(session.exercises[1].sets[0]).toEqual({ type: 'work', order: 1, durationSec: 20, restTime: 60 });
      expect(history.activities).toEqual([expect.objectContaining({ type: 'boxing', day: daysAgoKey(1) })]);

      const wide = (await a.get(`/history?from=${daysAgoKey(60)}`).expect(200)).body;
      expect(wide.totals.sessions).toBe(2);
      await a.get(`/history?from=${todayKey()}&to=${daysAgoKey(3)}`).expect(400);
      await a.get('/history?from=2020-01-01&to=2026-12-01').expect(400);
      await a.get('/history?from=ontem').expect(400);
    });

    it('getProgress: pelo id, incluindo registros antigos sem id com o mesmo nome', async () => {
      const user = await registerUser(ctx);
      const other = await registerUser(ctx);
      const a = api(user);
      const supino = (await a.get('/catalog/exercises?q=supino reto barra').expect(200)).body[0];
      const id = new Types.ObjectId(supino._id);
      const day = (n: number) => addSaoPauloDays(getSaoPauloStartOfDayUtc(new Date()), -n);
      const rec = (extra: object) => ({ _id: new Types.ObjectId(), seriesType: 'work', seriesOrder: 1, restTime: 90, ...extra });
      await sessions().insertMany([
        {
          userId: new Types.ObjectId(user.id),
          date: day(14),
          dayOfWeek: 'monday',
          status: 'completed',
          records: [rec({ exerciseName: 'supino reto barra', exerciseId: null, weight: 60, repsCompleted: 8 })],
        },
        {
          userId: new Types.ObjectId(user.id),
          date: day(7),
          dayOfWeek: 'monday',
          status: 'completed',
          records: [
            rec({ exerciseName: 'Supino (nome antigo)', exerciseId: id, weight: 70, repsCompleted: 6 }),
            rec({ exerciseName: 'Supino (nome antigo)', exerciseId: id, weight: 70, repsCompleted: 7, seriesOrder: 2 }),
            rec({ exerciseName: 'Remada', exerciseId: null, weight: 50, repsCompleted: 10 }),
          ],
        },
      ]);

      const progress = (await a.get(`/progress/${supino._id}`).expect(200)).body;
      expect(progress.exercise).toMatchObject({ name: 'Supino Reto Barra', custom: false });
      expect(progress.sessions.map((p: any) => [p.bestSet, p.volume, p.sets])).toEqual([
        [{ weight: 60, reps: 8 }, 480, 1],
        [{ weight: 70, reps: 7 }, 910, 2],
      ]);
      expect(progress.personalRecord).toMatchObject({ weight: 70, reps: 7 });

      // as rotas antigas, por nome, também acham o registro com nome diferente pelo id
      const byName = (await a.get('/progression/exercise/Supino%20Reto%20Barra').expect(200)).body;
      expect(byName.records).toHaveLength(3);

      const custom = (await a.post('/catalog/exercises', { name: 'Arremesso de medicine ball', muscleGroup: 'Core' }).expect(201)).body;
      await api(other).get(`/progress/${custom._id}`).expect(404);
      await a.get('/progress/nao-e-id').expect(404);
    });

    it('a camada de serviço expõe as funções do brief', () => {
      const domain = ctx.app.get(TrainingDomainService);
      for (const fn of [
        'listExercises',
        'listWorkouts',
        'getWorkout',
        'createWorkout',
        'updateWorkout',
        'deleteWorkout',
        'addExerciseToWorkout',
        'getHistory',
        'getProgress',
      ]) {
        expect(typeof (domain as any)[fn]).toBe('function');
      }
    });
  });

  it('ficha semanal segue igual para quem não ativou o programa', async () => {
    const user = await registerUser(ctx);
    await createSheetWithExercise(ctx, user.token);
    const today = await api(user).get('/training-sessions/today').expect(200);
    expect(today.body.workoutId).toBeNull();
    expect(today.body.program).toBeUndefined();
    await api(user)
      .patch(`/training-sessions/${today.body._id}/complete`, { status: 'completed' })
      .expect(200);
    const program = await api(user).get('/program').expect(200);
    expect(program.body.program).toBeNull();
  });
});
