import { ExerciseCatalogService } from '../src/exercise-catalog/exercise-catalog.service';
import { ProgramService } from '../src/program/program.service';
import { formatSeedReport, seedBriefProgram, SeedError } from '../src/program/seed/seed-program';
import { WorkoutsService } from '../src/workouts/workouts.service';
import { bearer, closeTestApp, createTestApp, registerUser, TestContext } from './utils/test-app';

describe('Seed do plano do brief (2d)', () => {
  let ctx: TestContext;
  const deps = () => ({
    connection: ctx.connection,
    workouts: ctx.app.get(WorkoutsService),
    catalog: ctx.app.get(ExerciseCatalogService),
    programs: ctx.app.get(ProgramService),
  });

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => closeTestApp(ctx));

  it('dry-run não grava nada e mostra como cada exercício será resolvido', async () => {
    const user = await registerUser(ctx);
    const report = await seedBriefProgram(deps(), { email: user.email.toUpperCase(), dryRun: true });

    expect(report.workouts.map((w) => [w.label, w.name, w.action])).toEqual([
      ['A', 'Força inferior + puxar', 'criar'],
      ['B', 'Potência + empurrar', 'criar'],
      ['C', 'Força-resistência + estética', 'criar'],
      ['D', 'Ombros e braços', 'criar'],
    ]);
    const a = report.workouts[0].exercises;
    expect(a.find((e) => e.name === 'Agachamento Livre')?.match).toBe('catálogo');
    expect(a.find((e) => e.name === 'Salto na Caixa')?.match).toBe('novo personalizado');
    expect(report.program).toMatchObject({ action: 'criar', rotation: ['A', 'B', 'C'], optional: ['D'] });
    expect(formatSeedReport(report)).toMatch(/^DRY-RUN/);

    const workouts = await ctx.http().get('/workouts').set(bearer(user.token)).expect(200);
    expect(workouts.body).toEqual([]);
    const program = await ctx.http().get('/program').set(bearer(user.token)).expect(200);
    expect(program.body.program).toBeNull();
    const catalog = ctx.connection.collection('exercises');
    expect(await catalog.countDocuments({ ownerId: null })).toBeGreaterThan(100);
    expect(await catalog.countDocuments({ ownerId: { $ne: null } })).toBe(0);
  });

  it('grava os 4 treinos e o programa ativo; rodar de novo não duplica', async () => {
    const user = await registerUser(ctx);
    await seedBriefProgram(deps(), { email: user.email, dryRun: false, startDate: '2026-12-07' });

    const workouts = (await ctx.http().get('/workouts').set(bearer(user.token)).expect(200)).body;
    expect(workouts.map((w: { label: string }) => w.label).sort()).toEqual(['A', 'B', 'C', 'D']);
    const byLabel = (label: string) => workouts.find((w: { label: string }) => w.label === label);
    const c = byLabel('C');
    const circuit = c.exercises.filter((e: { groupId?: string }) => e.groupId === 'C1');
    expect(circuit).toHaveLength(5);
    expect(circuit.every((e: { rounds: number; restBetweenRoundsSec: number }) => e.rounds === 3 && e.restBetweenRoundsSec === 60)).toBe(true);
    const farmer = c.exercises.find((e: { name: string }) => e.name === 'Farmer Walk');
    expect(farmer.series[0]).toMatchObject({ distanceM: 30 });
    expect(farmer.measureType).toBe('distance');
    expect(c.exercises.find((e: { name: string }) => e.name === 'Ab Wheel').measureType).toBe('bodyweight_reps');
    const a = byLabel('A');
    const measure = (name: string) => a.exercises.find((e: { name: string }) => e.name === name);
    expect(measure('Salto na Caixa').measureType).toBe('bodyweight_reps');
    expect(measure('Agachamento Livre')).toMatchObject({ measureType: 'load_reps', isMain: true });
    expect(measure('Barra Fixa PegPronada')).toMatchObject({ measureType: 'bodyweight_reps', isMain: true });
    expect(measure('Agachamento Bulgaro Halteres')).toMatchObject({ measureType: 'load_reps', perSide: true });
    expect(measure('Pescoço Isométrico').series).toHaveLength(4);
    expect(measure('Pescoço Isométrico').measureType).toBe('time');
    expect(byLabel('B').exercises.find((e: { name: string }) => e.name === 'Flexão Pliométrica').measureType).toBe('bodyweight_reps');
    expect(byLabel('D').exercises.every((e: { measureType: string }) => e.measureType === 'load_reps')).toBe(true);
    expect(workouts.flatMap((w: { exercises: Array<{ series: Array<{ type: string }> }> }) => w.exercises.flatMap((e) => e.series.map((x) => x.type)))).not.toContain('working');
    expect(a.exercises.find((e: { name: string }) => e.name === 'Pescoço Isométrico').series[0]).toMatchObject({
      durationSec: 20,
    });
    expect(a.exercises.find((e: { name: string }) => e.name === 'Pallof Press').series[0]).toMatchObject({
      perSide: true,
      repsMin: 10,
    });

    const program = (await ctx.http().get('/program').set(bearer(user.token)).expect(200)).body.program;
    const id = (label: string) => byLabel(label)._id;
    expect(program.active).toBe(true);
    expect(program.rotation).toEqual([id('A'), id('B'), id('C')]);
    expect(program.optional).toEqual([id('D')]);
    expect(program.restRules).toMatchObject([{ workoutIds: [id('A'), id('C')], minHours: 48 }]);
    expect(program.weeklySessionTarget).toBe(3);

    const next = await ctx.http().get('/program/next').set(bearer(user.token)).expect(200);
    expect(next.body.next).toMatchObject({ name: 'Força inferior + puxar', label: 'A' });

    const again = await seedBriefProgram(deps(), { email: user.email, dryRun: false });
    expect(again.workouts.every((w) => w.action === 'substituir exercícios')).toBe(true);
    expect(again.program).toMatchObject({ action: 'substituir', startDate: '2026-12-07' });
    expect(again.workouts[0].exercises.find((e) => e.name === 'Salto na Caixa')?.match).toBe(
      'personalizado existente',
    );
    const after = (await ctx.http().get('/workouts').set(bearer(user.token)).expect(200)).body;
    expect(after.map((w: { _id: string }) => w._id).sort()).toEqual(workouts.map((w: { _id: string }) => w._id).sort());
  });

  it('treinos antigos chamados "A".."D" ganham o nome novo e o rótulo, sem duplicar', async () => {
    const user = await registerUser(ctx);
    const old = await ctx.http().post('/workouts').set(bearer(user.token)).send({ name: 'A', exercises: [] }).expect(201);
    const report = await seedBriefProgram(deps(), { email: user.email, dryRun: false });
    expect(report.workouts[0]).toMatchObject({ label: 'A', action: 'substituir exercícios' });
    const workouts = (await ctx.http().get('/workouts').set(bearer(user.token)).expect(200)).body;
    expect(workouts).toHaveLength(4);
    expect(workouts.find((w: { _id: string }) => w._id === old.body._id)).toMatchObject({ name: 'Força inferior + puxar', label: 'A' });
  });

  it('email desconhecido ou data inválida: erro claro, nada gravado', async () => {
    await expect(seedBriefProgram(deps(), { email: 'ninguem@exemplo.com', dryRun: false })).rejects.toBeInstanceOf(
      SeedError,
    );
    const user = await registerUser(ctx);
    await expect(
      seedBriefProgram(deps(), { email: user.email, dryRun: false, startDate: '07/12/2026' }),
    ).rejects.toThrow(/YYYY-MM-DD/);
  });
});
