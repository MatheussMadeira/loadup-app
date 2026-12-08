import type { MongoMemoryServer } from 'mongodb-memory-server';

export default async function globalTeardown() {
  const mongod = (globalThis as any).__MONGOD__ as MongoMemoryServer | undefined;
  await mongod?.stop();
}
