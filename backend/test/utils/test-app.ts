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
  return { id: res.body.id, email, password, token: res.body.token };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
