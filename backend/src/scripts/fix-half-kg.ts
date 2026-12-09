/**
 * Correção aprovada das séries de 0,5 kg (depois do report:half-kg).
 *
 *   npm run fix:half-kg -- --email=voce@exemplo.com --dry-run   # só mostra o que faria
 *   npm run fix:half-kg -- --email=voce@exemplo.com             # aplica
 *
 * Plano: Hiperextensão no Banco Romano, Passada Lateral Mini Band e Supra
 * viram peso do corpo (carga 0); Prancha vira tempo (as reps viram segundos);
 * as demais séries de 0,5 kg em carga × reps são apagadas, mais a série de
 * 1,5 kg do Supino Inclinado Barra de 25/06/2026. Na ficha, esses quatro
 * exercícios ganham o tipo.
 *
 * Lê MONGODB_URI do ambiente (o npm script carrega o .env do backend).
 */
import mongoose from 'mongoose';
import { fixHalfKg, formatHalfKgFix } from '../reports/half-kg-fix';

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
    console.error('Informe --email=... (a correção é por usuário).');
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
    const report = await fixHalfKg(connection, {
      email,
      dryRun,
      bodyweight: ['Hiperextensão no Banco Romano', 'Passada Lateral Mini Band', 'Supra'],
      time: ['Prancha'],
      extraDeletes: [{ date: '2026-06-25', exerciseName: 'Supino Inclinado Barra', weight: 1.5 }],
    });
    console.log(formatHalfKgFix(report));
  } finally {
    await connection.close();
  }
}

main().catch((err) => {
  console.error('Correção falhou:', err instanceof Error ? err.message : err);
  process.exit(1);
});
