import { saoPauloDayKey } from '../common/utils/timezone.util';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/**
 * Segunda-feira (meia-noite UTC do dia civil) da semana de `date` no fuso de
 * São Paulo. Semana de segunda a domingo. Só serve para comparar semanas.
 */
export function saoPauloWeekStart(date: Date): number {
  const [y, m, d] = saoPauloDayKey(date).split('-').map(Number);
  const day = Date.UTC(y, m - 1, d);
  const dow = new Date(day).getUTCDay(); // 0 = domingo
  return day - ((dow + 6) % 7) * DAY_MS;
}

/**
 * M5: sequência em semanas seguidas com pelo menos um treino concluído. Combina
 * com a fila A → B → C, que não tem dia fixo (a sequência em dias seguidos
 * punha descanso e boxe como falha). A semana em andamento sem treino ainda
 * não quebra a sequência: ela conta a partir da semana passada.
 */
export function weekStreak(sessionDates: Date[], now: Date = new Date()): { currentWeeks: number; longestWeeks: number } {
  const weeks = [...new Set(sessionDates.map(saoPauloWeekStart))].sort((a, b) => a - b);
  if (weeks.length === 0) return { currentWeeks: 0, longestWeeks: 0 };

  let longestWeeks = 1;
  let run = 1;
  for (let i = 1; i < weeks.length; i++) {
    run = weeks[i] - weeks[i - 1] === WEEK_MS ? run + 1 : 1;
    longestWeeks = Math.max(longestWeeks, run);
  }

  const present = new Set(weeks);
  let cursor = saoPauloWeekStart(now);
  if (!present.has(cursor)) cursor -= WEEK_MS;
  let currentWeeks = 0;
  while (present.has(cursor)) {
    currentWeeks++;
    cursor -= WEEK_MS;
  }
  return { currentWeeks, longestWeeks };
}
