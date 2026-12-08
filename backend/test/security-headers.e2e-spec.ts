import type { NextFunction, Request, Response } from 'express';
import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import { requestLogger } from '../src/common/logging/request-logger';
import { closeTestApp, createTestApp, TestContext } from './utils/test-app';

/** M2: cabeçalhos do helmet na API e log de requisições sem dado sensível. */
describe('M2 cabeçalhos de segurança da API (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  it('responde com os cabeçalhos do helmet e sem X-Powered-By', async () => {
    const res = await ctx.http().get('/health').expect(200);
    expect(res.headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CORS continua funcionando para a origem permitida', async () => {
    const origin = process.env.CORS_ORIGINS!.split(',')[0].trim();
    const res = await ctx
      .http()
      .options('/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
  });
});

describe('requestLogger', () => {
  function run(url: string, status: number) {
    const res = Object.assign(new EventEmitter(), { statusCode: status }) as unknown as Response;
    const next = jest.fn() as NextFunction;
    requestLogger({ method: 'GET', originalUrl: url } as Request, res, next);
    (res as unknown as EventEmitter).emit('finish');
    return next;
  }

  it('loga método, caminho sem query, status e duração', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const next = run('/users/search?name=Maria%20Silva', 200);
    expect(next).toHaveBeenCalled();
    const line = String(log.mock.calls[0][0]);
    expect(line).toMatch(/^GET \/users\/search 200 \d+ms$/);
    expect(line).not.toContain('Maria');
    log.mockRestore();
  });

  it('4xx vira warn e 5xx vira error', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    run('/x', 404);
    run('/y', 502);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    error.mockRestore();
  });

  it('não loga o health check', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    run('/health', 200);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
