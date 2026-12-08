import { randomBytes } from 'crypto';
import * as webpush from 'web-push';

/**
 * Roda antes de cada arquivo de teste, dentro do worker do Jest.
 *
 * TZ=UTC de propósito: é o fuso do Render, e é nele que aparecem os bugs de
 * "dia anterior" em America/Sao_Paulo.
 *
 * O AppModule ignora o .env quando NODE_ENV=test, então tudo o que a API
 * precisa para subir tem que estar aqui.
 */
process.env.TZ = 'UTC';
process.env.NODE_ENV = 'test';

const baseUri = process.env.TEST_MONGO_BASE_URI;
if (!baseUri) {
  throw new Error('TEST_MONGO_BASE_URI ausente: o globalSetup do Jest não rodou');
}
const dbName = `loadup_test_${randomBytes(6).toString('hex')}`;
process.env.MONGODB_URI = `${baseUri.replace(/\/?$/, '/')}${dbName}`;

process.env.JWT_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_EXPIRES_IN = '24h';
process.env.CORS_ORIGINS = 'http://localhost:3001';

const vapid = webpush.generateVAPIDKeys();
process.env.VAPID_PUBLIC_KEY = vapid.publicKey;
process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
process.env.VAPID_SUBJECT = 'mailto:test@loadup.local';
