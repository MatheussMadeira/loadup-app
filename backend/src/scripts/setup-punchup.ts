/**
 * Migração + seed do PunchUp (fase P1), por usuário.
 *
 *   npm run setup:punchup -- --email=voce@exemplo.com --level=intermediate --dry-run
 *   npm run setup:punchup -- --email=voce@exemplo.com --level=intermediate
 *
 * --level: beginner | intermediate | advanced (padrão: o atual, ou beginner).
 * --since=YYYY-MM-DD: desde quando o boxe na academia conta XP e conquistas
 *   (padrão: hoje; antes disso, os dias de boxe continuam no histórico, sem XP).
 *
 * Lê MONGODB_URI do ambiente (o npm script carrega o .env do backend).
 */
import mongoose from 'mongoose';
import type { PunchupLevel } from '../punchup/content';
import { formatPunchupSetup, setupPunchup } from '../punchup/punchup.setup';

const arg = (name: string) =>
  process.argv
    .find((a) => a.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const email = arg('email');
  if (!email) {
    console.error('Informe --email=... (o PunchUp é configurado por usuário).');
    process.exit(1);
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI ausente (o .env do backend foi carregado?)');
    process.exit(1);
  }
  const connection = await mongoose.createConnection(uri).asPromise();
  console.log(`Banco: ${connection.host} / ${connection.name}${dryRun ? ' (dry-run)' : ''}`);
  try {
    const report = await setupPunchup(connection, {
      email,
      dryRun,
      level: arg('level') as PunchupLevel | undefined,
      since: arg('since'),
    });
    console.log(formatPunchupSetup(report));
  } finally {
    await connection.close();
  }
}

main().catch((err) => {
  console.error('Setup do PunchUp falhou:', err instanceof Error ? err.message : err);
  process.exit(1);
});
