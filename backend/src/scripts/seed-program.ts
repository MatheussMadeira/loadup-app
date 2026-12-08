/**
 * Fase 2 (2d): cria os treinos A, B, C e D do loadup-brief.md e o programa
 * na conta de um usuário, pelo email.
 *
 *   npm run seed:program -- --email=voce@exemplo.com --dry-run   # só mostra
 *   npm run seed:program -- --email=voce@exemplo.com             # grava
 *   ... --start=2026-12-07   # início da semana 1 (padrão: o atual ou hoje)
 *
 * Lê MONGODB_URI do ambiente (o npm script carrega o .env do backend). Sobe
 * só os módulos de treino e programa, sem HTTP, push nem auth.
 */
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { ProgramModule } from '../program/program.module';
import { ProgramService } from '../program/program.service';
import { formatSeedReport, seedBriefProgram, SeedError } from '../program/seed/seed-program';
import { WorkoutsService } from '../workouts/workouts.service';

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const email = arg('email');
  if (!email) {
    console.error('Informe --email=<email da conta>');
    process.exit(1);
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI ausente (o .env do backend foi carregado?)');
    process.exit(1);
  }

  @Module({
    imports: [MongooseModule.forRoot(uri), EventEmitterModule.forRoot(), ProgramModule],
  })
  class SeedModule {}

  const app = await NestFactory.createApplicationContext(SeedModule, { logger: ['error', 'warn'] });
  try {
    const connection = app.get<Connection>(getConnectionToken());
    // Para conferir o alvo antes de qualquer coisa; sem usuário e senha.
    console.log(`Banco: ${connection.host} / ${connection.name}`);
    const report = await seedBriefProgram(
      {
        connection,
        workouts: app.get(WorkoutsService),
        catalog: app.get(ExerciseCatalogService),
        programs: app.get(ProgramService),
      },
      { email, dryRun, startDate: arg('start') },
    );
    console.log(formatSeedReport(report));
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error('Seed falhou:', err instanceof SeedError || err instanceof Error ? err.message : err);
  process.exit(1);
});
