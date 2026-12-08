/**
 * Fase 2: grava exerciseId nos records e nos exercícios da ficha.
 *
 *   npm run migrate:exercise-ids -- --dry-run   # só mostra o que faria
 *   npm run migrate:exercise-ids                # aplica
 *
 * Lê MONGODB_URI do ambiente (o npm script carrega o .env do backend).
 * Conecta direto no banco, sem subir a API: nada de timers de push nem
 * listeners rodando na máquina de quem executa.
 */
import mongoose from 'mongoose';
import {
  formatMigrationReport,
  migrateExerciseIds,
} from '../exercise-catalog/migrations/exercise-ids.migration';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI ausente (o .env do backend foi carregado?)');
    process.exit(1);
  }
  const connection = await mongoose.createConnection(uri).asPromise();
  // Para conferir o alvo antes de qualquer coisa; sem usuário e senha.
  console.log(`Banco: ${connection.host} / ${connection.name}`);
  const collections = (await connection.db.listCollections().toArray()).map((c) => c.name).sort();
  console.log(`Coleções: ${collections.join(', ') || '(nenhuma)'}`);
  const databases = await connection.db
    .admin()
    .listDatabases({ nameOnly: true })
    .then((r) => r.databases.map((d) => d.name).filter((n) => !['admin', 'local', 'config'].includes(n)))
    .catch(() => null);
  if (databases) console.log(`Bancos no cluster: ${databases.join(', ')}`);
  try {
    const report = await migrateExerciseIds(connection, { dryRun });
    console.log(formatMigrationReport(report));
  } finally {
    await connection.close();
  }
}

main().catch((err) => {
  console.error('Migração falhou:', err instanceof Error ? err.message : err);
  process.exit(1);
});
