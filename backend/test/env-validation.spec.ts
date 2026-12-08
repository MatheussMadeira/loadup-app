import { validateEnv } from '../src/config/env.validation';

/** C2: a API não sobe sem JWT_SECRET, MONGODB_URI e CORS_ORIGINS válidos. */
describe('C2 validateEnv', () => {
  const valid = {
    MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/loadup',
    JWT_SECRET: 'a'.repeat(64),
    CORS_ORIGINS: 'https://app.vercel.app,http://localhost:3001',
  };

  it('aceita um ambiente válido', () => {
    expect(() => validateEnv({ ...valid })).not.toThrow();
  });

  it('aceita mongodb:// sem +srv', () => {
    expect(() =>
      validateEnv({ ...valid, MONGODB_URI: 'mongodb://127.0.0.1:27017/loadup' }),
    ).not.toThrow();
  });

  it.each(['JWT_SECRET', 'MONGODB_URI', 'CORS_ORIGINS'])('recusa sem %s', (key) => {
    const env: Record<string, unknown> = { ...valid };
    delete env[key];
    expect(() => validateEnv(env)).toThrow(key);
  });

  it.each([
    ['JWT_SECRET curto', { JWT_SECRET: 'curto' }, 'JWT_SECRET'],
    ['JWT_SECRET com o antigo fallback', { JWT_SECRET: 'change_this_secret' }, 'JWT_SECRET'],
    ['MONGODB_URI sem esquema mongodb', { MONGODB_URI: 'postgres://x' }, 'MONGODB_URI'],
    ['CORS_ORIGINS só com vírgulas', { CORS_ORIGINS: ' , ,' }, 'CORS_ORIGINS'],
    ['CORS_ORIGINS sem http(s)', { CORS_ORIGINS: 'app.vercel.app' }, 'CORS_ORIGINS'],
  ])('recusa %s', (_case, override, key) => {
    expect(() => validateEnv({ ...valid, ...override })).toThrow(key);
  });

  it('lista todos os problemas de uma vez', () => {
    expect(() => validateEnv({})).toThrow(/JWT_SECRET[\s\S]*MONGODB_URI|MONGODB_URI[\s\S]*JWT_SECRET/);
  });
});

describe('C2 boot do AppModule', () => {
  // ConfigModule.forRoot é assíncrono: a validação vira uma promise rejeitada
  // que o Nest aguarda ao montar o app. Por isso o teste monta o módulo.
  it('não monta o AppModule sem JWT_SECRET', async () => {
    const saved = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try {
      await jest.isolateModulesAsync(async () => {
        const { Test } = require('@nestjs/testing');
        const { AppModule } = require('../src/app.module');
        await expect(
          Test.createTestingModule({ imports: [AppModule] }).compile(),
        ).rejects.toThrow(/JWT_SECRET/);
      });
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });
});
