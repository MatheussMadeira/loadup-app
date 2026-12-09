import { bearer, closeTestApp, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** Tipo de medida nos exercícios da ficha semanal: carga × reps, peso do corpo, tempo. */
describe('Ficha: tipo de medida do exercício (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const setup = async () => {
    const user = await registerUser(ctx);
    const days = Object.fromEntries(
      ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => [
        d,
        { status: 'training' },
      ]),
    );
    await ctx.http().post('/training-sheet').set(bearer(user.token)).send({ days }).expect(201);
    return user;
  };
  const post = (user: TestUser, body: object) =>
    ctx.http().post('/training-sheet/days/monday/exercises').set(bearer(user.token)).send(body);
  const patch = (user: TestUser, id: string, body: object) =>
    ctx.http().patch(`/training-sheet/days/monday/exercises/${id}`).set(bearer(user.token)).send(body);

  it('cria peso do corpo e tempo; sem tipo continua carga × reps', async () => {
    const user = await setup();
    const bw = await post(user, {
      name: 'Hiperextensão no Banco Romano',
      muscleGroup: 'Lombar',
      measureType: 'bodyweight_reps',
      series: [{ type: 'work', repsMin: 12, repsMax: 15 }],
    }).expect(201);
    expect(bw.body).toMatchObject({ measureType: 'bodyweight_reps', series: [{ repsMin: 12, repsMax: 15 }] });

    const plank = await post(user, {
      name: 'Prancha',
      muscleGroup: 'Core',
      measureType: 'time',
      series: [{ type: 'work', durationSec: 45, restTime: 60 }],
    }).expect(201);
    expect(plank.body.measureType).toBe('time');
    expect(plank.body.series[0]).toMatchObject({ durationSec: 45, restTime: 60, order: 1 });
    expect(plank.body.series[0].repsMin).toBeUndefined();

    const plain = await post(user, {
      name: 'Supino reto',
      muscleGroup: 'Peito',
      series: [{ type: 'work', repsMin: 8, repsMax: 12 }],
    }).expect(201);
    expect(plain.body.measureType).toBeUndefined();
  });

  it('recusa séries incoerentes com o tipo', async () => {
    const user = await setup();
    const timeWithReps = await post(user, {
      name: 'Prancha',
      muscleGroup: 'Core',
      measureType: 'time',
      series: [{ type: 'work', repsMin: 8, repsMax: 12 }],
    }).expect(400);
    expect(timeWithReps.body.code).toBe('SERIES_NEEDS_DURATION');
    await post(user, { name: 'X', muscleGroup: 'Y', series: [{ type: 'work' }] }).expect(400);
    await post(user, {
      name: 'X',
      muscleGroup: 'Y',
      measureType: 'distance',
      series: [{ type: 'work', repsMin: 8, repsMax: 12 }],
    }).expect(400);
  });

  it('editar: muda o tipo para peso do corpo mantendo as séries e as sugestões; tempo exige durationSec', async () => {
    const user = await setup();
    const created = await post(user, {
      name: 'Hiperextensão',
      muscleGroup: 'Lombar',
      series: [{ type: 'work', repsMin: 12, repsMax: 15 }],
    }).expect(201);
    const id = created.body._id;
    await ctx
      .http()
      .patch(`/training-sheet/days/monday/exercises/${id}/series/1/suggestions`)
      .set(bearer(user.token))
      .send({ suggestedWeight: 0, suggestedReps: 14 })
      .expect(200);

    const bw = await patch(user, id, { measureType: 'bodyweight_reps' }).expect(200);
    expect(bw.body.measureType).toBe('bodyweight_reps');
    expect(bw.body.series[0]).toMatchObject({ repsMin: 12, repsMax: 15, suggestedReps: 14 });

    const noDuration = await patch(user, id, { measureType: 'time' }).expect(400);
    expect(noDuration.body.code).toBe('SERIES_NEEDS_DURATION');

    const timed = await patch(user, id, {
      measureType: 'time',
      series: [{ type: 'work', durationSec: 30 }],
    }).expect(200);
    expect(timed.body.series[0]).toMatchObject({ durationSec: 30 });
    expect(timed.body.series[0].repsMin).toBeUndefined();
  });
});
