import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Sobe um mongod em memória uma vez para toda a suíte. Cada arquivo de teste
 * usa um banco próprio dentro dele (ver setup-env.ts), então os testes não
 * enxergam os dados uns dos outros e nunca tocam no Atlas.
 */
export default async function globalSetup() {
  process.env.TZ = 'UTC';
  const mongod = await MongoMemoryServer.create();
  (globalThis as any).__MONGOD__ = mongod;
  process.env.TEST_MONGO_BASE_URI = mongod.getUri();
}
