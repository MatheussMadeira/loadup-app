import { createHash, randomBytes } from 'crypto';
import { MCP_TOOLS } from '../src/mcp/mcp.tools';
import { bearer, closeTestApp, createSheetWithExercise, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** Fase 3: OAuth do conector (descoberta, registro, PKCE, tokens) e o servidor /mcp. */
describe('Fase 3: MCP (e2e)', () => {
  let ctx: TestContext;
  let ipSeq = 0;
  const ip = () => `203.0.113.${(ipSeq += 1) % 250}`;
  const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => closeTestApp(ctx));

  const pkce = () => {
    const verifier = randomBytes(32).toString('base64url');
    return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
  };

  async function registerClient() {
    const res = await ctx.http().post('/oauth/register').set('X-Forwarded-For', ip()).send({ client_name: 'Claude', redirect_uris: [CALLBACK] }).expect(201);
    return res.body.client_id as string;
  }

  /** Fluxo completo: autorização com email/senha → código → tokens. */
  async function connect(user: TestUser) {
    const clientId = await registerClient();
    const { verifier, challenge } = pkce();
    const params = { response_type: 'code', client_id: clientId, redirect_uri: CALLBACK, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz', scope: 'loadup' };
    const auth = await ctx.http().post('/oauth/authorize').set('X-Forwarded-For', ip()).type('form').send({ ...params, email: user.email, password: user.password }).expect(302);
    const location = new URL(auth.headers.location);
    expect(`${location.origin}${location.pathname}`).toBe(CALLBACK);
    expect(location.searchParams.get('state')).toBe('xyz');
    const code = location.searchParams.get('code')!;
    const token = await ctx
      .http()
      .post('/oauth/token')
      .set('X-Forwarded-For', ip())
      .type('form')
      .send({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: clientId, redirect_uri: CALLBACK })
      .expect(200);
    return { clientId, code, verifier, ...token.body } as { clientId: string; code: string; verifier: string; access_token: string; refresh_token: string; expires_in: number };
  }

  const rpc = (token: string, body: object) => ctx.http().post('/mcp').set(bearer(token)).set('Content-Type', 'application/json').set('Accept', 'application/json, text/event-stream').send(body);
  const call = async (token: string, name: string, args: object = {}) => {
    const res = await rpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).expect(200);
    return res.body.result as { content: Array<{ text: string }>; isError?: boolean };
  };
  const json = (result: { content: Array<{ text: string }> }) => JSON.parse(result.content[0].text);

  describe('OAuth', () => {
    it('metadados de descoberta e 401 com WWW-Authenticate no /mcp', async () => {
      const resource = await ctx.http().get('/.well-known/oauth-protected-resource/mcp').expect(200);
      expect(resource.body.resource).toMatch(/\/mcp$/);
      expect(resource.body.authorization_servers).toHaveLength(1);
      const as = await ctx.http().get('/.well-known/oauth-authorization-server').expect(200);
      expect(as.body).toMatchObject({ code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'] });
      expect(as.body.registration_endpoint).toMatch(/\/oauth\/register$/);

      const res = await ctx.http().post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'initialize' }).expect(401);
      expect(res.headers['www-authenticate']).toMatch(/resource_metadata=".*\/\.well-known\/oauth-protected-resource\/mcp"/);
      await ctx.http().get('/mcp').expect(401);
    });

    it('registro recusa redirect inválido; tela de login aparece; senha errada não emite código', async () => {
      await ctx.http().post('/oauth/register').set('X-Forwarded-For', ip()).send({ redirect_uris: ['http://evil.example/cb'] }).expect(400);
      await ctx.http().post('/oauth/register').set('X-Forwarded-For', ip()).send({}).expect(400);
      const clientId = await registerClient();
      const { challenge } = pkce();
      const q = { response_type: 'code', client_id: clientId, redirect_uri: CALLBACK, code_challenge: challenge, code_challenge_method: 'S256', state: 's' };
      const page = await ctx.http().get('/oauth/authorize').query(q).expect(200);
      expect(page.text).toContain('Conectar ao Loadup');
      expect(page.headers['content-security-policy']).toContain('form-action');
      // redirect não registrado: erro na tela, nunca redireciona
      await ctx.http().get('/oauth/authorize').query({ ...q, redirect_uri: 'https://evil.example/cb' }).expect(400);
      // sem PKCE: volta ao cliente com erro
      const noPkce = await ctx.http().get('/oauth/authorize').query({ ...q, code_challenge: undefined }).expect(302);
      expect(noPkce.headers.location).toContain('error=invalid_request');

      const user = await registerUser(ctx);
      const wrong = await ctx.http().post('/oauth/authorize').set('X-Forwarded-For', ip()).type('form').send({ ...q, email: user.email, password: 'errada' }).expect(401);
      expect(wrong.text).toContain('Email ou senha incorretos');
    });

    it('código de uso único com PKCE; refresh só pelo mesmo cliente; token do MCP não vale na API e o do app não vale no /mcp', async () => {
      const user = await registerUser(ctx);
      const tokens = await connect(user);
      expect(tokens).toMatchObject({ expires_in: expect.any(Number) });

      // reuso do código e verificador errado
      await ctx.http().post('/oauth/token').set('X-Forwarded-For', ip()).type('form').send({ grant_type: 'authorization_code', code: tokens.code, code_verifier: tokens.verifier, client_id: tokens.clientId }).expect(400);

      await ctx.http().get('/workouts').set(bearer(tokens.access_token)).expect(401);
      await rpc(user.token, { jsonrpc: '2.0', id: 1, method: 'ping' }).expect(401);
      await rpc(tokens.access_token, { jsonrpc: '2.0', id: 1, method: 'ping' }).expect(200);

      const other = await registerClient();
      const stolen = await ctx.http().post('/oauth/token').set('X-Forwarded-For', ip()).type('form').send({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: other }).expect(400);
      expect(stolen.body.error).toBe('invalid_grant');
      // refresh do app também não serve no OAuth do MCP
      await ctx.http().post('/oauth/token').set('X-Forwarded-For', ip()).type('form').send({ grant_type: 'refresh_token', refresh_token: user.refreshToken, client_id: tokens.clientId }).expect(400);
      const renewed = await ctx.http().post('/oauth/token').set('X-Forwarded-For', ip()).type('form').send({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: tokens.clientId }).expect(200);
      expect(renewed.body.refresh_token).not.toBe(tokens.refresh_token);
      // o refresh do MCP também não serve no /auth/refresh do app
      await ctx.http().post('/auth/refresh').send({ refreshToken: renewed.body.refresh_token }).expect(401);
    });

    it('verificador PKCE errado é recusado', async () => {
      const user = await registerUser(ctx);
      const clientId = await registerClient();
      const { challenge } = pkce();
      const auth = await ctx
        .http()
        .post('/oauth/authorize')
        .set('X-Forwarded-For', ip())
        .type('form')
        .send({ response_type: 'code', client_id: clientId, redirect_uri: CALLBACK, code_challenge: challenge, code_challenge_method: 'S256', email: user.email, password: user.password })
        .expect(302);
      const code = new URL(auth.headers.location).searchParams.get('code');
      await ctx.http().post('/oauth/token').set('X-Forwarded-For', ip()).type('form').send({ grant_type: 'authorization_code', code, code_verifier: pkce().verifier, client_id: clientId }).expect(400);
    });
  });

  describe('servidor /mcp', () => {
    it('initialize, notificação, lote, tools/list com anotações e métodos desconhecidos', async () => {
      const { access_token: token } = await connect(await registerUser(ctx));
      const init = await rpc(token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }).expect(200);
      expect(init.body.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'loadup' } });
      await rpc(token, { jsonrpc: '2.0', method: 'notifications/initialized' }).expect(202);

      const list = await rpc(token, { jsonrpc: '2.0', id: 2, method: 'tools/list' }).expect(200);
      const tools = list.body.result.tools as Array<{ name: string; annotations: { destructiveHint: boolean; readOnlyHint: boolean } }>;
      expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining([
        'list_exercises', 'list_workouts', 'get_workout', 'create_workout', 'update_workout', 'add_exercise_to_workout',
        'get_history', 'get_progress', 'get_training_plan', 'get_queue', 'get_current_cycle', 'get_week_summary', 'get_suggestion',
      ]));
      const byName = Object.fromEntries(tools.map((t) => [t.name, t.annotations]));
      expect(byName.delete_workout.destructiveHint).toBe(true);
      expect(byName.remove_workout_exercise.destructiveHint).toBe(true);
      expect(byName.update_workout.destructiveHint).toBe(true);
      expect(byName.get_history).toMatchObject({ readOnlyHint: true, destructiveHint: false });

      const batch = await rpc(token, [{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', id: 'b', method: 'nada' }]).expect(200);
      expect(batch.body).toEqual([
        { jsonrpc: '2.0', id: 'a', result: {} },
        expect.objectContaining({ id: 'b', error: expect.objectContaining({ code: -32601 }) }),
      ]);
      const unknownTool = await rpc(token, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'xyz' } }).expect(200);
      expect(unknownTool.body.error.code).toBe(-32602);
      await rpc(token, { jsonrpc: '2.0', id: 1, method: 'ping' }).set('Origin', 'https://evil.example').expect(403);
      await rpc(token, { jsonrpc: '2.0', id: 1, method: 'ping' }).set('MCP-Protocol-Version', '1999-01-01').expect(400);
      // Transporte do SDK: o cliente precisa aceitar JSON e SSE.
      await ctx.http().post('/mcp').set(bearer(token)).set('Accept', 'application/json').send({ jsonrpc: '2.0', id: 1, method: 'ping' }).expect(406);
    });

    it('monta e lê treinos pelas ferramentas, com os campos da 2e e erros como isError', async () => {
      const user = await registerUser(ctx);
      const { access_token: token } = await connect(user);

      const created = json(await call(token, 'create_workout', { name: 'Superiores', label: 'Sup', exercises: [{ exercise: 'Supino Reto Barra', isMain: true, sets: [{ type: 'warmup', reps: 10 }, { repsMin: 6, repsMax: 8, load: 60, rir: 2, restSec: 150 }] }] }));
      expect(created).toMatchObject({ name: 'Superiores', label: 'Sup' });

      const added = json(await call(token, 'add_exercise_to_workout', {
        workoutId: created._id,
        exercise: 'Farmer Walk',
        measureType: 'distance',
        perSide: false,
        groupId: 'c1',
        rounds: 3,
        restBetweenRoundsSec: 60,
        sets: [{ distanceM: 30, load: 24 }],
      }));
      expect(added.exercise).toMatchObject({ measureType: 'distance', restBetweenRoundsSec: 60 });

      const bad = await call(token, 'add_exercise_to_workout', { workoutId: created._id, exercise: 'X', sets: [{ reps: 5, type: 'normal' }] });
      expect(bad.isError).toBe(true);
      expect(bad.content[0].text).toMatch(/Entrada inválida/);
      const missing = await call(token, 'get_workout', { workoutId: '0123456789abcdef01234567' });
      expect(missing).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('WORKOUT_NOT_FOUND') }] });

      const workouts = json(await call(token, 'list_workouts'));
      expect(workouts).toEqual([expect.objectContaining({ label: 'Sup', exercises: [expect.objectContaining({ sets: 2 }), expect.objectContaining({ groupId: 'c1' })] })]);

      const updated = json(await call(token, 'update_workout_exercise', { workoutId: created._id, exerciseId: added.exercise._id, increment: 5 }));
      expect(updated.exercises[1].increment).toBe(5);

      const plan = json(await call(token, 'get_training_plan'));
      expect(plan.methodology).toMatch(/O boxe é a prioridade/);
      expect(plan.program).toBeNull();
      expect(plan.workouts).toHaveLength(1);

      const exercises = json(await call(token, 'list_exercises', { query: 'supino reto barra', limit: 5 }));
      const suggestion = json(await call(token, 'get_suggestion', { exerciseId: exercises[0]._id }));
      expect(suggestion.action).toBe('no_history');
      expect(json(await call(token, 'get_history', { from: '2026-01-01' }))).toMatchObject({ totals: { sessions: 0 } });
      expect(json(await call(token, 'get_week_summary'))).toMatchObject({ target: 3 });
      const noProgram = await call(token, 'get_queue');
      expect(noProgram).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('PROGRAM_NOT_ACTIVE') }] });

      // Cada token só vê os dados do próprio usuário.
      const { access_token: otherToken } = await connect(await registerUser(ctx));
      expect(json(await call(otherToken, 'list_workouts'))).toEqual([]);
      expect((await call(otherToken, 'delete_workout', { workoutId: created._id })).isError).toBe(true);

      expect((await call(token, 'delete_workout', { workoutId: created._id })).isError).toBeFalsy();
      expect(json(await call(token, 'list_workouts'))).toEqual([]);
    });

    it('monta o programa pela IA: update_program, replace_exercise, reorder e create_program_from_sheet', async () => {
      const user = await registerUser(ctx);
      const { access_token: token } = await connect(user);
      const ids: string[] = [];
      for (const name of ['P1', 'P2', 'P3']) {
        ids.push(json(await call(token, 'create_workout', {
          name,
          exercises: [
            { exercise: 'Agachamento livre', sets: [{ repsMin: 4, repsMax: 6, load: 100, rir: 2 }] },
            { exercise: 'Remada curvada', sets: [{ reps: 8 }] },
          ],
        }))._id);
      }

      const needsRotation = await call(token, 'update_program', { weeklySessionTarget: 4 });
      expect(needsRotation).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('PROGRAM_ROTATION_REQUIRED') }] });

      const created = json(await call(token, 'update_program', {
        rotation: [ids[0], ids[1]],
        optional: [ids[2]],
        cycleWeeks: 3,
        weeks: [
          { week: 1, rirMin: 3, volumeMultiplier: 1 },
          { week: 2, rirMin: 1, rirMax: 2, volumeMultiplier: 1 },
          { week: 3, rirMin: null, volumeMultiplier: 0.6 },
        ],
        restRules: [{ workoutIds: [ids[0], ids[1]], minHours: 48 }],
        weeklySessionTarget: 4,
      }));
      expect(created).toMatchObject({ active: true, cycleWeeks: 3, weeklySessionTarget: 4, rotation: [ids[0], ids[1]], optional: [ids[2]] });
      expect(created.weeks[0]).toMatchObject({ week: 1, rirMin: 3, rirMax: 3 });

      // Parcial: só a meta e o ciclo mudam; as semanas que existem ficam.
      const partial = json(await call(token, 'update_program', { cycleWeeks: 4, restRules: [] }));
      expect(partial).toMatchObject({ weeklySessionTarget: 4, rotation: [ids[0], ids[1]], restRules: [] });
      expect(partial.weeks.map((w: { volumeMultiplier: number }) => w.volumeMultiplier)).toEqual([1, 1, 0.6, 1]);
      expect((await call(token, 'update_program', { restRules: [{ workoutIds: [ids[0]], minHours: 48 }] })).isError).toBe(true);

      const workout = json(await call(token, 'get_workout', { workoutId: ids[0] }));
      const [squat, row] = workout.exercises;
      const swapped = json(await call(token, 'replace_exercise', { workoutId: ids[0], exerciseId: squat._id, newExercise: 'Agachamento búlgaro' }));
      expect(swapped.exercise).toMatchObject({ name: 'Agachamento búlgaro', order: 1 });
      expect(swapped.exercise.series[0]).toMatchObject({ repsMin: 4, repsMax: 6, rirTarget: 2 });
      expect((await call(token, 'replace_exercise', { workoutId: ids[0], exerciseId: squat._id })).isError).toBe(true);

      const reordered = json(await call(token, 'reorder_workout_exercises', { workoutId: ids[0], exerciseOrder: [row._id, swapped.exercise._id] }));
      expect(reordered.exercises.map((e: { name: string }) => e.name)).toEqual(['Remada curvada', 'Agachamento búlgaro']);
      expect((await call(token, 'reorder_workout_exercises', { workoutId: ids[0], exerciseOrder: [row._id] })).isError).toBe(true);

      await createSheetWithExercise(ctx, user.token);
      const fromSheet = json(await call(token, 'create_program_from_sheet'));
      expect(fromSheet.workouts.map((w: { name: string }) => w.name)).toEqual(['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']);
      expect(fromSheet.program.rotation).toHaveLength(9);
      expect(fromSheet.program.rotation.slice(0, 2)).toEqual([ids[0], ids[1]]);

      expect(Object.fromEntries(MCP_TOOLS.map((t) => [t.name, t.annotations.destructiveHint]))).toMatchObject({ update_program: true, replace_exercise: true, reorder_workout_exercises: false, create_program_from_sheet: false });
    });

    it('toda ferramenta tem schema de objeto e anotações coerentes', () => {
      expect(MCP_TOOLS).toHaveLength(39); // 22 do Loadup + 17 do PunchUp (fases P e P4)
      for (const tool of MCP_TOOLS) {
        expect(tool.inputSchema).toMatchObject({ type: 'object' });
        expect(tool.annotations.readOnlyHint && tool.annotations.destructiveHint).toBe(false);
        expect(tool.description.length).toBeGreaterThan(30);
      }
    });
  });
});
