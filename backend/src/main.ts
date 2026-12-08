import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

const DEFAULT_CORS_ORIGINS = ['http://localhost:3001'];

/**
 * CORS_ORIGINS: lista separada por vírgula. Aceita origem exata
 * (https://loadup.vercel.app) ou com `*` para previews da Vercel
 * (https://loadup-*.vercel.app). Barra final é ignorada.
 */
function parseCorsOrigins(raw: string | undefined): (string | RegExp)[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const list = entries.length ? entries : DEFAULT_CORS_ORIGINS;
  if (!entries.length) {
    new Logger('CORS').warn(
      `CORS_ORIGINS não definida; liberando só ${DEFAULT_CORS_ORIGINS.join(', ')}`,
    );
  }

  return list.map((entry) => {
    if (!entry.includes('*')) return entry;
    const escaped = entry.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]*');
    return new RegExp(`^${escaped}$`);
  });
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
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
  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
}

bootstrap();
