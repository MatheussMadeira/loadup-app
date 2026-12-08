import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
}

// Falha de boot (ex.: ambiente inválido) sai com código 1 e a mensagem
// completa no log, para o Render marcar o deploy como falho.
bootstrap().catch((err: Error) => {
  new Logger('Bootstrap').error(err.message);
  process.exit(1);
});
