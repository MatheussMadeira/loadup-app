import { bearer, closeTestApp, createSheetWithExercise, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** Edição do programa no app: troca de exercício, apagar treino da fila e treinos a partir da ficha. */
describe('Edição do programa (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => closeTestApp(ctx));

  const api = (user: TestUser) => ({
    get: (url: string) => ctx.http().get(url).set(bearer(user.token)),
    post: (url: string, body: object = {}) => ctx.http().post(url).set(bearer(user.token)).send(body),
    put: (url: string, body: object) => ctx.http().put(url).set(bearer(user.token)).send(body),
    del: (url: string) => ctx.http().delete(url).set(bearer(user.token)),
  });

  const workout = (name: string) => ({
    name,
    exercises: [
      { exercise: 'Agachamento livre', isMain: true, sets: [{ type: 'warmup', reps: 8, load: 40 }, { repsMin: 4, repsMax: 6, rir: 2, restSec: 150, load: 100 }] },
      { exercise: 'Pallof press', muscleGroup: 'Core', groupId: 'c1', rounds: 3, sets: [{ reps: 10, perSide: true }] },
      { exercise: 'Prancha', muscleGroup: 'Core', sets: [{ durationSec: 30 }] },
    ],
  });

  it('troca o exercício mantendo séries, posição, circuito e principal, sem a carga do antigo', async () => {
    const a = api(await registerUser(ctx));
    const created = (await a.post('/workouts', workout('Inferior')).expect(201)).body;
    const [squat, pallof] = created.exercises;

    const res = await a.post(`/workouts/${created._id}/exercises/${squat._id}/replace`, { exercise: 'Agachamento búlgaro' }).expect(201);
    expect(res.body.replaced).toMatchObject({ _id: squat._id, name: squat.name });
    const ex = res.body.workout.exercises;
    expect(ex.map((e: { name: string }) => e.name)).toEqual(['Agachamento búlgaro', 'Pallof press', 'Prancha']);
    expect(ex[0]._id).not.toBe(squat._id);
    expect(ex[0]).toMatchObject({ order: 1, isMain: true, measureType: squat.measureType });
    expect(ex[0].series).toHaveLength(2);
    expect(ex[0].series[1]).toMatchObject({ type: 'work', repsMin: 4, repsMax: 6, rirTarget: 2, restTime: 150 });
    expect(ex[0].series.every((s: { suggestedWeight?: number }) => s.suggestedWeight === undefined)).toBe(true);

    const inCircuit = await a.post(`/workouts/${created._id}/exercises/${pallof._id}/replace`, { exercise: 'Dead bug' }).expect(201);
    expect(inCircuit.body.exercise).toMatchObject({ groupId: 'c1', rounds: 3, perSide: true, muscleGroup: 'Core', order: 2 });

    await a.post(`/workouts/${created._id}/exercises/${squat._id}/replace`, { exercise: 'X' }).expect(404);
    await a.post(`/workouts/${created._id}/exercises/${pallof._id}/replace`, {}).expect(404);
    const fresh = (await a.get(`/workouts/${created._id}`).expect(200)).body;
    await a.post(`/workouts/${created._id}/exercises/${fresh.exercises[2]._id}/replace`, {}).expect(400);
  });

  it('apagar treino do programa: 409 sem detach; com detach sai da fila, dos opcionais e das regras', async () => {
    const a = api(await registerUser(ctx));
    const ids: string[] = [];
    for (const n of ['A1', 'B1', 'C1', 'D1']) ids.push((await a.post('/workouts', workout(n)).expect(201)).body._id);
    await a
      .put('/program', { startDate: '2026-01-05', rotation: ids.slice(0, 3), optional: [ids[3]], restRules: [{ workoutIds: [ids[0], ids[2]], minHours: 48 }] })
      .expect(200);

    const conflict = await a.del(`/workouts/${ids[2]}`).expect(409);
    expect(conflict.body.code).toBe('WORKOUT_IN_PROGRAM');
    await a.del(`/workouts/${ids[2]}?detach=true`).expect(200);
    await a.del(`/workouts/${ids[3]}?detach=true`).expect(200);
    const { program } = (await a.get('/program').expect(200)).body;
    expect(program.rotation).toEqual(ids.slice(0, 2));
    expect(program.optional).toEqual([]);
    expect(program.restRules).toEqual([]);

    await a.del(`/workouts/${ids[1]}?detach=true`).expect(200);
    const last = await a.del(`/workouts/${ids[0]}?detach=true`).expect(409);
    expect(last.body.code).toBe('WORKOUT_LAST_IN_PROGRAM');
  });

  it('cria treinos a partir da ficha semanal na ordem da ficha, sem tocar nela', async () => {
    const user = await registerUser(ctx);
    const a = api(user);
    await a.post('/workouts/from-sheet').expect(400);

    await createSheetWithExercise(ctx, user.token);
    await a.post('/workouts', { name: 'Segunda', exercises: [] }).expect(201);
    const before = (await a.get('/training-sheet').expect(200)).body;

    const res = await a.post('/workouts/from-sheet').expect(201);
    expect(res.body.map((w: { name: string }) => w.name)).toEqual([
      'Segunda (2)', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo',
    ]);
    expect(res.body.map((w: { label: string }) => w.label).join('')).toBe('ABCDEFG');
    const first = res.body[0].exercises[0];
    expect(first).toMatchObject({ name: 'Agachamento livre', order: 1, measureType: 'load_reps' });
    expect(first.series.map((s: { type: string }) => s.type)).toEqual(['warmup', 'work', 'work']);
    expect(first._id).not.toBe(before.days[0].exercises[0]._id);

    const after = (await a.get('/training-sheet').expect(200)).body;
    expect(after.days).toEqual(before.days);
  });
});
