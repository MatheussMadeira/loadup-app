import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export interface TestContext {
  app: INestApplication;
  http: () => ReturnType<typeof request>;
  connection: Connection;
}

/** Sobe o AppModule completo, com a mesma configuração do main.ts. */
export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  configureApp(app);
  await app.init();
  const connection = app.get<Connection>(getConnectionToken());
  return {
    app,
    http: () => request(app.getHttpServer()),
    connection,
  };
}

/** Apaga o banco do arquivo de teste e derruba o app. */
export async function closeTestApp(ctx: TestContext | undefined) {
  if (!ctx) return;
  await ctx.connection.dropDatabase();
  await ctx.app.close();
}

let userSeq = 0;

export interface TestUser {
  id: string;
  email: string;
  password: string;
  token: string;
  refreshToken: string;
}

export async function registerUser(
  ctx: TestContext,
  overrides: Partial<{ name: string; email: string; password: string }> = {},
): Promise<TestUser> {
  userSeq += 1;
  const email = overrides.email ?? `user${userSeq}_${Date.now()}@loadup.test`;
  const password = overrides.password ?? 'senha-forte-123';
  const res = await ctx
    .http()
    .post('/auth/register')
    // IP próprio por usuário: os testes não esbarram no rate limit de cadastro
    .set('X-Forwarded-For', `198.51.100.${userSeq % 250}`)
    .send({ name: overrides.name ?? `User ${userSeq}`, email, password })
    .expect(201);
  return { id: res.body.id, email, password, token: res.body.token, refreshToken: res.body.refreshToken };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const ALL_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** Cria a ficha com todos os dias de treino e um exercício em cada dia. */
export async function createSheetWithExercise(ctx: TestContext, token: string) {
  const days = Object.fromEntries(ALL_DAYS.map((d) => [d, { status: 'training' }]));
  await ctx.http().post('/training-sheet').set(bearer(token)).send({ days }).expect(201);
  for (const day of ALL_DAYS) {
    await ctx
      .http()
      .post(`/training-sheet/days/${day}/exercises`)
      .set(bearer(token))
      .send({
        name: 'Agachamento livre',
        muscleGroup: 'Pernas',
        series: [
          { type: 'warm-up', repsMin: 8, repsMax: 10, restTime: 60 },
          { type: 'working', repsMin: 4, repsMax: 6, restTime: 150 },
          { type: 'working', repsMin: 4, repsMax: 6, restTime: 150 },
        ],
      })
      .expect(201);
  }
}

/** Ficha + sessão de hoje. Devolve o id da sessão. */
export async function createTodaySession(ctx: TestContext, token: string): Promise<string> {
  await createSheetWithExercise(ctx, token);
  const res = await ctx.http().get('/training-sessions/today').set(bearer(token)).expect(200);
  return res.body._id;
}
