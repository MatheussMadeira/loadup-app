import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AiSettings } from '../src/ai/ai.config';
import { AI_PROVIDER, AI_SETTINGS, HISTORY_WINDOW } from '../src/ai/ai.service';
import { AiMessage, AiProvider, AiRateLimitError, AiStreamEvent, AiToolDef } from '../src/ai/providers/ai-provider';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { bearer, closeTestApp, createTestApp, registerUser, TestContext, TestUser } from './utils/test-app';

/** Fase 4: Coach (/ai) com um provedor falso; nada sai para a rede. */

type Script = AiStreamEvent[] | Error;

class FakeProvider implements AiProvider {
  readonly name = 'fake';
  readonly model = 'fake-model';
  configured = true;
  scripts: Script[] = [];
  calls: Array<{ messages: AiMessage[]; tools: AiToolDef[]; toolChoice?: string }> = [];

  async *chat(messages: AiMessage[], tools: AiToolDef[], options: { toolChoice?: string } = {}): AsyncGenerator<AiStreamEvent> {
    this.calls.push({ messages: [...messages], tools, toolChoice: options.toolChoice });
    const script = this.scripts.shift() ?? [{ type: 'text', delta: 'ok' }];
    if (script instanceof Error) throw script;
    for (const e of script) yield e;
    yield { type: 'done', finishReason: 'stop', usage: { inputTokens: 100, outputTokens: 10 } };
  }
}

const text = (t: string): AiStreamEvent => ({ type: 'text', delta: t });
const tool = (name: string, args: object, id = 'c1'): AiStreamEvent => ({ type: 'tool_calls', calls: [{ id, name, arguments: JSON.stringify(args) }] });

/** Lê o corpo SSE do supertest em eventos. */
function events(body: string) {
  return body
    .split('\n\n')
    .map((b) => b.trim())
    .filter((b) => b.startsWith('data:'))
    .map((b) => JSON.parse(b.slice(5)));
}

