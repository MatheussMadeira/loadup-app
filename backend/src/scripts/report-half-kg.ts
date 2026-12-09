/**
 * Relatório SOMENTE LEITURA das séries de trabalho com 0,5 kg em exercícios
 * de carga × reps (carga inicial antiga do app, salva sem mexer no peso).
 *
 *   npm run report:half-kg                              # resumo + CSV de todos
 *   npm run report:half-kg -- --email=voce@exemplo.com  # só um usuário
 *   npm run report:half-kg -- --out=half-kg.csv         # grava o CSV num arquivo
 *
 * Não escreve no banco (só find). Lê MONGODB_URI do ambiente (o npm script
 * carrega o .env do backend).
 */
import { writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import {
  formatHalfKgCsv,
  formatHalfKgSummary,
  reportHalfKgSets,
} from '../reports/half-kg-sets.report';

const arg = (name: string) =>
  process.argv
    .find((a) => a.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI ausente (o .env do backend foi carregado?)');
    process.exit(1);
  }
  const connection = await mongoose.createConnection(uri).asPromise();
  console.log(`Banco: ${connection.host} / ${connection.name} (somente leitura)`);
  try {
    const report = await reportHalfKgSets(connection, { email: arg('email') });
    console.log(formatHalfKgSummary(report));
    const csv = formatHalfKgCsv(report);
    const out = arg('out');
    if (out) {
      writeFileSync(out, csv, 'utf8');
      console.log(`CSV gravado em ${out}`);
    } else {
      console.log('\n' + csv);
    }
  } finally {
    await connection.close();
  }
}

main().catch((err) => {
  console.error('Relatório falhou:', err instanceof Error ? err.message : err);
  process.exit(1);
});
