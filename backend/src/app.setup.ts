import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { requestLogger } from './common/logging/request-logger';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

/**
 * CORS_ORIGINS: lista separada por vírgula, obrigatória (validateEnv). Aceita
 * origem exata (https://loadup.vercel.app) ou com `*` para previews da Vercel
 * (https://loadup-*.vercel.app). Barra final é ignorada.
 */
export function parseCorsOrigins(raw: string | undefined): (string | RegExp)[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return entries.map((entry) => {
    if (!entry.includes('*')) return entry;
    const escaped = entry.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]*');
    return new RegExp(`^${escaped}$`);
  });
}

/**
 * Tudo o que o app precisa além do módulo: pipes, filtros, interceptors e CORS.
 * Usado pelo main.ts e pelos testes e2e, para os testes rodarem com a mesma
 * montagem da produção.
 */
export function configureApp(app: INestApplication): INestApplication {
  // O Render coloca 1 proxy na frente da API: com isso req.ip é o IP do
  // cliente (X-Forwarded-For), e não o do proxy. Usado pelo rate limit.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  // A API só serve JSON: nada nela deve ser renderizado, embutido em frame ou
  // executar script. CORP fica no padrão (same-origin): não afeta o fetch com
  // CORS do front, só impede que outros sites embutam as respostas.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  if (process.env.NODE_ENV !== 'test') app.use(requestLogger);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());
  app.enableCors({ origin: parseCorsOrigins(process.env.CORS_ORIGINS) });
  return app;
}
