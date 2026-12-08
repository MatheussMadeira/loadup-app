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

    expect(report.workouts.map((w) => [w.name, w.action])).toEqual([
      ['A', 'criar'],
      ['B', 'criar'],
      ['C', 'criar'],
      ['D', 'criar'],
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
    expect(workouts.map((w: { name: string }) => w.name).sort()).toEqual(['A', 'B', 'C', 'D']);
    const c = workouts.find((w: { name: string }) => w.name === 'C');
    const circuit = c.exercises.filter((e: { groupId?: string }) => e.groupId === 'C1');
    expect(circuit).toHaveLength(5);
    expect(circuit.every((e: { rounds: number }) => e.rounds === 3)).toBe(true);
    const farmer = c.exercises.find((e: { name: string }) => e.name === 'Farmer Walk');
    expect(farmer.series[0]).toMatchObject({ distanceM: 30 });
    const a = workouts.find((w: { name: string }) => w.name === 'A');
    expect(a.exercises.find((e: { name: string }) => e.name === 'Pescoço Isométrico').series[0]).toMatchObject({
      durationSec: 20,
    });
    expect(a.exercises.find((e: { name: string }) => e.name === 'Pallof Press').series[0]).toMatchObject({
      perSide: true,
      repsMin: 10,
    });

    const program = (await ctx.http().get('/program').set(bearer(user.token)).expect(200)).body.program;
    const id = (name: string) => workouts.find((w: { name: string }) => w.name === name)._id;
    expect(program.active).toBe(true);
    expect(program.rotation).toEqual([id('A'), id('B'), id('C')]);
    expect(program.optional).toEqual([id('D')]);
    expect(program.restRules).toMatchObject([{ workoutIds: [id('A'), id('C')], minHours: 48 }]);

    const next = await ctx.http().get('/program/next').set(bearer(user.token)).expect(200);
    expect(next.body.next.name).toBe('A');

    const again = await seedBriefProgram(deps(), { email: user.email, dryRun: false });
    expect(again.workouts.every((w) => w.action === 'substituir exercícios')).toBe(true);
    expect(again.program).toMatchObject({ action: 'substituir', startDate: '2026-12-07' });
    expect(again.workouts[0].exercises.find((e) => e.name === 'Salto na Caixa')?.match).toBe(
      'personalizado existente',
    );
    const after = (await ctx.http().get('/workouts').set(bearer(user.token)).expect(200)).body;
    expect(after.map((w: { _id: string }) => w._id).sort()).toEqual(workouts.map((w: { _id: string }) => w._id).sort());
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