describe('Fase 4: Coach com IA (e2e)', () => {
  describe('sem chave', () => {
    let ctx: TestContext;
    let user: TestUser;
    beforeAll(async () => {
      ctx = await createTestApp();
      user = await registerUser(ctx);
    });
    afterAll(() => closeTestApp(ctx));

    it('status diz não configurado e o chat responde 503 sem gastar pergunta', async () => {
      const status = await ctx.http().get('/ai/status').set(bearer(user.token)).expect(200);
      expect(status.body).toMatchObject({ configured: false, usedToday: 0, dailyLimit: 20 });
      const res = await ctx.http().post('/ai/chat').set(bearer(user.token)).send({ message: 'Oi' }).expect(503);
      expect(res.body).toMatchObject({ message: 'Coach ainda não configurado', code: 'ai_not_configured' });
      const again = await ctx.http().get('/ai/status').set(bearer(user.token)).expect(200);
      expect(again.body.usedToday).toBe(0);
    });

    it('exige login', async () => {
      await ctx.http().get('/ai/status').expect(401);
      await ctx.http().post('/ai/chat').send({ message: 'Oi' }).expect(401);
    });
  });

  describe('com provedor', () => {
    let ctx: TestContext;
    let user: TestUser;
    const fake = new FakeProvider();
    const settings: AiSettings = { provider: 'fake', model: 'fake-model', baseUrl: '', apiKey: 'x', dailyLimit: 100 };

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(AI_PROVIDER)
        .useValue(fake)
        .overrideProvider(AI_SETTINGS)
        .useValue(settings)
        .compile();
      const app = moduleRef.createNestApplication({ logger: ['error'] });
      configureApp(app);
      await app.init();
      ctx = { app, http: () => request(app.getHttpServer()), connection: app.get<Connection>(getConnectionToken()) };
      user = await registerUser(ctx);
    });
    afterAll(() => closeTestApp(ctx));
    beforeEach(() => {
      settings.dailyLimit = 100;
      fake.scripts = [];
      fake.calls = [];
    });

    const chat = (body: object) => ctx.http().post('/ai/chat').set(bearer(user.token)).send(body).buffer(true).parse((res, cb) => {
      let data = '';
      res.on('data', (c: Buffer) => (data += c.toString()));
      res.on('end', () => cb(null, data));
    });

    let workoutSeq = 0;
    async function createWorkout() {
      workoutSeq += 1;
      const res = await ctx
        .http()
        .post('/workouts')
        .set(bearer(user.token))
        .send({
          name: `Treino ${workoutSeq}`,
          exercises: [
            { exercise: 'Agachamento livre', sets: [{ type: 'work', repsMin: 4, repsMax: 6 }] },
            { exercise: 'Afundo búlgaro', perSide: true, sets: [{ type: 'work', reps: 8 }, { type: 'work', reps: 8 }, { type: 'work', reps: 8 }] },
          ],
        })
        .expect(201);
      return res.body as { _id: string; exercises: Array<{ _id: string; name: string }> };
    }

    it('responde em stream, guarda a conversa e conta a pergunta', async () => {
      fake.scripts = [[text('Pode '), text('treinar.')]];
      const res = await chat({ message: '  Posso treinar hoje?  ' }).expect(200);
      expect(res.headers['content-type']).toMatch(/text\/event-stream/);
      const evs = events(res.body);
      expect(evs[0]).toEqual({ type: 'meta', usedToday: 1, dailyLimit: 100 });
      expect(evs.filter((e) => e.type === 'delta').map((e) => e.text).join('')).toBe('Pode treinar.');
      expect(evs.at(-1)).toMatchObject({ type: 'done' });

      const sent = fake.calls[0];
      expect(sent.messages[0].role).toBe('system');
      expect(sent.messages[0].content).toMatch(/Últimos 14 dias/);
      expect(sent.messages.at(-1)).toEqual({ role: 'user', content: 'Posso treinar hoje?' });
      expect(sent.tools.map((t) => t.name)).toContain('propose_replace_exercise');

      const history = await ctx.http().get('/ai/messages').set(bearer(user.token)).expect(200);
      expect(history.body.map((m: { role: string; content: string }) => [m.role, m.content])).toEqual([
        ['user', 'Posso treinar hoje?'],
        ['assistant', 'Pode treinar.'],
      ]);
      const status = await ctx.http().get('/ai/status').set(bearer(user.token)).expect(200);
      expect(status.body).toMatchObject({ configured: true, usedToday: 1, remaining: 99 });
    });

    it('ferramenta de leitura: mostra o indicador e devolve o resultado ao modelo', async () => {
      fake.scripts = [[tool('get_history', { from: '2026-11-25', to: '2026-12-08' })], [text('Sem treinos no período.')]];
      const evs = events((await chat({ message: 'Como foi minha semana?' }).expect(200)).body);
      expect(evs.find((e) => e.type === 'tool')).toEqual({ type: 'tool', name: 'get_history', label: 'leu seu histórico de 14 dias' });
      const second = fake.calls[1].messages;
      expect(second.at(-2)).toMatchObject({ role: 'assistant', toolCalls: [{ name: 'get_history' }] });
      expect(second.at(-1)).toMatchObject({ role: 'tool', toolCallId: 'c1', name: 'get_history' });
      expect(JSON.parse((second.at(-1) as { content: string }).content)).toHaveProperty('sessions');
      const history = await ctx.http().get('/ai/messages').set(bearer(user.token)).expect(200);
      expect(history.body.at(-1).tools).toEqual(['leu seu histórico de 14 dias']);
    });

    it('proposta de troca: nada muda até o "Trocar"; depois troca mantendo as séries', async () => {
      const workout = await createWorkout();
      const bulgaro = workout.exercises[1];
      fake.scripts = [
        [text('Pode. '), tool('propose_replace_exercise', { workoutId: workout._id, exerciseId: bulgaro._id, newExercise: 'Leg press' })],
        [text('Faça leg press 3×8.')],
      ];
      const evs = events((await chat({ message: 'Posso trocar o búlgaro por leg press hoje?', workoutId: workout._id, exerciseName: 'Afundo búlgaro' }).expect(200)).body);
      const proposal = evs.find((e) => e.type === 'proposal')?.proposal;
      expect(proposal).toMatchObject({ kind: 'replace_exercise', before: 'Afundo búlgaro 3×8 por lado', after: 'Leg press 3×8 por lado', status: 'pending' });
      expect(fake.calls[0].messages[0].content).toMatch(new RegExp(`exerciseId ${bulgaro._id}`));
      expect(fake.calls[0].messages[0].content).toMatch(/Exercício atual na tela: Afundo búlgaro/);

      const before = await ctx.http().get(`/workouts/${workout._id}`).set(bearer(user.token)).expect(200);
      expect(before.body.exercises[1].name).toBe('Afundo búlgaro');

      const confirmed = await ctx.http().post(`/ai/proposals/${proposal.id}/confirm`).set(bearer(user.token)).expect(200);
      expect(confirmed.body.proposal.status).toBe('applied');
      const after = await ctx.http().get(`/workouts/${workout._id}`).set(bearer(user.token)).expect(200);
      expect(after.body.exercises[1].name).toMatch(/^leg press$/i);
      expect(after.body.exercises[1].series).toHaveLength(3);
      expect(after.body.exercises[0].name).toMatch(/^agachamento livre$/i);

      await ctx.http().post(`/ai/proposals/${proposal.id}/confirm`).set(bearer(user.token)).expect(404);
      await ctx.http().post(`/ai/proposals/${proposal.id}/keep`).set(bearer(user.token)).expect(404);
    });

    it('"Manter" registra a recusa; proposta inválida volta como erro para o modelo', async () => {
      const workout = await createWorkout();
      fake.scripts = [
        [tool('propose_replace_exercise', { workoutId: workout._id, exerciseId: 'nao-existe', newExercise: 'Leg press' })],
        [tool('propose_replace_exercise', { workoutId: workout._id, exerciseId: workout.exercises[0]._id, newExercise: 'Leg press' }, 'c2')],
        [text('Proposta feita.')],
      ];
      const evs = events((await chat({ message: 'Troca o agachamento?' }).expect(200)).body);
      expect(fake.calls[1].messages.at(-1)).toMatchObject({ role: 'tool', content: expect.stringMatching(/^Erro: exercício não está nesse treino/) });
      const proposal = evs.find((e) => e.type === 'proposal')?.proposal;
      expect(proposal.before).toMatch(/^agachamento livre 1×4–6$/i);
      const kept = await ctx.http().post(`/ai/proposals/${proposal.id}/keep`).set(bearer(user.token)).expect(200);
      expect(kept.body.proposal.status).toBe('kept');
      const w = await ctx.http().get(`/workouts/${workout._id}`).set(bearer(user.token)).expect(200);
      expect(w.body.exercises[0].name).toMatch(/^agachamento livre$/i);
    });

    it('limite do Groq: evento de erro amigável e a pergunta não conta', async () => {
      const used = (await ctx.http().get('/ai/status').set(bearer(user.token))).body.usedToday;
      const countBefore = (await ctx.http().get('/ai/messages').set(bearer(user.token))).body.length;
      fake.scripts = [new AiRateLimitError(30)];
      const evs = events((await chat({ message: 'Quanto de carga hoje?' }).expect(200)).body);
      expect(evs.at(-1)).toEqual({ type: 'error', code: 'rate_limited', message: 'Limite de perguntas por agora, tente em alguns minutos' });
      expect((await ctx.http().get('/ai/status').set(bearer(user.token))).body.usedToday).toBe(used);
      expect((await ctx.http().get('/ai/messages').set(bearer(user.token))).body).toHaveLength(countBefore);
    });

    it('dor na pergunta: o servidor garante o parágrafo "Atenção:" se o modelo esquecer', async () => {
      fake.scripts = [[text('Troque por leg press hoje.')]];
      const evs = events((await chat({ message: 'Estou com dor no joelho no agachamento' }).expect(200)).body);
      const streamed = evs.filter((e) => e.type === 'delta').map((e) => e.text).join('');
      expect(streamed).toMatch(/Troque por leg press hoje\.\s+Atenção: se há dor ou suspeita de lesão/);
      const history = (await ctx.http().get('/ai/messages').set(bearer(user.token))).body;
      expect(history.at(-1).content).toMatch(/^Troque por leg press hoje\.\n\nAtenção: /);

      fake.scripts = [[text('Pare agora.\n\nAtenção: procure um fisioterapeuta.')]];
      const again = events((await chat({ message: 'Machuquei o ombro' }).expect(200)).body);
      expect(again.filter((e) => e.type === 'delta').map((e) => e.text).join('').match(/Atenção:/g)).toHaveLength(1);
    });

    it('mede os tokens: soma as rodadas, guarda na mensagem e no uso do dia', async () => {
      const before = (await ctx.http().get('/ai/status').set(bearer(user.token))).body.tokensToday;
      fake.scripts = [[tool('get_history', { from: '2026-11-25', to: '2026-12-08' })], [text('Semana boa.')]];
      await chat({ message: 'Resumo da semana?' }).expect(200);
      const status = (await ctx.http().get('/ai/status').set(bearer(user.token))).body;
      expect(status.tokensToday).toEqual({ input: before.input + 200, output: before.output + 20 });
      const saved = await ctx.connection.collection('coach_messages').find({ role: 'assistant' }).sort({ _id: -1 }).limit(1).next();
      expect(saved).toMatchObject({ inputTokens: 200, outputTokens: 20, provider: 'fake' });
    });

    it('limite diário do app: 429 antes do stream', async () => {
      const used = (await ctx.http().get('/ai/status').set(bearer(user.token))).body.usedToday;
      settings.dailyLimit = used + 2;
      for (let i = used; i < settings.dailyLimit; i += 1) await chat({ message: `pergunta ${i}` }).expect(200);
      const res = await ctx.http().post('/ai/chat').set(bearer(user.token)).send({ message: 'mais uma' }).expect(429);
      expect(res.body).toMatchObject({ code: 'ai_daily_limit', message: expect.stringMatching(/Limite diário do Coach/) });
      expect((await ctx.http().get('/ai/status').set(bearer(user.token))).body).toMatchObject({ usedToday: used + 2, remaining: 0 });
    });

    it('manda no máximo as últimas 10 mensagens e limpa a conversa', async () => {
      for (let i = 0; i < 6; i += 1) await chat({ message: `extra ${i}` }).expect(200);
      await chat({ message: 'mais uma' }).expect(200);
      const sent = fake.calls.at(-1)!.messages;
      // sistema + 10 anteriores + a pergunta
      expect(sent).toHaveLength(1 + HISTORY_WINDOW + 1);
      const cleared = await ctx.http().delete('/ai/messages').set(bearer(user.token)).expect(200);
      expect(cleared.body.deleted).toBeGreaterThan(0);
      expect((await ctx.http().get('/ai/messages').set(bearer(user.token))).body).toEqual([]);
    });

    it('valida a pergunta', async () => {
      await ctx.http().post('/ai/chat').set(bearer(user.token)).send({ message: '   ' }).expect(400);
      await ctx.http().post('/ai/chat').set(bearer(user.token)).send({ message: 'x'.repeat(1001) }).expect(400);
      await ctx.http().post('/ai/chat').set(bearer(user.token)).send({ message: 'oi', workoutId: 'abc' }).expect(400);
    });

    it('a proposta de outro usuário não existe para mim', async () => {
      const other = await registerUser(ctx);
      const workout = await createWorkout();
      fake.scripts = [[tool('propose_replace_exercise', { workoutId: workout._id, exerciseId: workout.exercises[0]._id, newExercise: 'Leg press' })], [text('ok')]];
      const proposal = events((await chat({ message: 'troca?' }).expect(200)).body).find((e) => e.type === 'proposal')?.proposal;
      await ctx.http().post(`/ai/proposals/${proposal.id}/confirm`).set(bearer(other.token)).expect(404);
      await ctx.http().post('/ai/proposals/nao-e-id/confirm').set(bearer(user.token)).expect(404);
    });
  });
});
